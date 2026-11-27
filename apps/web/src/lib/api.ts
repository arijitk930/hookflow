import type { ApiResponse } from "@hookflow/shared";

/** Public by design: the browser needs it. Set in apps/web/.env.local to change. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(
  /\/+$/,
  ""
);

const TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: Record<string, string[]> = {}
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Messages for a field, including its items (`eventTypes.0`). */
  field(name: string): string | undefined {
    const messages = Object.entries(this.details)
      .filter(([key]) => key === name || key.startsWith(`${name}.`))
      .flatMap(([, value]) => value);
    return messages.length ? [...new Set(messages)].join(". ") : undefined;
  }
}

let onUnauthorized: (() => void) | null = null;

/** Called when any request finds the session gone. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

/** Calls the API with the session cookie and unwraps `{ ok, data }`. */
export async function api<T = void>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal } = options;
  const timeout = AbortSignal.timeout(TIMEOUT_MS);

  let response: Response;
  let payload: ApiResponse<T> | null = null;
  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      method,
      credentials: "include",
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (response.status === 204) return undefined as T;
    payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  } catch (err) {
    // The caller gave up, so there is nothing to report
    if (signal?.aborted) throw err;
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Can't reach the HookFlow API. Check that it is running, then try again."
    );
  }

  if (response.ok && payload?.ok) return payload.data;

  const error = payload && !payload.ok ? payload.error : undefined;
  // A rejected login is also a 401, but there is no session to lose
  if (response.status === 401 && error?.code !== "INVALID_CREDENTIALS") onUnauthorized?.();
  throw new ApiError(
    response.status,
    error?.code ?? "UNKNOWN_ERROR",
    error?.message ?? `The request failed (HTTP ${response.status}).`,
    error?.details
  );
}

export function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : "Something went wrong. Try again.";
}
