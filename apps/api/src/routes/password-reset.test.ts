import { randomUUID } from "node:crypto";
import { prisma } from "@hookflow/db";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { createSessionForPassword } from "../auth/session.js";
import { config } from "../config.js";
import { hashToken } from "../lib/tokens.js";
import { createTestUsers } from "../test/helpers.js";

const sendPasswordReset = vi.fn(async (_email: string, _link: URL) => undefined);
let app: ReturnType<typeof createApp>;
let users: ReturnType<typeof createTestUsers>;

const forgot = (email: string) => request(app).post("/api/v1/auth/forgot-password").send({ email });
const reset = (token: string, password: string) =>
  request(app).post("/api/v1/auth/reset-password").send({ token, password });

function emailedToken(): string {
  const link = sendPasswordReset.mock.calls.at(-1)?.[1];
  const token = link && new URLSearchParams(link.hash.slice(1)).get("token");
  if (!token) throw new Error("No password reset link was sent");
  return token;
}

describe("Password recovery", () => {
  beforeEach(() => {
    sendPasswordReset.mockClear();
    app = createApp({ sendPasswordReset });
    users = createTestUsers(app);
  });

  afterEach(async () => {
    await users.cleanup();
    await prisma.$disconnect();
  });

  it("gives an identical response for unknown accounts and throttles repeated emails", async () => {
    const { id, email } = await users.signUp();
    const known = await request(app).post("/api/v1/auth/forgot-password")
      .set("Host", "untrusted.example").send({ email: email.toUpperCase() });
    const duplicate = await forgot(email);
    const unknown = await forgot(`unknown-${randomUUID()}@hookflow.test`);

    expect([known.status, unknown.status, duplicate.status]).toEqual([202, 202, 202]);
    expect(known.body).toEqual(unknown.body);
    expect(known.body).toEqual(duplicate.body);
    expect(sendPasswordReset).toHaveBeenCalledTimes(1);
    const [recipient, link] = sendPasswordReset.mock.calls[0]!;
    expect(recipient).toBe(email);
    expect(link.origin).toBe(config.WEB_ORIGIN);
    expect(link.pathname).toBe("/reset-password");
    expect(link.search).toBe("");
    const token = emailedToken();
    expect(JSON.stringify(known.body)).not.toContain(token);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(stored.passwordResetTokenHash).toBe(hashToken(token));
    expect(stored.passwordResetExpiresAt!.getTime()).toBeGreaterThan(Date.now());
  });

  it("rejects an expired link", async () => {
    const { id, email } = await users.signUp();
    await forgot(email);
    await prisma.user.update({
      where: { id },
      data: { passwordResetExpiresAt: new Date(Date.now() - 1_000) },
    });

    const res = await reset(emailedToken(), "new-passw0rd-for-test");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_RESET_LINK");
  });

  it("uses the link once, revokes sessions, and rejects a stale verified password", async () => {
    const { id, email, cookie } = await users.signUp();
    const user = await prisma.user.findUniqueOrThrow({ where: { id } });
    await forgot(email);
    const token = emailedToken();
    const password = "new-passw0rd-for-test";
    const responses = await Promise.all([reset(token, password), reset(token, password)]);

    expect(responses.map((res) => res.status).sort()).toEqual([204, 400]);
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).status).toBe(401);
    expect(await createSessionForPassword(id, user.passwordHash)).toBeNull();
    expect((await request(app).post("/api/v1/auth/login").send({ email, password })).status).toBe(200);
  });

  it("reports unavailable mail configuration", async () => {
    const disabled = createApp({ sendPasswordReset: null });
    const res = await request(disabled).post("/api/v1/auth/forgot-password")
      .send({ email: "unknown@hookflow.test" });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("PASSWORD_RESET_UNAVAILABLE");
  });
});
