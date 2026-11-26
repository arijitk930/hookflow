import type { Job } from "bullmq";
import type { Logger } from "@hookflow/logger";
import type { DeliveryJob } from "@hookflow/queue";
import { claimDelivery, releaseClaim, type Claim } from "../services/claim.js";

/** Handles one claimed delivery and records its outcome. */
export type Deliver = (claim: Claim, log: Logger) => Promise<void>;

export type ProcessResult = "processed" | "skipped";

/**
 * Temporary until signed HTTP delivery is built. It sends nothing and returns the
 * delivery to its earlier status, so no row looks delivered or stays stuck.
 */
export const placeholderDeliver: Deliver = async (claim, log) => {
  log.info("placeholder: no request sent");
  await releaseClaim(claim);
};

export function createDeliveryProcessor(deliver: Deliver, log: Logger) {
  return async function processDelivery(job: Job<DeliveryJob>): Promise<ProcessResult> {
    const { deliveryId } = job.data;
    const jobLog = log.child({ jobId: job.id, deliveryId });

    const claim = await claimDelivery(deliveryId);
    if (!claim) {
      // Normal for duplicates: finished, already claimed, not due yet, or deleted
      jobLog.info("delivery not claimed, nothing to do");
      return "skipped";
    }
    jobLog.info({ attemptNumber: claim.attemptCount + 1 }, "delivery claimed");

    try {
      await deliver(claim, jobLog);
    } catch (err) {
      // Our own failure. Give the row back; if that fails too (database down),
      // stale-claim recovery has to pick it up.
      await releaseClaim(claim).catch((releaseError: unknown) =>
        jobLog.error({ err: releaseError }, "could not release claim")
      );
      throw err;
    }
    return "processed";
  };
}
