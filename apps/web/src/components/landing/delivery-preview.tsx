import { ArrowDown, ArrowRight, CircleCheck, CircleDashed, Clock3, Layers2, Radio, Webhook } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { example, type DeliveryPhase } from "./delivery-example";

const phaseLabels = {
  accepted: "Event accepted",
  sending: "Sending signed requests",
  retrying: "Retry scheduled",
  delivered: "All endpoints delivered",
} satisfies Record<DeliveryPhase, string>;

const states = {
  queued: { label: "Queued", tone: "muted", icon: CircleDashed },
  sending: { label: "Sending", tone: "info", icon: Radio },
  retrying: { label: "Retry scheduled", tone: "warning", icon: Clock3 },
  succeeded: { label: "200 OK", tone: "success", icon: CircleCheck },
} as const;

function endpointState(phase: DeliveryPhase, endpoint: string) {
  if (phase === "accepted") return states.queued;
  if (phase === "sending") return states.sending;
  if (phase === "retrying" && endpoint === "Billing") return states.retrying;
  return states.succeeded;
}

export function DeliveryPreview({ phase }: { phase: DeliveryPhase }) {
  const hasAttempts = phase === "retrying" || phase === "delivered";

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-xl shadow-primary/10">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b bg-muted/40 px-4 py-3 sm:px-6">
        <span className="flex items-center gap-2 text-sm font-medium">
          <Webhook aria-hidden className="size-4 text-link" />
          Delivery log
        </span>
        <span className="text-xs text-muted-foreground">Example delivery</span>
      </div>
      <div className="p-4 sm:p-6">
        <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="min-w-0 rounded-xl border bg-background p-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Layers2 aria-hidden className="size-4 text-link" />
              Event
            </div>
            <p className="mt-1 font-mono text-sm font-medium break-all">{example.type}</p>
            <p className="mt-1 font-mono text-xs break-all text-muted-foreground">{example.eventId}</p>
          </div>
          <div aria-hidden className="flex justify-center px-1 text-link">
            <div className="relative hidden w-10 items-center sm:flex">
              <div className="h-px flex-1 bg-current opacity-50" />
              <ArrowRight className="-ml-2 size-4" />
              {phase === "sending" && (
                <span className="absolute left-0 hidden size-1.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)] motion-safe:block motion-safe:animate-[delivery-pulse_850ms_ease-out_both]" />
              )}
            </div>
            <ArrowDown className="size-4 sm:hidden" />
          </div>
          <div className="min-w-0 rounded-xl border bg-background p-3">
            <p className="text-xs text-muted-foreground">POST /api/v1/events</p>
            <p className="mt-1 text-sm font-medium text-success">202 Accepted</p>
            <p className="mt-1 text-xs text-muted-foreground">Saved before delivery</p>
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b bg-muted/40 px-3 py-2 text-xs font-medium">
            <span>Endpoints</span>
            <span key={phase} className="text-muted-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300">
              {phaseLabels[phase]}
            </span>
          </div>
          <ul className="divide-y">
            {example.endpoints.map((endpoint) => {
              const { label, tone, icon: Icon } = endpointState(phase, endpoint);
              return (
                <li
                  key={endpoint}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2.5 motion-safe:transition-colors",
                    endpoint === "Billing" && hasAttempts && "bg-accent/55"
                  )}
                >
                  <span className="text-sm font-medium">{endpoint}</span>
                  <Badge key={label} variant={tone} className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300">
                    <Icon aria-hidden />
                    {label}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-4 min-h-29 rounded-xl border bg-background px-3 py-2.5">
          <p className="text-xs font-medium">Billing attempt history</p>
          {hasAttempts ? (
            <ol key={phase} className="mt-2 space-y-1.5 text-xs motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-300">
              <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-muted-foreground">Attempt 1 · 126 ms</span>
                <span className="font-mono text-destructive">503 Unavailable</span>
              </li>
              {phase === "retrying" ? (
                <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-muted-foreground">Next attempt</span>
                  <span className="font-mono text-warning">About 5 s</span>
                </li>
              ) : (
                <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-muted-foreground">Attempt 2 · 98 ms</span>
                  <span className="font-mono text-success">200 OK</span>
                </li>
              )}
            </ol>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Attempts appear here as the receiver replies.</p>
          )}
        </div>
      </div>
    </div>
  );
}
