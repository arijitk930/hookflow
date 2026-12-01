import { Router, type RequestHandler, type Router as ExpressRouter } from "express";
import { z } from "zod";
import type { ApiSuccess, DeliveryAttemptDto, RetryDeliveryResponse } from "@hookflow/shared";
import { asyncHandler } from "../lib/asyncHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { listAttempts, retryDelivery } from "../services/deliveries.js";
import type { EnqueueDeliveries } from "../services/events.js";

const idParamSchema = z.object({ id: z.string().min(1).max(64) });

export interface DeliveriesRouterOptions {
  /** Limits manual retries, which make HookFlow send requests on demand. */
  retryLimiter: RequestHandler;
  enqueueDeliveries: EnqueueDeliveries;
}

export function createDeliveriesRouter(options: DeliveriesRouterOptions): ExpressRouter {
  const router = Router();

  // Every route is dashboard-only and scoped to the signed-in user
  router.use(requireAuth);

  router.get(
    "/:id/attempts",
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      const data = await listAttempts(req.user!.id, id);
      const body: ApiSuccess<DeliveryAttemptDto[]> = { ok: true, data };
      res.json(body);
    })
  );

  router.post(
    "/:id/retry",
    options.retryLimiter,
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      const data = await retryDelivery(req.user!.id, id, options.enqueueDeliveries, req.log);
      const body: ApiSuccess<RetryDeliveryResponse> = { ok: true, data };
      res.status(202).json(body);
    })
  );

  return router;
}
