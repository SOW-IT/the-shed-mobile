import { describe, expect, it } from "vitest";
import { endSize, fitsAt, fitSize, nameSize, textWidth } from "./spotOnFit";
import { NAME_MAX } from "./partyPlayers";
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

describe("a scale word's size with the phone's text size", () => {
  it("fits as drawn, scaled up by Larger Text, without breaking a word", () => {
    for (const fontScale of [1, 1.2, 1.35]) {
      const size = endSize("Undercooked", 110, fontScale, false);
      // What the phone draws is the size set times its text size.
      expect(fitsAt("Undercooked", 110, size * fontScale, 1)).toBe(true);
    }
    // Without the text size in the sum it would be drawn 20% too wide and break.
    expect(fitsAt("Undercooked", 110, fitSize("Undercooked", 110, { max: 22, min: 13 }) * 1.2, 1)).toBe(false);
  });

  it("starts from the small dial's smaller size, and treats no text size as 1", () => {
    expect(endSize("Hot", 200, 1, true)).toBe(18);
    expect(endSize("Hot", 200, 1, false)).toBe(22);
    expect(endSize("Hot", 200, 0, false)).toBe(22);
  });

  it("fits every scale's words in the smallest box at the largest Larger Text step", () => {
    const tight = SPOT_ON_PAIRS.flat().filter((word) => !fitsAt(word, SMALLEST_BOX, endSize(word, SMALLEST_BOX, 1.35, false) * 1.35));
    expect(tight).toEqual([]);
  });

  it("fits the pass screen's name to its band: a short one at full size, the longest whole, never broken", () => {
    expect(nameSize("Sam", 335)).toBe(52);
    // Every name up to the longest, of the widest letter, on the bands of the phones and windows the turn runs on (320 wide less margins is 280).
    for (const width of [280, 320, 335, 362, 520])
      for (const name of ["W".repeat(NAME_MAX), "W".repeat(8), "Grandma Josephine", `${"W".repeat(7)} ${"W".repeat(8)}`]) {
        const size = nameSize(name, width);
        expect(fitsAt(name, width, size, 2)).toBe(true);
        expect(size).toBeGreaterThan(14);
      }
    expect(nameSize("W".repeat(NAME_MAX), 335)).toBeLessThan(52);
  });

});
