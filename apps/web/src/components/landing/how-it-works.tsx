"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, CircleCheck, Clock3, Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { example, type DeliveryPhase } from "./delivery-example";
import { DeliveryPreview } from "./delivery-preview";

type Chapter = {
  id?: string;
  phase: DeliveryPhase;
  icon: typeof Inbox;
  title: string;
  text: string;
  label: string;
  status: string;
  tone: "info" | "warning" | "success";
};

const chapters: readonly Chapter[] = [
  {
    phase: "accepted",
    icon: Inbox,
    title: "One request starts the delivery",
    text: "Your app sends order.created. HookFlow saves the event and creates a delivery for each matching endpoint before returning 202 Accepted.",
    label: example.eventId,
    status: "202 Accepted",
    tone: "info",
  },
  {
    phase: "retrying",
    icon: Clock3,
    title: "Billing is temporarily unavailable",
    text: "Orders and Notifications accept the webhook. Billing returns 503, so HookFlow records the response and retries that endpoint without resending to the others.",
    label: "Billing · Attempt 1",
    status: "503 Unavailable",
    tone: "warning",
  },
  {
    id: "features",
    phase: "delivered",
    icon: CircleCheck,
    title: "The retry succeeds. The history stays.",
    text: "Billing returns 200 on the second attempt. Open the delivery log to see both responses, when each attempt ran, and how long it took.",
    label: "Billing · Attempt 2",
    status: "200 OK",
    tone: "success",
  },
];

export function HowItWorks() {
  const [phase, setPhase] = useState<DeliveryPhase>("accepted");
  const story = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 64rem) and (prefers-reduced-motion: no-preference)");
    const scenes = story.current?.querySelectorAll<HTMLElement>("[data-delivery-phase]");
    if (!scenes?.length) return;

    const steps = Array.from(scenes);
    let frame = 0;
    const sync = () => {
      if (!media.matches) return;
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const line = window.innerHeight * 0.42;
        const index = steps.findLastIndex((scene) => scene.getBoundingClientRect().top <= line);
        setPhase(chapters[Math.max(index, 0)].phase);
      });
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    media.addEventListener("change", sync);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      media.removeEventListener("change", sync);
    };
  }, []);

  return (
    <section id="how-it-works" aria-labelledby="delivery-story" className="scroll-mt-24 py-12 sm:py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 id="delivery-story" className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Follow one webhook from request to receipt
          </h2>
          <p className="mt-4 max-w-xl text-pretty text-muted-foreground">
            An order comes in. Three services need to hear about it. One of them is temporarily unavailable.
          </p>
        </div>
        <div
          ref={story}
          className="mt-8 grid items-start gap-6 motion-safe:lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)] motion-safe:lg:gap-12"
        >
          <div className="space-y-4">
            {chapters.map(({ id, phase: step, icon: Icon, title, text, label, status, tone }) => (
              <article
                id={id}
                key={step}
                data-delivery-phase={step}
                className={cn(
                  "scroll-mt-24 rounded-2xl border bg-card p-5 sm:p-7 motion-safe:lg:flex motion-safe:lg:min-h-112 motion-safe:lg:flex-col motion-safe:lg:justify-center motion-safe:lg:transition-colors",
                  phase === step && "motion-safe:lg:border-primary/45"
                )}
              >
                <div className="mb-4 flex size-10 items-center justify-center rounded-xl border bg-accent text-link">
                  <Icon aria-hidden className="size-5" />
                </div>
                <h3 className="text-2xl font-semibold tracking-tight text-balance">{title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{text}</p>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-3">
                  <span className="font-mono text-xs break-all text-muted-foreground">{label}</span>
                  <Badge variant={tone}>{status}</Badge>
                </div>
              </article>
            ))}
            <div className="motion-safe:lg:hidden">
              <DeliveryPreview phase="delivered" />
            </div>
          </div>
          <div className="hidden motion-safe:lg:sticky motion-safe:lg:top-28 motion-safe:lg:block">
            <DeliveryPreview phase={phase} />
          </div>
        </div>
        <a href="#developers" className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-link hover:underline">
          See the request that started it
          <ArrowDown aria-hidden className="size-4" />
        </a>
      </div>
    </section>
  );
}
