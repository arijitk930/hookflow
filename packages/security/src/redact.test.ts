import { describe, expect, it } from "vitest";
import { REDACTION_LOOKAHEAD_BYTES, redactResponseBody, urlSecrets } from "./redact.js";

const clean = (body: string, secrets?: string[], maxBytes = 65_536) =>
  redactResponseBody(body, { maxBytes, secrets });

// Made-up values, assembled so that secret scanners don't mistake them for real ones
const fake = (prefix: string, length = 24) =>
  prefix + "Z9y8X7w6V5u4T3s2R1q0".repeat(5).slice(0, length);
const jwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjM0NSJ9", "c2lnbmF0dXJlLWJ5dGVz"].join(".");
const pem = (end = true) =>
  "-----BEGIN RSA PRIVATE KEY-----\nMIIEvQIBADAN\nq2w3e4r5t6\n" +
  (end ? "-----END RSA PRIVATE KEY-----" : "");

describe("redactResponseBody", () => {
  it.each<[string, string, string]>([
    ["a bearer token", `{"h":"Bearer ${fake("tk")}"}`, `{"h":"Bearer [redacted]"}`],
    ["basic credentials", "Basic dXNlcjpwYXNzMTIz sent", "Basic [redacted] sent"],
    ["a lower-case scheme", "auth bearer abc123def456ghi", "auth bearer [redacted]"],
    ["a JWT", `bad session ${jwt}.`, "bad session [redacted]."],
    ["a HookFlow key", `got ${fake("hf_live_", 43)}`, "got [redacted]"],
    ["a signing secret", `got ${fake("whsec_", 43)}`, "got [redacted]"],
    ["a provider key", `Invalid key: ${fake("sk_live_")}`, "Invalid key: [redacted]"],
    ["an access key ID", `id ${"AKIA" + "A1B2C3D4E5F6G7H8"} refused`, "id [redacted] refused"],
    ["a database address", "connect postgres://app:S3cret@db:5432/x", "connect postgres://[redacted]@db:5432/x"],
    ["a JSON field", `{"db_password":"hunter2!","n":1}`, `{"db_password":"[redacted]","n":1}`],
    ["a JSON value with quotes", `{"clientSecret": "a\\"b c","n":1}`, `{"clientSecret": "[redacted]","n":1}`],
    ["JSON inside a string", `{"raw":"{\\"apiKey\\":\\"abc123\\"}"}`, `{"raw":"{\\"apiKey\\":\\"[redacted]\\"}"}`],
    ["an environment dump", "API_SECRET=abc123def\nDEBUG=1", "API_SECRET=[redacted]\nDEBUG=1"],
    ["an echoed address", "no route /h?token=qwerty123&x=1", "no route /h?token=[redacted]&x=1"],
    ["header lines", "Host: a\r\nCookie: sid=abc; t=1\r\nX-Api-Key: k1", "Host: a\r\nCookie: [redacted]\r\nX-Api-Key: [redacted]"],
    ["a private key", `before\n${pem()}\nafter`, "before\n[redacted]\nafter"],
    ["an unfinished private key", `before\n${pem(false)}`, "before\n[redacted]"],
  ])("masks %s", (_name, body, expected) => {
    expect(clean(body)).toBe(expected);
  });

  it.each([
    `{"ok":true,"id":"ord_123","status":"received"}`,
    `{"error":"invalid token","code":401}`,
    `{"token_type":"bearer","expires_in":3600}`,
    `{"max_tokens":4096,"author":"sam"}`,
    "Bearer authentication is required",
    "Basic Authentication failed",
    "<html><body><h1>503 Service Unavailable</h1></body></html>",
    "See https://example.com/docs/errors#timeout or mail ops@example.com",
    "ধন্যবাদ 🎉",
  ])("leaves %s alone", (body) => {
    expect(clean(body)).toBe(body);
  });

  it("removes NUL characters, so they can't split a secret", () => {
    expect(clean("a\u0000b my-\u0000secret my-secret", ["my-secret", ""])).toBe(
      "ab [redacted] [redacted]"
    );
  });

  it("marks overlapping matches once, covering both", () => {
    const secret = fake("whsec_", 20);
    expect(clean(`token=${secret}tail end`, [secret])).toBe("token=[redacted] end");
  });

  describe("at the size limit", () => {
    const secret = "plain-value-0123456789-abcdefghij";

    it("masks a secret that crosses it, wherever the cut falls", () => {
      for (let before = 60; before <= 100; before++) {
        const result = clean("x".repeat(before) + secret + "y".repeat(50), [secret], 100);

        expect(result).not.toContain("plain");
        expect(Buffer.byteLength(result)).toBeLessThanOrEqual(100);
      }
    });

    it("masks a pattern that crosses it", () => {
      const result = clean("x".repeat(90) + " " + fake("sk_live_"), undefined, 100);
      expect(result).toBe("x".repeat(90) + " [redacted".slice(0, 10));
    });

    it("never stores the lookahead, even when masking shortens the text", () => {
      const body = secret.repeat(3) + "-".repeat(20) + "BEYOND";
      expect(clean(body, [secret], 110)).toBe("[redacted][redacted][redacted]" + "-".repeat(11));
    });

    it("counts bytes and keeps whole characters", () => {
      const result = clean("é".repeat(100), undefined, 11);
      expect(result).toBe("é".repeat(5));
    });

    it("stays within it when a mark is longer than the value", () => {
      expect(Buffer.byteLength(clean("pwd_token=a ".repeat(100), undefined, 200))).toBe(200);
    });

    it("stores nothing when the limit is zero", () => {
      expect(clean("anything", undefined, 0)).toBe("");
    });
  });

  // The receiver chooses the text, so a slow pattern would let it stall the worker
  it.each([
    "a", "a.", "eyJ", "eyJaaaaaa.", "a://", "token", '"token":"', '\\"token\\":\\"', '\\"', "secret=",
    "secret:", " ", "\n", "Bearer ", "-----BEGIN PRIVATE KEY-----",
  ])("handles a large body of repeated %j quickly", (unit) => {
    const size = 65_536 + REDACTION_LOOKAHEAD_BYTES;
    const body = unit.repeat(Math.ceil(size / unit.length)).slice(0, size);
    const started = performance.now();

    clean(body);

    // Takes milliseconds; the margin is for a busy machine
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("urlSecrets", () => {
  it("takes long query values, both as written and decoded", () => {
    expect(
      urlSecrets("https://example.com/hook?key=abc%2Fdef%3D123&v=2&sig=longvalue99")
    ).toEqual(["abc%2Fdef%3D123", "longvalue99", "abc/def=123"]);
    expect(urlSecrets("https://example.com/hook")).toEqual([]);
  });
});
