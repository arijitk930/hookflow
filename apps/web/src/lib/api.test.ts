import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, setUnauthorizedHandler } from "./api";

const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

const failure = (code: string, details?: Record<string, string[]>) => ({
  ok: false,
  error: { code, message: `message for ${code}`, details },
});

function stubFetch(result: Response | Error) {
  const fetch = vi.fn(async () => {
    if (result instanceof Error) throw result;
    return result;
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(null);
});

describe("api", () => {
  it("sends the session cookie and a JSON body, and unwraps data", async () => {
    const fetch = stubFetch(reply(201, { ok: true, data: { id: "1" } }));

    await expect(api("/endpoints", { method: "POST", body: { a: 1 } })).resolves.toEqual({ id: "1" });
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/v1/endpoints",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: '{"a":1}',
      })
    );
  });

  it("accepts an empty 204 response", async () => {
    stubFetch(reply(204));
    await expect(api("/api-keys/1", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("raises the API's error with its field messages", async () => {
    stubFetch(reply(400, failure("VALIDATION_ERROR", { "eventTypes.0": ["Bad"], "eventTypes.1": ["Bad"] })));

    const error: ApiError = await api("/endpoints").catch((e) => e);
    expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    expect(error.field("eventTypes")).toBe("Bad");
    expect(error.field("event")).toBeUndefined();
  });

  it("reports a lost session", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    stubFetch(reply(401, failure("UNAUTHORIZED")));

    await expect(api("/endpoints")).rejects.toMatchObject({ status: 401 });
    expect(handler).toHaveBeenCalledOnce();
  });

  it("does not treat a wrong password as a lost session", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    stubFetch(reply(401, failure("INVALID_CREDENTIALS")));

    await expect(api("/auth/login")).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("explains an unreachable API", async () => {
    stubFetch(new TypeError("fetch failed"));
    await expect(api("/endpoints")).rejects.toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  });

  it("handles a response that is not JSON", async () => {
    stubFetch(new Response("<html>", { status: 502 }));
    await expect(api("/endpoints")).rejects.toMatchObject({ status: 502, code: "UNKNOWN_ERROR" });
  });

  it("passes the caller's own cancellation through", async () => {
    const controller = new AbortController();
    controller.abort();
    const aborted = new DOMException("aborted", "AbortError");
    stubFetch(aborted);

    await expect(api("/endpoints", { signal: controller.signal })).rejects.toBe(aborted);
  });
});
