/** Delivers one claimed webhook: load, sign, send, record, schedule a retry. */
import { prisma } from "@hookflow/db";
import type { DeliveryRef } from "@hookflow/queue";
import {
  decryptSecret,
  redactResponseBody,
  signPayload,
  urlSecrets,
  WEBHOOK_HEADERS,
} from "@hookflow/security";
import { classify } from "../services/classify.js";
import { failWithoutAttempt, recordAttempt } from "../services/record.js";
import { sendWebhook, type SendOptions } from "../services/send.js";
import type { Deliver } from "./delivery.js";

export interface WebhookDeliverOptions {
  send: SendOptions;
  /** ENCRYPTION_KEY, for reading endpoint signing secrets. */
  encryptionKey: string;
  enqueue: (deliveries: DeliveryRef[]) => Promise<void>;
  /** Source of retry jitter; overridable for tests. */
  random?: () => number;
}

export function createWebhookDeliver(options: WebhookDeliverOptions): Deliver {
  const { send, encryptionKey, enqueue, random = Math.random } = options;

  return async (claim, log) => {
    const delivery = await prisma.delivery.findUnique({
      where: { id: claim.deliveryId },
      include: { event: true, endpoint: true },
    });
    // The account was deleted after the claim: nothing left to do
    if (!delivery) return;
    const { event, endpoint } = delivery;

    // Checked now, not at ingestion: the endpoint may have changed since
    if (endpoint.deletedAt || !endpoint.isActive) {
      const reason = endpoint.deletedAt ? "Endpoint was deleted" : "Endpoint is paused";
      await failWithoutAttempt(claim, reason);
      log.info({ reason }, "delivery failed without sending");
      return;
    }

    // Throws if the key is wrong; the processor then releases the claim
    const secret = decryptSecret(endpoint.signingSecretEncrypted, endpoint.id, encryptionKey);

    // Built once, so the signed bytes and the sent bytes are the same
    const body = JSON.stringify({
      id: event.id,
      type: event.type,
      createdAt: event.createdAt.toISOString(),
      data: event.payload,
    });
    const startedAt = new Date();
    const timestamp = Math.floor(startedAt.getTime() / 1000);

    const result = await sendWebhook(
      {
        url: endpoint.url,
        body,
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "HookFlow-Webhooks/0.1",
          [WEBHOOK_HEADERS.eventId]: event.id,
          [WEBHOOK_HEADERS.timestamp]: String(timestamp),
          [WEBHOOK_HEADERS.signature]: signPayload(secret, timestamp, body),
        },
      },
      send
    );

    const completedAt = new Date();
    const attemptNumber = claim.attemptCount + 1;
    const decision = classify(result, {
      attemptNumber,
      maxAttempts: delivery.maxAttempts,
      timeoutMs: send.timeoutMs,
      random: random(),
      now: completedAt.getTime(),
    });

    const saved = await recordAttempt(claim, {
      decision,
      startedAt,
      completedAt,
      durationMs: result.durationMs,
      // Cleaned before it is saved, so a leaked credential never reaches the database
      responseBody:
        result.kind === "response"
          ? redactResponseBody(result.body, {
              maxBytes: send.maxResponseBytes,
              secrets: [secret, ...urlSecrets(endpoint.url)],
            })
          : null,
    });
    if (!saved) {
      log.warn({ attemptNumber }, "claim lost, attempt result discarded");
      return;
    }

    // Never the URL: it may carry a token in its query string
    log.info(
      {
        attemptNumber,
        outcome: decision.outcome,
        status: decision.status,
        statusCode: decision.statusCode,
        durationMs: result.durationMs,
        ...(decision.status === "RETRYING" ? { retryInMs: decision.delayMs } : {}),
      },
      "delivery attempt finished"
    );

    // After the commit: if this fails the row still says RETRYING, for recovery
    if (decision.status === "RETRYING") {
      await enqueue([
        {
          deliveryId: claim.deliveryId,
          attemptNumber: attemptNumber + 1,
          delayMs: decision.delayMs,
        },
      ]).catch((err: unknown) => log.warn({ err }, "could not queue the retry"));
    }
  };
}
