import { describe, expect, test } from "vitest";
import { SWING_MS } from "../../../shared/plains";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { randomLook } from "../../../shared/world";
import { LEAD_MS, nextLocalSwing, predictMe, shownSwingAt } from "./predict";

const fighter = (over: Partial<SeenFighter> = {}): SeenFighter => ({
  id: "me",
  x: 0,
  z: 0,
  heading: 0,
  walking: false,
  level: 1,
  exp: 0,
  hp: 50,
  swingAt: null,
  guardUntil: 0,
  lockedOn: null,
  portalSince: null,
  dead: false,
  name: "Sweep S.",
  look: randomLook(() => 0.5),
  ...over,
});

describe("your own fighter on the phone", () => {
  test("the stick moves you and turns you at once, before the room answers", () => {
    const first = predictMe(fighter(), fighter(), null, { x: 1, z: 0 }, false, 1000);
    expect(first.me.heading).toBeCloseTo(Math.PI / 2);
    const next = predictMe(fighter(), fighter(), first.predicted, { x: 1, z: 0 }, false, 1100);
    expect(next.me.x).toBeGreaterThan(0.1);
    expect(next.me.walking).toBe(true);
  });

  test("swinging or being down holds you still, and far from the room you snap back", () => {
    const was = { x: 0.2, z: 0, heading: 0, at: 1000 };
    expect(predictMe(fighter(), fighter(), was, { x: 1, z: 0 }, true, 1100).me.x).toBeLessThan(0.2);
    expect(predictMe(fighter({ dead: true, heading: 2 }), fighter(), was, { x: 1, z: 0 }, false, 1100).me.heading).toBe(2);
    expect(predictMe(fighter({ x: 5 }), fighter({ x: 5 }), was, null, false, 1100).me.x).toBe(5);
    expect(predictMe(fighter({ x: 0.1 }), fighter({ x: 0.1 }), was, null, false, 900).me.x).toBe(0.2);
  });

  test("a swing starts when you press, repeats while held, and the room's copy of it isn't played twice", () => {
    let swing = nextLocalSwing({ at: null, lastEnd: 0 }, false, false, 1000);
    expect(swing).toEqual({ at: null, lastEnd: 0 });
    swing = nextLocalSwing(swing, true, false, 1000);
    expect(swing.at).toBe(1000);
    expect(nextLocalSwing(swing, true, false, 1500)).toBe(swing);
    expect(shownSwingAt(swing, 1080, 1500)).toBe(1000);
    const again = nextLocalSwing(swing, true, false, 1000 + SWING_MS);
    expect(again).toEqual({ at: 1000 + SWING_MS, lastEnd: 1000 + SWING_MS });
    const released = nextLocalSwing(again, false, false, 1000 + 2 * SWING_MS);
    expect(released).toEqual({ at: null, lastEnd: 1000 + 2 * SWING_MS });
    expect(shownSwingAt(released, 1000 + SWING_MS + 80, 1000 + 2 * SWING_MS + 10)).toBeNull();
    expect(shownSwingAt(released, 1000 + 2 * SWING_MS - LEAD_MS + 20, 1000 + 2 * SWING_MS + 30)).toBe(1000 + 2 * SWING_MS - LEAD_MS + 20);
    expect(shownSwingAt(released, null, 5000)).toBeNull();
    expect(nextLocalSwing(again, true, true, 1100 + SWING_MS)).toEqual({ at: null, lastEnd: 1000 + SWING_MS });
  });
});
