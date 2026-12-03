"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { CalendarDays, CircleCheck, CircleX, Layers2, RefreshCw, Send, type LucideIcon } from "lucide-react";
import type { DeliverySummaryDto, OverviewDto, Page } from "@hookflow/shared";
import { ErrorMessage, Loading } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { deliveriesLink, formatCount, formatDuration, formatRate, healthMeta, overviewPath, RANGES, type Range } from "@/lib/overview";
import { routes } from "@/lib/routes";
import { useResource } from "@/lib/use-resource";
import { cn } from "@/lib/utils";
import { QuickActions, RecentDeliveries } from "./overview-activity";
import { DeliveryStatusChart, VolumeChart } from "./overview-charts";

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
  const [asked, setAsked] = useState<number>();
  const rangeLoading = Boolean(data && data.stats.range.days !== days && !error);

  function refresh() {
    setAsked(settled);
    reload();
  }

  return (
    <>
      <header className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">Track webhook activity, delivery outcomes, and endpoint health.</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Select value={String(days)} onValueChange={(value) => {
            const range = RANGES.find((candidate) => String(candidate) === value);
            if (range) setDays(range);
          }}>
            <SelectTrigger aria-label="Time range" className="gap-2 bg-card">
              <CalendarDays aria-hidden className="size-4 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              {RANGES.map((range) => <SelectItem key={range} value={String(range)}>Last {range} days</SelectItem>)}
            </SelectContent>
          </Select>
          <Button onClick={refresh} busy={asked === settled} className="hover:bg-[color-mix(in_oklch,var(--primary)_90%,black)]">
            <RefreshCw aria-hidden /> Refresh
          </Button>
        </div>
      </header>

      <div className="space-y-4">
        {error && <ErrorMessage onRetry={refresh}>{error}</ErrorMessage>}
        {!data && !error && <Loading />}
        {data && (
          <>
            <OverviewStatistics stats={data.stats} rangeLoading={rangeLoading} />
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
              <RecentDeliveries deliveries={data.recent} />
              <QuickActions hasActiveEndpoint={data.stats.endpoints.some(({ health }) => health !== "PAUSED")} />
            </div>
            {(data.stats.endpoints.length > 0 || data.stats.hasDeliveries) && (
              <EndpointHealth stats={data.stats} rangeLoading={rangeLoading} />
            )}
          </>
        )}
      </div>
    </>
  );
}

function OverviewStatistics({ stats, rangeLoading }: { stats: OverviewDto; rangeLoading: boolean }) {
  const { range, totals, volume, endpoints } = stats;
  const pausedCount = endpoints.filter(({ health }) => health === "PAUSED").length;
  const failedRate = totals.successRate === null ? null : Math.round((100 - totals.successRate) * 10) / 10;
  return (
    <div
      aria-busy={rangeLoading || undefined}
      className={cn("space-y-4 motion-safe:transition-opacity", rangeLoading && "opacity-70")}
    >
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total deliveries"
          value={totals.total}
          icon={Send}
          href={deliveriesLink(range)}
          note={totals.inProgress ? `${formatCount(totals.inProgress)} in progress` : undefined}
          highlighted
        />
        <MetricCard
          label="Successful"
          value={totals.succeeded}
          icon={CircleCheck}
          href={deliveriesLink(range, { status: "SUCCEEDED" })}
          note={totals.successRate === null ? undefined : formatRate(totals.successRate)}
          tone="success"
        />
        <MetricCard
          label="Failed"
          value={totals.failed}
          icon={CircleX}
          href={deliveriesLink(range, { status: "FAILED" })}
          note={failedRate === null ? undefined : formatRate(failedRate)}
          tone="danger"
        />
        <MetricCard
          label="Active endpoints"
          value={endpoints.length - pausedCount}
          icon={Layers2}
          href={routes.endpoints}
          note={pausedCount ? `${formatCount(pausedCount)} paused` : undefined}
        />
      </dl>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <Card className="min-w-0 p-4">
          <h2 className="font-semibold tracking-tight">Deliveries over time</h2>
          <p className="mt-0.5 mb-3 text-xs text-muted-foreground">Delivery volume by event date in {range.timeZone}.</p>
          <VolumeChart volume={volume} days={range.days} />
        </Card>
        <Card className="flex min-w-0 flex-col gap-3 p-4">
          <div>
            <h2 className="font-semibold tracking-tight">Delivery status</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Outcomes for completed deliveries.</p>
          </div>
          <DeliveryStatusChart totals={totals} failureRate={failedRate} />
        </Card>
      </div>
    </div>
  );
}

const metricIconTone = {
  neutral: "bg-accent text-link",
  success: "bg-success/15 text-success",
  danger: "bg-destructive/15 text-destructive",
};

function MetricCard({
  label, value, icon: Icon, href, note, tone = "neutral", highlighted,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  href: string;
  note?: string;
  tone?: keyof typeof metricIconTone;
  highlighted?: boolean;
}) {
  const count = formatCount(value);
  return (
    <Card className={cn("relative min-w-0 py-3 pr-3 pl-14", highlighted && "ring-primary/25")}>
      <dt className="text-sm font-medium">
        <span aria-hidden className={cn("absolute top-1/2 left-3 grid size-8 -translate-y-1/2 place-items-center rounded-full", metricIconTone[tone])}>
          <Icon className="size-4" />
        </span>
        {label}
      </dt>
      <dd className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <Link href={href} aria-label={`${label}: ${count}`} className="text-xl font-semibold tracking-tight tabular-nums hover:text-link hover:underline">
          {count}
        </Link>
        {note && <Badge variant={tone === "neutral" ? "muted" : tone}>{note}</Badge>}
      </dd>
    </Card>
  );
}

function EndpointHealth({ stats, rangeLoading }: { stats: OverviewDto; rangeLoading: boolean }) {
  const { endpoints, range, response } = stats;
  return (
    <Card className="min-w-0 p-4" aria-busy={rangeLoading || undefined}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold tracking-tight">Endpoint health</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Healthy at 95% success or higher, degraded from 50% to below 95%, and failing below 50%.
          </p>
        </div>
        <div className="text-xs text-muted-foreground">
          <p>Average response <strong className="font-semibold text-foreground">{formatDuration(response.averageMs)}</strong></p>
          <p className="mt-0.5">
            {formatCount(response.answeredAttempts)} answered · {formatCount(response.unansweredAttempts)} without a response
          </p>
        </div>
      </div>
      {endpoints.length > 0 && (
        <ul aria-label="Endpoint health" className="mt-3 divide-y border-t">
          {endpoints.map((endpoint) => {
            const { label, tone } = healthMeta[endpoint.health];
            return (
              <li key={endpoint.id}>
                <Link
                  href={deliveriesLink(range, { endpointId: endpoint.id })}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm hover:bg-muted/40"
                >
                  <span className="min-w-0 flex-1 font-medium break-all">{endpoint.name}</span>
                  <Badge variant={tone}>{label}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatCount(endpoint.succeeded)} succeeded · {formatCount(endpoint.failed)} failed · {formatCount(endpoint.inProgress)} in progress
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {endpoint.averageResponseMs === null ? "No response time" : `${formatDuration(endpoint.averageResponseMs)} average`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
