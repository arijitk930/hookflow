import { describe, expect, it } from "vitest";
import { parseEventTypes } from "./format";

describe("parseEventTypes", () => {
  it("splits on commas and whitespace and drops duplicates", () => {
    expect(parseEventTypes(" order.created, order.paid\norder.created ,, ")).toEqual([
      "order.created",
      "order.paid",
    ]);
  });

  it("returns nothing for blank input", () => {
    expect(parseEventTypes("  , ")).toEqual([]);
  });
});
