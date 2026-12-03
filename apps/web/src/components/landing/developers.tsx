import { ArrowUpRight, Braces, Terminal } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CodeBlock } from "./code-block";
import { example } from "./delivery-example";
import { Section } from "./section";

const send = `curl -i https://your-hookflow-host/api/v1/events \\
  -H "Authorization: Bearer hf_live_..." \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: order-1042-created-v1" \\
  -d '{"type":"${example.type}","data":{"orderId":"${example.orderId}","amount":${example.amount}}}'`;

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
      title="The request behind the delivery"
      description="Send the same event from your app, then verify HookFlow’s signature on the receiving side."
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <Tabs defaultValue="send" className="min-w-0">
          <TabsList aria-label="Integration examples">
            <TabsTrigger value="send"><Terminal aria-hidden /> Send event</TabsTrigger>
            <TabsTrigger value="verify"><Braces aria-hidden /> Verify signature</TabsTrigger>
          </TabsList>
          <TabsContent value="send" className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
            <CodeBlock code={send} label="Send an event with curl" />
            <p className="mt-3 text-sm text-muted-foreground">
              Replace the host and API key with values from your HookFlow instance.
            </p>
          </TabsContent>
          <TabsContent value="verify" className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
            <CodeBlock code={verify} label="Verify a signature in Node" />
            <p className="mt-3 text-sm text-muted-foreground">
              Delivery is at-least-once. Keep track of processed event IDs so your receiver can ignore duplicates.
            </p>
          </TabsContent>
        </Tabs>
        <div className="min-w-0 rounded-2xl border bg-card p-5">
          <p className="text-sm font-medium">Example response</p>
          <p className="mt-3 font-mono text-sm text-success">202 Accepted</p>
          <dl className="mt-3 divide-y rounded-lg border bg-background px-3 font-mono text-xs">
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2.5">
              <dt className="text-muted-foreground">id</dt>
              <dd className="break-all text-link">{example.eventId}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2.5">
              <dt className="text-muted-foreground">type</dt>
              <dd className="break-all">{example.type}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2.5">
              <dt className="text-muted-foreground">deliveriesCreated</dt>
              <dd>{example.endpoints.length}</dd>
            </div>
          </dl>
          <a href="#features" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-link hover:underline">
            See this event in the delivery log <ArrowUpRight aria-hidden className="size-4" />
          </a>
        </div>
      </div>
    </Section>
  );
}
