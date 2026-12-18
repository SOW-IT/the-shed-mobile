import { describe, expect, it } from "vitest";
import { chartColumnA11y, chartColumnLabel } from "./chartColumnLabel";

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

describe("chartColumnA11y", () => {
  const column = { title: "Week 3", rows: [{ label: "Members", value: 12 }] };

  it("hides the columns in the small card, where the card is the button", () => {
    for (const web of [false, true]) {
      expect(chartColumnA11y({ ...column, fullscreen: false, selected: true, web })).toEqual({
        accessible: false,
      });
    }
  });

  it("makes each full-screen column a button that reads its values", () => {
    for (const web of [false, true]) {
      expect(chartColumnA11y({ ...column, fullscreen: true, selected: false, web })).toMatchObject({
        accessible: true,
        accessibilityRole: "button",
        accessibilityLabel: "Week 3: Members 12",
      });
    }
  });

  it("says a column is open with the selected trait on iOS", () => {
    const props = chartColumnA11y({ ...column, fullscreen: true, selected: true, web: false });
    expect(props).toMatchObject({ accessibilityState: { selected: true } });
    expect(props).not.toHaveProperty("aria-pressed");
  });

  it("says a column is open with aria-pressed on web, never aria-selected on a button", () => {
    const open = chartColumnA11y({ ...column, fullscreen: true, selected: true, web: true });
    const shut = chartColumnA11y({ ...column, fullscreen: true, selected: false, web: true });
    expect(open).toMatchObject({ "aria-pressed": true });
    expect(shut).toMatchObject({ "aria-pressed": false });
    expect(open).not.toHaveProperty("accessibilityState");
  });
});
