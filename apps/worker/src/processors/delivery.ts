import type { Job } from "bullmq";
import type { Logger } from "@hookflow/logger";
import type { DeliveryJob } from "@hookflow/queue";
import { claimDelivery, releaseClaim, type Claim } from "../services/claim.js";

/** Handles one claimed delivery and records its outcome. */
export type Deliver = (claim: Claim, log: Logger) => Promise<void>;

export type ProcessResult = "processed" | "skipped";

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
      // Our own failure. Give the row back for the recovery sweep to queue later;
      // if that fails too (database down), the sweep ends the stale claim.
      await releaseClaim(claim).catch((releaseError: unknown) =>
        jobLog.error({ err: releaseError }, "could not release claim")
      );
      throw err;
    }
    return "processed";
  };
}
