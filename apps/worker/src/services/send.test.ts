import http, { type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it, expect, afterAll, beforeAll, beforeEach, vi } from "vitest";
import { signPayload, verifySignature, WEBHOOK_HEADERS } from "@hookflow/security";
import { cleanResponseBody, sendWebhook, type SendOptions } from "./send.js";

interface Hit {
  path: string;
  headers: IncomingMessage["headers"];
  body: Buffer;
}

const hits: Hit[] = [];
let respond: (res: ServerResponse) => void;
let port: number;

const server = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (c: Buffer) => chunks.push(c));
  req.on("end", () => {
    hits.push({ path: req.url!, headers: req.headers, body: Buffer.concat(chunks) });
    respond(res);
  });
});

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});
beforeEach(() => {
  hits.length = 0;
  respond = (res) => res.end("ok");
});

/** `hooks.test` stands for a receiver that the tests are allowed to reach. */
function options(
  extra: Partial<SendOptions> = {},
  addresses: string[] = ["127.0.0.1"]
): SendOptions {
  return {
    policy: {
      allowHttp: true,
      allowedPrivateHosts: [`hooks.test:${port}`],
      resolve: async () => addresses,
    },
    timeoutMs: 2000,
    maxResponseBytes: 1000,
    ...extra,
  };
}

const request = (url = `http://hooks.test:${port}/hook`, body = '{"n":1}') => ({
  url,
  body,
  headers: { "Content-Type": "application/json" },
});

describe("sendWebhook", () => {
  it("posts the exact signed bytes, which the receiver can verify", async () => {
    const secret = "whsec_send";
    const body = '{"note":"ধন্যবাদ 🎉",  "spacing":"kept"}';
    const timestamp = Math.floor(Date.now() / 1000);

    const result = await sendWebhook(
      {
        ...request(undefined, body),
        headers: {
          "Content-Type": "application/json",
          [WEBHOOK_HEADERS.timestamp]: String(timestamp),
          [WEBHOOK_HEADERS.signature]: signPayload(secret, timestamp, body),
        },
      },
      options()
    );

    expect(result).toMatchObject({ kind: "response", statusCode: 200, body: "ok", truncated: false });
    const hit = hits[0]!;
    expect(hit.body.toString()).toBe(body);
    expect(hit.headers["content-length"]).toBe(String(Buffer.byteLength(body)));
    expect(
      verifySignature({
        secret,
        body: hit.body,
        timestamp: hit.headers["x-hookflow-timestamp"] as string,
        signature: hit.headers["x-hookflow-signature"] as string,
      })
    ).toBe(true);
  });

  // The DNS rebinding defence: one lookup, and the connection uses its result
  it("resolves once and connects to the checked address, keeping the host name", async () => {
    const resolve = vi.fn(async () => ["127.0.0.1"]);
    const base = options();

    const result = await sendWebhook(request(), { ...base, policy: { ...base.policy, resolve } });

    expect(result.kind).toBe("response");
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(hits[0]!.headers.host).toBe(`hooks.test:${port}`);
  });

  it("tries the next checked address when one cannot be reached", async () => {
    // The server listens on IPv4 only
    const result = await sendWebhook(request(), options({}, ["::1", "127.0.0.1"]));
    expect(result).toMatchObject({ kind: "response", statusCode: 200 });
  });

  it.each<[string, () => string, string[]]>([
    ["a name resolving to loopback", () => `http://evil.example.com:${port}/`, ["127.0.0.1"]],
    ["a public and a private address together", () => `http://mixed.example.com:${port}/`, ["93.184.215.14", "127.0.0.1"]],
    ["a literal loopback address", () => `http://127.0.0.1:${port}/`, []],
    ["a literal IPv6 loopback address", () => `http://[::1]:${port}/`, []],
    ["cloud metadata", () => "http://169.254.169.254/latest/meta-data/", []],
  ])("blocks %s without sending", async (_name, url, addresses) => {
    const result = await sendWebhook(request(url()), options({}, addresses));
    expect(result.kind).toBe("blocked");
    expect(hits).toHaveLength(0);
  });

  it("blocks plain http when the policy requires https", async () => {
    const base = options();
    const result = await sendWebhook(request(), {
      ...base,
      policy: { ...base.policy, allowHttp: false },
    });
    expect(result.kind).toBe("blocked");
    expect(hits).toHaveLength(0);
  });

  it("reports an unresolvable host as a network error", async () => {
    const base = options();
    const result = await sendWebhook(request("http://gone.example.com/"), {
      ...base,
      policy: { ...base.policy, resolve: () => Promise.reject(new Error("ENOTFOUND")) },
    });
    expect(result.kind).toBe("network-error");
  });

  it("reports a refused connection without revealing the address", async () => {
    // Port 1 has no listener
    const base = options();
    const result = await sendWebhook(request("http://hooks.test:1/"), {
      ...base,
      policy: { ...base.policy, allowedPrivateHosts: ["hooks.test:1"] },
    });
    expect(result).toMatchObject({ kind: "network-error", message: "Connection failed (ECONNREFUSED)" });
  });

  it("does not follow redirects", async () => {
    respond = (res) => res.writeHead(302, { location: "/secret" }).end();
    const result = await sendWebhook(request(), options());

    expect(result).toMatchObject({ kind: "response", statusCode: 302 });
    expect(hits.map((h) => h.path)).toEqual(["/hook"]);
  });

  it("passes on Retry-After", async () => {
    respond = (res) => res.writeHead(429, { "retry-after": "120" }).end();
    expect(await sendWebhook(request(), options())).toMatchObject({
      statusCode: 429,
      retryAfter: "120",
    });
  });

  it("keeps only the first bytes of a large response", async () => {
    respond = (res) => res.end("x".repeat(5_000_000));
    const result = await sendWebhook(request(), options());

    expect(result).toMatchObject({ kind: "response", statusCode: 200, truncated: true });
    expect(result.kind === "response" && result.body).toBe("x".repeat(1000));
  });

  it("times out when no response arrives", async () => {
    respond = () => {};
    const result = await sendWebhook(request(), options({ timeoutMs: 300 }));

    expect(result.kind).toBe("timeout");
    expect(result.durationMs).toBeGreaterThanOrEqual(280);
    expect(result.durationMs).toBeLessThan(2000);
  });

  it("applies the deadline to DNS as well", async () => {
    const base = options({ timeoutMs: 300 });
    const result = await sendWebhook(request(), {
      ...base,
      policy: { ...base.policy, resolve: () => new Promise<string[]>(() => {}) },
    });
    expect(result.kind).toBe("timeout");
    expect(hits).toHaveLength(0);
  });

  it("keeps the status when the body is still arriving at the deadline", async () => {
    respond = (res) => {
      res.writeHead(200);
      const timer = setInterval(() => res.write("."), 50);
      res.on("close", () => clearInterval(timer));
    };
    const result = await sendWebhook(request(), options({ timeoutMs: 400 }));

    expect(result).toMatchObject({ kind: "response", statusCode: 200, truncated: true });
    expect(result.durationMs).toBeLessThan(2000);
  });
});

describe("cleanResponseBody", () => {
  it("removes NUL characters and masks secrets", () => {
    expect(cleanResponseBody("a\u0000b whsec_1 whsec_1", ["whsec_1", ""])).toBe(
      "ab [redacted] [redacted]"
    );
  });
});
