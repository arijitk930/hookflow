import { describe, expect, it } from "vitest";
import { dayIn, daysEnding, isTimeZone } from "./calendar.js";

describe("isTimeZone", () => {
  it.each(["UTC", "Asia/Kolkata", "Asia/Calcutta", "America/Argentina/Buenos_Aires", "Etc/GMT+5"])(
    "accepts %s",
    (name) => expect(isTimeZone(name)).toBe(true)
  );

  it.each(["", "IST", "EST", "+05:30", "UTC+5", "Mars/Olympus", "Asia/Kolkata'; --"])(
    "refuses %j",
    (name) => expect(isTimeZone(name)).toBe(false)
  );
});

describe("dayIn", () => {
  const moment = new Date("2026-11-30T21:00:00Z");

  it("names the day in that zone", () => {
    expect(dayIn("UTC", moment)).toBe("2026-11-30");
    expect(dayIn("Asia/Kolkata", moment)).toBe("2026-12-01");
    expect(dayIn("America/Los_Angeles", moment)).toBe("2026-11-30");
  });
});

describe("daysEnding", () => {
  it("counts back across months and years, oldest first", () => {
    expect(daysEnding("2026-01-02", 4)).toEqual([
      "2025-12-30",
      "2025-12-31",
      "2026-01-01",
      "2026-01-02",
    ]);
    expect(daysEnding("2028-03-01", 2)).toEqual(["2028-02-29", "2028-03-01"]);
  });
});
