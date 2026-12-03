import { Fingerprint, KeyRound, Send, ShieldCheck } from "lucide-react";
import { Section } from "./section";

const items = [
  { icon: ShieldCheck, title: "Signed requests", text: "Use the HMAC-SHA256 signature and timestamp to verify each delivery at your receiver." },
  { icon: Fingerprint, title: "Idempotent ingestion", text: "Reuse an idempotency key to get back the original event without creating duplicate deliveries." },
  { icon: KeyRound, title: "Protected credentials", text: "API keys are shown once and stored as hashes. Endpoint signing secrets are encrypted at rest." },
  { icon: Send, title: "Destination checks", text: "HookFlow checks endpoint addresses when saved and again before each delivery attempt." },
];

export function Security() {
  return (
    <Section
      id="security"
      eyebrow="Security"
      title="What keeps a delivery verifiable"
    >
      <ul className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2">
        {items.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-4 bg-card p-5 sm:p-7">
            <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-link" />
            <div>
              <h3 className="font-medium">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
