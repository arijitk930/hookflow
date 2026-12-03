"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CheckCircle2, CircleDashed, LoaderCircle, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/**
 * An illustration of one event fanning out to three endpoints. The names and
 * numbers are made up for the picture; nothing here is live data.
 */
type Phase = "pending" | "sending" | "retrying" | "done";
const endpoints = [
  { name: "Orders service", retry: false },
  { name: "Billing", retry: true },
  { name: "Notifications", retry: false },
];
// Each step of the loop: how far along each endpoint is
const steps: Phase[][] = [
  ["pending", "pending", "pending"],
  ["sending", "sending", "pending"],
  ["done", "retrying", "sending"],
  ["done", "sending", "done"],
  ["done", "done", "done"],
];

const phaseView = {
  pending: { label: "Pending", variant: "info", icon: CircleDashed },
  sending: { label: "Sending", variant: "info", icon: LoaderCircle },
  retrying: { label: "Retrying in 30s", variant: "warning", icon: RefreshCw },
  done: { label: "Succeeded", variant: "success", icon: CheckCircle2 },
} as const;

export function HeroPreview() {
  const reduce = useReducedMotion();
  // Starts on the finished state, so the server render, a reduced-motion visit and the first paint all agree
  const [step, setStep] = useState(steps.length - 1);

  useEffect(() => {
    if (reduce) return;
    const delay = step === steps.length - 1 ? 3200 : 1100;
    const timer = setTimeout(() => setStep((s) => (s + 1) % steps.length), delay);
    return () => clearTimeout(timer);
  }, [step, reduce]);

  const phases = steps[step];

  return (
    <div
      className="relative mx-auto w-full max-w-xl"
      role="img"
      aria-label="Illustration: one order.created event delivered to three endpoints, with one retry before it succeeds"
    >
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-primary/20 blur-3xl" aria-hidden />
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-primary/10">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3" aria-hidden>
          <span className="size-2.5 rounded-full bg-destructive/70" />
          <span className="size-2.5 rounded-full bg-warning/70" />
          <span className="size-2.5 rounded-full bg-success/70" />
          <span className="ml-3 text-xs text-muted-foreground">Illustrative example</span>
        </div>
        <div className="space-y-4 p-5" aria-hidden>
          <div className="rounded-xl border border-border bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Event received</p>
            <p className="mt-1 font-mono text-sm font-medium">order.created</p>
            <pre className="mt-2 overflow-hidden font-mono text-xs text-ellipsis text-muted-foreground">{`{ "orderId": "ord_1042", "total": 4900 }`}</pre>
          </div>
          <div className="ml-6 space-y-2 border-l border-dashed border-border pl-6">
            {endpoints.map((endpoint, i) => {
              const phase = phases[i];
              const view = phaseView[phase];
              const Icon = view.icon;
              return (
                <div
                  key={endpoint.name}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{endpoint.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {phase === "retrying" ? "Attempt 1 failed: HTTP 503" : phase === "done" && endpoint.retry ? "Succeeded on attempt 2" : "Signed with HMAC-SHA256"}
                    </p>
                  </div>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={phase}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.18 }}
                    >
                      <Badge variant={view.variant} className="h-6 gap-1.5 px-2.5">
                        <Icon className={phase === "sending" ? "animate-spin" : undefined} />
                        {view.label}
                      </Badge>
                    </motion.div>
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
