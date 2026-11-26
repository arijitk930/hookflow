import { describe, it, expect } from "vitest";
import { createConnectionReporter, createLogger } from "./index.js";

function capture() {
  const lines: string[] = [];
  const log = createLogger({ service: "test", destination: { write: (l) => void lines.push(l) } });
  return { log, lines, last: () => JSON.parse(lines.at(-1)!) };
}

describe("createLogger", () => {
  it("writes structured JSON with the service name", () => {
    const { log, last } = capture();
    log.child({ jobId: "j-1" }).info("hello");
    expect(last()).toMatchObject({ level: "info", service: "test", jobId: "j-1", msg: "hello" });
    expect(last().time).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it("redacts sensitive fields at several depths", () => {
    const { log, lines } = capture();
    log.info({
      password: "leak-1",
      user: { passwordHash: "leak-2" },
      req: { headers: { authorization: "leak-3", cookie: "leak-4" } },
      event: { payload: { card: "leak-5" } },
      signingSecret: "leak-6",
    });
    expect(lines[0]).not.toContain("leak-");
    expect(lines[0]).toContain("[redacted]");
  });

  it("keeps error details but drops extras and connection passwords", () => {
    const { log, lines, last } = capture();
    const err = Object.assign(new Error("cannot reach redis://admin:leak-pw@host:6379"), {
      code: "ECONNREFUSED",
      body: "leak-body",
    });
    log.error({ err }, "failed");
    expect(last().err).toMatchObject({ type: "Error", code: "ECONNREFUSED" });
    expect(last().err.message).toContain("redis://[redacted]@host:6379");
    expect(lines[0]).not.toContain("leak-");
  });

  it("withholds Prisma validation messages, which quote query data", () => {
    const { log, lines, last } = capture();
    const err = new Error("Invalid invocation: { data: 'leak-data' }");
    err.name = "PrismaClientValidationError";
    log.error({ err }, "failed");
    expect(lines[0]).not.toContain("leak-data");
    expect(last().err.stack).toContain("at ");
  });
});

describe("createConnectionReporter", () => {
  it("logs only when the connection state changes", () => {
    const { log, lines } = capture();
    const reporter = createConnectionReporter(log, "Redis");
    reporter.ready(); // the first connection is not a recovery
    for (let i = 0; i < 5; i++) reporter.error(new Error("refused"));
    reporter.ready();
    reporter.ready();
    expect(lines.map((l) => JSON.parse(l).msg)).toEqual([
      "Redis connection lost",
      "Redis connection restored",
    ]);
  });
});
