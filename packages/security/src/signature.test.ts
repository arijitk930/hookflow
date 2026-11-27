import { describe, it, expect } from "vitest";
import { signPayload, verifySignature, type VerifyInput } from "./signature.js";

const secret = "whsec_testsecret";
const timestamp = 1700000000;
const body = '{"id":"evt_1","data":{"note":"ধন্যবাদ"}}';
// Computed independently:
//   printf '%s' '1700000000.<body>' | openssl dgst -sha256 -hmac whsec_testsecret
const known = "v1=7807c5ab06ccee3cd79cb866611c9ee96f8edb57200cdea205885b57ccfa1664";

const valid: VerifyInput = {
  secret,
  timestamp: String(timestamp),
  signature: known,
  body,
  now: timestamp * 1000,
};

describe("signPayload", () => {
  it("matches an independently computed HMAC, for text or bytes", () => {
    expect(signPayload(secret, timestamp, body)).toBe(known);
    expect(signPayload(secret, timestamp, Buffer.from(body))).toBe(known);
  });
});

describe("verifySignature", () => {
  it("accepts a genuine request", () => {
    expect(verifySignature(valid)).toBe(true);
  });

  it.each<[string, Partial<VerifyInput>]>([
    ["a changed body", { body: body.replace("evt_1", "evt_2") }],
    // Same JSON value, different bytes
    ["a re-serialised body", { body: JSON.stringify(JSON.parse(body), null, 1) }],
    ["the wrong secret", { secret: "whsec_other" }],
    ["a changed timestamp", { timestamp: String(timestamp + 1) }],
    ["a shortened signature", { signature: known.slice(0, -2) }],
    ["a missing signature", { signature: undefined }],
    ["a missing timestamp", { timestamp: undefined }],
    ["a non-numeric timestamp", { timestamp: "1700000000abc" }],
  ])("rejects %s", (_name, change) => {
    expect(verifySignature({ ...valid, ...change })).toBe(false);
  });

  it("rejects timestamps outside the tolerance, in either direction", () => {
    const at = (offsetSeconds: number) =>
      verifySignature({ ...valid, now: (timestamp + offsetSeconds) * 1000 });

    expect(at(300)).toBe(true);
    expect(at(-300)).toBe(true);
    expect(at(301)).toBe(false);
    expect(at(-301)).toBe(false);
  });
});
