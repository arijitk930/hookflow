/**
 * BullMQ job schedulers — a playground, not application code.
 *
 *   docker compose up -d redis
 *   pnpm --filter @hookflow/worker learn:scheduler
 *
 * It uses its own queue ("learn-scheduler"), wiped at the start and end.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";

const QUEUE = "learn-scheduler";
const EVERY_MS = 1000;
const connection = new Redis(process.env.REDIS_URL ?? "redis://localhost:6380", {
  maxRetriesPerRequest: null,
});

const startedAt = Date.now();
const log = (message: string) =>
  console.log(`${String(Date.now() - startedAt).padStart(5)} ms  ${message}`);
const title = (text: string) => console.log(`\n=== ${text} ===`);

const queue = new Queue(QUEUE, { connection });
await queue.obliterate({ force: true });

const upsert = () => queue.upsertJobScheduler("tick", { every: EVERY_MS });
const summary = async () =>
  `schedulers=${(await queue.getJobSchedulers()).length} ` +
  `waiting+delayed=${await queue.getJobCountByTypes("waiting", "delayed", "prioritized")}`;

title("1. Upserting twice still gives one schedule");
await upsert();
await upsert();
log(await summary());

title("2. With no worker running, runs do not pile up");
await sleep(3500);
log(await summary());

title("3. Two workers share one schedule: each run goes to one of them");
let runs = 0;
const workers = ["A", "B"].map(
  (name) =>
    new Worker(
      QUEUE,
      async (job) => log(`  worker ${name} ran ${job.id?.slice(-13)} (#${++runs})`),
      { connection }
    )
);
await sleep(3500);

title("4. Wiping Redis breaks the chain");
await queue.obliterate({ force: true });
const before = runs;
await sleep(2500);
log(`runs since the wipe: ${runs - before}; ${await summary()}`);

title("5. Upserting again restarts it");
await upsert();
await sleep(1500);
log(`runs since the wipe: ${runs - before}; ${await summary()}`);

await Promise.all(workers.map((w) => w.close()));
await queue.obliterate({ force: true });
await queue.close();
await connection.quit();
