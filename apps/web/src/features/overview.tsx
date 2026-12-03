"use client";

import { routes } from "@/lib/routes";
import { useCallback, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  CircleCheck,
  CircleDashed,
  CirclePause,
  CircleX,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import type { DeliverySummaryDto, EndpointHealth, OverviewDto, Page } from "@hookflow/shared";
import { api } from "@/lib/api";
import {
  deliveriesLink,
  formatCount,
  formatDuration,
  formatRate,
  healthMeta,
  overviewPath,
  RANGES,
  type Range,
} from "@/lib/overview";
import { useResource } from "@/lib/use-resource";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorMessage, Loading } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";
import { DeliveryRow } from "./delivery-row";
import { SetupChecklist } from "./setup-checklist";
import { VolumeChart } from "./volume-chart";

const RECENT = 5;

export function Overview() {
  const [days, setDays] = useState<Range>(7);
  const load = useCallback(
    async (signal: AbortSignal) => {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      const [stats, recent] = await Promise.all([
        api<OverviewDto>(overviewPath(days, timeZone), { signal }),
        api<Page<DeliverySummaryDto>>(`/deliveries?limit=${RECENT}`, { signal }),
      ]);
      return { stats, recent: recent.items };
    },
    [days]
  );
  const { data, error, reload, settled } = useResource(load);
  // The load being waited for after a press of Refresh
  const [asked, setAsked] = useState<number>();

  const fresh = data && !data.stats.hasDeliveries;
  // Old figures stay on screen, faded, until the chosen range arrives
  const stale = data && data.stats.range.days !== days;

  function refresh() {
    setAsked(settled);
    reload();
  }

  return (
    <>
      <PageHeader
        title="Overview"
        description={
          fresh
            ? "Get your first webhook delivered."
            : "How your webhooks are being delivered."
        }
        action={
          <Button variant="secondary" onClick={refresh} busy={asked === settled}>
            <RefreshCw size={15} aria-hidden />
            Refresh
          </Button>
        }
      />

      <div className="space-y-6">
        {error && <ErrorMessage onRetry={refresh}>{error}</ErrorMessage>}
        {!data && !error && <Loading />}
        {fresh && <SetupChecklist />}
        {data && !fresh && (
          <>
            <div role="group" aria-label="Time range" className="flex flex-wrap items-center gap-2">
              {RANGES.map((range) => (
                <button
                  key={range}
                  type="button"
                  aria-pressed={days === range}
                  onClick={() => setDays(range)}
                  className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted aria-pressed:border-primary/60 aria-pressed:bg-accent aria-pressed:text-foreground"
                >
                  Last {range} days
                </button>
              ))}
              <p className="text-xs text-muted-foreground sm:ml-2">
                Events received in this period, including today
              </p>
            </div>

            <div
              aria-busy={stale || undefined}
              className={`space-y-6 transition-opacity ${stale ? "opacity-60" : ""}`}
            >
              <Statistics stats={data.stats} />
            </div>

            <Section
              title="Recent deliveries"
              note="The latest, whatever the period"
              action={
                <Link href={routes.deliveries} className="text-sm text-link hover:underline">
                  View all
                </Link>
              }
            >
              <Card>
                <ul aria-label="Recent deliveries" className="divide-y divide-border">
                  {data.recent.map((delivery) => (
                    <DeliveryRow key={delivery.id} delivery={delivery} />
                  ))}
                </ul>
              </Card>
            </Section>
          </>
        )}
      </div>
    </>
  );
}

function Statistics({ stats }: { stats: OverviewDto }) {
  const { range, totals, response, volume, endpoints } = stats;
  const finished = totals.succeeded + totals.failed;
  const missed = response.unansweredAttempts;

  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Total deliveries"
          value={formatCount(totals.total)}
          href={deliveriesLink(range)}
        >
          {formatCount(totals.inProgress)} still in progress
        </Stat>
        <Stat label="Success rate" value={formatRate(totals.successRate)}>
          {finished
            ? `${formatCount(totals.succeeded)} of ${formatCount(finished)} finished deliveries`
            : "No delivery has finished"}
        </Stat>
        <Stat
          label="Failed deliveries"
          value={formatCount(totals.failed)}
          href={deliveriesLink(range, { status: "FAILED" })}
        >
          Gave up after all attempts
        </Stat>
        <Stat label="Average response time" value={formatDuration(response.averageMs)}>
          {formatCount(response.answeredAttempts)} answered{" "}
          {response.answeredAttempts === 1 ? "attempt" : "attempts"}
          {missed > 0 && (
            <span className="mt-1 block text-warning">
              {formatCount(missed)} {missed === 1 ? "attempt" : "attempts"} got no response
            </span>
          )}
        </Stat>
      </dl>

      <Section title="Delivery volume" note={`Per day, ${range.timeZone} time`}>
        <Card className="p-5">
          {totals.total ? (
            <VolumeChart volume={volume} />
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No deliveries in the last {range.days} days.
            </p>
          )}
        </Card>
      </Section>

      <Section title="Endpoint health">
        <Card>
          {endpoints.length ? (
            <ul aria-label="Endpoint health" className="divide-y divide-border">
              {endpoints.map((endpoint) => (
                <li key={endpoint.id}>
                  <Link
                    href={deliveriesLink(range, { endpointId: endpoint.id })}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-muted/40"
                  >
                    <span className="w-full min-w-0 text-sm font-medium break-all sm:w-auto sm:flex-1">
                      {endpoint.name}
                    </span>
                    <HealthBadge health={endpoint.health} />
                    <span className="text-sm text-muted-foreground">
                      {formatCount(endpoint.succeeded)} succeeded · {formatCount(endpoint.failed)}{" "}
                      failed · {formatCount(endpoint.inProgress)} in progress
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {endpoint.averageResponseMs === null
                        ? "No response time"
                        : `${formatDuration(endpoint.averageResponseMs)} average`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">
              You have no endpoints.{" "}
              <Link href={routes.endpoints} className="text-link hover:underline">
                Add one
              </Link>
              .
            </p>
          )}
        </Card>
        <p className="mt-2 text-xs text-muted-foreground">
          Of finished deliveries, healthy means 95% or more succeeded, degraded 50% or more, and
          failing less than that.
        </p>
      </Section>
    </>
  );
}

function Stat({
  label,
  value,
  href,
  children,
}: {
  label: string;
  value: string;
  /** Where the deliveries behind the number are listed */
  href?: string;
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-2 text-3xl font-semibold">
        {href ? (
          <Link
            href={href}
            aria-label={`${label}: ${value}. View these deliveries`}
            className="underline decoration-primary/50 decoration-2 underline-offset-4 hover:text-link"
          >
            {value}
          </Link>
        ) : (
          value
        )}
      </dd>
      <dd className="mt-2 text-xs text-muted-foreground">{children}</dd>
    </Card>
  );
}

const healthIcons = {
  HEALTHY: CircleCheck,
  DEGRADED: TriangleAlert,
  FAILING: CircleX,
  NO_DATA: CircleDashed,
  PAUSED: CirclePause,
} satisfies Record<EndpointHealth, unknown>;

/** An icon and a word, so the state never rests on colour alone. */
function HealthBadge({ health }: { health: EndpointHealth }) {
  const Icon = healthIcons[health];
  return (
    <Badge variant={healthMeta[health].tone}>
      <Icon size={13} className="mr-1.5 self-center" aria-hidden />
      {healthMeta[health].label}
    </Badge>
  );
}

function Section({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <h2 className="font-semibold">{title}</h2>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}
