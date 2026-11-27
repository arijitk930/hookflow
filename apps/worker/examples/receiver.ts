/**
 * An example webhook receiver, showing what a HookFlow user's server should do:
 *   1. read the raw body (verify before parsing),
 *   2. check the signature and the timestamp,
 *   3. ignore events it has already processed (delivery is at-least-once).
 */
import http from "node:http";
import { verifySignature, WEBHOOK_HEADERS } from "@hookflow/security";

const MAX_BODY_BYTES = 1_048_576;

export interface ReceivedWebhook {
  valid: boolean;
  duplicate: boolean;
  eventId: string | undefined;
  status: number;
  body: string;
}

export interface ReceiverOptions {
  secret: string;
  /** Status to answer genuine requests with; use 503 or 400 to try failures. */
  status?: number;
  onRequest?: (received: ReceivedWebhook) => void;
}

export function createReceiver({ secret, status = 200, onRequest }: ReceiverOptions): http.Server {
  // A real service would keep this in its database
  const processed = new Set<string>();
  // Node lower-cases incoming header names
  const header = (req: http.IncomingMessage, name: string) =>
    req.headers[name.toLowerCase()] as string | undefined;

  return http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) return void req.destroy();
      chunks.push(chunk);
    });
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const valid = verifySignature({
        secret,
        body,
        timestamp: header(req, WEBHOOK_HEADERS.timestamp),
        signature: header(req, WEBHOOK_HEADERS.signature),
      });
      const eventId = header(req, WEBHOOK_HEADERS.eventId);
      const duplicate = valid && eventId !== undefined && processed.has(eventId);
      const answer = !valid ? 401 : duplicate ? 200 : status;

      if (valid && eventId && answer >= 200 && answer < 300) processed.add(eventId);
      onRequest?.({ valid, duplicate, eventId, status: answer, body: body.toString("utf8") });
      res.writeHead(answer).end(valid ? "received" : "invalid signature");
    });
  });
}
