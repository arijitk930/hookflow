import { describe, expect, it } from "vitest";
import { deliveriesPath, filterQuery, parseDeliveryFilters } from "./delivery-filters";

const parse = (query: string) => parseDeliveryFilters(new URLSearchParams(query));

describe("delivery filters", () => {
  it("reads every filter from the address and writes it back", () => {
    const query = "status=FAILED&endpointId=abc&type=order.created&from=2026-01-01&to=2026-01-31";
    expect(filterQuery(parse(query))).toBe(query);
  });

  it("ignores values the API would refuse", () => {
    expect(
      parse(`status=toString&type=Order+Created&from=2026-02-30&to=yesterday&endpointId=${"x".repeat(65)}`)
    ).toEqual({});
    expect(filterQuery(parse("page=2&status="))).toBe("");
  });

  it("covers whole local days", () => {
    const query = new URL(deliveriesPath(parse("from=2026-03-05&to=2026-03-05")), "http://x")
      .searchParams;
    const from = new Date(query.get("from")!);
    const to = new Date(query.get("to")!);

    expect([from.getDate(), from.getHours(), from.getMinutes()]).toEqual([5, 0, 0]);
    expect([to.getDate(), to.getHours(), to.getMilliseconds()]).toEqual([5, 23, 999]);
  });

  it("adds the cursor for later pages", () => {
    expect(deliveriesPath({ status: "FAILED" }, "d1")).toBe("/deliveries?status=FAILED&cursor=d1");
  });
});
