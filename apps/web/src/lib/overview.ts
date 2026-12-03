import { routes } from "./routes";
import type { EndpointHealth, OverviewDto } from "@hookflow/shared";
import { filterQuery, type DeliveryFilters } from "./delivery-filters";

export const RANGES = [7, 30] as const;
export type Range = (typeof RANGES)[number];

export const healthMeta = {
  HEALTHY: { label: "Healthy", tone: "success" },
  DEGRADED: { label: "Degraded", tone: "warning" },
  FAILING: { label: "Failing", tone: "danger" },
  NO_DATA: { label: "No data", tone: "muted" },
  PAUSED: { label: "Paused", tone: "muted" },
} as const satisfies Record<EndpointHealth, { label: string; tone: string }>;

/** The API path, with days counted in the browser's own time zone. */
export function overviewPath(days: Range, timeZone: string): string {
  return `/analytics/overview?${new URLSearchParams({ days: String(days), timeZone })}`;
}

/** The deliveries list showing the same days as the overview, so the counts agree. */
export function deliveriesLink(
  { from, to }: OverviewDto["range"],
  filters: Pick<DeliveryFilters, "status" | "endpointId"> = {}
): string {
  return `${routes.deliveries}?${filterQuery({ ...filters, from, to })}`;
}

const count = new Intl.NumberFormat();

export const formatCount = (value: number) => count.format(value);

/** A dash where there is nothing to measure, which is not the same as zero. */
export const formatRate = (rate: number | null) => (rate === null ? "—" : `${rate}%`);

export function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

// A day name has no time of its own, so it is read and printed in the same zone
const day = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

/** "2026-11-30" as a short date, such as "Nov 30". */
export const formatDay = (date: string) => day.format(new Date(`${date}T00:00:00Z`));
