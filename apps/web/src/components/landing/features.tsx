import { Activity, EyeOff, FileClock, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { Section } from "./section";

const features = [
  {
    icon: RefreshCw,
    title: "Retries with backoff",
    text: "Timeouts, network errors, 408, 429 and 5xx are retried up to five times, waiting about 5 s, 30 s, 2 min and 10 min. A failed delivery can be retried by hand.",
  },
  {
    icon: ShieldCheck,
    title: "Signed requests",
    text: "Every request carries a timestamp and an HMAC-SHA256 signature, so receivers can prove it came from HookFlow and reject replays.",
  },
  {
    icon: FileClock,
    title: "Complete delivery history",
    text: "Each attempt keeps its status code, duration and a masked copy of the response. Filter by status, endpoint, event type and date.",
  },
  {
    icon: Activity,
    title: "Overview that adds up",
    text: "Success rate, response time, daily volume and per-endpoint health are calculated from your stored deliveries, with every definition shown.",
  },
  {
    icon: KeyRound,
    title: "Safe keys and secrets",
    text: "API keys are shown once and stored hashed. Signing secrets are encrypted at rest and can be rotated at any time.",
  },
  {
    icon: EyeOff,
    title: "Idempotent ingestion",
    text: "Send the same Idempotency-Key twice and you get the original event back, with no duplicate deliveries.",
  },
];

export function Features() {
  return (
    <Section
      id="features"
      eyebrow="Features"
      title="Everything a webhook sender should do"
      description="The parts that are easy to get wrong, built once and recorded where you can inspect them."
    >
      <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(({ icon: Icon, title, text }) => (
          <StaggerItem key={title}>
            <div className="group h-full rounded-2xl border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/10">
              <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-link-foreground">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-5 font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
          </StaggerItem>
        ))}
      </Stagger>
    </Section>
  );
}
