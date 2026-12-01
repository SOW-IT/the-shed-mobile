import { describe, expect, test } from "vitest";
import { cardPlayingLines, fittingLine } from "./playingCard";

describe("who's playing, on a game's card", () => {
  test("nobody: no line", () => {
    expect(cardPlayingLines([], 0)).toEqual([]);
    expect(cardPlayingLines(["Sam"], 0)).toEqual([]);
  });

  test("one: their name", () => {
    expect(cardPlayingLines(["Sam"], 1)).toEqual(["Sam is playing", "Sam"]);
  });

  test("two: both names, then the second as a count", () => {
    expect(cardPlayingLines(["Sam", "Alex"], 2)).toEqual(["Sam and Alex are playing", "Sam and Alex", "Sam and 1 other", "Sam +1"]);
  });

  test("three or more: the newest, then how many others", () => {
    expect(cardPlayingLines(["Sam", "Alex", "Jo"], 5)).toEqual(["Sam and 4 others are playing", "Sam and 4 others", "Sam +4"]);
  });

  test("a count cut off at the scan limit says so", () => {
    expect(cardPlayingLines(["Sam", "Alex", "Jo"], 50, true)[0]).toBe("Sam and 49+ others are playing");
  });

  test("one seen before the scan limit: their name, never a count of zero others", () => {
    expect(cardPlayingLines(["Sam"], 1, true)).toEqual(["Sam is playing", "Sam"]);
  });

  test("two counted but only one name sent: a count", () => {
    expect(cardPlayingLines(["Sam"], 2)[0]).toBe("Sam and 1 other are playing");
  });
});

describe("the line that fits", () => {
  const lines = ["Abel S. and Bree S. are playing", "Abel S. and Bree S.", "Abel S. and 1 other", "Abel S. +1"];

  test("the whole sentence when there's room", () => {
    expect(fittingLine(lines, 300, 7)).toBe(lines[0]);
  });

  test("drops 'are playing', then counts the second name, before cutting a name", () => {
    expect(fittingLine(lines, 140, 7)).toBe("Abel S. and Bree S.");
    expect(fittingLine(lines, 100, 7)).toBe("Abel S. +1");
  });

  test("the shortest when nothing fits", () => {
    expect(fittingLine(lines, 20, 7)).toBe("Abel S. +1");
    expect(fittingLine([], 20, 7)).toBe("");
  });
});
