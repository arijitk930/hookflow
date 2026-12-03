import { Reveal } from "@/components/motion/reveal";
import { CodeBlock } from "./code-block";
import { Section } from "./section";

const send = `curl -i https://your-hookflow-host/api/v1/events \\
  -H "Authorization: Bearer hf_live_..." \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: order-123-created-v1" \\
  -d '{"type":"order.created","data":{"orderId":"ord_123","amount":1499}}'`;

const verify = `const { createHmac, timingSafeEqual } = require("node:crypto");

// rawBody: the exact bytes received, before any JSON parsing
function isFromHookFlow(secret, headers, rawBody) {
  const timestamp = headers["x-hookflow-timestamp"];
  const signature = headers["x-hookflow-signature"];
  if (!timestamp || !signature) return false;

  // Reject old requests (5 minutes) to limit replay
  if (!(Math.abs(Date.now() / 1000 - Number(timestamp)) <= 300)) return false;

  const expected = Buffer.from(
    "v1=" + createHmac("sha256", secret)
      .update(\`\${timestamp}.\`).update(rawBody).digest("hex")
  );
  const received = Buffer.from(signature);
  return received.length === expected.length && timingSafeEqual(received, expected);
}`;

export function Developers() {
  return (
    <Section
      id="developers"
      eyebrow="For developers"
      title="Two snippets are the whole integration"
      description="Send events with one request. Verify them on the receiving side with a few lines of Node."
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Reveal>
          <h3 className="mb-3 font-semibold">1. Send an event</h3>
          <CodeBlock code={send} label="Send an event with curl" />
          <p className="mt-3 text-sm text-muted-foreground">
            The API answers <code className="font-mono">202 Accepted</code> once the event is saved.
          </p>
        </Reveal>
        <Reveal delay={0.1}>
          <h3 className="mb-3 font-semibold">2. Verify it on your server</h3>
          <CodeBlock code={verify} label="Verify a signature in Node" />
          <p className="mt-3 text-sm text-muted-foreground">
            Delivery is at-least-once, so remember processed event IDs and ignore repeats.
          </p>
        </Reveal>
      </div>
    </Section>
  );
}
