import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { logger } from "../logger.js";

/**
 * Gives each request an ID (returned as X-Request-Id), a logger carrying it,
 * and one summary line. Headers, bodies and query strings are never logged.
 */
export const requestLogger: RequestHandler = (req, res, next) => {
  const requestId = randomUUID();
  const startedAt = Date.now();
  // Captured now: routers rewrite req.path while handling the request
  const path = req.path;

  req.log = logger.child({ requestId });
  res.set("X-Request-Id", requestId);
  res.on("finish", () => {
    req.log.info(
      { method: req.method, path, status: res.statusCode, durationMs: Date.now() - startedAt },
      "request completed"
    );
  });
  next();
};
