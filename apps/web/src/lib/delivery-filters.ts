import type { DeliveryStatus } from "@hookflow/shared";
import { statusMeta } from "./delivery";

/** What the Deliveries page keeps in its address. Dates are local days, YYYY-MM-DD. */
export interface DeliveryFilters {
  status?: DeliveryStatus;
  endpointId?: string;
  type?: string;
  from?: string;
  to?: string;
}

export const EVENT_TYPE_PATTERN = "[a-z0-9_\\-]+(\\.[a-z0-9_\\-]+)*";
const eventType = new RegExp(`^${EVENT_TYPE_PATTERN}$`);

function parseDay(day: string): [number, number, number] | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return;
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Rejects days that don't exist, such as 30 February
  const check = new Date(Date.UTC(year, month - 1, date));
  const real = check.getUTCMonth() === month - 1 && check.getUTCDate() === date;
  return real && year >= 1970 ? [year, month, date] : undefined;
}

/** Anyone can edit an address, so values the API would refuse are ignored. */
export function parseDeliveryFilters(params: { get(name: string): string | null }): DeliveryFilters {
  const filters: DeliveryFilters = {};
  const status = params.get("status");
  const endpointId = params.get("endpointId");
  const type = params.get("type");
  const from = params.get("from");
  const to = params.get("to");

  if (status && Object.hasOwn(statusMeta, status)) filters.status = status as DeliveryStatus;
  if (endpointId && endpointId.length <= 64) filters.endpointId = endpointId;
  if (type && type.length <= 128 && eventType.test(type)) filters.type = type;
  if (from && parseDay(from)) filters.from = from;
  if (to && parseDay(to)) filters.to = to;
  return filters;
}

/** The query string for the page's own address. Empty when nothing is filtered. */
export function filterQuery({ status, endpointId, type, from, to }: DeliveryFilters): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries({ status, endpointId, type, from, to })) {
    if (value) query.set(name, value);
  }
  return query.toString();
}

/** The API path for one page. A day runs from local midnight to the next. */
export function deliveriesPath(filters: DeliveryFilters, cursor?: string): string {
  const query = new URLSearchParams(filterQuery(filters));
  const from = filters.from && parseDay(filters.from);
  const to = filters.to && parseDay(filters.to);
  if (from) query.set("from", new Date(from[0], from[1] - 1, from[2]).toISOString());
  if (to) query.set("to", new Date(to[0], to[1] - 1, to[2], 23, 59, 59, 999).toISOString());
  if (cursor) query.set("cursor", cursor);
  return `/deliveries?${query}`;
}
