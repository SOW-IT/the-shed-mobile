import { describe, expect, test } from "vitest";
import { maxHp } from "./plains";
import { OBSTACLES } from "./world";
import { byFountain, FOUNTAIN, FOUNTAIN_EVERY_MS, healPerTick, hpNow, hpToKeep, nextHealAt, restAfter, restForCap, walkStaysByFountain } from "./plainsFountain";

describe("the Garden fountain", () => {
  test("stands where the birdbath was, and only the Garden's counts", () => {
    expect(OBSTACLES.find((o) => o.id === "birdbath")).toMatchObject(FOUNTAIN);
    expect(byFountain("garden", { x: 0, z: -0.9 })).toBe(true);
    // Only by the basin (Daniel, 4 Dec: "only start healing when you are in the area of the fountain"), not across the Garden.
    expect(byFountain("garden", { x: 1.6, z: -2.4 })).toBe(true);
    expect(byFountain("garden", { x: 1.7, z: -2.4 })).toBe(false);
    expect(byFountain("garden", { x: 2.5, z: -2.4 })).toBe(false);
    expect(byFountain("cafe", { x: 0, z: -2.4 })).toBe(false);
  });

  test("8 HP (12% of your most, at least 8) for every whole 10 s rested, never past your most", () => {
    expect(hpNow({}, 50, 0)).toBe(50);
    expect(hpNow({ hp: 20 }, 50, 999_999)).toBe(20);
    expect(hpNow({ hp: 20, restSince: 1000 }, 50, 1000 + FOUNTAIN_EVERY_MS - 1)).toBe(20);
    expect(hpNow({ hp: 20, restSince: 1000 }, 50, 1000 + 2 * FOUNTAIN_EVERY_MS)).toBe(36);
    expect(hpNow({ hp: 20, restSince: 1000 }, 50, 500)).toBe(20);
    expect(hpNow({ hp: 20, restSince: 0 }, 50, 3_600_000)).toBe(50);
    expect(hpNow({ hp: 70 }, 50, 0)).toBe(50);
  });

  test("the heal grows with your most HP: 8 at Lv. 1 and Lv. 5, 17 at Lv. 10, 23 at Lv. 15 (a flat 4 before 4 Dec)", () => {
    expect([1, 5, 10, 15].map((level) => healPerTick(maxHp(level)))).toEqual([8, 11, 17, 23]);
  });

  test("when the next heal lands, and none once full", () => {
    expect(nextHealAt({ hp: 20, restSince: 1000 }, 50, 4000)).toBe(11_000);
    expect(nextHealAt({ hp: 20, restSince: 1000 }, 50, 0)).toBe(11_000);
    expect(nextHealAt({ hp: 20 }, 50, 4000)).toBeNull();
    expect(nextHealAt({ hp: 48, restSince: 0 }, 50, 10_000)).toBeNull();
  });

  test("starting and stopping a rest only writes when something changes", () => {
    expect(restAfter({ hp: 20 }, 50, true, 100, 3000)).toEqual({ hp: 20, restSince: 3000 });
    expect(restAfter({}, 50, true, 100)).toBeNull();
    expect(restAfter({ hp: 20, restSince: 0 }, 50, true, 50_000, 50_000, true)).toBeNull();
    expect(restAfter({ hp: 20, restSince: 3000 }, 50, true, 3000, 3000)).toBeNull();
    expect(restAfter({ hp: 20 }, 50, false, 50_000)).toBeNull();
    expect(restAfter({ hp: 20, restSince: 0 }, 50, false, 25_000)).toEqual({ hp: 36, restSince: undefined });
    expect(restAfter({ hp: 20, restSince: 0 }, 50, false, 600_000)).toEqual({ hp: undefined, restSince: undefined });
  });

  test("a walk that leaves the circle settles the rest and starts it again on arrival", () => {
    expect(restAfter({ hp: 20, restSince: 0 }, 50, true, 25_000, 31_000)).toEqual({ hp: 36, restSince: 31_000 });
    expect(restAfter({ hp: 20, restSince: 0 }, 50, true, 600_000, 601_000)).toEqual({ hp: undefined, restSince: undefined });
  });

  test("a walk that replaces one still on its way moves the rest to the new arrival, earlier or later", () => {
    expect(restAfter({ hp: 20, restSince: 20_000 }, 50, true, 1000, 5000, true)).toEqual({ hp: 20, restSince: 5000 });
    expect(restAfter({ hp: 20, restSince: 5000 }, 50, true, 1000, 20_000, true)).toEqual({ hp: 20, restSince: 20_000 });
    expect(restAfter({ hp: 20, restSince: 20_000 }, 50, false, 1000)).toEqual({ hp: 20, restSince: undefined });
  });

  test("only a walk with every point inside the circle stays by the fountain", () => {
    const walk = { fromX: 0, fromZ: -0.9, toX: 1, toZ: -1.5, startedAt: 0 };
    expect(walkStaysByFountain(walk)).toBe(true);
    expect(walkStaysByFountain({ ...walk, path: [{ x: 0, z: 3 }] })).toBe(false);
    expect(walkStaysByFountain({ ...walk, fromZ: 5 })).toBe(false);
  });

  test("HP kept between maps is whole, at least 1, and forgotten when full", () => {
    expect(hpToKeep(20.7, 50)).toBe(20);
    expect(hpToKeep(0, 50)).toBe(1);
    expect(hpToKeep(50, 50)).toBeUndefined();
    expect(hpToKeep(Number.NaN, 50)).toBeUndefined();
  });

  test("cap changes keep full HP full, clamp injured HP, preserve a tick in progress, and never pull future restSince forward", () => {
    expect(restForCap({}, 112, 140, 50_000)).toEqual({ hp: undefined, restSince: undefined });
    expect(restForCap({ restSince: 40_000 }, 112, 140, 50_000)).toEqual({ hp: undefined, restSince: undefined });
    expect(restForCap({ hp: 100, restSince: 30_000 }, 112, 140, 50_000)).toEqual({ hp: undefined, restSince: undefined });
    expect(restForCap({ hp: 150, restSince: 45_000 }, 175, 140, 50_000)).toEqual({ hp: undefined, restSince: undefined });
    expect(restForCap({ hp: 150, restSince: 60_000 }, 175, 140, 50_000)).toEqual({ hp: undefined, restSince: undefined });
    expect(restForCap({ hp: 80 }, 175, 140, 50_000)).toEqual({ hp: 80, restSince: undefined });
    expect(restForCap({ hp: 80, restSince: 46_000 }, 140, 175, 50_000)).toEqual({ hp: 80, restSince: 46_000 });
    expect(restForCap({ hp: 60, restSince: 36_000 }, 175, 140, 50_000)).toEqual({ hp: 60 + healPerTick(175), restSince: 46_000 });
    expect(restForCap({ hp: 80, restSince: 60_000 }, 140, 175, 50_000)).toEqual({ hp: 80, restSince: 60_000 });
  });
});
