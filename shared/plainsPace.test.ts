import { describe, expect, test } from "vitest";
import { expToNext, HUNTING_MAPS, levelToEnter, MAX_LEVEL, MONSTERS, PLAINS, SWING_MS, treePower, type MonsterKind, type PlainsMap } from "./plains";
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

/**
 * Off the main road: the Beach, and The Highlands 3 (the main road runs on through the Ruins to the Mountains, Q2, and
 * from Lv. 47 the hunter goes on to The Desert 1, through The Highlands 3's far gate).
 */
const BRANCH_MAPS: readonly PlainsMap[] = ["beach1", "beach2", "highlands3", "caverns1", "caverns2", "caverns3", "cloudtop", "cloudtop2", "cloudtop3", "terraces1", "terraces2", "terraces3", "terraces4"];
const MAIN_ROAD = HUNTING_MAPS.filter((map) => !BRANCH_MAPS.includes(map));
/**
 * The Caverns 4 lets you in at Lv. 60 (`levelToEnter`), but The Desert 3 stays the main road to the end of its band: from
 * Lv. 62 The Caverns 4 is the only map, so the main road (docs/plains/plans/caverns.md, "The pace test"). Before that it
 * is a branch, held to the main road's pace as the others are.
 */
const MAIN_FROM: Partial<Record<PlainsMap, number>> = { caverns4: 62 };
const mainFrom = (map: PlainsMap) => MAIN_FROM[map] ?? levelToEnter(map);
// You hunt on the highest map of the main road you may enter, its spawn list in order (two of the first kind for each of the second).
const mapFor = (level: number): PlainsMap => MAIN_ROAD.filter((map) => mainFrom(map) <= level).reduce((a, b) => (mainFrom(b) >= mainFrom(a) ? b : a));

const killMs = (level: number, kind: MonsterKind) => {
  const { min, max } = swordDamage(level, bestSword(level).id);
  // A monster's HP grows with the tree's power at its level, which the classed player's skills make up at theirs.
  const perSwing = ((min + max) / 2) * treePower(level);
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

/**
 * To the cap. The cap (75) is above the highest map's band (67, The Metro 1) until The Metro 2 to 4 come
 * (docs/plains/plans/metro.md, "Build plan"): those levels are hunted on The Metro 1, and held to the same rules.
 */
const PACED_UNTIL = MAX_LEVEL;
/** The top of the highest map's band. */
const TOP_BAND = Math.max(...HUNTING_MAPS.map((map) => PLAINS[map].recommended[1] ?? 0));
/** The Desert's levels, hunting on the main road: from its first map's to the end of The Caverns 4's band. */
const DESERT_FROM = 50;
const DESERT_TO = 65;
const minutes = Array.from({ length: PACED_UNTIL - 1 }, (_, i) => minutesAt(i + 1));
const growth = (level: number) => minutes[level - 1] / minutes[level - 2];
const total = (from: number, to: number) => minutes.slice(from - 1, to - 1).reduce((a, b) => a + b, 0);
/** Each tier of class weapon is a clear jump, so its level may be a little quicker than the one before: the reward for buying one. */
const WEAPON_LEVELS: readonly number[] = [20, 30, 40, 50, 60, 70];
/** From Lv. 20 weapons hit 5% harder a level (`damageScale`): kills take few enough whole hits that a level can come out a little quicker. */
const ROUNDED_FROM = 20;
/**
 * The first level on a new main-road map, where until 17 Dec 2026 its monsters above you took 5% less a level and
 * slowed you: without that (docs/plains/plans/skills-layer3.md, round 2 Q3) these come out quicker than the level
 * before, by up to the ratio given. Every other level keeps the rules below. Measured again with the stronger weapons
 * and smaller EXP of 24 Dec 2026 (they were 39, 52, 65 and 70).
 */
const NEW_MAP_QUICKER: Readonly<Record<number, number>> = { 31: 0.89, 39: 0.94, 47: 0.93, 52: 0.89, 65: 0.94, 73: 0.96 };
const quickestAt = (level: number, otherwise: number) => NEW_MAP_QUICKER[level] ?? otherwise;
const SLOWER_WEAPON = 60;
/** The geometric mean: the typical step from one level to the next. */
const average = (steps: readonly number[]) => steps.reduce((a, b) => a * b, 1) ** (1 / steps.length);

describe("the levelling pace, hunting on the right map", () => {
  test("the yardstick: a Steel sword at Lv. 9, the Lv. 10 class weapon, then the Lv. 20 to 70 ones; and the right map for each level, the Ruins after The Highlands 2, the Mountains after The Ruins 3, the Desert from Lv. 47 and The Caverns 4 from Lv. 62", () => {
    expect([1, 3, 6, 9, 10, 19, 20, 29, 30, 39, 40, 49, 50, 59, 60, 64, 70].map((level) => bestSword(level).id)).toEqual(["starter-sword", "bronze-sword", "iron-sword", "steel-sword", "apprentice-greatsword", "apprentice-greatsword", "knight-greatsword", "knight-greatsword", "champion-greatsword", "champion-greatsword", "warlord-greatsword", "warlord-greatsword", "dragonslayer-greatsword", "dragonslayer-greatsword", "sunforged-greatsword", "sunforged-greatsword", "railsteel-greatsword"]);
    expect([1, 2, 3, 5, 6, 8, 9, 11, 12, 15, 17, 18, 21, 22, 23, 26, 27, 30, 31, 34, 35, 38, 39, 42, 43, 46, 47, 51, 52, 56, 57, 61, 62, 64].map(mapFor)).toEqual(["plains1", "plains1", "plains2", "plains2", "plains3", "plains3", "forest1", "forest1", "forest2", "forest3", "forest3", "highlands1", "highlands2", "highlands2", "ruins1", "ruins1", "ruins2", "ruins2", "ruins3", "ruins3", "mountains1", "mountains1", "mountains2", "mountains2", "mountains3", "mountains3", "desert1", "desert1", "desert2", "desert2", "desert3", "desert3", "caverns4", "caverns4"]);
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

  test("no level is quicker than the one before, but Lv. 20, 30, 40, 50, 60 and 70 with their new weapons, from Lv. 20 by at most 3% (a kill takes 6 to 14 whole hits since 10 Dec, so one hit fewer is a bigger step), and since 17 Dec the first level on a new map by at most `NEW_MAP_QUICKER` (Lv. 31 11%, 39 6%, 47 7%, 52 11%, 65 6%, 73 4%)", () => {
    for (let level = 2; level < PACED_UNTIL; level++) expect(growth(level), `Lv. ${level}`).toBeGreaterThanOrEqual(WEAPON_LEVELS.includes(level) ? 0.85 : level >= ROUNDED_FROM ? quickestAt(level, 0.97) : 1);
  });

  test("each new weapon is a jump: Lv. 20, 30, 40, 50, 60 and 70 take 0.3% to 15% less time than the level before (2% to 15% until the weapons of 31 Dec 2026, which leave Lv. 30 1% quicker, and Lv. 60, with The Desert 3's Lv. 52 sand worms gone since 31 Dec 2026, 0.6% slower) (Daniel, 8 Dec: \"the weapons should be a bit more further apart\"; 23 Dec: \"the weapons should scale more with level\"; with fewer hits a kill since 10 Dec, the walk between kills is more of the time)", () => {
    for (const level of WEAPON_LEVELS) {
      expect(growth(level), `Lv. ${level}`).toBeGreaterThan(0.85);
      expect(growth(level), `Lv. ${level}`).toBeLessThan(level === SLOWER_WEAPON ? 1.006 : 0.997);
    }
  });

  test("the Ruins: from Lv. 23 to 34, but Lv. 30's weapon, a level takes 3% to 6% longer than the last on average, each within 3% quicker (Lv. 31, the first on The Ruins 3, 11%) and 12.5% longer; Lv. 30 to 35 about 2 to 3.5 hours", () => {
    const steps: number[] = [];
    for (let level = 23; level < 35; level++) {
      if (WEAPON_LEVELS.includes(level)) continue;
      steps.push(growth(level));
      expect(growth(level), `Lv. ${level}`).toBeGreaterThanOrEqual(quickestAt(level, 0.97));
      expect(growth(level), `Lv. ${level}`).toBeLessThanOrEqual(1.125);
    }
    expect(average(steps)).toBeGreaterThan(1.03);
    expect(average(steps)).toBeLessThan(1.06);
    expect(total(30, 35) / 60).toBeGreaterThan(2);
    expect(total(30, 35) / 60).toBeLessThan(3.5);
  });

  test("The Desert to the cap: Lv. 48, 49 and 51 to 64 each take as long as the level before or longer (Lv. 55, 58, 62 and 64 under 1% less), by at most 10% (Daniel: every level a bit longer than the last, never a jump), but Lv. 52, the first on The Desert 2, at most 11% quicker, and Lv. 60 with its new weapon", () => {
    for (let level = 48; level < DESERT_TO; level++) {
      if (WEAPON_LEVELS.includes(level)) continue;
      expect(growth(level), `Lv. ${level}`).toBeGreaterThan(quickestAt(level, 0.99));
      expect(growth(level), `Lv. ${level}`).toBeLessThanOrEqual(1.1);
    }
  });

  test("Lv. 50 to 65 is about 11 hours, about as long as Lv. 30 to 50 (Daniel, 13 Dec: the cap goes up to 65; 10.3 until the weapons of 31 Dec 2026)", () => {
    expect(total(DESERT_FROM, DESERT_TO) / 60).toBeGreaterThan(10);
    expect(total(DESERT_FROM, DESERT_TO) / 60).toBeLessThan(11.5);
  });

  test("Lv. 65 to 75 is hunted on The Metro 1 to Lv. 67, The Metro 2 to Lv. 70, The Metro 3 to Lv. 73 and The Metro 4 to the cap: about 9.5 hours (8.8 until the weapons of 31 Dec 2026), each level at most 3% quicker and 10% longer than the last (Daniel, 15 Dec: \"go for it\"; docs/plains/plans/metro.md, \"Picked\" 6), but Lv. 65 and 73, the first on The Metro 1 and The Metro 4, at most 6% and 4% quicker, and Lv. 70 with its new weapon", () => {
    expect([TOP_BAND, MAX_LEVEL]).toEqual([75, 75]);
    for (let level = DESERT_TO; level < MAX_LEVEL; level++) {
      expect(mapFor(level), `Lv. ${level}`).toBe(level < 67 ? "metro1" : level < 70 ? "metro2" : level < 73 ? "metro3" : "metro4");
      expect(growth(level), `Lv. ${level}`).toBeGreaterThanOrEqual(WEAPON_LEVELS.includes(level) ? 0.85 : quickestAt(level, 0.97));
      expect(growth(level), `Lv. ${level}`).toBeLessThanOrEqual(1.1);
    }
    // 8.8 hours since the stronger weapons and smaller EXP of 24 Dec 2026 (9.48 before).
    expect(total(DESERT_TO, MAX_LEVEL) / 60).toBeGreaterThan(9);
    expect(total(DESERT_TO, MAX_LEVEL) / 60).toBeLessThan(10);
  });

  // Lv. 6 is 35% longer than Lv. 5 since 17 Dec 2026: these monsters die in one to three whole hits, and the new curve
  // moved where a hit fewer falls.
  test("below Lv. 11 each level takes 10% to 30% longer than the last (Lv. 6 35%), a new map included", () => {
    for (let level = 2; level <= 10; level++) {
      expect(growth(level), `Lv. ${level}`).toBeGreaterThanOrEqual(1.1);
      expect(growth(level), `Lv. ${level}`).toBeLessThanOrEqual(level === 6 ? 1.36 : 1.3);
    }
  });

  test("from Lv. 11 each level takes at most 13% longer than the last (about 6% while a map fits your level)", () => {
    for (let level = 11; level < PACED_UNTIL; level++) expect(growth(level)).toBeLessThanOrEqual(1.13);
    const forest = Array.from({ length: 8 }, (_, i) => growth(11 + i));
    const perLevel = forest.reduce((a, b) => a * b, 1) ** (1 / forest.length);
    expect(perLevel).toBeGreaterThan(1.04);
    expect(perLevel).toBeLessThan(1.08);
  });

  test("a branch map keeps the main road's pace: each of its levels within 15% of the main road's, none quicker than the one before but with a new weapon (the Beach, Q81); The Caverns 4 too, until it is the main road", () => {
    const branches: readonly (readonly [PlainsMap, number, number])[] = [
      ...BRANCH_MAPS.map((map) => [map, PLAINS[map].recommended[0], PLAINS[map].recommended[1] ?? PLAINS[map].recommended[0]] as const),
      ...Object.entries(MAIN_FROM).map(([map, from]) => [map as PlainsMap, PLAINS[map as PlainsMap].recommended[0], (from ?? 0) - 1] as const),
    ];
    expect(branches.at(-1)).toEqual(["caverns4", 60, 61]);
    for (const [map, low, high] of branches) {
      for (let level = low; level <= Math.min(high, PACED_UNTIL - 1); level++) {
        const branch = minutesAt(level, map);
        expect(branch / minutes[level - 1], `${map} Lv. ${level}`).toBeGreaterThan(0.85);
        expect(branch / minutes[level - 1], `${map} Lv. ${level}`).toBeLessThan(1.15);
        // A new weapon makes a level quicker on a branch as on the main road (The Caverns 1 runs to Lv. 50, The Caverns 3 to 60).
        if (level > low && !WEAPON_LEVELS.includes(level)) expect(branch / minutesAt(level - 1, map), `${map} Lv. ${level}`).toBeGreaterThanOrEqual(1);
      }
    }
    expect(minutesAt(15, "beach2")).toBeGreaterThan(minutesAt(14, "beach1"));
  });
  test("the Mountains: from Lv. 35 to 49, but Lv. 40's weapon, a level takes 1% to 6% longer than the last on average, each within 3% quicker (Lv. 39 and 47, the first on The Mountains 2 and The Desert 1, 6% and 8%) and 10% longer; Lv. 30 to 50 about 10 to 11 hours (Daniel, 9 Dec: \"around 15 hrs\"; 11 Dec: halfway to what quicker kills alone make it, 6.7 hours, by giving less EXP a monster)", () => {
    const steps: number[] = [];
    for (let level = 35; level < 50; level++) {
      if (WEAPON_LEVELS.includes(level)) continue;
      steps.push(growth(level));
      expect(growth(level), `Lv. ${level}`).toBeGreaterThanOrEqual(quickestAt(level, 0.97));
      expect(growth(level), `Lv. ${level}`).toBeLessThanOrEqual(1.1);
    }
    expect(average(steps)).toBeGreaterThan(1.01);
    expect(average(steps)).toBeLessThan(1.06);
    expect(total(30, 50) / 60).toBeGreaterThan(10);
    expect(total(30, 50) / 60).toBeLessThan(11.5);
  });

  test("hours a band (11 Dec 2026; before quicker kills: 0.7, 2.4, 3.9, 6.1 and 8.6; before the weapons of 31 Dec 2026, from Lv. 20: 3.5, 4.7, 5.4, 6.4, 8.2 and 4.5)", () => {
    const hours = [1, 10, 20, 30, 40, 50, 60, 70].map((from) => Math.round((total(from, Math.min(from === 1 ? 10 : from + 10, PACED_UNTIL)) / 60) * 10) / 10);
    // Lv. 60 to 65 was 4.4 before The Caverns 4 took over the main road from Lv. 62; from Lv. 65 The Metro 1 is the main
    // road (it was The Caverns 4, 9.6 and 6.4 hours, from 15 Dec until it came), and from Lv. 67 The Metro 2 (with The
    // Metro 1 alone, 9 and 5.5), from Lv. 70 The Metro 3 (with The Metro 2 the last, 5.3), and from Lv. 73 The Metro 4
    // (with The Metro 3 the last, 5.1). The 17 Dec damage curve and monster HP took 0.1 to 0.2 off Lv. 20 to 60 and
    // Lv. 70 to 75 (3.7, 4.9, 5.8, 6.9 and 5 before), the levels where a new map's monsters no longer take 5% less.
    // The Mage's Arcane Orb (PR 7) moved the HP table's steps: Lv. 20 to 30 rounds to 3.5 (3.6), Lv. 60 to 70 to 9 (8.9).
    // The Archer's Hawk Companion (PR 8) moved them again: Lv. 40 to 50 rounds to 5.5 (5.6), Lv. 60 to 70 to 8.8 (9).
    // The Rogue's Shadow Clone (PR 9) puts them at 5.6 and 8.9; the Warrior's Leap (PR 10) Lv. 40 to 50 at 5.5.
    // Daniel's stronger weapons, with EXP down by 35% of what each fight got shorter (24 Dec 2026: "make the weapons scale
    // 16% but let the exp not reduce as much so that it is still 30ish hours"), take 0.1 to 0.6 off from Lv. 30 (4.8, 5.5,
    // 6.7, 8.9 and 4.9 before). This walk is 3 seconds; with the fewer monsters of #1060 a lone player's is longer, and
    // makes up for it.
    expect(hours).toEqual([0.7, 2.4, 3.8, 4.9, 5.6, 6.8, 8.7, 4.8]);
  });
});
