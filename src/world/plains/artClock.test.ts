import { describe, expect, test } from "vitest";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { randomLook } from "../../../shared/world";
import { artClock, BLINK_MS } from "./artClock";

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

describe("the clock a fighter is drawn at", () => {
  test("standing still, the drawing never changes", () => {
    expect(artClock(fighter(), 1000)).toBe(artClock(fighter(), 5000));
  });

  test("walking, every frame is drawn", () => {
    expect(artClock(fighter({ walking: true }), 1016)).toBe(1016);
  });

  test("only blinking after a hit, it moves once a blink, so the blink looks the same at a sixth of the redraws", () => {
    const hurt = fighter({ guardUntil: 2000 });
    expect(artClock(hurt, 1016)).toBe(1000);
    expect(artClock(hurt, 1099)).toBe(1000);
    expect(artClock(hurt, 1100)).toBe(1000 + BLINK_MS);
    expect(artClock(hurt, 2100)).toBe(artClock(fighter(), 0));
  });
});
