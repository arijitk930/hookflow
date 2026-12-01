/**
 * Calendar days, written YYYY-MM-DD, in a named time zone. Only the day names are
 * worked out here; PostgreSQL decides when each one starts and ends.
 */

/**
 * "UTC" or a region name such as "Asia/Kolkata". Offsets and abbreviations are
 * refused: PostgreSQL reads "+05:30" as west of Greenwich, and "IST" is ambiguous.
 */
export function isTimeZone(name: string): boolean {
  if (name !== "UTC" && !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){1,2}$/.test(name)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** The day it is in `timeZone` at the given moment. */
export function dayIn(timeZone: string, moment: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(moment);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** `count` consecutive days ending with `last`, oldest first. */
export function daysEnding(last: string, count: number): string[] {
  const [year, month, day] = last.split("-").map(Number) as [number, number, number];
  // Counted in UTC, where every day is 24 hours long
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(year, month - 1, day - (count - 1 - i))).toISOString().slice(0, 10)
  );
}
