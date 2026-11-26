import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { describe, it, expect, afterAll, afterEach } from "vitest";
import { prisma, type DeliveryStatus } from "@hookflow/db";
import { createLogger } from "@hookflow/logger";
import { createDeliveryProducer } from "@hookflow/queue";
import { config } from "./config.js";
import { placeholderDeliver, type Deliver } from "./processors/delivery.js";
import { claimDelivery, releaseClaim } from "./services/claim.js";
import { createDeliveryWorker } from "./worker.js";

/** Separate from the development queue and from the API tests. */
const prefix = "hookflow-test-worker";
const log = createLogger({ service: "worker-test", level: "silent" });
const userIds: string[] = [];

interface RowState {
  status?: DeliveryStatus;
  attemptCount?: number;
  nextAttemptAt?: Date;
}

async function createDelivery(state: RowState = {}) {
  const user = await prisma.user.create({
    data: { email: `worker-${randomUUID()}@example.test`, passwordHash: "x" },
  });
  userIds.push(user.id);
  const endpoint = await prisma.endpoint.create({
    data: {
      userId: user.id,
      name: "receiver",
      url: "https://hooks.example.com/",
      eventTypes: ["order.created"],
      signingSecretEncrypted: "x",
    },
  });
  const event = await prisma.event.create({
    data: { userId: user.id, type: "order.created", payload: {} },
  });
  return prisma.delivery.create({
    data: { eventId: event.id, endpointId: endpoint.id, nextAttemptAt: new Date(), ...state },
  });
}

const read = (id: string) => prisma.delivery.findUniqueOrThrow({ where: { id } });

const producer = createDeliveryProducer({ redisUrl: config.REDIS_URL, prefix });
const workers: ReturnType<typeof createDeliveryWorker>[] = [];

async function startWorker(deliver: Deliver, concurrency = 2) {
  const started = createDeliveryWorker({
    redisUrl: config.REDIS_URL,
    prefix,
    concurrency,
    deliver,
    log,
  });
  workers.push(started);
  await started.ready();
  return started;
}

async function enqueue(deliveryId: string, attemptNumber = 1) {
  await producer.ready();
  await producer.enqueue([{ deliveryId, attemptNumber }]);
}

/** Waits until nothing is queued or running. */
async function drained() {
  await expect
    .poll(
      async () => {
        const c = await producer.queue.getJobCounts("waiting", "delayed", "active");
        return c.waiting! + c.delayed! + c.active!;
      },
      { timeout: 20_000, interval: 50 }
    )
    .toBe(0);
}

afterEach(async () => {
  await Promise.all(workers.splice(0).map((w) => w.close()));
  await producer.queue.obliterate({ force: true });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await producer.close();
  await prisma.$disconnect();
});

describe("claimDelivery", () => {
  it("claims a due delivery", async () => {
    const { id } = await createDelivery();
    const claim = await claimDelivery(id);

    expect(claim).toMatchObject({ deliveryId: id, attemptCount: 0 });
    expect(await read(id)).toMatchObject({ status: "PROCESSING", claimedAt: claim!.claimedAt });
  });

  it("lets only one of many simultaneous callers win", async () => {
    const { id } = await createDelivery();
    const claims = await Promise.all(Array.from({ length: 8 }, () => claimDelivery(id)));
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it("claims a due retry and releases it back to RETRYING", async () => {
    const { id } = await createDelivery({ status: "RETRYING", attemptCount: 2 });
    const claim = await claimDelivery(id);

    expect(claim?.attemptCount).toBe(2);
    expect(await releaseClaim(claim!)).toBe(true);
    expect(await read(id)).toMatchObject({ status: "RETRYING", claimedAt: null, attemptCount: 2 });
  });

  it.each<[string, RowState]>([
    ["not due yet", { nextAttemptAt: new Date(Date.now() + 3_600_000) }],
    ["already processing", { status: "PROCESSING" }],
    ["succeeded", { status: "SUCCEEDED" }],
    ["failed", { status: "FAILED" }],
  ])("leaves a delivery alone when it is %s", async (_name, state) => {
    const row = await createDelivery(state);
    expect(await claimDelivery(row.id)).toBeNull();
    expect(await read(row.id)).toEqual(row);
  });

  it("returns null for an unknown ID", async () => {
    expect(await claimDelivery("does-not-exist")).toBeNull();
  });

  it("refuses a missing ID instead of matching every row", async () => {
    const { id } = await createDelivery();
    await expect(claimDelivery(undefined as unknown as string)).rejects.toThrow("required");
    await expect(claimDelivery("")).rejects.toThrow("required");
    expect((await read(id)).status).toBe("PENDING");
  });

  it("does not let an old claim release a newer one", async () => {
    const { id } = await createDelivery();
    const old = await claimDelivery(id, new Date(Date.now() - 500));
    await releaseClaim(old!);
    const newer = await claimDelivery(id);

    expect(await releaseClaim(old!)).toBe(false);
    expect(await read(id)).toMatchObject({ status: "PROCESSING", claimedAt: newer!.claimedAt });
  });
});

describe("delivery worker", () => {
  it("processes a queued job; the placeholder leaves the delivery PENDING", async () => {
    const { id } = await createDelivery();
    const seen: string[] = [];
    await startWorker(async (claim, jobLog) => {
      seen.push(claim.deliveryId);
      await placeholderDeliver(claim, jobLog);
    });

    await enqueue(id);
    await drained();

    expect(seen).toEqual([id]);
    expect(await read(id)).toMatchObject({ status: "PENDING", claimedAt: null, attemptCount: 0 });
  });

  it("handles a delivery once when two jobs for it run together", async () => {
    const { id } = await createDelivery();
    let calls = 0;
    let finished = 0;
    // Holds the claim until the second job has been dealt with
    const w = await startWorker(async () => {
      calls++;
      await expect.poll(() => finished, { timeout: 15_000 }).toBeGreaterThan(0);
    });
    w.worker.on("completed", () => finished++);

    await enqueue(id, 1);
    await enqueue(id, 2);
    await drained();

    expect(calls).toBe(1);
    expect(finished).toBe(2);
  });

  it("releases the claim when delivery throws, and drops the job", async () => {
    const { id } = await createDelivery();
    await startWorker(async () => {
      throw new Error("our bug");
    });

    await enqueue(id);
    await drained();

    expect(await read(id)).toMatchObject({ status: "PENDING", claimedAt: null });
    expect(await producer.queue.getJob(`${id}-1`)).toBeUndefined();
  });

  // The gap that stale-claim recovery (a later step) has to close
  it("cannot rescue a row left PROCESSING by a crashed worker", async () => {
    const { id } = await createDelivery({ status: "PROCESSING" });
    let calls = 0;
    await startWorker(async () => void calls++);

    await enqueue(id);
    await drained();

    expect(calls).toBe(0);
    expect((await read(id)).status).toBe("PROCESSING");
  });

  it("finishes the running job before closing", async () => {
    const { id } = await createDelivery();
    let started = false;
    let done = false;
    const w = await startWorker(async () => {
      started = true;
      await sleep(1500);
      done = true;
    });

    await enqueue(id);
    await expect.poll(() => started, { timeout: 15_000 }).toBe(true);
    await w.close();
    workers.length = 0;

    expect(done).toBe(true);
  });
});
