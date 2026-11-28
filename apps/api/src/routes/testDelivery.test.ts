import { describe, it, expect, afterAll, vi } from "vitest";
import request from "supertest";
import { prisma } from "@hookflow/db";
import { createApp } from "../app.js";
import { createTestUsers } from "../test/helpers.js";
import type { EnqueueDeliveries } from "../services/events.js";

const enqueue = vi.fn<EnqueueDeliveries>(async () => undefined);
const app = createApp({ authRateLimitMax: 1000, enqueueDeliveries: enqueue });
const users = createTestUsers(app);

function addEndpoint(userId: string, extra: { isActive?: boolean; deletedAt?: Date } = {}) {
  return prisma.endpoint.create({
    data: {
      userId,
      name: "receiver",
      url: "https://hooks.example.com/",
      eventTypes: ["order.created"],
      signingSecretEncrypted: "x",
      ...extra,
    },
  });
}

const sendTest = (cookie: string, endpointId: string, target = app) =>
  request(target).post(`/api/v1/endpoints/${endpointId}/test`).set("Cookie", cookie);

const attempts = (cookie: string, deliveryId: string) =>
  request(app).get(`/api/v1/deliveries/${deliveryId}/attempts`).set("Cookie", cookie);

afterAll(async () => {
  await users.cleanup();
  await prisma.$disconnect();
});

describe("POST /api/v1/endpoints/:id/test", () => {
  it("creates and queues one delivery to that endpoint only", async () => {
    const user = await users.signUp();
    const target = await addEndpoint(user.id);
    await addEndpoint(user.id);
    enqueue.mockClear();

    const res = await sendTest(user.cookie, target.id);

    expect(res.status).toBe(202);
    const event = await prisma.event.findUniqueOrThrow({
      where: { id: res.body.data.eventId },
      include: { deliveries: true },
    });
    expect(event).toMatchObject({ userId: user.id, type: "hookflow.test" });
    expect(event.deliveries).toHaveLength(1);
    expect(event.deliveries[0]).toMatchObject({
      id: res.body.data.deliveryId,
      endpointId: target.id,
      status: "PENDING",
    });
    expect(enqueue).toHaveBeenCalledWith([
      { deliveryId: res.body.data.deliveryId, attemptNumber: 1 },
    ]);
  });

  it("requires a session", async () => {
    const res = await request(app).post("/api/v1/endpoints/anything/test");
    expect(res.status).toBe(401);
  });

  it("hides other users' and deleted endpoints, and refuses paused ones", async () => {
    const user = await users.signUp();
    const other = await users.signUp();
    const theirs = await addEndpoint(other.id);
    const deleted = await addEndpoint(user.id, { deletedAt: new Date() });
    const paused = await addEndpoint(user.id, { isActive: false });
    enqueue.mockClear();

    expect((await sendTest(user.cookie, theirs.id)).status).toBe(404);
    expect((await sendTest(user.cookie, deleted.id)).status).toBe(404);
    const res = await sendTest(user.cookie, paused.id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("ENDPOINT_PAUSED");

    expect(enqueue).not.toHaveBeenCalled();
    expect(await prisma.event.count({ where: { userId: { in: [user.id, other.id] } } })).toBe(0);
  });

  it("limits how often one account can send tests", async () => {
    const limited = createApp({ testDeliveryLimit: 1, enqueueDeliveries: enqueue });
    const user = await users.signUp();
    const other = await users.signUp();
    const mine = await addEndpoint(user.id);
    const theirs = await addEndpoint(other.id);

    expect((await sendTest(user.cookie, mine.id, limited)).status).toBe(202);
    expect((await sendTest(user.cookie, mine.id, limited)).status).toBe(429);
    expect((await sendTest(other.cookie, theirs.id, limited)).status).toBe(202);
  });
});

describe("GET /api/v1/deliveries/:id/attempts", () => {
  it("returns attempts in order, to their owner only", async () => {
    const user = await users.signUp();
    const other = await users.signUp();
    const endpoint = await addEndpoint(user.id);
    const { deliveryId, eventId } = (await sendTest(user.cookie, endpoint.id)).body.data;
    const at = new Date();
    for (const attemptNumber of [2, 1]) {
      await prisma.deliveryAttempt.create({
        data: {
          deliveryId,
          attemptNumber,
          outcome: "HTTP_ERROR",
          statusCode: 503,
          durationMs: 12,
          responseBody: "busy",
          errorMessage: "HTTP 503",
          startedAt: at,
          completedAt: at,
        },
      });
    }

    const res = await attempts(user.cookie, deliveryId);
    expect(res.status).toBe(200);
    expect(res.body.data.map((a: { attemptNumber: number }) => a.attemptNumber)).toEqual([1, 2]);
    expect(res.body.data[0]).toMatchObject({ statusCode: 503, responseBody: "busy" });

    expect((await attempts(other.cookie, deliveryId)).status).toBe(404);
    expect((await attempts(user.cookie, "missing")).status).toBe(404);
    expect((await request(app).get(`/api/v1/deliveries/${deliveryId}/attempts`)).status).toBe(401);

    const event = await request(app).get(`/api/v1/events/${eventId}`).set("Cookie", user.cookie);
    expect(event.body.data.deliveries[0]).toMatchObject({
      maxAttempts: 5,
      nextAttemptAt: expect.any(String),
      lastError: null,
    });
  });
});
