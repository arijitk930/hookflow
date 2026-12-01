import { describe, it, expect, afterAll, afterEach, vi } from "vitest";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { prisma } from "@hookflow/db";
import { createLogger } from "@hookflow/logger";
import { createDeliveryProducer, type DeliveryRef } from "@hookflow/queue";
import { config } from "../config.js";
import { createMaintenance, MAINTENANCE_QUEUE, RECOVERY_SCHEDULER } from "../maintenance.js";
import { createFixtures, type DeliveryState } from "../test/fixtures.js";
import { createDeliveryWorker } from "../worker.js";
import { recordAttempt } from "./record.js";
import { createRecovery, type RecoveryOptions } from "./recovery.js";

const prefix = "hookflow-test-recovery";
const log = createLogger({ service: "recovery-test", level: "silent" });
const fixtures = createFixtures();
const producer = createDeliveryProducer({ redisUrl: config.REDIS_URL, prefix });

/**
 * The sweep's idea of "now" in these tests: a day ahead. A development worker
 * sharing the database sees such rows as not yet due, and leaves them alone.
 */
const NOW = new Date(Date.now() + 86_400_000);
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const read = (id: string) =>
  prisma.delivery.findUniqueOrThrow({
    where: { id },
    include: { attempts: { orderBy: { attemptNumber: "asc" } } },
  });
/** A delivery whose worker claimed it long enough ago to be presumed dead. */
const abandoned = (state: DeliveryState = {}) =>
  fixtures.delivery({ status: "PROCESSING", claimedAt: ago(90_000), ...state });
const overdue = (state: DeliveryState = {}) =>
  fixtures.delivery({ nextAttemptAt: ago(60_000), ...state });

/** A sweep limited to these rows: other test files share the database. */
function sweep(rows: { id: string }[], overrides: Partial<RecoveryOptions> = {}) {
  const enqueue = vi.fn(async (_refs: DeliveryRef[]) => {});
  const run = createRecovery({
    enqueue,
    log,
    random: () => 0.5, // no jitter
    scope: { id: { in: rows.map((r) => r.id) } },
    ...overrides,
  });
  const recover = () => run(NOW);
  const queued = () => enqueue.mock.calls.flatMap(([refs]) => refs);
  return { run, recover, enqueue, queued };
}

afterEach(async () => {
  await producer.queue.obliterate({ force: true });
});

afterAll(async () => {
  await fixtures.cleanup();
  await producer.close();
  await prisma.$disconnect();
});

describe("abandoned claims", () => {
  it("records a failed attempt and schedules the retry", async () => {
    const row = await abandoned();
    const { recover, queued } = sweep([row]);

    expect(await recover()).toEqual({ interrupted: 1, requeued: 0 });

    const after = await read(row.id);
    expect(after).toMatchObject({
      status: "RETRYING",
      attemptCount: 1,
      claimedAt: null,
      lastError: "Worker stopped before the result was saved",
    });
    expect(after.attempts).toMatchObject([
      { attemptNumber: 1, outcome: "NETWORK_ERROR", statusCode: null, startedAt: row.claimedAt },
    ]);
    expect(queued()).toEqual([{ deliveryId: row.id, attemptNumber: 2, delayMs: 5_000 }]);
  });

  it("fails the delivery when that was the last attempt", async () => {
    const row = await abandoned({ attemptCount: 4 });
    const { recover, enqueue } = sweep([row]);

    await recover();

    expect(await read(row.id)).toMatchObject({
      status: "FAILED",
      attemptCount: 5,
      nextAttemptAt: null,
    });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("leaves a recent claim with its worker", async () => {
    const row = await abandoned({ claimedAt: ago(30_000) });
    const { recover } = sweep([row]);

    expect(await recover()).toEqual({ interrupted: 0, requeued: 0 });
    expect(await read(row.id)).toMatchObject({ status: "PROCESSING", attempts: [] });
  });

  it("counts once when two sweeps run together", async () => {
    const row = await abandoned();
    const a = sweep([row]);
    const b = sweep([row]);

    const results = await Promise.all([a.recover(), b.recover()]);

    expect(results[0]!.interrupted + results[1]!.interrupted).toBe(1);
    expect((await read(row.id)).attempts).toHaveLength(1);
    expect([...a.queued(), ...b.queued()]).toHaveLength(1);
  });

  it("rejects the result of a worker that wakes up afterwards", async () => {
    const row = await abandoned();
    await sweep([row]).recover();

    const saved = await recordAttempt(
      { deliveryId: row.id, claimedAt: row.claimedAt!, attemptCount: 0 },
      {
        decision: { outcome: "SUCCESS", status: "SUCCEEDED", statusCode: 200, error: null },
        startedAt: row.claimedAt!,
        completedAt: new Date(),
        durationMs: 90_000,
        responseBody: null,
      }
    );

    expect(saved).toBe(false);
    expect(await read(row.id)).toMatchObject({ status: "RETRYING", attemptCount: 1 });
  });

  it("still ends the claim when the retry cannot be queued", async () => {
    const row = await abandoned();
    const { recover } = sweep([row], {
      enqueue: () => Promise.reject(new Error("Redis is not connected")),
    });

    await expect(recover()).resolves.toEqual({ interrupted: 1, requeued: 0 });
    expect(await read(row.id)).toMatchObject({ status: "RETRYING", attemptCount: 1 });
  });
});

describe("overdue deliveries", () => {
  it("queues the next attempt of late PENDING and RETRYING rows only", async () => {
    const pending = await overdue();
    const retrying = await overdue({ status: "RETRYING", attemptCount: 2 });
    const others = [
      await overdue({ nextAttemptAt: ago(10_000) }), // not late enough
      await overdue({ nextAttemptAt: new Date(NOW.getTime() + 60_000) }),
      await overdue({ status: "SUCCEEDED" }),
      await overdue({ status: "FAILED" }),
    ];
    const { recover, queued } = sweep([pending, retrying, ...others]);

    expect(await recover()).toEqual({ interrupted: 0, requeued: 2 });
    expect(queued()).toEqual(
      expect.arrayContaining([
        { deliveryId: pending.id, attemptNumber: 1 },
        { deliveryId: retrying.id, attemptNumber: 3 },
      ])
    );
    expect(queued()).toHaveLength(2);
    // Only the job is repaired; the row is the worker's to change
    expect(await read(pending.id)).toMatchObject({ status: "PENDING", attemptCount: 0 });
  });

  it("takes the oldest first, up to the batch size", async () => {
    const newer = await overdue({ nextAttemptAt: ago(60_000) });
    const oldest = await overdue({ nextAttemptAt: ago(120_000) });
    const { recover, queued } = sweep([newer, oldest], { batchSize: 1 });

    await recover();

    expect(queued()).toEqual([{ deliveryId: oldest.id, attemptNumber: 1 }]);
  });

  it("reports a queue failure and leaves the row for the next sweep", async () => {
    const row = await overdue();
    const { recover } = sweep([row], {
      enqueue: () => Promise.reject(new Error("Redis is not connected")),
    });

    await expect(recover()).rejects.toThrow("Redis is not connected");
    expect(await read(row.id)).toMatchObject({ status: "PENDING", attemptCount: 0 });
  });

  it("adds no second job when the first is still waiting", async () => {
    const row = await overdue();
    await producer.ready();
    await producer.enqueue([{ deliveryId: row.id, attemptNumber: 1 }]);
    const { recover } = sweep([row], { enqueue: (refs) => producer.enqueue(refs) });

    await recover();
    await recover();

    expect(await producer.queue.getJobCountByTypes("waiting", "delayed")).toBe(1);
  });
});

describe("maintenance schedule", () => {
  const running: ReturnType<typeof createMaintenance>[] = [];
  function start(run: () => Promise<unknown>) {
    const maintenance = createMaintenance({
      redisUrl: config.REDIS_URL,
      prefix,
      everyMs: 1_000,
      run,
      log,
    });
    running.push(maintenance);
    return maintenance;
  }

  afterEach(async () => {
    await Promise.all(running.splice(0).map((m) => m.close()));
    const connection = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });
    const queue = new Queue(MAINTENANCE_QUEUE, { connection, prefix });
    await queue.obliterate({ force: true });
    await queue.close();
    await connection.quit();
  });

  it("shares one schedule between workers and keeps running after a failure", async () => {
    let runs = 0;
    const run = async () => {
      if (++runs === 1) throw new Error("database unavailable");
    };
    const first = start(run);
    start(run);
    await first.ready();

    await expect.poll(() => runs, { timeout: 15_000 }).toBeGreaterThanOrEqual(3);
    const schedulers = await first.queue.getJobSchedulers();
    expect(schedulers.map((s) => s.key)).toEqual([RECOVERY_SCHEDULER]);
  });

  it("restores the schedule after losing its Redis connection", async () => {
    const maintenance = start(async () => {});
    await maintenance.ready();
    const names = async () => (await maintenance.queue.getJobSchedulers()).length;
    await expect.poll(names, { timeout: 10_000 }).toBe(1);

    const clientId = await maintenance.connection.client("ID");
    // As after a Redis restart that lost its data
    await maintenance.queue.removeJobScheduler(RECOVERY_SCHEDULER);
    expect(await names()).toBe(0);
    const admin = new Redis(config.REDIS_URL);
    await admin.client("KILL", "ID", clientId);
    await admin.quit();

    await expect.poll(() => names().catch(() => 0), { timeout: 15_000 }).toBe(1);
  });

  it("gets a stranded delivery processed", async () => {
    // Really overdue: this one goes through the worker, which uses the real clock
    const row = await fixtures.delivery({ nextAttemptAt: new Date(Date.now() - 60_000) });
    const seen: string[] = [];
    const worker = createDeliveryWorker({
      redisUrl: config.REDIS_URL,
      prefix,
      concurrency: 1,
      deliver: async (claim) => void seen.push(claim.deliveryId),
      log,
    });
    await producer.ready();
    const { run } = sweep([row], { enqueue: (refs) => producer.enqueue(refs) });

    start(() => run());

    try {
      await expect.poll(() => seen, { timeout: 20_000 }).toContain(row.id);
    } finally {
      await worker.close();
    }
  });
});
