import { describe, expect, test } from "vitest";
import { dealtMultiplier, expToNext, HUNTING_MAPS, levelToEnter, MONSTERS, PLAINS, SWING_MS, type MonsterKind, type PlainsMap } from "./plains";
import { GEAR, isGearId, swordDamage, type GearId, type GearSpec } from "./plainsGear";

/**
 * The levelling pace (the levelling review, Daniel 6 Dec 2026: "levelling up should become harder per level (assuming
 * they are hunting mobs around their level), a bit harder than previous level but not out of hand"). This is the
 * model in docs/plains/plans/levelling-review.md, reading the real monsters, maps and swords, so a new map or monster
 * that breaks the pace fails here. Its yardstick, the one #787's forest was tuned with:
 */
// Below Lv. 10 a Beginner swings every SWING_MS with the best sword Wilfred sells for their level.
const CLASS_FROM = 10;
// From Lv. 10 a classed player lands one roll of the best class weapon for their level a second (the classes differ in
// `sustainedDps`, but not in the shape of the curve). No skills, crits, deaths or potions.
const CLASSED_SWING_MS = 1000;
const CLASS = "warrior";
// Walking to the next monster and waiting for it to spawn, a kill.
const WALK_MS = 3000;

type Sword = { id: GearId; min: number; max: number; level: number };
const swords = Object.keys(GEAR)
  .filter(isGearId)
  .flatMap((id) => {
    const spec: GearSpec = GEAR[id];
    return spec.slot === "sword" && spec.damage ? [{ id, ...spec.damage, level: spec.level, job: spec.job }] : [];
  });
const bestSword = (level: number): Sword => {
  const fits = swords.filter((s) => s.level <= level && (level < CLASS_FROM ? s.job === undefined : s.job === CLASS));
  return fits.reduce((best, s) => (s.min + s.max > best.min + best.max ? s : best));
};

const BRANCH_MAPS: readonly PlainsMap[] = ["beach1", "beach2"];
const MAIN_ROAD = HUNTING_MAPS.filter((map) => !BRANCH_MAPS.includes(map));
// You hunt on the highest map of the main road you may enter, its spawn list in order (two of the first kind for each of the second).
const mapFor = (level: number): PlainsMap => MAIN_ROAD.filter((map) => levelToEnter(map) <= level).reduce((a, b) => (levelToEnter(b) >= levelToEnter(a) ? b : a));

const killMs = (level: number, kind: MonsterKind) => {
  const { min, max } = swordDamage(level, bestSword(level).id);
  const perSwing = ((min + max) / 2) * dealtMultiplier(level, MONSTERS[kind].level);
  return Math.ceil(MONSTERS[kind].hp / perSwing) * (level < CLASS_FROM ? SWING_MS : CLASSED_SWING_MS) + WALK_MS;
};

/** Minutes to go from `level` to the next, hunting only, never faster than the map's kill cap. */
const minutesAt = (level: number, on: PlainsMap = mapFor(level)) => {
  const map = PLAINS[on];
  const ms = Math.max(
    map.monsters.reduce((sum, kind) => sum + killMs(level, kind), 0),
    (map.monsters.length * 60_000) / map.maxKillsPerMinute,
  );
  const exp = map.monsters.reduce((sum, kind) => sum + MONSTERS[kind].exp, 0);
  return expToNext(level) / ((exp * 60_000) / ms);
};

const PACED_UNTIL = 30;
const minutes = Array.from({ length: PACED_UNTIL - 1 }, (_, i) => minutesAt(i + 1));
const growth = (level: number) => minutes[level - 1] / minutes[level - 2];
const total = (from: number, to: number) => minutes.slice(from - 1, to - 1).reduce((a, b) => a + b, 0);
/** The Lv. 20 class weapons are 20% stronger, so Lv. 20 may be a little quicker than Lv. 19: the reward for buying one. */
const WEAPON_LEVEL = 20;

describe("the levelling pace, hunting on the right map", () => {
  test("the yardstick: a Steel sword at Lv. 9, the Lv. 10 class weapon, then the Lv. 20 one; and the right map for each level", () => {
    expect([1, 3, 6, 9, 10, 19, 20].map((level) => bestSword(level).id)).toEqual(["starter-sword", "bronze-sword", "iron-sword", "steel-sword", "apprentice-greatsword", "apprentice-greatsword", "knight-greatsword"]);
    expect([1, 2, 3, 5, 6, 8, 9, 11, 12, 15, 17, 18, 21, 24, 29].map(mapFor)).toEqual(["plains1", "plains1", "plains2", "plains2", "plains3", "plains3", "forest1", "forest1", "forest2", "forest3", "forest3", "highlands1", "highlands2", "highlands3", "highlands3"]);
  });

  test("Lv. 1 takes about 2 minutes, Lv. 10 about 11, Lv. 1 to 10 about 40 minutes and Lv. 10 to 30 about 6 hours (Daniel, Q97: keep Lv. 1 quick; 7 Dec: monsters give 25% more; 9 Dec: Lv. 1 to 30 about 20% faster than before)", () => {
    expect(minutes[0]).toBeGreaterThan(1.6);
    expect(minutes[0]).toBeLessThan(2.2);
    expect(minutes[9]).toBeGreaterThan(9.5);
    expect(minutes[9]).toBeLessThan(12);
    expect(total(1, 10)).toBeGreaterThan(36);
    expect(total(1, 10)).toBeLessThan(48);
    expect(total(10, 30) / 60).toBeGreaterThan(5.6);
    expect(total(10, 30) / 60).toBeLessThan(7);
  });

  test("no level is quicker than the one before, but Lv. 20 with its new weapon", () => {
    for (let level = 2; level < PACED_UNTIL; level++) expect(growth(level)).toBeGreaterThanOrEqual(level === WEAPON_LEVEL ? 0.85 : 1);
  });

  test("the Lv. 20 weapon is a clear jump: Lv. 20 takes 5% to 15% less time than Lv. 19 (Daniel, 8 Dec: \"the weapons should be a bit more further apart\")", () => {
    expect(growth(WEAPON_LEVEL)).toBeGreaterThan(0.85);
    expect(growth(WEAPON_LEVEL)).toBeLessThan(0.95);
  });

  test("below Lv. 11 each level takes 10% to 30% longer than the last, a new map included", () => {
    for (let level = 2; level <= 10; level++) {
      expect(growth(level)).toBeGreaterThanOrEqual(1.1);
      expect(growth(level)).toBeLessThanOrEqual(1.3);
    }
  });

  test("from Lv. 11 each level takes at most 13% longer than the last (about 6% while a map fits your level)", () => {
    for (let level = 11; level < PACED_UNTIL; level++) expect(growth(level)).toBeLessThanOrEqual(1.13);
    const forest = Array.from({ length: 8 }, (_, i) => growth(11 + i));
    const perLevel = forest.reduce((a, b) => a * b, 1) ** (1 / forest.length);
    expect(perLevel).toBeGreaterThan(1.04);
    expect(perLevel).toBeLessThan(1.08);
  });

  test("a branch map keeps the main road's pace: each of its levels within 15% of the main road's, none quicker than the one before (the Beach, Q81)", () => {
    for (const map of BRANCH_MAPS) {
      const [low, high] = PLAINS[map].recommended;
      for (let level = low; level <= (high ?? low); level++) {
        const branch = minutesAt(level, map);
        expect(branch / minutes[level - 1], `${map} Lv. ${level}`).toBeGreaterThan(0.85);
        expect(branch / minutes[level - 1], `${map} Lv. ${level}`).toBeLessThan(1.15);
        if (level > low) expect(branch, `${map} Lv. ${level}`).toBeGreaterThanOrEqual(minutesAt(level - 1, map));
      }
    }
    expect(minutesAt(15, "beach2")).toBeGreaterThan(minutesAt(14, "beach1"));
  });
});
