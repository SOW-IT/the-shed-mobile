import { describe, expect, test } from "vitest";
import { guestLine, menuPlace } from "./guestSignIn";

describe("guestLine", () => {
  test("says once what signing in is for, and offline, when it can be done", () => {
    expect(guestLine("list", false)).toBe("Sign in to put your scores on the leaderboard.");
    expect(guestLine("board", false)).toBe("Sign in to see the leaderboard and put your scores on it.");
    expect(guestLine("list", true)).toBe("Sign in when you're back online to put your scores on the leaderboard.");
  });
});

describe("menuPlace", () => {
  const se = { width: 320, height: 568 };

  test("is under the button", () => {
    expect(menuPlace({ x: 10, y: 100, width: 90, height: 44 }, { width: 1280, height: 800 }, 112)).toEqual({ top: 152, left: 10 });
  });

  test("stays on an iPhone SE from a button at the right edge or the foot", () => {
    for (const button of [{ x: 220, y: 60, width: 90, height: 44 }, { x: 110, y: 520, width: 90, height: 44 }]) {
      // Both ways to sign in at the usual text size, and at the largest.
      for (const height of [112, 260]) {
        const { top, left } = menuPlace(button, se, height);
        expect(left).toBeGreaterThanOrEqual(8);
        expect(left + 300).toBeLessThanOrEqual(se.width);
        expect(top + height).toBeLessThanOrEqual(se.height);
      }
    }
  });
});
