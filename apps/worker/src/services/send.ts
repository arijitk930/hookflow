/**
 * Sends one webhook request to a user-supplied URL.
 *
 * Defences: the host is resolved and checked now, the connection goes only to the
 * checked addresses, redirects are not followed, and both time and response size
 * are limited.
 */
import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { assertSafeUrl, UnsafeUrlError, type SafeUrl, type UrlPolicy } from "@hookflow/security";

export interface SendRequest {
  url: string;
  /** Sent byte for byte, so it matches what was signed. */
  body: string;
  headers: Record<string, string>;
}

export interface SendOptions {
  policy: UrlPolicy;
  /** Deadline for the whole attempt, including DNS. */
  timeoutMs: number;
  maxResponseBytes: number;
}

export type SendResult = { durationMs: number } & (
  | {
      kind: "response";
      statusCode: number;
      body: string;
      truncated: boolean;
      retryAfter?: string;
    }
  /** No response status arrived before the deadline. */
  | { kind: "timeout" }
  /** DNS, connection or TLS failure. */
  | { kind: "network-error"; message: string }
  /** The destination is not allowed; nothing was sent. */
  | { kind: "blocked"; message: string }
);

type Outcome = SendResult extends infer R ? (R extends unknown ? Omit<R, "durationMs"> : never) : never;

/** Makes the connection use already-checked addresses instead of asking DNS again. */
function pinnedLookup({ addresses }: SafeUrl): LookupFunction {
  const records = addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  return (_hostname, options, callback) => {
    // Node asks for all addresses so it can try the next one if a connection fails
    if (options.all) callback(null, records);
    else callback(null, records[0]!.address, records[0]!.family);
  };
}

/** Stops waiting for `work` when the deadline passes. */
function beforeDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    signal.addEventListener("abort", abort, { once: true });
    work.then(resolve, reject);
  });
}

function post(
  target: SafeUrl,
  request: SendRequest,
  maxResponseBytes: number,
  signal: AbortSignal
): Promise<Outcome> {
  const transport = target.url.protocol === "https:" ? https : http;

  return new Promise<Outcome>((resolve) => {
    let response: IncomingMessage | undefined;
    const chunks: Buffer[] = [];
    let size = 0;

    /** The status decides the outcome; the body is only kept for debugging. */
    const finishResponse = (truncated: boolean) => {
      const retryAfter = response!.headers["retry-after"];
      resolve({
        kind: "response",
        statusCode: response!.statusCode!,
        body: Buffer.concat(chunks).toString("utf8"),
        truncated,
        ...(retryAfter ? { retryAfter } : {}),
      });
    };
    const fail = (err: Error & { code?: string }) => {
      // A receiver that answered has answered, even if the body was cut off
      if (response) return finishResponse(true);
      if (signal.aborted) return resolve({ kind: "timeout" });
      // The code only: messages can contain the resolved IP address
      resolve({ kind: "network-error", message: `Connection failed (${err.code ?? "unknown"})` });
    };

    const outgoing = transport.request(target.url, {
      method: "POST",
      headers: { ...request.headers, "Content-Length": Buffer.byteLength(request.body) },
      lookup: pinnedLookup(target),
      // A new connection every time, so none bypasses the address check
      agent: false,
      signal,
    });

    outgoing.on("error", fail);
    outgoing.on("response", (incoming) => {
      response = incoming;
      incoming.on("data", (chunk: Buffer) => {
        const room = maxResponseBytes - size;
        chunks.push(chunk.subarray(0, room));
        size += Math.min(chunk.length, room);
        if (chunk.length > room) {
          finishResponse(true);
          outgoing.destroy();
        }
      });
      incoming.on("end", () => finishResponse(!incoming.complete));
      incoming.on("error", fail);
    });

    outgoing.end(request.body);
  });
}

/** Never throws for anything the receiver or network does. */
export async function sendWebhook(request: SendRequest, options: SendOptions): Promise<SendResult> {
  const startedAt = performance.now();
  const signal = AbortSignal.timeout(options.timeoutMs);
  const done = (outcome: Outcome): SendResult => ({
    ...outcome,
    durationMs: Math.round(performance.now() - startedAt),
  });

  let target: SafeUrl;
  try {
    // Resolved and checked on every attempt: DNS may have changed since registration
    target = await beforeDeadline(assertSafeUrl(request.url, options.policy), signal);
  } catch (err) {
    if (signal.aborted) return done({ kind: "timeout" });
    if (!(err instanceof UnsafeUrlError)) throw err;
    const kind = err.reason === "unresolvable" ? "network-error" : "blocked";
    return done({ kind, message: err.message });
  }

  return done(await post(target, request, options.maxResponseBytes, signal));
}

/** Makes receiver output safe to store. */
export function cleanResponseBody(body: string, secrets: string[] = []): string {
  // PostgreSQL text columns reject NUL
  let clean = body.replaceAll("\u0000", "");
  for (const secret of secrets) {
    if (secret) clean = clean.replaceAll(secret, "[redacted]");
  }
  return clean;
}
