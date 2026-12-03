/**
 * @hookflow/shared
 *
 * Shared TypeScript types and enums used across the API, worker, and web packages.
 * These are plain TypeScript — no runtime dependencies. Zod schemas for validation
 * live in the API package itself to avoid pulling Zod into the worker unnecessarily.
 */

// ─── Enums ───────────────────────────────────────────────────────────────────

export type DeliveryStatus = "PENDING" | "PROCESSING" | "RETRYING" | "SUCCEEDED" | "FAILED";

export type DeliveryOutcome = "SUCCESS" | "HTTP_ERROR" | "NETWORK_ERROR" | "TIMEOUT";

// ─── Domain types ─────────────────────────────────────────────────────────────

export interface UserDto {
  id: string;
  email: string;
  createdAt: string; // ISO-8601
}

export interface ApiKeyDto {
  id: string;
  name: string;
  /** Short prefix shown in the UI — never the full key */
  prefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

/** Returned once at creation time only; never returned again */
export interface ApiKeyCreatedDto extends ApiKeyDto {
  rawKey: string;
}

export interface EndpointDto {
  id: string;
  name: string;
  url: string;
  eventTypes: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Returned on create and secret rotation only; the secret is never returned again */
export interface EndpointWithSecretDto extends EndpointDto {
  signingSecret: string;
}

export interface EventDto {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  idempotencyKey: string | null;
  createdAt: string;
}

export interface DeliveryDto {
  id: string;
  status: DeliveryStatus;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  lastStatusCode: number | null;
  lastError: string | null;
  succeededAt: string | null;
  createdAt: string;
  updatedAt: string;
  eventId: string;
  endpointId: string;
}

export interface DeliveryAttemptDto {
  id: string;
  attemptNumber: number;
  outcome: DeliveryOutcome;
  statusCode: number | null;
  durationMs: number;
  responseBody: string | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string;
  deliveryId: string;
}

// ─── API response wrappers ───────────────────────────────────────────────────

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiError {
  ok: false;
  error: {
    code: string;
    message: string;
    /** Field-level validation errors */
    details?: Record<string, string[]>;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// ─── Event ingestion ─────────────────────────────────────────────────────────

/** Shape returned (202) by POST /api/v1/events, including idempotent replays */
export interface IngestEventResponse {
  id: string;
  type: string;
  status: "accepted";
  deliveriesCreated: number;
  createdAt: string;
}

/** List item: the payload is only returned by the detail view */
export interface EventSummaryDto {
  id: string;
  type: string;
  idempotencyKey: string | null;
  createdAt: string;
  deliveryCount: number;
}

export interface EventDeliveryDto {
  id: string;
  endpointId: string;
  endpointName: string;
  endpointDeleted: boolean;
  status: DeliveryStatus;
  attemptCount: number;
  maxAttempts: number;
  /** When the next attempt is due; null once the delivery has finished. */
  nextAttemptAt: string | null;
  lastStatusCode: number | null;
  lastError: string | null;
  /** Why a failed delivery can't be retried; null if it can, or hasn't failed. */
  retryBlockedReason: string | null;
  createdAt: string;
}

export interface EventDetailDto extends EventDto {
  deliveries: EventDeliveryDto[];
}

/** List item for the deliveries log */
export interface DeliverySummaryDto {
  id: string;
  eventId: string;
  eventType: string;
  endpointId: string;
  endpointName: string;
  endpointDeleted: boolean;
  status: DeliveryStatus;
  attemptCount: number;
  maxAttempts: number;
  lastStatusCode: number | null;
  /** Response time of the latest recorded attempt, when it received an HTTP response. */
  lastResponseMs?: number | null;
  /** When the event was received: what the list is ordered and filtered by */
  createdAt: string;
}

/** One delivery with the event it carries. Attempts have their own route. */
export interface DeliveryDetailDto extends EventDeliveryDto {
  eventId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

export interface Page<T> {
  items: T[];
  /** Pass as `cursor` to fetch the next page; null on the last page */
  nextCursor: string | null;
}

/** Shape returned (202) by POST /api/v1/endpoints/:id/test */
export interface TestDeliveryResponse {
  eventId: string;
  deliveryId: string;
}

/** Shape returned (202) by POST /api/v1/deliveries/:id/retry */
export interface RetryDeliveryResponse {
  deliveryId: string;
  /** The first attempt of the new round. */
  attemptNumber: number;
}

// ─── Analytics ───────────────────────────────────────────────────────────────

/** Deliveries by how far they have got */
export interface DeliveryCounts {
  succeeded: number;
  failed: number;
  /** Pending, sending or waiting to retry */
  inProgress: number;
}

/** The first three come from the success rate of finished deliveries */
export type EndpointHealth = "HEALTHY" | "DEGRADED" | "FAILING" | "NO_DATA" | "PAUSED";

export interface EndpointStatsDto extends DeliveryCounts {
  id: string;
  name: string;
  health: EndpointHealth;
  /** Over attempts that got a response; null if none did */
  averageResponseMs: number | null;
}

/**
 * Shape returned by GET /api/v1/analytics/overview. Everything except
 * `hasDeliveries` covers the events received during `range`.
 */
export interface OverviewDto {
  /** Local days in `timeZone`, YYYY-MM-DD, both included */
  range: { days: number; timeZone: string; from: string; to: string };
  /** Whether the account has ever had a delivery */
  hasDeliveries: boolean;
  totals: DeliveryCounts & {
    total: number;
    /** 0-100, of finished deliveries, rounded down; null when none has finished */
    successRate: number | null;
  };
  response: {
    /** Over attempts that got a response; null if none did */
    averageMs: number | null;
    answeredAttempts: number;
    /** Timed out or never connected, so not part of the average */
    unansweredAttempts: number;
  };
  /** One entry for every day of the range, oldest first */
  volume: (DeliveryCounts & { date: string })[];
  /** Endpoints that have not been deleted */
  endpoints: EndpointStatsDto[];
}

// ─── BullMQ job payloads (shared between API and worker) ─────────────────────

export interface WebhookJobPayload {
  deliveryId: string;
  attemptNumber: number;
}
