import { describe, expect, test } from "vitest";
import { cardPlayingLine, fittingLine } from "./playingCard";

describe("who's playing, on a game's card", () => {
  test("nobody: no line", () => {
    expect(cardPlayingLine([], 0)).toBeNull();
    expect(cardPlayingLine(["Sam"], 0)).toBeNull();
  });

  test("one: their name", () => {
    expect(cardPlayingLine(["Sam"], 1)).toEqual({ full: "Sam is playing", short: "Sam" });
  });

  test("two: both names", () => {
    expect(cardPlayingLine(["Sam", "Alex"], 2)).toEqual({ full: "Sam and Alex are playing", short: "Sam and Alex" });
  });

  test("three or more: the newest, then how many others", () => {
    expect(cardPlayingLine(["Sam", "Alex", "Jo"], 3)).toEqual({ full: "Sam and 2 others are playing", short: "Sam and 2 others" });
    expect(cardPlayingLine(["Sam", "Alex", "Jo"], 5)).toEqual({ full: "Sam and 4 others are playing", short: "Sam and 4 others" });
  });

  test("a count cut off at the scan limit says so", () => {
    expect(cardPlayingLine(["Sam", "Alex", "Jo"], 50, true)?.full).toBe("Sam and 49+ others are playing");
    expect(cardPlayingLine(["Sam"], 1, true)?.full).toBe("Sam and 0+ others are playing");
  });

  test("two counted but only one name sent: a count", () => {
    expect(cardPlayingLine(["Sam"], 2)?.full).toBe("Sam and 1 other are playing");
  });
});

describe("the line that fits", () => {
  const line = { full: "Sam and 4 others are playing", short: "Sam and 4 others" };

  test("the whole sentence when there's room", () => {
    expect(fittingLine(line, 200, 7)).toBe(line.full);
  });

  test("drops 'are playing' before cutting a name", () => {
    expect(fittingLine(line, 120, 7)).toBe(line.short);
    expect(fittingLine(line, 40, 7)).toBe(line.short);
  });
});
