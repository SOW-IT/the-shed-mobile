import { describe, expect, test } from "vitest";
import { KNOCK_MS, KNOCKBACK, knockFor, SWING_MS } from "../../../shared/plains";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { randomLook, WALK_SPEED } from "../../../shared/world";
import { heardOwn, hpWhileDrinking, LEAD_MS, moveOwn, nextLocalSwing, pushOwn, shownOwn, shownSwingAt, startOwn, type Own } from "./predict";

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
  const walk = (own: Own, stick: { x: number; z: number } | null, from: number, to: number) => {
    let at = own;
    for (let t = from; t <= to; t += 16) at = moveOwn(at, { stick, walkTo: null, swinging: false }, t);
    return at;
  };

  test("the stick moves you at walking speed, every frame, before the room answers", () => {
    const own = walk(startOwn(fighter(), 1000), { x: 1, z: 0 }, 1000, 2000);
    expect(own.x).toBeCloseTo(WALK_SPEED * 0.992, 1);
    expect(own.heading).toBeCloseTo(Math.PI / 2);
    expect(own.walking).toBe(true);
  });

  test("a room update that agrees with where you were a round trip ago changes nothing", () => {
    const own = walk(startOwn(fighter(), 1000), { x: 1, z: 0 }, 1000, 2000);
    const was = own.history.find((h) => h.at >= 1800);
    const heard = heardOwn(own, fighter({ x: was?.x ?? 0 }), 1800 + 150, 150, 2000);
    expect(heard.fix).toEqual({ x: 0, z: 0 });
  });

  test("a disagreement is worked off over a few frames, not in one jump", () => {
    const own = startOwn(fighter(), 1000);
    const heard = heardOwn(own, fighter({ x: 0.5 }), 1000, 0, 1000);
    const next = moveOwn(heard, { stick: null, walkTo: null, swinging: false }, 1016);
    expect(next.x).toBeGreaterThan(0);
    expect(next.x).toBeLessThan(0.1);
    const later = walk(next, null, 1032, 3000);
    expect(later.x).toBeCloseTo(0.5, 2);
  });

  test("far from the room, or down, you snap to it", () => {
    const own = startOwn(fighter(), 1000);
    expect(heardOwn(own, fighter({ x: 5 }), 1000, 0, 1000).x).toBe(5);
    expect(heardOwn(own, fighter({ x: 0.2, dead: true, heading: 2 }), 1000, 0, 1000)).toMatchObject({ x: 0.2, heading: 2 });
  });

  test("tapping the ground walks you there, swinging holds you, and the stick overrides a tap", () => {
    let own = moveOwn(startOwn(fighter(), 1000), { stick: null, walkTo: { x: 0, z: 1 }, swinging: false }, 1000);
    own = walk(own, null, 1016, 2000);
    expect(own.z).toBeCloseTo(1, 5);
    expect(own.walking).toBe(false);
    const held = moveOwn(own, { stick: { x: 1, z: 0 }, walkTo: null, swinging: true }, 2100);
    expect(held.x).toBe(own.x);
    const tapped = moveOwn(own, { stick: null, walkTo: { x: 3, z: 1 }, swinging: false }, 2100);
    expect(moveOwn(tapped, { stick: { x: 0, z: -1 }, walkTo: null, swinging: false }, 2200).walkTo).toBeNull();
    expect(shownOwn(tapped, fighter({ hp: 7 }))).toMatchObject({ hp: 7, x: tapped.x, walking: true });
    expect(shownOwn(tapped, fighter({ dead: true, heading: 1 })).heading).toBe(1);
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

describe("being bumped", () => {
  test("a bump you saw pushes you back the full step at once, and the stick waits until it's done", () => {
    let own = pushOwn(startOwn(fighter(), 0), knockFor({ x: 0, z: 1 }, { x: 0, z: 0 }, 0, KNOCKBACK));
    for (let t = 50; t <= KNOCK_MS; t += 50) own = moveOwn(own, { stick: { x: 1, z: 0 }, walkTo: null, swinging: false }, t);
    expect(own.z).toBeCloseTo(-KNOCKBACK, 5);
    expect(own.x).toBe(0);
    expect(own.push).toBeNull();
    own = moveOwn(own, { stick: { x: 1, z: 0 }, walkTo: null, swinging: false }, KNOCK_MS + 50);
    expect(own.x).toBeGreaterThan(0);
  });
});

describe("corrections at the edges", () => {
  test("a correction never carries you off the map", () => {
    let own: Own = { ...startOwn(fighter({ x: 11.4 }), 0), fix: { x: 0.5, z: 0 } };
    for (let t = 50; t <= 1000; t += 50) own = moveOwn(own, { stick: null, walkTo: null, swinging: false }, t);
    expect(own.x).toBe(11.4);
    expect(Math.max(...own.history.map((h) => h.x))).toBe(11.4);
  });

  test("an update older than everything remembered changes nothing, instead of snapping you back", () => {
    let own = startOwn(fighter(), 2000);
    for (let t = 2050; t <= 4000; t += 50) own = moveOwn(own, { stick: { x: 1, z: 0 }, walkTo: null, swinging: false }, t);
    expect(heardOwn(own, fighter({ x: 0 }), 2400, 2000, 4000)).toBe(own);
  });
});

describe("HP shown while a drink is on its way", () => {
  test("the heal is added to the HP the server shows now, so damage taken while waiting still shows", () => {
    expect(hpWhileDrinking({ hp: 20, level: 1, dead: false }, "red-potion")).toBe(50);
    expect(hpWhileDrinking({ hp: 12, level: 1, dead: false }, "red-potion")).toBe(42);
    expect(hpWhileDrinking({ hp: 12, level: 1, dead: false }, null)).toBe(12);
    expect(hpWhileDrinking({ hp: 0, level: 1, dead: true }, "red-potion")).toBe(0);
  });
});
