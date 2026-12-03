import { prisma } from "@hookflow/db";
import nodemailer from "nodemailer";
import { config } from "../config.js";
import { hashPassword } from "../lib/password.js";
import { generateToken, hashToken } from "../lib/tokens.js";
import { AppError } from "../middleware/errorHandler.js";

const RESET_TTL_MINUTES = 30;
const RESET_TTL_MS = RESET_TTL_MINUTES * 60_000;
const RESEND_AFTER_MS = 60_000;

export type SendPasswordReset = (email: string, link: URL) => Promise<void>;

export function createPasswordResetSender(): SendPasswordReset | undefined {
  const { SMTP_URL: url, PASSWORD_RESET_FROM: from } = config;
  if (!url || !from) return;

  const transport = nodemailer.createTransport({
    url,
    requireTLS: config.NODE_ENV === "production" && new URL(url).protocol === "smtp:",
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 10_000,
  });

  return async (email, link) => {
    await transport.sendMail({
      from,
      to: email,
      subject: "Reset your HookFlow password",
      text: `Set a new HookFlow password using the link below. It expires in ${RESET_TTL_MINUTES} minutes and works once.\n\n${link}\n\nIf you didn't request this, you can ignore this email.`,
    });
  };
}

/** Issues a new token at most once a minute, without looking an account up separately. */
export async function issuePasswordReset(email: string): Promise<URL | undefined> {
  const token = generateToken();
  const expiresAt = Date.now() + RESET_TTL_MS;
  const updated = await prisma.user.updateMany({
    where: {
      email,
      OR: [
        { passwordResetExpiresAt: null },
        { passwordResetExpiresAt: { lte: new Date(expiresAt - RESEND_AFTER_MS) } },
      ],
    },
    data: {
      passwordResetTokenHash: hashToken(token),
      passwordResetExpiresAt: new Date(expiresAt),
    },
  });

  if (!updated.count) return;
  const link = new URL("/reset-password", config.WEB_ORIGIN);
  // A fragment keeps the credential out of web-server request URLs.
  link.hash = new URLSearchParams({ token }).toString();
  return link;
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const tokenHash = hashToken(token);
  const invalid = () => new AppError(400, "INVALID_RESET_LINK", "This password reset link is invalid or expired.");
  const user = await prisma.user.findUnique({
    where: { passwordResetTokenHash: tokenHash },
    select: { id: true, passwordResetExpiresAt: true },
  });
  if (!user?.passwordResetExpiresAt || user.passwordResetExpiresAt <= new Date()) throw invalid();

  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    // The conditional update consumes the token once, even with simultaneous requests.
    const updated = await tx.user.updateMany({
      where: { id: user.id, passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { gt: new Date() } },
      data: { passwordHash, passwordResetTokenHash: null, passwordResetExpiresAt: null },
    });
    if (!updated.count) throw invalid();
    await tx.session.deleteMany({ where: { userId: user.id } });
  });
}
