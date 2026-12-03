import { describe, expect, it } from "vitest";
import { ringHalves, ringLow, ringSize, timeLeft } from "./ring";

describe("the turn's ring", () => {
  it("shows what's left, clockwise from the top: the right half first, then the left", () => {
    expect(ringHalves(1)).toEqual({ right: 0, left: 0 });
    expect(ringHalves(0.75)).toEqual({ right: 0, left: -90 });
    expect(ringHalves(0.5)).toEqual({ right: 0, left: -180 });
    expect(ringHalves(0.25)).toEqual({ right: -90, left: -180 });
    expect(ringHalves(0)).toEqual({ right: -180, left: -180 });
    expect(ringHalves(2)).toEqual(ringHalves(1));
    expect(ringHalves(-1)).toEqual(ringHalves(0));
  });

  it("goes red at a quarter of the time left or less", () => {
    expect(ringLow(timeLeft(10_000, 0, 20_000))).toBe(false);
    expect(ringLow(timeLeft(5_001, 0, 20_000))).toBe(false);
    expect(ringLow(timeLeft(5_000, 0, 20_000))).toBe(true);
    expect(ringLow(timeLeft(0, 1_000, 20_000))).toBe(true);
    expect(timeLeft(30_000, 0, 20_000)).toBe(1);
    expect(timeLeft(1, 0, 0)).toBe(0);
  });

  it("fits inside the wall's stacks, a phone's small wall included", () => {
    // A phone's wall is 44 across with stacks 4 deep; sideways it's about 79, 7 deep.
    expect(ringSize(44, 4)).toEqual({ size: 32, line: 3, font: 13 });
    const sideways = ringSize(79, 7);
    expect(sideways.size).toBe(61);
    expect(sideways.size + 2 * 7).toBeLessThanOrEqual(79);
  });
});
