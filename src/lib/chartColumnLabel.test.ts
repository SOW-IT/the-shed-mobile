import { describe, expect, it } from "vitest";
import { chartColumnLabel } from "./chartColumnLabel";

describe("chartColumnLabel", () => {
  it("reads a single unlabelled value after the title", () => {
    expect(chartColumnLabel("2025", [{ label: "", value: 42 }])).toBe("2025: 42");
  });

  it("reads each series with its value", () => {
    expect(
      chartColumnLabel("Week 3", [
        { label: "Members", value: 12 },
        { label: "Visitors", value: "3" },
      ])
    ).toBe("Week 3: Members 12, Visitors 3");
  });

  it("says when a column has nothing in it", () => {
    expect(chartColumnLabel("Week 4", [])).toBe("Week 4: no data");
  });
});
