import { describe, expect, test } from "vitest";
import {
  addFighter,
  gaitLift,
  gaitPace,
  gaitTilt,
  monstersFor,
  MONSTERS,
  pulseRise,
  newField,
  newFighter,
  PLAINS,
  questsOn,
  QUEST_GOALS_BEFORE,
  QUESTS,
  sharesHere,
  unseenBy,
  type MonsterKind,
  type PlainsMap,
} from "./plains";

const T0 = 1_000_000;
const OLD = "2.17.350";
const NEW: readonly { kind: MonsterKind; map: PlainsMap; below: MonsterKind; above: MonsterKind }[] = [
  { kind: "pigeon", map: "metro1", below: "tunnel-rat", above: "lamp-moth" },
  { kind: "mop-bucket", map: "metro2", below: "lamp-moth", above: "track-cricket" },
  { kind: "sky-jelly", map: "cloudtop", below: "mop-bucket", above: "cloud-lamb" },
];
const MAPS = NEW.map(({ map }) => map);

describe("a monster for Lv. 67, 69 and 70", () => {
  test("the mop bucket is the drain eel's level, as hard to beat and paying as much", () => {
    expect(MONSTERS["mop-bucket"].level).toBe(MONSTERS["drain-eel"].level);
    expect(MONSTERS["mop-bucket"].exp).toBe(MONSTERS["drain-eel"].exp);
    expect(MONSTERS["mop-bucket"].touch).toEqual(MONSTERS["drain-eel"].touch);
    expect(MONSTERS["mop-bucket"].hp / MONSTERS["drain-eel"].hp).toBeCloseTo(1, 1);
  });

  const at = (period: number, share: number) => Math.round(period * 1000 + share * period);
  const range = (kind: MonsterKind, period: number, from: number, to: number, pick: typeof gaitLift) => Array.from({ length: Math.round((to - from) * period) }, (_, i) => pick(kind, 0, at(period, from) + i));

  test("the pigeon struts in five quick steps, nodding forward and back on each, then stops", () => {
    const moving = range("pigeon", 1000, 0, 1, gaitPace).map((pace) => pace > 0);
    expect(moving.filter((on, i) => on && !moving[i - 1])).toHaveLength(5);
    expect(gaitTilt("pigeon", 0, at(1000, 0.025))).toBeGreaterThan(5);
    expect(gaitTilt("pigeon", 0, at(1000, 0.075))).toBeLessThan(-5);
    expect(Math.max(...range("pigeon", 1000, 0, 0.7, gaitLift))).toBeCloseTo(0.08, 2);
    expect([gaitPace("pigeon", 0, at(1000, 0.12)), gaitPace("pigeon", 0, at(1000, 0.8)), gaitTilt("pigeon", 0, at(1000, 0.8))]).toEqual([0, 0, 0]);
  });

  test("the mop bucket rolls on its castors with a small wobble, then brakes, tipping forward and rocking back, and stands", () => {
    const rolling = range("mop-bucket", 1800, 0, 0.55, gaitTilt);
    expect(Math.max(...rolling.map(Math.abs))).toBeLessThan(2.6);
    expect(new Set(range("mop-bucket", 1800, 0, 0.55, gaitPace))).toEqual(new Set([1 / 0.55]));
    expect(Math.max(...range("mop-bucket", 1800, 0, 1, gaitLift))).toBe(0);
    const braking = range("mop-bucket", 1800, 0.55, 0.85, gaitTilt);
    expect(Math.max(...braking)).toBeGreaterThan(5);
    expect(Math.min(...braking)).toBeLessThan(-2);
    expect(braking.findIndex((tilt) => tilt > 5)).toBeLessThan(braking.findIndex((tilt) => tilt < -2));
    expect([gaitPace("mop-bucket", 0, at(1800, 0.7)), gaitPace("mop-bucket", 0, at(1800, 0.9)), gaitTilt("mop-bucket", 0, at(1800, 0.9))]).toEqual([0, 0, 0]);
  });

  test("the sky jelly never touches the ground: it surges forward leaning in, rises, and slows leaning back as it sinks", () => {
    const lifts = range("sky-jelly", 1600, 0, 1, gaitLift);
    expect(Math.min(...lifts)).toBeGreaterThan(0.15);
    expect(gaitLift("sky-jelly", 0, at(1600, 0.25))).toBeGreaterThan(gaitLift("sky-jelly", 0, at(1600, 0.75)) + 0.5);
    expect(gaitPace("sky-jelly", 0, at(1600, 0))).toBeGreaterThan(1.8);
    expect(gaitPace("sky-jelly", 0, at(1600, 0.5))).toBeLessThan(0.2);
    expect(gaitTilt("sky-jelly", 0, at(1600, 0))).toBeGreaterThan(5);
    expect(gaitTilt("sky-jelly", 0, at(1600, 0.5))).toBeLessThan(-5);
  });

  test("the sky jelly's bell squeezes by how far it has risen: fully at its highest, wide open at its lowest, as it was at its middle height", () => {
    expect(pulseRise(gaitLift("sky-jelly", 0, at(1600, 0.25)))).toBeCloseTo(1, 5);
    expect(pulseRise(gaitLift("sky-jelly", 0, at(1600, 0.75)))).toBeCloseTo(-1, 5);
    expect(pulseRise(gaitLift("sky-jelly", 0, at(1600, 0)))).toBeCloseTo(0, 5);
  });
});

describe("their moves", () => {
  test("the mop bucket's four lines leave room to walk between their splashes", () => {
    const move = MONSTERS["mop-bucket"].move;
    const rays = move?.rays ?? { count: 0, at: [] };
    expect(rays.count).toBe(4);
    for (const ring of rays.at) expect(2 * ring * Math.sin(Math.PI / rays.count)).toBeGreaterThan(2 * (move?.radius ?? 0) + 0.4);
  });

  test("each move hits within its neighbours' moves", () => {
    const hit = (kind: MonsterKind) => MONSTERS[kind].move?.damage ?? MONSTERS[kind].moves?.[0]?.damage ?? { min: 0, max: 0 };
    for (const { kind, below, above } of NEW) {
      expect(hit(kind).min, kind).toBeGreaterThanOrEqual(Math.min(hit(below).min, hit(above).min));
      expect(hit(kind).max, kind).toBeLessThanOrEqual(Math.max(hit(below).max, hit(above).max));
    }
  });
});

describe("the quests of The Metro 1 and 2", () => {
  test("asked for these before 31 Dec 2026 (`QUEST_GOALS_BEFORE`), so a quest taken then counts on toward its new goal, and keep their coins", () => {
    const now = Object.fromEntries(MAPS.filter((map) => map !== "cloudtop").flatMap(questsOn).map((id) => [id, { goal: QUEST_GOALS_BEFORE[id] ?? QUESTS[id].goal, coins: QUESTS[id].coins }]));
    expect(now).toEqual({
      "mind-the-gap": { goal: { "tunnel-rat": 15 }, coins: 2 },
      "rat-run": { goal: { "tunnel-rat": 30 }, coins: 3 },
      "end-of-the-line": { goal: { "tunnel-rat": 48 }, coins: 3 },
      "moths-to-the-lamp": { goal: { "tunnel-rat": 9, "lamp-moth": 6 }, coins: 3 },
      "change-here": { goal: { "tunnel-rat": 18, "lamp-moth": 12 }, coins: 3 },
      "all-change": { goal: { "tunnel-rat": 29, "lamp-moth": 19 }, coins: 3 },
    });
  });
});

describe("how many there are", () => {
  const sharesFor = (map: PlainsMap, levels: readonly number[], older = 0) => {
    const field = newField(map, T0, 7);
    levels.forEach((level, i) => addFighter(field, Object.assign(newFighter(`p${i}`, { level, exp: 0 }, PLAINS[map].start, T0), i < older ? { unseen: unseenBy(OLD, true, true, 5) } : {})));
    return Object.fromEntries([...sharesHere(field)].filter(([, n]) => n > 0));
  };
  const here = ["metro1", "metro2", "cloudtop"] as const;

  test.each([
    ["metro1", 9, { stalagmite: 5, "tunnel-rat": 2, pigeon: 2 }, { stalagmite: 2, "tunnel-rat": 2, pigeon: 5 }],
    ["metro2", 11, { pigeon: 5, "lamp-moth": 2, "mop-bucket": 2, raccoon: 2 }, { pigeon: 2, "lamp-moth": 2, "mop-bucket": 2, raccoon: 5 }],
    ["cloudtop", 9, { "sky-jelly": 5, "cloud-lamb": 2, "sky-snail": 2 }, { "sky-jelly": 2, "cloud-lamb": 2, "sky-snail": 5 }],
  ] as const)("alone, %s holds %i, the most of the kind nearest your level at each end of its band", (map, count, low, high) => {
    expect(monstersFor(map, 1)).toBe(count);
    expect(sharesFor(map, [PLAINS[map].recommended[0]])).toEqual(low);
    expect(sharesFor(map, [PLAINS[map].recommended[1] ?? 0])).toEqual(high);
  });

  test("two people or more get as many as before, each kind keeping half its share and the rest going to the kind nearest their level", () => {
    expect(here.map((map) => [2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor(map, people)))).toEqual([
      [9, 12, 15, 18, 20, 22, 22],
      [12, 17, 21, 24, 24, 24, 24],
      [13, 18, 22, 24, 24, 24, 24],
    ]);
    expect([2, 4, 8].map((people) => sharesFor(here[0], Array.from({ length: people }, () => PLAINS[here[0]].recommended[0])))).toEqual([
      { stalagmite: 5, "tunnel-rat": 2, pigeon: 2 },
      { stalagmite: 10, "tunnel-rat": 3, pigeon: 2 },
      { stalagmite: 15, "tunnel-rat": 5, pigeon: 2 },
    ]);
  });

  test("a phone from before alone gets the map's number of the kinds it knows", () => {
    expect(here.map((map) => sharesFor(map, [PLAINS[map].recommended[0]], 1))).toEqual([
      { stalagmite: 6, "tunnel-rat": 3 },
      { "lamp-moth": 11 },
      { "cloud-lamb": 9 },
    ]);
  });
});
