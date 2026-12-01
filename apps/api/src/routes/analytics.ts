import { Router, type Router as ExpressRouter } from "express";
import { z } from "zod";
import type { ApiSuccess, OverviewDto } from "@hookflow/shared";
import { asyncHandler } from "../lib/asyncHandler.js";
import { isTimeZone } from "../lib/calendar.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { getOverview } from "../services/analytics.js";

const overviewSchema = z
  .object({
    days: z.enum(["7", "30"]).default("7").transform(Number),
    timeZone: z
      .string()
      .max(64)
      .refine(isTimeZone, "Expected a time zone name such as Asia/Kolkata")
      .default("UTC"),
  })
  .strict();

export const analyticsRouter: ExpressRouter = Router();

// Dashboard-only and scoped to the signed-in user
analyticsRouter.use(requireAuth);

analyticsRouter.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const query = overviewSchema.parse(req.query);
    const data = await getOverview(req.user!.id, { ...query, now: new Date() });
    const body: ApiSuccess<OverviewDto> = { ok: true, data };
    res.json(body);
  })
);
