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
  questsOn,
  QUEST_GOALS_BEFORE,
  QUESTS,
  sharesHere,
  unseenBy,
  type MonsterKind,
  type PlainsMap,
} from "./plains";

const T0 = 1_000_000;
const OLD = "2.17.348";

describe("a monster for Lv. 22, 25 and 27", () => {
  test("The Highlands 2 has a monster at 21, 22, 23 and 24, and The Highlands 3 at 23 to 27", () => {
    const levelsOn = (map: PlainsMap) => [...new Set(PLAINS[map].monsters.map((kind) => MONSTERS[kind].level))].sort((a, b) => a - b);
    expect([levelsOn("highlands2"), levelsOn("highlands3")]).toEqual([[21, 22, 23, 24], [23, 24, 25, 26, 27]]);
  });

  test("the thistle shuffles one way and then the other, then stops and shakes; the haggis lollops along leaning to its short legs, then stops; the cairn totters forward twice, rocks back between and wobbles still", () => {
    const at = (period: number, share: number) => Math.round(period * 1000 + share * period);
    expect(gaitTilt("thistle", 0, at(1500, 0.11))).toBeGreaterThan(5);
    expect(gaitTilt("thistle", 0, at(1500, 0.41))).toBeLessThan(-5);
    expect(gaitPace("thistle", 0, at(1500, 0.11))).toBeGreaterThan(0);
    expect(gaitPace("thistle", 0, at(1500, 0.65))).toBe(0);
    expect(Math.max(...Array.from({ length: 300 }, (_, i) => Math.abs(gaitTilt("thistle", 0, at(1500, 0.6) + i))))).toBeGreaterThan(3);
    const run = Array.from({ length: 780 }, (_, i) => gaitTilt("haggis", 0, at(1200, 0) + i));
    expect(run.reduce((a, b) => a + b, 0) / run.length).toBeGreaterThan(5);
    expect(Math.max(...Array.from({ length: 780 }, (_, i) => gaitLift("haggis", 0, at(1200, 0) + i)))).toBeCloseTo(0.7, 1);
    expect([gaitPace("haggis", 0, at(1200, 0.8)), gaitTilt("haggis", 0, at(1200, 0.8))]).toEqual([0, 0]);
    for (const share of [0.19, 0.53]) {
      expect(gaitTilt("cairn", 0, at(2000, share)), String(share)).toBeGreaterThan(12);
      expect(gaitPace("cairn", 0, at(2000, share)), String(share)).toBeGreaterThan(0);
    }
    expect(gaitTilt("cairn", 0, at(2000, 0.36))).toBeLessThan(-4);
    expect(gaitPace("cairn", 0, at(2000, 0.36))).toBe(0);
    expect(gaitPace("cairn", 0, at(2000, 0.75))).toBe(0);
  });
});

describe("their moves", () => {
  test("three pebbles together do no more than the bull's charge; the burr hits between the hawk's strafe and the boar's charge, and the haggis's landing between the hawk's strafe and the bull's charge", () => {
    const pebbles = MONSTERS.cairn.move;
    expect((pebbles?.shots?.count ?? 0) * (pebbles?.damage.max ?? 0)).toBeLessThanOrEqual(MONSTERS.bull.move?.damage.max ?? 0);
    const hit = (kind: MonsterKind) => MONSTERS[kind].move?.damage ?? { min: 0, max: 0 };
    expect(hit("thistle").min).toBeGreaterThanOrEqual(hit("hawk").min);
    expect(hit("thistle").max).toBeLessThanOrEqual(hit("boar").max);
    expect(hit("haggis").min).toBeGreaterThan(hit("hawk").min);
    expect(hit("haggis").max).toBeLessThan(hit("bull").max);
  });
});

describe("the quests of The Highlands 2 and 3", () => {
  test("asked for these before 31 Dec 2026 (`QUEST_GOALS_BEFORE`), so a quest taken then counts on toward its new goal, and keep their coins", () => {
    expect(Object.fromEntries((["highlands2", "highlands3"] as const).flatMap(questsOn).map((id) => [id, { goal: QUEST_GOALS_BEFORE[id] ?? QUESTS[id].goal, coins: QUESTS[id].coins }]))).toEqual({
      "boar-hunt": { goal: { boar: 10, hawk: 5 }, coins: 0 },
      hawkeye: { goal: { boar: 20, hawk: 10 }, coins: 0 },
      "eyes-on-the-skies": { goal: { boar: 32, hawk: 16 }, coins: 0 },
      "seeing-red": { goal: { hawk: 10, bull: 5 }, coins: 0 },
      "by-the-horns": { goal: { hawk: 20, bull: 10 }, coins: 0 },
      "top-of-the-world": { goal: { hawk: 32, bull: 16 }, coins: 0 },
    });
  });
});

describe("how many there are", () => {
  const sharesFor = (map: PlainsMap, levels: readonly number[], older = 0) => {
    const field = newField(map, T0, 7);
    levels.forEach((level, i) => addFighter(field, Object.assign(newFighter(`p${i}`, { level, exp: 0 }, PLAINS[map].start, T0), i < older ? { unseen: unseenBy(OLD, true, true, 3) } : {})));
    return Object.fromEntries([...sharesHere(field)].filter(([, n]) => n > 0));
  };

  test("alone, The Highlands 2 holds nine (it held five, then six, then eight): two boars, two hawks, a thistle and a wildcat, and three more of the kind nearest your level", () => {
    expect(monstersFor("highlands2", 1)).toBe(9);
    expect(sharesFor("highlands2", [21])).toEqual({ boar: 5, hawk: 2, thistle: 1, wildcat: 1 });
  });

  test("alone, The Highlands 3 holds ten (it held five, then seven, then nine): two hawks, two bulls, a haggis, a cairn and a wildcat, and three more of the kind nearest your level, shared with the hawks a level away", () => {
    expect(monstersFor("highlands3", 1)).toBe(10);
    expect(sharesFor("highlands3", [24])).toEqual({ hawk: 4, bull: 2, haggis: 1, cairn: 1, wildcat: 2 });
    expect(sharesFor("highlands3", [25])).toEqual({ hawk: 2, bull: 4, haggis: 2, cairn: 1, wildcat: 1 });
    expect(sharesFor("highlands3", [26])).toEqual({ hawk: 2, bull: 5, haggis: 1, cairn: 1, wildcat: 1 });
    expect(sharesFor("highlands3", [27])).toEqual({ hawk: 2, bull: 4, haggis: 1, cairn: 2, wildcat: 1 });
  });

  test("two people or more get as many as before (5 boars and 3 hawks, 9 and 5, 14 and 7; 6 hawks and 3 bulls, 10 and 5, 14 and 7), each kind keeping half its share and the rest going to the kind nearest their level, shared with the quest's kind a level away", () => {
    expect([2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor("highlands2", people))).toEqual([9, 11, 14, 16, 19, 21, 21]);
    expect([2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor("highlands3", people))).toEqual([10, 12, 15, 17, 19, 21, 21]);
    const levels = (people: number) => Array.from({ length: people }, () => 24);
    expect([2, 4, 8].map((people) => sharesFor("highlands2", levels(people)))).toEqual([{ boar: 2, hawk: 4, thistle: 1, wildcat: 2 }, { boar: 3, hawk: 6, thistle: 1, wildcat: 4 }, { boar: 5, hawk: 10, thistle: 1, wildcat: 5 }]);
    expect([2, 4, 8].map((people) => sharesFor("highlands3", levels(people)))).toEqual([{ hawk: 4, bull: 2, haggis: 1, cairn: 1, wildcat: 2 }, { hawk: 7, bull: 2, haggis: 1, cairn: 1, wildcat: 4 }, { hawk: 13, bull: 2, haggis: 1, cairn: 1, wildcat: 4 }]);
  });

  test("a phone from before alone gets the map's six or seven of the kinds it knows, and beside an updated phone the kinds it knows at their shares", () => {
    expect(sharesFor("highlands2", [24], 1)).toEqual({ boar: 3, hawk: 6 });
    expect(sharesFor("highlands3", [24], 1)).toEqual({ hawk: 8, bull: 2 });
    expect(sharesFor("highlands3", [24, 24], 2)).toEqual({ hawk: 8, bull: 2 });
    expect(sharesFor("highlands3", [24, 24], 1)).toEqual({ hawk: 5, bull: 2, haggis: 1, cairn: 1, wildcat: 1 });
  });
});
