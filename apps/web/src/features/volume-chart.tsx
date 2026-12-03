"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type TooltipContentProps,
} from "recharts";
import type { OverviewDto } from "@hookflow/shared";
import { formatCount, formatDay } from "@/lib/overview";

type Day = OverviewDto["volume"][number];

/*
 * Bottom of each column first. The colours were checked together against the card
 * background for colour-blind separation; the legend, tooltip and table mean
 * colour is never the only way to tell the series apart.
 */
const SERIES = [
  { key: "succeeded", label: "Succeeded", color: "var(--chart-1)" },
  { key: "inProgress", label: "In progress", color: "var(--chart-2)" },
  { key: "failed", label: "Failed", color: "var(--chart-3)" },
] as const;

type Key = (typeof SERIES)[number]["key"];

const MAX_BAR = 24;
const GAP = 2;
const CORNER = 4;
const AXIS_TEXT = { fill: "var(--muted-foreground)", fontSize: 12 };

const compact = new Intl.NumberFormat(undefined, { notation: "compact" });

/** One part of a column: a gap below the part above it, a rounded end on the top one. */
function segment(index: number) {
  return function Segment({ x, y, width, height, payload }: BarShapeProps) {
    const day = payload as Day;
    if (!day[SERIES[index]!.key]) return <g />;

    const top = !SERIES.slice(index + 1).some((above) => day[above.key]);
    const bottom = y + height;
    // A single failure among thousands must still be visible
    const size = Math.max(height - (top ? 0 : GAP), GAP);
    const start = bottom - size;
    const radius = top ? Math.min(CORNER, size, width / 2) : 0;

    return (
      <path
        fill={SERIES[index]!.color}
        d={`M${x},${bottom} V${start + radius} Q${x},${start} ${x + radius},${start} H${x + width - radius} Q${x + width},${start} ${x + width},${start + radius} V${bottom} Z`}
      />
    );
  };
}

const shapes = SERIES.map((_, index) => segment(index));

function DayTooltip({ active, payload }: TooltipContentProps) {
  const day = payload?.[0]?.payload as Day | undefined;
  if (!active || !day) return null;

  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2 text-xs shadow-xl">
      <p className="mb-1.5 text-muted-foreground">{formatDay(day.date)}</p>
      {SERIES.map(({ key, label, color }) => (
        <p key={key} className="flex items-center gap-2 py-0.5">
          <span className="h-0.5 w-3" style={{ background: color }} aria-hidden />
          <span className="font-semibold text-foreground">{formatCount(day[key])}</span>
          <span className="text-muted-foreground">{label}</span>
        </p>
      ))}
    </div>
  );
}

/** Deliveries per day, stacked by outcome, with the same figures as a table. */
export function VolumeChart({ volume }: { volume: Day[] }) {
  return (
    <>
      <ul aria-label="Legend" className="mb-4 flex flex-wrap gap-x-5 gap-y-1">
        {SERIES.map(({ key, label, color }) => (
          <li key={key} className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} aria-hidden />
            {label}
          </li>
        ))}
      </ul>

      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={volume}
            margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
            title="Deliveries per day"
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="date"
              tickFormatter={formatDay}
              tick={AXIS_TEXT}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              minTickGap={16}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={(value: number) => compact.format(value)}
              tick={AXIS_TEXT}
              tickLine={false}
              axisLine={false}
              width={40}
            />
            <Tooltip content={DayTooltip} cursor={{ fill: "var(--muted)", fillOpacity: 0.5, stroke: "none" }} isAnimationActive={false} />
            {SERIES.map(({ key, label }, index) => (
              <Bar
                key={key}
                dataKey={key satisfies Key}
                name={label}
                stackId="deliveries"
                maxBarSize={MAX_BAR}
                shape={shapes[index]}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-link">Show as table</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left tabular-nums">
            <caption className="sr-only">Deliveries per day</caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-1.5 pr-3 font-medium">
                  Day
                </th>
                {SERIES.map(({ key, label }) => (
                  <th key={key} scope="col" className="py-1.5 pl-3 text-right font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {volume.map((day) => (
                <tr key={day.date}>
                  <th scope="row" className="py-1.5 pr-3 font-normal text-muted-foreground">
                    {formatDay(day.date)}
                  </th>
                  {SERIES.map(({ key }) => (
                    <td key={key} className="py-1.5 pl-3 text-right">
                      {formatCount(day[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
