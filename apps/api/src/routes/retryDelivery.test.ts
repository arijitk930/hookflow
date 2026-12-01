import { describe, it, expect, afterAll, beforeEach, vi } from "vitest";
import request from "supertest";
import { prisma, type DeliveryStatus } from "@hookflow/db";
import { createApp } from "../app.js";
import { createTestUsers } from "../test/helpers.js";
import type { EnqueueDeliveries } from "../services/events.js";

const enqueue = vi.fn<EnqueueDeliveries>(async () => undefined);
const app = createApp({
  authRateLimitMax: 1000,
  manualRetryLimit: 1000,
  enqueueDeliveries: enqueue,
});
const users = createTestUsers(app);

interface State {
  status?: DeliveryStatus;
  attemptCount?: number;
  endpoint?: { isActive?: boolean; deletedAt?: Date };
}

/** A signed-in user with one delivery in the given state. */
async function setup({ status = "FAILED", attemptCount = 5, endpoint = {} }: State = {}) {
  const user = await users.signUp();
  const { id: endpointId } = await prisma.endpoint.create({
    data: {
      userId: user.id,
      name: "receiver",
      url: "https://hooks.example.com/",
      eventTypes: ["order.created"],
      signingSecretEncrypted: "x",
      ...endpoint,
    },
  });
  const event = await prisma.event.create({
    data: {
      userId: user.id,
      type: "order.created",
      payload: {},
      deliveries: {
        create: [{ endpointId, status, attemptCount, lastError: "HTTP 503", lastStatusCode: 503 }],
      },
    },
    include: { deliveries: true },
  });
  return { ...user, eventId: event.id, deliveryId: event.deliveries[0]!.id };
}

const retry = (cookie: string, id: string, target = app) =>
  request(target).post(`/api/v1/deliveries/${id}/retry`).set("Cookie", cookie);
const read = (id: string) => prisma.delivery.findUniqueOrThrow({ where: { id } });
const shown = async (cookie: string, eventId: string) =>
  (await request(app).get(`/api/v1/events/${eventId}`).set("Cookie", cookie)).body.data
    .deliveries[0];

beforeEach(() => enqueue.mockClear());

afterAll(async () => {
  await users.cleanup();
  await prisma.$disconnect();
});

describe("POST /api/v1/deliveries/:id/retry", () => {
  it("starts a new round, keeping the attempt count, and queues the next attempt", async () => {
    const d = await setup();

    const res = await retry(d.cookie, d.deliveryId);

    expect(res.status).toBe(202);
    expect(res.body.data).toEqual({ deliveryId: d.deliveryId, attemptNumber: 6 });
    const after = await read(d.deliveryId);
    expect(after).toMatchObject({
      status: "RETRYING",
      attemptCount: 5,
      maxAttempts: 10,
      lastError: null,
    });
    expect(after.nextAttemptAt!.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
    expect(enqueue).toHaveBeenCalledWith([{ deliveryId: d.deliveryId, attemptNumber: 6 }]);
  });

  it("returns a delivery that was never sent to PENDING", async () => {
    const d = await setup({ attemptCount: 0 });
    await retry(d.cookie, d.deliveryId).expect(202);
    expect(await read(d.deliveryId)).toMatchObject({ status: "PENDING", maxAttempts: 5 });
  });

  it("lets only one of several simultaneous requests win", async () => {
    const d = await setup();

    const results = await Promise.all(Array.from({ length: 5 }, () => retry(d.cookie, d.deliveryId)));

    expect(results.map((r) => r.status).sort()).toEqual([202, 409, 409, 409, 409]);
    expect(enqueue).toHaveBeenCalledOnce();
    expect(await read(d.deliveryId)).toMatchObject({ maxAttempts: 10 });
  });

  it.each<DeliveryStatus>(["PENDING", "PROCESSING", "RETRYING", "SUCCEEDED"])(
    "refuses a %s delivery",
    async (status) => {
      const d = await setup({ status });

      const res = await retry(d.cookie, d.deliveryId);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("DELIVERY_NOT_FAILED");
      expect(await read(d.deliveryId)).toMatchObject({ status, maxAttempts: 5 });
      expect((await shown(d.cookie, d.eventId)).retryBlockedReason).toBeNull();
    }
  );

  it.each<[string, State, string]>([
    ["paused", { endpoint: { isActive: false } }, "Resume the endpoint to retry"],
    ["deleted", { endpoint: { deletedAt: new Date() } }, "The endpoint was deleted"],
    ["out of attempts", { attemptCount: 26 }, "Retry limit reached (30 attempts at most)"],
  ])("refuses when %s, and says why in the event detail", async (_name, state, reason) => {
    const d = await setup(state);

    const res = await retry(d.cookie, d.deliveryId);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "RETRY_NOT_ALLOWED", message: reason });
    expect((await shown(d.cookie, d.eventId)).retryBlockedReason).toBe(reason);
    expect((await read(d.deliveryId)).status).toBe("FAILED");
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("allows the last full round", async () => {
    const d = await setup({ attemptCount: 25 });
    await retry(d.cookie, d.deliveryId).expect(202);
    expect(await read(d.deliveryId)).toMatchObject({ maxAttempts: 30 });
  });

  it("is limited to the owner's session and a trusted origin", async () => {
    const d = await setup();
    const other = await users.signUp();

    expect((await retry(other.cookie, d.deliveryId)).status).toBe(404);
    expect((await retry(d.cookie, "missing")).status).toBe(404);
    expect((await request(app).post(`/api/v1/deliveries/${d.deliveryId}/retry`)).status).toBe(401);
    const forged = await retry(d.cookie, d.deliveryId).set("Origin", "https://evil.example");
    expect(forged.status).toBe(403);
    expect((await read(d.deliveryId)).status).toBe("FAILED");
  });

  it("succeeds even when the job cannot be queued", async () => {
    const d = await setup();
    enqueue.mockRejectedValueOnce(new Error("Redis is not connected"));

    await retry(d.cookie, d.deliveryId).expect(202);

    expect((await read(d.deliveryId)).status).toBe("RETRYING");
  });

  it("limits how often one account can retry", async () => {
    const limited = createApp({ manualRetryLimit: 1, enqueueDeliveries: enqueue });
    const d = await setup();

    expect((await retry(d.cookie, d.deliveryId, limited)).status).toBe(202);
    expect((await retry(d.cookie, d.deliveryId, limited)).status).toBe(429);
  });
});
