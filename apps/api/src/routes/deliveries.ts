import { Router, type RequestHandler, type Router as ExpressRouter } from "express";
import { z } from "zod";
import type {
  ApiSuccess,
  DeliveryAttemptDto,
  DeliveryDetailDto,
  DeliverySummaryDto,
  Page,
  RetryDeliveryResponse,
} from "@hookflow/shared";
import { asyncHandler } from "../lib/asyncHandler.js";
import { eventTypeSchema } from "../lib/eventType.js";
import { listQueryShape, orderedRange } from "../lib/listQuery.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { getDelivery, listAttempts, listDeliveries, retryDelivery } from "../services/deliveries.js";
import type { EnqueueDeliveries } from "../services/events.js";

const idParamSchema = z.object({ id: z.string().min(1).max(64) });

const listSchema = z
  .object({
    status: z.enum(["PENDING", "PROCESSING", "RETRYING", "SUCCEEDED", "FAILED"]).optional(),
    endpointId: z.string().min(1).max(64).optional(),
    type: eventTypeSchema.optional(),
    ...listQueryShape,
  })
  .strict()
  .refine(...orderedRange);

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
    "/",
    asyncHandler(async (req, res) => {
      const data = await listDeliveries(req.user!.id, listSchema.parse(req.query));
      const body: ApiSuccess<Page<DeliverySummaryDto>> = { ok: true, data };
      res.json(body);
    })
  );

  router.get(
    "/:id",
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      const data = await getDelivery(req.user!.id, id);
      const body: ApiSuccess<DeliveryDetailDto> = { ok: true, data };
      res.json(body);
    })
  );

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
