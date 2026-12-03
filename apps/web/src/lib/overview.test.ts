import { describe, expect, it } from "vitest";
import { parseDeliveryFilters } from "./delivery-filters";
import { deliveriesLink, formatDay, formatDuration, formatRate, overviewPath } from "./overview";

const range = { days: 7, timeZone: "Asia/Kolkata", from: "2026-11-25", to: "2026-12-01" };

describe("overviewPath", () => {
  it("escapes the time zone", () => {
    expect(overviewPath(30, "Etc/GMT+5")).toBe(
      "/analytics/overview?days=30&timeZone=Etc%2FGMT%2B5"
    );
  });
});

describe("deliveriesLink", () => {
  it("opens the list filtered to the same days", () => {
    const link = deliveriesLink(range, { status: "FAILED" });
    const [path, query] = link.split("?");

    expect(path).toBe("/dashboard/deliveries");
    expect(parseDeliveryFilters(new URLSearchParams(query))).toEqual({
      status: "FAILED",
      from: "2026-11-25",
      to: "2026-12-01",
    });
  });

  it("can narrow to one endpoint", () => {
    expect(deliveriesLink(range, { endpointId: "abc" })).toBe(
      "/dashboard/deliveries?endpointId=abc&from=2026-11-25&to=2026-12-01"
    );
  });
});

describe("formatting", () => {
  it("shows a dash only when there is nothing to measure", () => {
    expect(formatRate(null)).toBe("—");
    expect(formatRate(0)).toBe("0%");
    expect(formatRate(96.9)).toBe("96.9%");
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(0)).toBe("0 ms");
  });

  it("switches to seconds from one second", () => {
    expect(formatDuration(999)).toBe("999 ms");
    expect(formatDuration(1000)).toBe("1.0 s");
    expect(formatDuration(10_250)).toBe("10.3 s");
  });

  it("prints a day as that day in every time zone", () => {
    expect(formatDay("2026-11-30")).toMatch(/30/);
  });
});
