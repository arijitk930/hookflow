/** Splits free text into unique event types. The API validates each one. */
export function parseEventTypes(input: string): string[] {
  return [...new Set(input.split(/[\s,]+/).filter(Boolean))];
}

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatDateTime(iso: string | null): string {
  return iso ? dateTime.format(new Date(iso)) : "Never";
}
