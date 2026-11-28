/** Splits free text into unique event types. The API validates each one. */
export function parseEventTypes(input: string): string[] {
  return [...new Set(input.split(/[\s,]+/).filter(Boolean))];
}

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const precise = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

/** With seconds, for attempts that are only moments apart. */
export function formatPreciseTime(iso: string): string {
  return precise.format(new Date(iso));
}

export function formatDateTime(iso: string | null): string {
  return iso ? dateTime.format(new Date(iso)) : "Never";
}
