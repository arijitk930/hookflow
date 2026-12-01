import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { describe, it, expect, afterAll, afterEach, vi } from "vitest";
import type { Job } from "bullmq";
import { prisma } from "@hookflow/db";
import { createLogger } from "@hookflow/logger";
import { createDeliveryProducer, type DeliveryJob, type DeliveryRef } from "@hookflow/queue";
import { createReceiver, type ReceivedWebhook, type ReceiverOptions } from "../../examples/receiver.js";
import { config } from "../config.js";
import { claimDelivery, releaseClaim } from "../services/claim.js";
import { createFixtures, TEST_KEY } from "../test/fixtures.js";
import { createDeliveryWorker } from "../worker.js";
import { createDeliveryProcessor } from "./delivery.js";
import { createWebhookDeliver, type WebhookDeliverOptions } from "./webhook.js";

const prefix = "hookflow-test-webhook";
const secret = "whsec_webhook_test";
const fixtures = createFixtures();

const logLines: string[] = [];
const log = createLogger({
  service: "webhook-test",
  destination: { write: (line) => void logLines.push(line) },
});

const servers: Server[] = [];
async function receiver(options: Partial<ReceiverOptions> = {}) {
  const received: ReceivedWebhook[] = [];
  const server = createReceiver({
    secret,
    ...options,
    onRequest: (r) => {
      received.push(r);
      options.onRequest?.(r);
    },
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const port = (server.address() as AddressInfo).port;
  return { received, port, url: `http://hooks.test:${port}/hook` };
}

/** A processor allowed to reach `hooks.test:<port>`, which points at this machine. */
function setup(port: number, overrides: Partial<WebhookDeliverOptions> = {}) {
  const enqueue = vi.fn(async (_refs: DeliveryRef[]) => {});
  const deliver = createWebhookDeliver({
    send: {
      policy: {
        allowHttp: true,
        allowedPrivateHosts: [`hooks.test:${port}`],
        resolve: async () => ["127.0.0.1"],
      },
      timeoutMs: 2000,
      maxResponseBytes: 1000,
    },
    encryptionKey: TEST_KEY,
    enqueue,
    random: () => 0.5, // no jitter
    ...overrides,
  });
  const processor = createDeliveryProcessor(deliver, log);
  const run = (deliveryId: string) =>
    processor({ id: `${deliveryId}-1`, data: { deliveryId } } as Job<DeliveryJob>);
  return { enqueue, deliver, run };
}

const read = (id: string) =>
  prisma.delivery.findUniqueOrThrow({
    where: { id },
    include: { attempts: { orderBy: { attemptNumber: "asc" } } },
  });

/** Brings a scheduled retry forward so the test need not wait. */
const makeDue = (id: string) =>
  prisma.delivery.update({ where: { id }, data: { nextAttemptAt: new Date() } });

afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
  logLines.length = 0;
});

afterAll(async () => {
  await fixtures.cleanup();
  await prisma.$disconnect();
});

describe("webhook delivery", () => {
  it("sends a verifiable request and records success", async () => {
    const target = await receiver();
    const row = await fixtures.delivery({}, { url: target.url, secret });
    const { run, enqueue } = setup(target.port);

    await run(row.id);

    const event = await prisma.event.findUniqueOrThrow({ where: { id: row.eventId } });
    expect(target.received).toHaveLength(1);
    expect(target.received[0]).toMatchObject({ valid: true, eventId: event.id });
    expect(JSON.parse(target.received[0]!.body)).toEqual({
      id: event.id,
      type: "order.created",
      createdAt: event.createdAt.toISOString(),
      data: { note: "payload-marker" },
    });

    const saved = await read(row.id);
    expect(saved).toMatchObject({
      status: "SUCCEEDED",
      attemptCount: 1,
      lastStatusCode: 200,
      lastError: null,
      nextAttemptAt: null,
      claimedAt: null,
    });
    expect(saved.succeededAt).not.toBeNull();
    expect(saved.attempts).toEqual([
      expect.objectContaining({
        attemptNumber: 1,
        outcome: "SUCCESS",
        statusCode: 200,
        responseBody: "received",
        errorMessage: null,
      }),
    ]);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("schedules a retry after a temporary failure", async () => {
    const target = await receiver({ status: 503 });
    const row = await fixtures.delivery({}, { url: target.url, secret });
    const { run, enqueue } = setup(target.port);

    await run(row.id);

    const saved = await read(row.id);
    expect(saved).toMatchObject({ status: "RETRYING", attemptCount: 1, lastError: "HTTP 503" });
    const completedAt = saved.attempts[0]!.completedAt.getTime();
    expect(saved.nextAttemptAt!.getTime()).toBe(completedAt + 5000);
    expect(enqueue).toHaveBeenCalledWith([
      { deliveryId: row.id, attemptNumber: 2, delayMs: 5000 },
    ]);
    // Not due yet, so an early duplicate job does nothing
    expect(await run(row.id)).toBe("skipped");
    expect(target.received).toHaveLength(1);
  });

  it("gives up after five attempts, keeping each one", async () => {
    const target = await receiver({ status: 500 });
    const row = await fixtures.delivery({}, { url: target.url, secret });
    const { run, enqueue } = setup(target.port);

    for (let attempt = 1; attempt <= 5; attempt++) {
      await run(row.id);
      if (attempt < 5) await makeDue(row.id);
    }

    const saved = await read(row.id);
    expect(saved).toMatchObject({ status: "FAILED", attemptCount: 5, nextAttemptAt: null });
    expect(saved.attempts.map((a) => a.attemptNumber)).toEqual([1, 2, 3, 4, 5]);
    expect(enqueue.mock.calls.map(([refs]) => refs[0]!.delayMs)).toEqual([
      5000, 30_000, 120_000, 600_000,
    ]);
    expect(await run(row.id)).toBe("skipped");
    expect(target.received).toHaveLength(5);
  });

  it("fails at once on a permanent error", async () => {
    const target = await receiver({ status: 400 });
    const row = await fixtures.delivery({}, { url: target.url, secret });
    const { run, enqueue } = setup(target.port);

    await run(row.id);

    expect(await read(row.id)).toMatchObject({ status: "FAILED", attemptCount: 1 });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("fails a forbidden destination without connecting", async () => {
    const target = await receiver();
    // Loopback by address, which the test policy does not exempt
    const row = await fixtures.delivery({}, { url: `http://127.0.0.1:${target.port}/`, secret });
    const { run } = setup(target.port);

    await run(row.id);

    const saved = await read(row.id);
    expect(saved.status).toBe("FAILED");
    expect(saved.attempts[0]).toMatchObject({ outcome: "NETWORK_ERROR", statusCode: null });
    expect(target.received).toHaveLength(0);
  });

  it.each([
    ["deleted", { deletedAt: new Date() }, "Endpoint was deleted"],
    ["paused", { isActive: false }, "Endpoint is paused"],
  ])("sends nothing to a %s endpoint", async (_name, state, reason) => {
    const target = await receiver();
    const row = await fixtures.delivery({}, { url: target.url, secret, ...state });
    const { run } = setup(target.port);

    await run(row.id);

    expect(await read(row.id)).toMatchObject({
      status: "FAILED",
      attemptCount: 0,
      lastError: reason,
      attempts: [],
    });
    expect(target.received).toHaveLength(0);
  });

  it("saves nothing if the claim was lost while sending", async () => {
    const target = await receiver();
    const row = await fixtures.delivery({}, { url: target.url, secret });
    const { deliver, enqueue } = setup(target.port);
    const old = (await claimDelivery(row.id, new Date(Date.now() - 500)))!;
    // Another worker takes the row over
    await releaseClaim(old, 0);
    const newer = (await claimDelivery(row.id))!;

    await deliver(old, log);

    expect(await read(row.id)).toMatchObject({
      status: "PROCESSING",
      claimedAt: newer.claimedAt,
      attemptCount: 0,
      attempts: [],
    });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("uses up no attempt when our encryption key is wrong", async () => {
    const target = await receiver();
    const row = await fixtures.delivery({}, { url: target.url, secret });
    const { run } = setup(target.port, { encryptionKey: "cd".repeat(32) });

    await expect(run(row.id)).rejects.toThrow();

    expect(await read(row.id)).toMatchObject({
      status: "PENDING",
      claimedAt: null,
      attemptCount: 0,
      attempts: [],
    });
    expect(target.received).toHaveLength(0);
  });

  it("keeps RETRYING when the retry cannot be queued", async () => {
    const target = await receiver({ status: 503 });
    const row = await fixtures.delivery({}, { url: target.url, secret });
    const { run } = setup(target.port, {
      enqueue: () => Promise.reject(new Error("Redis is not connected")),
    });

    await expect(run(row.id)).resolves.toBe("processed");

    expect(await read(row.id)).toMatchObject({ status: "RETRYING", attemptCount: 1 });
    expect(logLines.join("")).toContain("could not queue the retry");
  });

  it("keeps secrets out of logs and stored responses", async () => {
    // A receiver that echoes the secret back, with a NUL byte
    const { createServer } = await import("node:http");
    const server = createServer((_req, res) => res.writeHead(500).end(`key=${secret}\u0000end`));
    servers.push(server);
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const port = (server.address() as AddressInfo).port;
    const row = await fixtures.delivery(
      {},
      { url: `http://hooks.test:${port}/?token=url-marker`, secret }
    );

    await setup(port).run(row.id);

    // "end" touches the secret once the NUL is gone, so it is masked as part of the key
    expect((await read(row.id)).attempts[0]!.responseBody).toBe("key=[redacted]");
    const logged = logLines.join("");
    expect(logged).toContain("delivery attempt finished");
    for (const hidden of [secret, "payload-marker", "url-marker"]) {
      expect(logged).not.toContain(hidden);
    }
  });

  it("masks credentials a receiver echoes, including one cut by the size limit", async () => {
    const { createServer } = await import("node:http");
    const echo = "Authorization: Bearer abc123def456ghi\nno route for url-marker-value\n";
    // The secret starts just before the 1000-byte storage limit and ends after it
    const padding = "x".repeat(990 - echo.length);
    const server = createServer((_req, res) => res.writeHead(500).end(echo + padding + secret));
    servers.push(server);
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const port = (server.address() as AddressInfo).port;
    const row = await fixtures.delivery(
      {},
      { url: `http://hooks.test:${port}/?key=url-marker-value`, secret }
    );

    await setup(port).run(row.id);

    const stored = (await read(row.id)).attempts[0]!.responseBody!;
    expect(stored).toBe(
      `Authorization: [redacted]
no route for [redacted]
${padding}[redacted]`
    );
    expect(Buffer.byteLength(stored)).toBeLessThanOrEqual(1000);
    expect(stored).not.toContain(secret.slice(0, 8));
  });

  it("retries through the real queue and then succeeds", async () => {
    let calls = 0;
    const { createServer } = await import("node:http");
    // Fails the first time only
    const server = createServer((_req, res) => res.writeHead(++calls === 1 ? 503 : 200).end());
    servers.push(server);
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const port = (server.address() as AddressInfo).port;
    const row = await fixtures.delivery({}, { url: `http://hooks.test:${port}/`, secret });

    const producer = createDeliveryProducer({ redisUrl: config.REDIS_URL, prefix });
    await producer.ready();
    await producer.queue.obliterate({ force: true });
    // random 0 gives the shortest first delay, 4 s
    const { deliver } = setup(port, { enqueue: (refs) => producer.enqueue(refs), random: () => 0 });
    const worker = createDeliveryWorker({
      redisUrl: config.REDIS_URL,
      prefix,
      concurrency: 2,
      deliver,
      log,
    });
    try {
      await producer.enqueue([{ deliveryId: row.id, attemptNumber: 1 }]);
      await expect
        .poll(async () => (await read(row.id)).status, { timeout: 20_000, interval: 250 })
        .toBe("SUCCEEDED");

      const saved = await read(row.id);
      expect(saved.attempts.map((a) => a.statusCode)).toEqual([503, 200]);
      const gap = saved.attempts[1]!.startedAt.getTime() - saved.attempts[0]!.completedAt.getTime();
      expect(gap).toBeGreaterThanOrEqual(3000);
    } finally {
      await worker.close();
      await producer.queue.obliterate({ force: true });
      await producer.close();
    }
  });
});
