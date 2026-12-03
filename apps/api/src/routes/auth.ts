import { Router, type RequestHandler, type Router as ExpressRouter } from "express";
import { z } from "zod";
import { Prisma, prisma } from "@hookflow/db";
import type { ApiSuccess, UserDto } from "@hookflow/shared";
import {
  SESSION_COOKIE,
  createSession,
  createSessionForPassword,
  deleteSession,
  sessionCookieOptions,
  type SessionUser,
} from "../auth/session.js";
import { createPasswordResetSender, issuePasswordReset, resetPassword, type SendPasswordReset } from "../auth/password-reset.js";
import { asyncHandler } from "../lib/asyncHandler.js";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "../lib/password.js";
import { AppError } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";

const emailSchema = z.string().trim().toLowerCase().email("Must be a valid email").max(254);
// Upper bound keeps hashing cost bounded for oversized inputs
const passwordSchema = z.string().min(8, "Must be at least 8 characters").max(128);
const credentialsSchema = z.object({ email: emailSchema, password: passwordSchema });

const loginSchema = credentialsSchema.extend({
  // Don't leak the password policy on login; any non-empty password is checked
  password: z.string().min(1, "Password is required").max(128),
});
const resetRequestSchema = z.object({ email: emailSchema });
const resetSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "Invalid password reset token"),
  password: passwordSchema,
});

function toUserDto(user: SessionUser): UserDto {
  return { id: user.id, email: user.email, createdAt: user.createdAt.toISOString() };
}

const userSelect = { id: true, email: true, createdAt: true } as const;

/** `rateLimiter` guards the credential endpoints (register/login) against brute force. */
export function createAuthRouter(
  rateLimiter: RequestHandler,
  resetLimiter: RequestHandler,
  sendPasswordReset: SendPasswordReset | null | undefined = createPasswordResetSender()
): ExpressRouter {
  const router = Router();

  router.post(
    "/register",
    rateLimiter,
    asyncHandler(async (req, res) => {
      const { email, password } = credentialsSchema.parse(req.body);

      let user: SessionUser;
      try {
        user = await prisma.user.create({
          data: { email, passwordHash: await hashPassword(password) },
          select: userSelect,
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
          throw new AppError(409, "EMAIL_TAKEN", "An account with this email already exists");
        }
        throw err;
      }

      res.cookie(SESSION_COOKIE, await createSession(user.id), sessionCookieOptions);
      const body: ApiSuccess<UserDto> = { ok: true, data: toUserDto(user) };
      res.status(201).json(body);
    })
  );

  router.post(
    "/login",
    rateLimiter,
    asyncHandler(async (req, res) => {
      const { email, password } = loginSchema.parse(req.body);

      const user = await prisma.user.findUnique({
        where: { email },
        select: { ...userSelect, passwordHash: true },
      });

      // Always run a verification so unknown emails and wrong passwords take equal time
      const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
      if (!user || !valid) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
      }

      const session = await createSessionForPassword(user.id, user.passwordHash);
      if (!session) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
      }
      res.cookie(SESSION_COOKIE, session, sessionCookieOptions);
      const body: ApiSuccess<UserDto> = { ok: true, data: toUserDto(user) };
      res.status(200).json(body);
    })
  );

  router.post(
    "/forgot-password",
    resetLimiter,
    asyncHandler(async (req, res) => {
      const { email } = resetRequestSchema.parse(req.body);
      if (!sendPasswordReset) {
        throw new AppError(503, "PASSWORD_RESET_UNAVAILABLE", "Password recovery email is not configured for this HookFlow instance.");
      }
      const link = await issuePasswordReset(email);
      // Mail delivery happens outside the response so SMTP latency does not disclose account existence.
      if (link) void sendPasswordReset(email, link).catch(() => req.log.warn("Password recovery email could not be sent"));
      const body: ApiSuccess<null> = { ok: true, data: null };
      res.set("Cache-Control", "no-store").status(202).json(body);
    })
  );

  router.post(
    "/reset-password",
    resetLimiter,
    asyncHandler(async (req, res) => {
      const { token, password } = resetSchema.parse(req.body);
      await resetPassword(token, password);
      res.set("Cache-Control", "no-store").status(204).end();
    })
  );

  router.post(
    "/logout",
    requireAuth,
    asyncHandler(async (req, res) => {
      await deleteSession(req.sessionId!);
      const { maxAge: _maxAge, ...clearOptions } = sessionCookieOptions;
      res.clearCookie(SESSION_COOKIE, clearOptions);
      res.status(204).end();
    })
  );

  router.get("/me", requireAuth, (req, res) => {
    const body: ApiSuccess<UserDto> = { ok: true, data: toUserDto(req.user!) };
    res.json(body);
  });

  return router;
}
