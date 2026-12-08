import { describe, expect, test } from "vitest";
import { combatOf, cooldownsMoved, COOLDOWN_KEEP_MS, laterCooldowns, runningCooldowns } from "./plainsCombat";

describe("saved cooldowns", () => {
  test("only skills still cooling are kept, and none further off than the keep limit", () => {
    const now = 1_000_000;
    expect(runningCooldowns({ dash: now + 500, heavy: now, arrowrain: now + COOLDOWN_KEEP_MS * 3, bogus: now + 500, pierce: "soon" }, now)).toEqual({ dash: now + 500, arrowrain: now + COOLDOWN_KEEP_MS });
    expect(runningCooldowns(null, now)).toEqual({});
    expect(combatOf({ readyAt: { dash: now - 1 } }, now)).toEqual({});
    expect(combatOf({ readyAt: { dash: now + 1 } }, now)).toEqual({ readyAt: { dash: now + 1 } });
    expect(combatOf("junk", now)).toEqual({});
  });

  test("a cooldown counts as moved when one is running that the profile doesn't already hold", () => {
    expect(cooldownsMoved({}, { dash: 5 })).toBe(false);
    expect(cooldownsMoved({ dash: 5 }, { dash: 5, heavy: 9 })).toBe(false);
    expect(cooldownsMoved({ dash: 6 }, { dash: 5 })).toBe(true);
    expect(cooldownsMoved({ heavy: 6 }, {})).toBe(true);
  });
});

describe("merging cooldowns", () => {
  test("each skill keeps its later time", () => {
    expect(laterCooldowns({ blink: 17_000, dodge: 5_000 }, { blink: 13_000, groupheal: 9_000 })).toEqual({ blink: 17_000, dodge: 5_000, groupheal: 9_000 });
  });

  test("nothing to merge is empty", () => {
    expect(laterCooldowns()).toEqual({});
    expect(laterCooldowns({}, {})).toEqual({});
  });
});
