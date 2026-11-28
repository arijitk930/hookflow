import { Router, type Router as ExpressRouter } from "express";
import { z } from "zod";
import type { ApiSuccess, DeliveryAttemptDto } from "@hookflow/shared";
import { asyncHandler } from "../lib/asyncHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { listAttempts } from "../services/deliveries.js";

const idParamSchema = z.object({ id: z.string().min(1).max(64) });

export const deliveriesRouter: ExpressRouter = Router();

// Every route is dashboard-only and scoped to the signed-in user
deliveriesRouter.use(requireAuth);

deliveriesRouter.get(
  "/:id/attempts",
  asyncHandler(async (req, res) => {
    const { id } = idParamSchema.parse(req.params);
    const data = await listAttempts(req.user!.id, id);
    const body: ApiSuccess<DeliveryAttemptDto[]> = { ok: true, data };
    res.json(body);
  })
);
