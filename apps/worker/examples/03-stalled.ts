/**
 * Crash a worker on purpose and watch BullMQ recover the job.
 *
 *   pnpm --filter @hookflow/worker learn:stalled
 *
 * Uses its own queue and short timers (the defaults are 30 s). Nothing here
 * touches the database or HookFlow's delivery queue.
 */
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";

const QUEUE = "learn-stalled";
const url = process.env.REDIS_URL ?? "redis://localhost:6380";
const connect = () => new Redis(url, { maxRetriesPerRequest: null });
const timers = { lockDuration: 3000, stalledInterval: 1000 };

if (process.argv[2] === "crasher") {
  // Child process: takes a job and never finishes it
  new Worker(
    QUEUE,
    async () => {
      process.stdout.write("busy");
      await new Promise(() => {});
    },
    { connection: connect(), ...timers }
  );
} else {
  const startedAt = Date.now();
  const log = (message: string) =>
    console.log(`${String(Date.now() - startedAt).padStart(5)} ms  ${message}`);

  const connection = connect();
  const queue = new Queue(QUEUE, { connection });
  await queue.obliterate({ force: true });
  await queue.add("send", {}, { jobId: "delivery-1-1", removeOnComplete: true });

  // 1. A worker in its own process takes the job, then dies mid-way
  const child = spawn(
    process.execPath,
    [...process.execArgv, fileURLToPath(import.meta.url), "crasher"],
    { stdio: ["ignore", "pipe", "inherit"] }
  );
  await new Promise((resolve) => child.stdout.once("data", resolve));
  log(`worker A is processing; job state = ${await queue.getJobState("delivery-1-1")}`);
  child.kill("SIGKILL");
  log("worker A killed (no chance to clean up)");
  log(`job state right after = ${await queue.getJobState("delivery-1-1")}`);

  // 2. A second worker notices the expired lock and runs the job again
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => (finish = resolve));
  const survivor = new Worker(QUEUE, async () => log("worker B is processing the same job"), {
    connection: connect(),
    ...timers,
  });
  survivor.on("stalled", (id) => log(`stalled: ${id} (lock expired, back to waiting)`));
  survivor.on("completed", () => {
    log("completed by worker B");
    finish();
  });

  await Promise.race([finished, sleep(20_000)]);
  await survivor.close();
  await queue.obliterate({ force: true });
  await queue.close();
  await connection.quit();
  process.exit(0);
}
