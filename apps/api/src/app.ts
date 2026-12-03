import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { config } from "./config.js";
import { healthRouter } from "./routes/health.js";
import { createAuthRouter } from "./routes/auth.js";
import type { SendPasswordReset } from "./auth/password-reset.js";
import { analyticsRouter } from "./routes/analytics.js";
import { apiKeysRouter } from "./routes/apiKeys.js";
import { createEndpointsRouter } from "./routes/endpoints.js";
import { createEventsRouter } from "./routes/events.js";
import { createDeliveriesRouter } from "./routes/deliveries.js";
import { createRateLimiter } from "./middleware/rateLimiter.js";
import type { Resolver } from "@hookflow/security";
import { enqueueDeliveries } from "./queue.js";
import type { EnqueueDeliveries } from "./services/events.js";
import { requireTrustedOrigin } from "./middleware/requireTrustedOrigin.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { notFoundHandler } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";

const TEST_DELIVERIES_PER_MINUTE = 20;
const MANUAL_RETRIES_PER_MINUTE = 20;

export interface AppOptions {
  /** Override AUTH_RATE_LIMIT_MAX (used by tests). */
  authRateLimitMax?: number;
  /** Override recovery email delivery (used by tests). */
  sendPasswordReset?: SendPasswordReset | null;
  /** Override EVENT_RATE_LIMIT_PER_MINUTE (used by tests). */
  eventRateLimit?: number;
  /** Override INGEST_AUTH_FAILURE_LIMIT (used by tests). */
  ingestAuthFailureLimit?: number;
  /** Override the test-delivery limit (used by tests). */
  testDeliveryLimit?: number;
  /** Override the manual-retry limit (used by tests). */
  manualRetryLimit?: number;
  /** Override DNS resolution for endpoint URL checks (used by tests). */
  resolveHost?: Resolver;
  /** Override how deliveries are queued (used by tests). */
  enqueueDeliveries?: EnqueueDeliveries;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();

  app.use(requestLogger);
  app.use(helmet());
  // Only the dashboard may call the API with cookies
  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
  // CSRF: reject state-changing browser requests from other origins
  app.use(requireTrustedOrigin(config.WEB_ORIGIN));
  app.use(cookieParser());

  const enqueue = options.enqueueDeliveries ?? enqueueDeliveries;

  // Mounted before the global body parser: ingestion authenticates first and
  // applies its own, smaller size limit
  app.use(
    "/api/v1/events",
    createEventsRouter({
      maxBytes: config.EVENT_MAX_BYTES,
      enqueueDeliveries: enqueue,
      authFailureLimiter: createRateLimiter({
        windowMs: 15 * 60 * 1000,
        limit: options.ingestAuthFailureLimit ?? config.INGEST_AUTH_FAILURE_LIMIT,
        // Only rejected keys count against the caller's IP
        skipSuccessfulRequests: true,
        requestWasSuccessful: (_req, res) => res.statusCode !== 401,
      }),
      // Per account, so creating more API keys doesn't raise the limit
      ingestLimiter: createRateLimiter({
        windowMs: 60 * 1000,
        limit: options.eventRateLimit ?? config.EVENT_RATE_LIMIT_PER_MINUTE,
        keyGenerator: (req) => req.apiKey!.userId,
      }),
    })
  );

  app.use(express.json({ limit: "1mb" }));

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: options.authRateLimitMax ?? config.AUTH_RATE_LIMIT_MAX,
  });

  // API v1 routes
  app.use("/api/v1/health", healthRouter);
  const passwordResetLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 10 });
  app.use("/api/v1/auth", createAuthRouter(authRateLimiter, passwordResetLimiter, options.sendPasswordReset));
  app.use("/api/v1/api-keys", apiKeysRouter);
  app.use(
    "/api/v1/endpoints",
    createEndpointsRouter({
      urlPolicy: {
        allowHttp: config.NODE_ENV !== "production",
        allowedPrivateHosts: config.SSRF_ALLOWED_PRIVATE_HOSTS,
        resolve: options.resolveHost,
      },
      enqueueDeliveries: enqueue,
      testLimiter: createRateLimiter({
        windowMs: 60 * 1000,
        limit: options.testDeliveryLimit ?? TEST_DELIVERIES_PER_MINUTE,
        // The router has already required a session
        keyGenerator: (req) => req.user!.id,
      }),
    })
  );
  app.use(
    "/api/v1/deliveries",
    createDeliveriesRouter({
      enqueueDeliveries: enqueue,
      retryLimiter: createRateLimiter({
        windowMs: 60 * 1000,
        limit: options.manualRetryLimit ?? MANUAL_RETRIES_PER_MINUTE,
        // The router has already required a session
        keyGenerator: (req) => req.user!.id,
      }),
    })
  );

  app.use("/api/v1/analytics", analyticsRouter);

  // 404 & Error handlers
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app: Express = createApp();
