import { describe, expect, it } from "vitest";
import { fitsAt, fitSize, textWidth } from "./spotOnFit";
import { SPOT_ON_PAIRS } from "./spotOnPairs";

/** A scale's box on the smallest phone the app runs on (iPhone SE, 320 pt wide): half the row, less padding. */
const SMALLEST_BOX = (320 - 40 - 10) / 2 - 24;
const SIZES = { max: 22, min: 13 };

describe("Spot On's scale words", () => {
  it("never breaks a word: Undercooked shrinks rather than wrap mid-word", () => {
    const size = fitSize("Undercooked", 100, SIZES);
    expect(textWidth("Undercooked", size)).toBeLessThanOrEqual(100);
    expect(size).toBeLessThan(SIZES.max);
    expect(fitSize("Undercooked", 160, SIZES)).toBe(SIZES.max);
  });

  it("wraps at spaces onto two lines before it shrinks", () => {
    expect(fitSize("Great small-group icebreaker", 150, SIZES)).toBeGreaterThan(SIZES.min);
    expect(fitsAt("Great small-group icebreaker", 150, fitSize("Great small-group icebreaker", 150, SIZES))).toBe(true);
    expect(fitsAt("Great small-group icebreaker", 150, 22, 1)).toBe(false);
  });

  it("fits every scale's words in the smallest box above the smallest size", () => {
    const tight = SPOT_ON_PAIRS.flat().filter((word) => !fitsAt(word, SMALLEST_BOX, SIZES.min));
    expect(tight).toEqual([]);
  });

  it("gives the smallest size when there's no room, and for no words", () => {
    expect(fitSize("Undercooked", 20, SIZES)).toBe(SIZES.min);
    expect(fitSize("   ", 100, SIZES)).toBe(SIZES.min);
    expect(fitSize("Hot", 0, SIZES)).toBe(SIZES.min);
  });
});
