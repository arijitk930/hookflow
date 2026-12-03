"use client";

import { useId } from "react";
import { Activity } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { OverviewDto } from "@hookflow/shared";
import { formatCount, formatDay, formatRate } from "@/lib/overview";

const axisText = { fill: "var(--muted-foreground)", fontSize: 11 };
const compact = new Intl.NumberFormat(undefined, { notation: "compact" });
const outcomes = [
  { key: "succeeded", label: "Successful" },
  { key: "failed", label: "Failed" },
  { key: "inProgress", label: "In progress" },
] as const;

function VolumeTooltip({ active, payload }: TooltipContentProps) {
  const day = payload?.[0]?.payload as (OverviewDto["volume"][number] & { total: number }) | undefined;
  if (!active || !day) return null;

  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
      <p className="mb-1 text-muted-foreground">{formatDay(day.date)}</p>
      <p className="font-medium">{formatCount(day.total)} deliveries</p>
    </div>
  );
}

export function VolumeChart({ volume, days }: { volume: OverviewDto["volume"]; days: number }) {
  const gradientId = useId();
  const data = volume.map((day) => ({ ...day, total: day.succeeded + day.failed + day.inProgress }));

  if (!data.some(({ total }) => total > 0)) {
    return (
      <div className="my-2 grid h-48 place-content-center justify-items-center gap-2 rounded-lg border border-dashed bg-muted/25 px-4 text-center text-sm text-muted-foreground">
        <Activity aria-hidden className="size-5 text-link" />
        <p>No deliveries in the last {days} days.</p>
      </div>
    );
  }

  return (
    <>
      <div className="h-48 min-w-0 sm:h-52">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: 0 }} title="Deliveries per day">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.32} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.025} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="date"
              tickFormatter={formatDay}
              tick={axisText}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              minTickGap={12}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={(value: number) => compact.format(value)}
              tick={axisText}
              tickLine={false}
              axisLine={false}
              width={38}
            />
            <Tooltip content={VolumeTooltip} isAnimationActive={false} />
            <Area
              type="monotone"
              dataKey="total"
              name="Deliveries"
              stroke="var(--primary)"
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              dot={{ r: 2.5, fill: "var(--card)", strokeWidth: 1.5 }}
              activeDot={{ r: 4, fill: "var(--primary)", stroke: "var(--card)" }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs">
        <summary className="w-fit cursor-pointer text-link hover:underline">Show daily totals as a table</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <caption className="sr-only">Deliveries per day</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-1.5 font-medium">Day</th>
              {outcomes.map(({ key, label }) => (
                <th key={key} scope="col" className="py-1.5 pl-2 text-right font-medium">{label}</th>
              ))}
              <th scope="col" className="py-1.5 pl-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.map((day) => (
              <tr key={day.date}>
                <th scope="row" className="py-1.5 font-normal text-muted-foreground">{formatDay(day.date)}</th>
                {outcomes.map(({ key }) => (
                  <td key={key} className="py-1.5 pl-2 text-right">{formatCount(day[key])}</td>
                ))}
                <td className="py-1.5 pl-2 text-right">{formatCount(day.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

export function DeliveryStatusChart({
  totals,
  failureRate,
}: {
  totals: OverviewDto["totals"];
  failureRate: number | null;
}) {
  const finished = totals.succeeded + totals.failed;
  const successfulShare = finished ? (totals.succeeded / finished) * 100 : 0;
  const ring = finished
    ? `conic-gradient(var(--primary) 0 ${successfulShare}%, var(--chart-3) ${successfulShare}% 100%)`
    : "var(--muted)";

  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-4">
        <div aria-hidden className="relative grid size-29 shrink-0 place-items-center rounded-full sm:size-32" style={{ background: ring }}>
          <div className="grid size-[77%] content-center justify-items-center rounded-full bg-card text-center">
            <span className="text-lg font-semibold tracking-tight tabular-nums">{formatRate(totals.successRate)}</span>
            <span className="text-xs text-muted-foreground">Success</span>
          </div>
        </div>
        <dl className="min-w-36 flex-1 space-y-2.5 text-xs">
          {[
            { label: "Successful", value: totals.succeeded, rate: totals.successRate, color: "bg-primary" },
            { label: "Failed", value: totals.failed, rate: failureRate, color: "bg-chart-3" },
          ].map(({ label, value, rate, color }) => (
            <div key={label} className="flex items-center justify-between gap-2">
              <dt className="flex min-w-0 items-center gap-2">
                <span aria-hidden className={`size-2 shrink-0 rounded-[2px] ${color}`} />
                {label}
              </dt>
              <dd className="flex items-center gap-2 whitespace-nowrap tabular-nums">
                <span className="font-semibold">{formatCount(value)}</span>
                <span className="min-w-9 text-right text-muted-foreground">{formatRate(rate)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {!finished ? (
        <p className="text-center text-xs text-muted-foreground">No completed deliveries yet.</p>
      ) : totals.inProgress > 0 ? (
        <p className="text-center text-xs text-muted-foreground">{formatCount(totals.inProgress)} still in progress</p>
      ) : null}
    </div>
  );
}
