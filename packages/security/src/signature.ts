/**
 * Webhook signatures.
 *
 *   signed content  = <timestamp> + "." + <exact request body>
 *   signature       = "v1=" + hex(HMAC-SHA256(endpoint secret, signed content))
 *
 * The secret is the whole `whsec_...` string, used as UTF-8 bytes. The timestamp
 * is in whole seconds since 1970 and is part of what is signed, so it cannot be
 * changed to make an old request look fresh.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const WEBHOOK_HEADERS = {
  eventId: "X-HookFlow-Event-Id",
  timestamp: "X-HookFlow-Timestamp",
  signature: "X-HookFlow-Signature",
} as const;

/** How old or far in the future a receiver should accept a timestamp. */
export const DEFAULT_TOLERANCE_SECONDS = 300;

/** Pass the body exactly as it will be sent: re-serialising JSON can change it. */
export function signPayload(secret: string, timestamp: number, body: string | Buffer): string {
  const hmac = createHmac("sha256", secret);
  hmac.update(`${timestamp}.`);
  hmac.update(body);
  return `v1=${hmac.digest("hex")}`;
}

export interface VerifyInput {
  secret: string;
  /** Value of the timestamp header. */
  timestamp: string | undefined;
  /** Value of the signature header. */
  signature: string | undefined;
  /** The raw request body, before any JSON parsing. */
  body: string | Buffer;
  toleranceSeconds?: number;
  /** Current time in milliseconds; overridable for tests. */
  now?: number;
}

/** What a receiver does: check the age, then compare in constant time. */
export function verifySignature({
  secret,
  timestamp,
  signature,
  body,
  toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
  now = Date.now(),
}: VerifyInput): boolean {
  if (!timestamp || !signature || !/^\d{1,12}$/.test(timestamp)) return false;

  const seconds = Number(timestamp);
  if (Math.abs(now / 1000 - seconds) > toleranceSeconds) return false;

  const expected = Buffer.from(signPayload(secret, seconds, body));
  const received = Buffer.from(signature);
  // timingSafeEqual throws on unequal lengths; the length itself is not secret
  return expected.length === received.length && timingSafeEqual(expected, received);
}
