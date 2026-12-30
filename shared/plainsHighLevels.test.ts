import { describe, expect, test } from "vitest";
import {
  gaitLift,
  gaitPace,
  gaitTilt,
  monsterShares,
  monstersFor,
  MONSTERS,
  PLAINS,
  questExp,
  questsOn,
  QUESTS,
  type MonsterKind,
  type PlainsMap,
} from "./plains";

const NEW: readonly { kind: MonsterKind; map: PlainsMap }[] = [
  { kind: "paper-parasol", map: "terraces3" },
  { kind: "dango", map: "terraces4" },
  { kind: "snow-penguin", map: "mountains3" },
  { kind: "snowman", map: "mountains3" },
];

describe("a monster for Lv. 39, 41, 43 and 45", () => {
  test("The Terraces 3 has a monster at 38, 39 and 40, The Terraces 4 at 40, 41 and 42, and The Mountains 3 at 42, 43, 45 and 46", () => {
    const levelsOn = (map: PlainsMap) => [...new Set(PLAINS[map].monsters.map((kind) => MONSTERS[kind].level))].sort((a, b) => a - b);
    expect([levelsOn("terraces3"), levelsOn("terraces4"), levelsOn("mountains3")]).toEqual([[38, 39, 40], [40, 41, 42], [42, 43, 45, 46]]);
  });

  test("the parasol spins three turns then wobbles to a stop; the dango taps twice on the spot then bounds; the penguin waddles, flops and slides slower and slower; the snowman leans back, then heaves itself over", () => {
    const at = (period: number, share: number) => Math.round(period * 1000 + share * period);
    const turns = Array.from({ length: 1260 }, (_, i) => gaitLift("paper-parasol", 0, 1_800_000 + i));
    expect(turns.filter((lift, i) => i > 0 && i < turns.length - 1 && lift > turns[i - 1] && lift >= turns[i + 1])).toHaveLength(3);
    expect([gaitPace("paper-parasol", 0, at(1800, 0.8)), gaitLift("paper-parasol", 0, at(1800, 0.8))]).toEqual([0, 0]);
    expect(Math.abs(gaitTilt("paper-parasol", 0, at(1800, 0.74)))).toBeGreaterThan(5);
    expect([0.085, 0.255].map((share) => gaitPace("dango", 0, at(1900, share)))).toEqual([0, 0]);
    for (const share of [0.085, 0.255]) expect(gaitLift("dango", 0, at(1900, share))).toBeCloseTo(0.45, 1);
    expect(gaitLift("dango", 0, at(1900, 0.61))).toBeCloseTo(1.9);
    expect(gaitPace("snow-penguin", 0, at(2400, 0.1))).toBe(0);
    expect(gaitTilt("snow-penguin", 0, at(2400, 0.6))).toBe(78);
    const slide = [0.32, 0.5, 0.7, 0.86].map((share) => gaitPace("snow-penguin", 0, at(2400, share)));
    expect([...slide].sort((a, b) => b - a)).toEqual(slide);
    expect(slide[0]).toBeLessThan(3.5);
    expect(gaitTilt("snowman", 0, at(1700, 0.34))).toBeLessThan(-15);
    expect(gaitPace("snowman", 0, at(1700, 0.2))).toBe(0);
    expect(gaitTilt("snowman", 0, at(1700, 0.69))).toBeGreaterThan(20);
  });
});

describe("their moves", () => {
  test("three snowballs together do no more than the yeti's slam", () => {
    const balls = MONSTERS.snowman.move;
    expect((balls?.shots?.count ?? 0) * (balls?.damage.max ?? 0)).toBeLessThanOrEqual(MONSTERS.yeti.stomp?.damage.max ?? 0);
  });
});

describe("the quests of The Terraces 3 and 4 and The Mountains 3", () => {
  test("keep their goals and EXP: none asks for a new monster, and none is added", () => {
    expect(Object.fromEntries((["terraces3", "terraces4", "mountains3"] as const).flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, exp: questExp(id) }]))).toEqual({
      "drum-roll": { goal: { "drum-panda": 10, "tile-gecko": 5 }, exp: 12620 },
      "on-the-tiles": { goal: { "drum-panda": 20, "tile-gecko": 10 }, exp: 15140 },
      "beat-the-drum": { goal: { "drum-panda": 32, "tile-gecko": 16 }, exp: 18170 },
      "cut-flowers": { goal: { "petal-mantis": 10, "tile-gecko": 5 }, exp: 15255 },
      "praying-for-rain": { goal: { "petal-mantis": 20, "tile-gecko": 10 }, exp: 18305 },
      "festival-night": { goal: { "petal-mantis": 32, "tile-gecko": 16 }, exp: 21965 },
      "snow-blind": { goal: { eagle: 10, yeti: 5 }, exp: 20955 },
      "big-foot": { goal: { eagle: 20, yeti: 10 }, exp: 25145 },
      "peak-season": { goal: { eagle: 32, yeti: 16 }, exp: 30175 },
      abominable: { goal: { eagle: 36, yeti: 18 }, exp: 36210 },
    });
  });
});

test("alone, you meet one of each new kind, and at least two of each kind the quests ask for", () => {
  for (const map of ["terraces3", "terraces4", "mountains3"] as const) {
    const shares = monsterShares(map, monstersFor(map, 1));
    for (const { kind } of NEW.filter((one) => one.map === map)) expect(shares.get(kind), kind).toBe(1);
    for (const kind of questsOn(map).flatMap((id) => Object.keys(QUESTS[id].goal) as MonsterKind[])) expect(shares.get(kind), kind).toBeGreaterThanOrEqual(2);
  }
});
