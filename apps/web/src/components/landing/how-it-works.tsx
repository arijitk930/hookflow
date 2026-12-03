import { ArrowRight, Database, Layers, Send, Webhook } from "lucide-react";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { Section } from "./section";

const steps = [
  {
    icon: Send,
    title: "Your app sends an event",
    text: "One authenticated POST with a type and a JSON body. An idempotency key makes retries on your side safe.",
  },
  {
    icon: Database,
    title: "It is saved first",
    text: "The event and one delivery per matching endpoint are written to PostgreSQL before the API answers 202.",
  },
  {
    icon: Layers,
    title: "Workers deliver",
    text: "A queue hands each delivery to a worker, which signs the request and sends it with a timeout.",
  },
  {
    icon: Webhook,
    title: "You see the result",
    text: "Every attempt is recorded. Temporary failures are retried with backoff; the dashboard shows the rest.",
  },
];

export function HowItWorks() {
  return (
    <Section
      id="how-it-works"
      eyebrow="How it works"
      title="From one API call to every receiver"
      description="PostgreSQL is the source of truth, so losing the queue never loses a delivery."
    >
      <Stagger className="grid gap-4 md:grid-cols-4">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <StaggerItem key={title} className="relative">
            <div className="h-full rounded-2xl border border-border bg-card p-6">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
              </div>
              <h3 className="mt-5 font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
            {i < steps.length - 1 && (
              <ArrowRight
                aria-hidden
                className="absolute top-1/2 -right-3.5 z-10 hidden size-5 -translate-y-1/2 rounded-full bg-background text-muted-foreground md:block"
              />
            )}
          </StaggerItem>
        ))}
      </Stagger>
    </Section>
  );
}
