/**
 * Runs the example receiver on http://localhost:4100
 *
 *   $env:WEBHOOK_SECRET = "whsec_..."           (PowerShell; shown when the endpoint was created)
 *   pnpm --filter @hookflow/worker receiver         answers 200
 *   pnpm --filter @hookflow/worker receiver 503     always fails, to watch retries
 */
import { createReceiver } from "./receiver.js";

const secret = process.env.WEBHOOK_SECRET;
if (!secret) {
  console.error("Set WEBHOOK_SECRET to the endpoint's signing secret (whsec_...).");
  process.exit(1);
}

const port = Number(process.env.RECEIVER_PORT ?? 4100);
const status = Number(process.argv.slice(2).find((arg) => /^[1-5]\d\d$/.test(arg)) ?? 200);

createReceiver({
  secret,
  status,
  onRequest: ({ valid, duplicate, eventId, status: answered, body }) => {
    const note = !valid ? "INVALID signature" : duplicate ? "duplicate, ignored" : "verified";
    console.log(`${new Date().toISOString()}  ${note}  event=${eventId}  -> ${answered}`);
    if (valid) console.log(`  ${body}`);
  },
}).listen(port, "127.0.0.1", () => {
  console.log(`Receiver on http://localhost:${port} answering ${status} to verified requests`);
});
