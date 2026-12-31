import { describe, expect, test } from "vitest";
import {
  addFighter,
  gaitLift,
  gaitPace,
  gaitTilt,
  monstersFor,
  MONSTERS,
  newField,
  newFighter,
  PLAINS,
  questExp,
  questsOn,
  QUESTS,
  sharesHere,
  unseenBy,
  type MonsterKind,
  type PlainsMap,
} from "./plains";

const T0 = 1_000_000;
const OLD = "2.17.350";
const NEW: readonly { kind: MonsterKind; below: MonsterKind; above: MonsterKind }[] = [
  { kind: "scarab", below: "cairn", above: "mummy" },
  { kind: "gargoyle", below: "mummy", above: "asp" },
  { kind: "asp", below: "gargoyle", above: "stone-golem" },
];
const MAPS: readonly PlainsMap[] = ["ruins2", "ruins3"];

describe("a monster for Lv. 29, 31 and 33", () => {
  test("The Ruins 2 and 3 keep their monsters and gain the new ones", () => {
    expect(PLAINS.ruins2.monsters).toEqual(["cairn", "cairn", "cairn", "cairn", "canopic-jar", "canopic-jar", "canopic-jar", "scarab", "scarab", "mummy", "mummy", "gargoyle"]);
    expect(PLAINS.ruins3.monsters).toEqual(["gargoyle", "gargoyle", "gargoyle", "jackal", "jackal", "jackal", "asp", "asp", "stone-golem", "stone-golem"]);
  });

  const at = (period: number, share: number) => Math.round(period * 1000 + share * period);
  const range = (kind: MonsterKind, period: number, from: number, to: number, pick: typeof gaitLift) => Array.from({ length: Math.round((to - from) * period) }, (_, i) => pick(kind, 0, at(period, from) + i));

  test("the scarab skitters in four quick dashes, leaning into each, low to the ground, then stops", () => {
    const moving = range("scarab", 1400, 0, 1, gaitPace).map((pace) => pace > 0);
    expect(moving.filter((on, i) => on && !moving[i - 1])).toHaveLength(4);
    expect(gaitTilt("scarab", 0, at(1400, 0.05))).toBeGreaterThan(4.5);
    expect(Math.min(...range("scarab", 1400, 0, 1, gaitTilt))).toBe(0);
    expect(Math.max(...range("scarab", 1400, 0, 1, gaitLift))).toBe(0);
    expect([gaitPace("scarab", 0, at(1400, 0.13)), gaitPace("scarab", 0, at(1400, 0.8)), gaitTilt("scarab", 0, at(1400, 0.8))]).toEqual([0, 0, 0]);
  });

  test("the gargoyle hops twice on its little wings, leaning forward as it springs and back as it lands, then crouches", () => {
    const moving = range("gargoyle", 1600, 0, 1, gaitPace).map((pace) => pace > 0);
    expect(moving.filter((on, i) => on && !moving[i - 1])).toHaveLength(2);
    expect(gaitLift("gargoyle", 0, at(1600, 0.11))).toBeCloseTo(0.3, 2);
    expect(gaitLift("gargoyle", 0, at(1600, 0.41))).toBeCloseTo(0.3, 2);
    expect(gaitTilt("gargoyle", 0, at(1600, 0.055))).toBeGreaterThan(8);
    expect(gaitTilt("gargoyle", 0, at(1600, 0.165))).toBeLessThan(-8);
    expect([gaitPace("gargoyle", 0, at(1600, 0.26)), gaitPace("gargoyle", 0, at(1600, 0.8)), gaitLift("gargoyle", 0, at(1600, 0.8)), gaitTilt("gargoyle", 0, at(1600, 0.8))]).toEqual([0, 0, 0, 0]);
  });

  test("the asp sidewinds without stopping: it surges twice for each sway from side to side, and stays on the ground", () => {
    const paces = range("asp", 1400, 0, 1, gaitPace);
    expect(Math.min(...paces)).toBeGreaterThan(0.35);
    expect(gaitPace("asp", 0, at(1400, 0.125))).toBeCloseTo(1.6, 2);
    expect(gaitPace("asp", 0, at(1400, 0.625))).toBeCloseTo(1.6, 2);
    expect(gaitTilt("asp", 0, at(1400, 0.25))).toBeCloseTo(6, 2);
    expect(gaitTilt("asp", 0, at(1400, 0.75))).toBeCloseTo(-6, 2);
    expect(Math.max(...range("asp", 1400, 0, 1, gaitLift))).toBe(0);
  });
});

describe("their moves", () => {
  test("each move hits within its neighbours' moves and slams, a new neighbour counted as the mummy below it or the stone golem above it", () => {
    const hit = (kind: MonsterKind) => MONSTERS[kind].move?.damage ?? MONSTERS[kind].stomp?.damage ?? { min: 0, max: 0 };
    const older = (kind: MonsterKind, instead: MonsterKind): MonsterKind => (NEW.some((one) => one.kind === kind) ? instead : kind);
    for (const { kind, below, above } of NEW) {
      const [low, high] = [older(below, "mummy"), older(above, "stone-golem")];
      expect(hit(kind).min, kind).toBeGreaterThanOrEqual(Math.min(hit(low).min, hit(high).min));
      expect(hit(kind).max, kind).toBeLessThanOrEqual(Math.max(hit(low).max, hit(high).max));
    }
    expect(NEW.map(({ kind }) => hit(kind))).toEqual([
      { min: 31, max: 35 },
      { min: 76, max: 86 },
      { min: 82, max: 93 },
    ]);
  });
});

describe("the quests of The Ruins 2 and 3", () => {
  test("keep their goals, EXP and coins: none asks for a new monster, and none is added", () => {
    const now = Object.fromEntries(MAPS.flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, exp: questExp(id), coins: QUESTS[id].coins }]));
    expect(now).toEqual({
      "under-wraps": { goal: { skeleton: 10, mummy: 5 }, exp: 5705, coins: 0 },
      "bare-bones": { goal: { skeleton: 20, mummy: 10 }, exp: 6845, coins: 0 },
      "curse-of-the-tomb": { goal: { skeleton: 32, mummy: 16 }, exp: 8210, coins: 0 },
      "its-a-wrap": { goal: { skeleton: 36, mummy: 18 }, exp: 9855, coins: 0 },
      "set-in-stone": { goal: { mummy: 10, "stone-golem": 5 }, exp: 7555, coins: 0 },
      "rock-bottom": { goal: { mummy: 20, "stone-golem": 10 }, exp: 9070, coins: 0 },
      "heart-of-stone": { goal: { mummy: 32, "stone-golem": 16 }, exp: 10885, coins: 0 },
      "stone-cold": { goal: { mummy: 36, "stone-golem": 18 }, exp: 13060, coins: 0 },
    });
  });
});

describe("how many there are", () => {
  const sharesFor = (map: PlainsMap, levels: readonly number[], older = 0) => {
    const field = newField(map, T0, 7);
    levels.forEach((level, i) => addFighter(field, Object.assign(newFighter(`p${i}`, { level, exp: 0 }, PLAINS[map].start, T0), i < older ? { unseen: unseenBy(OLD, true, true, 6) } : {})));
    return Object.fromEntries([...sharesHere(field)].filter(([, n]) => n > 0));
  };

  test("alone, The Ruins 2 holds 11: two skeletons, two mummies, a scarab, a gargoyle, a cairn and a canopic jar, and three more of its own kind nearest your level", () => {
    expect(monstersFor("ruins2", 1)).toBe(11);
    expect([27, 28, 29, 30, 31].map((level) => sharesFor("ruins2", [level]))).toEqual([
      { skeleton: 4, mummy: 2, scarab: 1, gargoyle: 1, cairn: 1, "canopic-jar": 2 },
      { skeleton: 2, mummy: 2, scarab: 1, gargoyle: 1, cairn: 1, "canopic-jar": 4 },
      { skeleton: 2, mummy: 4, scarab: 2, gargoyle: 1, cairn: 1, "canopic-jar": 1 },
      { skeleton: 2, mummy: 5, scarab: 1, gargoyle: 1, cairn: 1, "canopic-jar": 1 },
      { skeleton: 2, mummy: 4, scarab: 1, gargoyle: 2, cairn: 1, "canopic-jar": 1 },
    ]);
  });

  test("alone, The Ruins 3 holds 10: two mummies, two stone golems, an asp, a gargoyle and a jackal, and three more of its own kind nearest your level", () => {
    expect(monstersFor("ruins3", 1)).toBe(10);
    expect([31, 32, 33, 35].map((level) => sharesFor("ruins3", [level]))).toEqual([
      { mummy: 4, "stone-golem": 2, asp: 1, gargoyle: 1, jackal: 2 },
      { mummy: 2, "stone-golem": 2, asp: 1, gargoyle: 1, jackal: 4 },
      { mummy: 2, "stone-golem": 4, asp: 2, gargoyle: 1, jackal: 1 },
      { mummy: 2, "stone-golem": 5, asp: 1, gargoyle: 1, jackal: 1 },
    ]);
  });

  test("two people or more get as many as before, each kind keeping half its share and the rest going to the kind nearest their level", () => {
    expect(MAPS.map((map) => [2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor(map, people)))).toEqual([
      [11, 13, 17, 20, 22, 24, 24],
      [10, 12, 15, 17, 20, 22, 22],
    ]);
    expect([2, 4, 8].map((people) => sharesFor("ruins2", Array.from({ length: people }, () => 29)))).toEqual([
      { skeleton: 2, mummy: 4, scarab: 2, gargoyle: 1, cairn: 1, "canopic-jar": 1 },
      { skeleton: 3, mummy: 6, scarab: 5, gargoyle: 1, cairn: 1, "canopic-jar": 1 },
      { skeleton: 5, mummy: 10, scarab: 6, gargoyle: 1, cairn: 1, "canopic-jar": 1 },
    ]);
    expect([2, 4, 8].map((people) => sharesFor("ruins3", Array.from({ length: people }, () => 33)))).toEqual([
      { mummy: 2, "stone-golem": 4, asp: 2, gargoyle: 1, jackal: 1 },
      { mummy: 3, "stone-golem": 6, asp: 4, gargoyle: 1, jackal: 1 },
      { mummy: 5, "stone-golem": 10, asp: 5, gargoyle: 1, jackal: 1 },
    ]);
  });

  test("a phone from before alone gets the map's number of the kinds it knows, and beside an updated phone the kinds it knows at their shares", () => {
    expect(MAPS.map((map) => sharesFor(map, [PLAINS[map].recommended[0]], 1))).toEqual([
      { skeleton: 8, mummy: 2, cairn: 1 },
      { mummy: 8, "stone-golem": 2 },
    ]);
    expect(sharesFor("ruins2", [29, 29], 2)).toEqual({ skeleton: 3, mummy: 7, cairn: 1 });
    expect(sharesFor("ruins2", [29, 29], 1)).toEqual({ skeleton: 2, mummy: 5, scarab: 1, gargoyle: 1, cairn: 1, "canopic-jar": 1 });
  });
});
