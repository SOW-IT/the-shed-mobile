import { describe, expect, test } from "vitest";
import {
  gaitLift,
  gaitPace,
  gaitTilt,
  MONSTERS,
  PLAINS,
  questsOn,
  QUEST_GOALS_BEFORE,
  QUESTS,
  type MonsterKind,
  type PlainsMap,
} from "./plains";


describe("a monster for Lv. 22, 25 and 27", () => {
  test("The Highlands 2 has a monster at 21, 22, 23 and 24, and The Highlands 3 at 24 to 27", () => {
    const levelsOn = (map: PlainsMap) => [...new Set(PLAINS[map].monsters.map((kind) => MONSTERS[kind].level))].sort((a, b) => a - b);
    expect([levelsOn("highlands2"), levelsOn("highlands3")]).toEqual([[21, 22, 23, 24], [24, 25, 26, 27]]);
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


