/**
 * Checks that the compiled backend works: packages the API and worker as they
 * would be shipped, runs them with plain `node`, and sends a real delivery.
 *
 *   pnpm smoke:production
 *
 * Needs Redis and a migrated *development* database (settings are read from .env).
 * It creates two accounts and removes them afterwards. It refuses to start if the
 * database has unfinished deliveries, because its worker could send them.
 */
import { execSync, spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (existsSync(path.join(root, ".env"))) process.loadEnvFile(path.join(root, ".env"));

const API_PORT = 4299;
const RECEIVER_PORT = 4300;
const API = `http://localhost:${API_PORT}/api/v1`;
const WEB_ORIGIN = "http://localhost:3999";
const PREFIX = "hookflow-smoke";
const emails = [];
const running = new Set();
let failures = 0;

function check(name, passed, detail = "") {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!passed) failures++;
}

async function waitFor(what, condition, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs;
  let last;
  while (Date.now() < end) {
    try {
      const value = await condition();
      if (value) return value;
    } catch (err) {
      last = err;
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error(`Timed out waiting for ${what}${last ? `: ${last.message}` : ""}`);
}

/** Starts `node <entry>` in a packaged folder and collects what it prints. */
function start(folder, entry, env) {
  const child = spawn(process.execPath, [entry], {
    cwd: folder,
    env: {
      ...process.env,
      API_PORT: String(API_PORT),
      WEB_ORIGIN,
      QUEUE_PREFIX: PREFIX,
      LOG_LEVEL: "info",
      ...env,
    },
  });
  const app = { child, output: "" };
  child.stdout.on("data", (data) => (app.output += data));
  child.stderr.on("data", (data) => (app.output += data));
  running.add(app);
  return app;
}

async function stop(app) {
  running.delete(app);
  if (app.child.exitCode !== null) return;
  const exited = once(app.child, "exit");
  app.child.kill();
  await exited;
}

const said = (app, message) =>
  waitFor(`"${message}"`, () => {
    if (app.output.includes(message)) return true;
    if (app.child.exitCode !== null) throw new Error(app.output.slice(-1500));
    return false;
  });

async function call(method, route, { body, cookie, key } = {}) {
  const res = await fetch(API + route, {
    method,
    headers: {
      Origin: WEB_ORIGIN,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return {
    status: res.status,
    cookie: res.headers.getSetCookie()[0] ?? "",
    json: await res.json(),
  };
}

async function register() {
  const email = `smoke-${randomUUID()}@hookflow.test`;
  emails.push(email);
  const res = await call("POST", "/auth/register", {
    body: { email, password: randomUUID() },
  });
  if (res.status !== 201) throw new Error(`register: ${res.status}`);
  return { cookie: res.cookie.split(";")[0], setCookie: res.cookie };
}

const folders = mkdtempSync(path.join(tmpdir(), "hookflow-smoke-"));
let packaged;
let receiver;

try {
  for (const app of ["api", "worker"]) {
    execSync(`pnpm --filter @hookflow/${app} deploy --prod "${path.join(folders, app)}"`, {
      cwd: root,
      stdio: "pipe",
    });
  }
  const api = path.join(folders, "api");
  const worker = path.join(folders, "worker");
  const shipped = ["dist/server.js", "src", "node_modules/tsx", "node_modules/typescript"].map(
    (file) => existsSync(path.join(api, file))
  );
  check("packaged API has compiled code and no source or compiler", `${shipped}` === "true,false,false,false", `${shipped}`);

  // The database and queue code, taken from the package that will be shipped
  const load = async (name) => {
    const from = createRequire(path.join(worker, "package.json"));
    return import(pathToFileURL(from.resolve(name)).href);
  };
  const { prisma } = await load("@hookflow/db");
  packaged = { prisma, load };

  const unfinished = await prisma.delivery.count({
    where: { status: { in: ["PENDING", "PROCESSING", "RETRYING"] } },
  });
  if (unfinished) {
    throw new Error(
      `${unfinished} deliveries in this database are unfinished, and the smoke worker could send them. ` +
        "Let your worker finish them first, or use another database."
    );
  }

  // ── As in production ──
  const production = { NODE_ENV: "production", SSRF_ALLOWED_PRIVATE_HOSTS: "" };
  let apiApp = start(api, "dist/server.js", production);
  let workerApp = start(worker, "dist/main.js", production);
  await said(apiApp, "HookFlow API listening");
  await said(workerApp, "worker ready");
  check("API and worker start in production mode", true);

  const health = await call("GET", "/health");
  const { database, redis } = health.json.data.services;
  check("health check reaches the database and Redis", health.status === 200, `database ${database}, redis ${redis}`);

  const first = await register();
  check("session cookie is HTTP-only and Secure", /HttpOnly/i.test(first.setCookie) && /Secure/i.test(first.setCookie));
  const refused = await call("POST", "/endpoints", {
    cookie: first.cookie,
    body: { name: "Local", url: `http://localhost:${RECEIVER_PORT}/`, eventTypes: ["smoke.test"] },
  });
  check("a local destination is refused", refused.status === 400, `HTTP ${refused.status}`);
  await stop(apiApp);
  await stop(workerApp);

  const exempt = start(api, "dist/server.js", {
    NODE_ENV: "production",
    SSRF_ALLOWED_PRIVATE_HOSTS: "localhost:1",
  });
  await waitFor("the API to exit", () => exempt.child.exitCode !== null);
  check("production refuses a private-address exemption", exempt.child.exitCode !== 0);
  running.delete(exempt);

  // ── A real delivery. Only this mode may send to a local receiver ──
  let received;
  receiver = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      received = { headers: req.headers, body: Buffer.concat(chunks) };
      res.end("ok");
    });
  });
  receiver.listen(RECEIVER_PORT);
  await once(receiver, "listening");

  const local = {
    NODE_ENV: "development",
    SSRF_ALLOWED_PRIVATE_HOSTS: `localhost:${RECEIVER_PORT}`,
  };
  apiApp = start(api, "dist/server.js", local);
  workerApp = start(worker, "dist/main.js", local);
  await said(apiApp, "HookFlow API listening");
  await said(workerApp, "worker ready");

  const { cookie } = await register();
  const endpoint = await call("POST", "/endpoints", {
    cookie,
    body: { name: "Smoke", url: `http://localhost:${RECEIVER_PORT}/`, eventTypes: ["smoke.test"] },
  });
  const key = await call("POST", "/api-keys", { cookie, body: { name: "smoke" } });
  const sent = await call("POST", "/events", {
    key: key.json.data.rawKey,
    body: { type: "smoke.test", data: { n: 1 } },
  });
  check("an event is accepted", sent.status === 202, `HTTP ${sent.status}`);

  await waitFor("the delivery", () => received);
  const { headers, body } = received;
  const expected = createHmac("sha256", endpoint.json.data.signingSecret)
    .update(`${headers["x-hookflow-timestamp"]}.`)
    .update(body)
    .digest("hex");
  check("the receiver gets a correctly signed request", headers["x-hookflow-signature"] === `v1=${expected}`);

  const delivery = await waitFor("the result to be saved", async () => {
    const list = await call("GET", "/deliveries", { cookie });
    return list.json.data.items.find((item) => item.status === "SUCCEEDED");
  });
  check("the delivery is recorded as succeeded", delivery.lastStatusCode === 200);
  const overview = await call("GET", "/analytics/overview", { cookie });
  check("the overview counts it", overview.json.data?.totals.succeeded === 1);
} catch (err) {
  failures++;
  console.log(`STOPPED: ${err.message}`);
} finally {
  for (const app of running) await stop(app);
  receiver?.close();
  if (packaged) {
    const { prisma, load } = packaged;
    const { count } = await prisma.user.deleteMany({ where: { email: { in: emails } } });
    console.log(`removed test accounts: ${count}`);
    await prisma.$disconnect();

    // Empty this run's own queues
    const { createDeliveryProducer } = await load("@hookflow/queue");
    const { Queue } = await load("bullmq");
    const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6380";
    const producer = createDeliveryProducer({ redisUrl, prefix: PREFIX });
    await producer.ready();
    await producer.queue.obliterate({ force: true });
    await producer.close();
    const { Redis } = await load("ioredis");
    const connection = new Redis(redisUrl);
    const maintenance = new Queue("maintenance", { connection, prefix: PREFIX });
    await maintenance.obliterate({ force: true });
    await maintenance.close();
    await connection.quit();
  }
  try {
    rmSync(folders, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    console.log(`could not remove ${folders}`);
  }
  console.log(failures ? `${failures} check(s) failed` : "all checks passed");
  process.exit(failures ? 1 : 0);
}
