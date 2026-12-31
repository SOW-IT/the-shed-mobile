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
const OLD = "2.17.349";
const MAPS = ["desert1", "caverns2", "desert2", "caverns3", "desert3", "caverns4"] as const;

describe("a monster for Lv. 50, 54, 55, 59, 62 and 65", () => {
  test("the prickly pear is harder than the glowcap a level below it", () => {
    for (const pick of [(kind: MonsterKind) => MONSTERS[kind].hp, (kind: MonsterKind) => MONSTERS[kind].exp, (kind: MonsterKind) => MONSTERS[kind].touch.max]) expect(pick("prickly-pear")).toBeGreaterThan(pick("glowcap"));
  });

  const at = (period: number, share: number) => Math.round(period * 1000 + share * period);
  const range = (kind: MonsterKind, period: number, from: number, to: number, pick: typeof gaitLift) => Array.from({ length: Math.round((to - from) * period) }, (_, i) => pick(kind, 0, at(period, from) + i));

  test("the tumbleweed rolls on in two bounces, leaning into them, then rests", () => {
    expect(gaitLift("tumbleweed", 0, at(1600, 0.15))).toBeGreaterThan(0.6);
    expect(gaitLift("tumbleweed", 0, at(1600, 0.3))).toBeLessThan(0.05);
    expect(gaitLift("tumbleweed", 0, at(1600, 0.45))).toBeGreaterThan(0.4);
    expect(gaitTilt("tumbleweed", 0, at(1600, 0.3))).toBeGreaterThan(15);
    expect([gaitPace("tumbleweed", 0, at(1600, 0.8)), gaitLift("tumbleweed", 0, at(1600, 0.8)), gaitTilt("tumbleweed", 0, at(1600, 0.8))]).toEqual([0, 0, 0]);
  });

  test("the glowcap glides with its cap bobbing twice, swaying one way and then the other, then stands", () => {
    const lifts = range("glowcap", 2000, 0, 0.5, gaitLift);
    const peaks = lifts.filter((lift, i) => i > 0 && i < lifts.length - 1 && lift > 0.6 && lift >= lifts[i - 1] && lift > lifts[i + 1]);
    expect(peaks).toHaveLength(2);
    expect(gaitTilt("glowcap", 0, at(2000, 0.125))).toBeGreaterThan(3);
    expect(gaitTilt("glowcap", 0, at(2000, 0.375))).toBeLessThan(-3);
    expect(gaitPace("glowcap", 0, at(2000, 0.7))).toBe(0);
  });

  test("the prickly pear heaves itself up slowly leaning back, drops, and shudders when it lands", () => {
    expect(gaitLift("prickly-pear", 0, at(1400, 0.1))).toBeLessThan(gaitLift("prickly-pear", 0, at(1400, 0.32)));
    expect(gaitTilt("prickly-pear", 0, at(1400, 0.32))).toBeLessThan(-4);
    const shudder = range("prickly-pear", 1400, 0.45, 0.75, gaitTilt);
    expect(Math.max(...shudder)).toBeGreaterThan(1.5);
    expect(Math.min(...shudder)).toBeLessThan(-1.5);
    expect([gaitPace("prickly-pear", 0, at(1400, 0.6)), gaitPace("prickly-pear", 0, at(1400, 0.9)), gaitTilt("prickly-pear", 0, at(1400, 0.9))]).toEqual([0, 0, 0]);
  });

  test("the quartz tortoise trundles on four short steps, rocking from side to side, then stops", () => {
    const tilts = range("quartz-tortoise", 2200, 0, 0.7, gaitTilt);
    const sides = tilts.map(Math.sign).filter((sign, i, all) => sign !== 0 && sign !== all[i - 1]);
    expect(sides).toEqual([1, -1, 1, -1]);
    expect(Math.max(...range("quartz-tortoise", 2200, 0, 0.7, gaitLift))).toBeCloseTo(0.2, 2);
    expect(gaitPace("quartz-tortoise", 0, at(2200, 0.85))).toBe(0);
  });

  test("the dust devil never stops: it sways both ways, off the ground, as fast standing as moving", () => {
    const tilts = range("dust-devil", 700, 0, 1, gaitTilt);
    expect(Math.max(...tilts)).toBeGreaterThan(7);
    expect(Math.min(...tilts)).toBeLessThan(-7);
    expect(Math.min(...range("dust-devil", 700, 0, 1, gaitLift))).toBeGreaterThan(0.05);
    expect(new Set(range("dust-devil", 700, 0, 1, gaitPace))).toEqual(new Set([1]));
  });

  test("the stalagmite scrapes forward in four little shuffles with stops between, then stands", () => {
    const moving = range("stalagmite", 2400, 0, 1, gaitPace).map((pace) => pace > 0);
    expect(moving.filter((on, i) => on && !moving[i - 1])).toHaveLength(4);
    expect(gaitTilt("stalagmite", 0, at(2400, 0.04))).toBeGreaterThan(3);
    expect([gaitPace("stalagmite", 0, at(2400, 0.11)), gaitPace("stalagmite", 0, at(2400, 0.8))]).toEqual([0, 0]);
  });
});

describe("their moves", () => {
  test("three spore puffs together do no more than the crystal crab's snap; each other move hits within its neighbours' moves", () => {
    const hit = (kind: MonsterKind) => MONSTERS[kind].move?.damage ?? MONSTERS[kind].moves?.[0]?.damage ?? { min: 0, max: 0 };
    const puffs = MONSTERS.glowcap.move;
    expect((puffs?.shots?.count ?? 0) * (puffs?.damage.max ?? 0)).toBeLessThanOrEqual(hit("crystal-crab").max);
    expect(hit("tumbleweed").min).toBeGreaterThan(hit("glow-worm").min);
    expect(hit("tumbleweed").max).toBeLessThan(hit("mole").max);
    expect(hit("prickly-pear").max).toBeLessThan(hit("crystal-crab").max);
    expect(hit("quartz-tortoise").max).toBeLessThan(hit("boulder-bug").max);
    expect(hit("dust-devil").max).toBeLessThanOrEqual(Math.max(hit("cave-wisp").max, hit("tunnel-rat").max));
    expect(hit("stalagmite").max).toBeLessThanOrEqual(hit("tunnel-rat").max);
  });
});

describe("the quests of The Desert and The Caverns 2 to 4", () => {
  test("keep their goals, EXP and coins: none asks for a new monster, and none is added", () => {
    const now = Object.fromEntries(MAPS.flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, exp: questExp(id), coins: QUESTS[id].coins }]));
    expect(now).toEqual({
      "sting-operation": { goal: { scorpion: 10, "sand-worm": 5 }, exp: 29580, coins: 1 },
      "shifting-sands": { goal: { scorpion: 20, "sand-worm": 10 }, exp: 35495, coins: 1 },
      "a-sting-in-the-tail": { goal: { scorpion: 32, "sand-worm": 16 }, exp: 42595, coins: 1 },
      "sand-in-your-boots": { goal: { scorpion: 36, "sand-worm": 18 }, exp: 51115, coins: 1 },
      "desert-storm": { goal: { scorpion: 44, "sand-worm": 22 }, exp: 61340, coins: 1 },
      "molehills": { goal: { "glow-worm": 8, mole: 5, "pale-newt": 2 }, exp: 38305, coins: 1 },
      "under-your-feet": { goal: { "glow-worm": 15, mole: 10, "pale-newt": 5 }, exp: 45970, coins: 1 },
      "the-burrows": { goal: { "glow-worm": 24, mole: 16, "pale-newt": 8 }, exp: 55160, coins: 1 },
      "tunnel-vision": { goal: { "glow-worm": 27, mole: 18, "pale-newt": 9 }, exp: 66195, coins: 1 },
      "down-the-hole": { goal: { "glow-worm": 33, mole: 22, "pale-newt": 11 }, exp: 79435, coins: 1 },
      "can-of-worms": { goal: { "sand-worm": 10, vulture: 5 }, exp: 45515, coins: 1 },
      "circling-overhead": { goal: { "sand-worm": 20, vulture: 10 }, exp: 54615, coins: 1 },
      "dust-to-dust": { goal: { "sand-worm": 32, vulture: 16 }, exp: 65540, coins: 1 },
      "the-worm-turns": { goal: { "sand-worm": 36, vulture: 18 }, exp: 78645, coins: 1 },
      "bone-yard": { goal: { "sand-worm": 44, vulture: 22 }, exp: 94375, coins: 1 },
      "pale-and-blind": { goal: { "pale-newt": 8, "crystal-crab": 5, "boulder-bug": 2 }, exp: 58940, coins: 1 },
      "hard-shells": { goal: { "pale-newt": 15, "crystal-crab": 10, "boulder-bug": 5 }, exp: 70730, coins: 1 },
      "the-crystal-ring": { goal: { "pale-newt": 24, "crystal-crab": 16, "boulder-bug": 8 }, exp: 84875, coins: 1 },
      "crystal-clear": { goal: { "pale-newt": 27, "crystal-crab": 18, "boulder-bug": 9 }, exp: 101850, coins: 1 },
      "shell-shock": { goal: { "pale-newt": 33, "crystal-crab": 22, "boulder-bug": 11 }, exp: 122220, coins: 1 },
      "picked-clean": { goal: { vulture: 10, "sand-worm": 5 }, exp: 70025, coins: 1 },
      "high-noon": { goal: { vulture: 20, "sand-worm": 10 }, exp: 84035, coins: 1 },
      "lord-of-the-dunes": { goal: { vulture: 32, "sand-worm": 16 }, exp: 100840, coins: 1 },
      "heat-wave": { goal: { vulture: 36, "sand-worm": 18 }, exp: 121005, coins: 1 },
      mirage: { goal: { vulture: 44, "sand-worm": 22 }, exp: 145210, coins: 1 },
      "rolling-stones": { goal: { "boulder-bug": 8, "cave-wisp": 5, spiderling: 2 }, exp: 90685, coins: 1 },
      "will-o-the-wisp": { goal: { "boulder-bug": 15, "cave-wisp": 10, spiderling: 5 }, exp: 108825, coins: 1 },
      "the-spiders-hollow": { goal: { "boulder-bug": 24, "cave-wisp": 16, spiderling: 8 }, exp: 130590, coins: 1 },
      "tangled-web": { goal: { "boulder-bug": 27, "cave-wisp": 18, spiderling: 9 }, exp: 156705, coins: 1 },
      "into-the-web": { goal: { "boulder-bug": 33, "cave-wisp": 22, spiderling: 11 }, exp: 188050, coins: 1 },
    });
  });
});

describe("how many there are", () => {
  const sharesFor = (map: PlainsMap, levels: readonly number[], older = 0) => {
    const field = newField(map, T0, 7);
    levels.forEach((level, i) => addFighter(field, Object.assign(newFighter(`p${i}`, { level, exp: 0 }, PLAINS[map].start, T0), i < older ? { unseen: unseenBy(OLD, true, true, 4) } : {})));
    return Object.fromEntries([...sharesHere(field)].filter(([, n]) => n > 0));
  };
  const firstLevel = (map: PlainsMap) => PLAINS[map].recommended[0];

  test.each([
    ["desert1", 10, { scorpion: 5, "sand-worm": 2, tumbleweed: 1, mole: 1, antlion: 1 }, { scorpion: 2, "sand-worm": 5, tumbleweed: 1, mole: 1, antlion: 1 }],
    ["caverns2", 12, { "glow-worm": 4, mole: 3, "pale-newt": 2, glowcap: 1, "sand-worm": 1, firefly: 1 }, { "glow-worm": 2, mole: 2, "pale-newt": 2, glowcap: 4, "sand-worm": 1, firefly: 1 }],
    ["desert2", 8, { "sand-worm": 5, vulture: 2, "prickly-pear": 1 }, { "sand-worm": 2, vulture: 5, "prickly-pear": 1 }],
    ["caverns3", 11, { "pale-newt": 2, "crystal-crab": 5, "boulder-bug": 2, "quartz-tortoise": 1, pangolin: 1 }, { "pale-newt": 2, "crystal-crab": 2, "boulder-bug": 2, "quartz-tortoise": 1, pangolin: 4 }],
    ["desert3", 10, { vulture: 5, "sand-worm": 2, "dust-devil": 1, "boulder-bug": 1, "quartz-tortoise": 1 }, { vulture: 2, "sand-worm": 2, "dust-devil": 4, "boulder-bug": 1, "quartz-tortoise": 1 }],
    ["caverns4", 12, { "boulder-bug": 2, "cave-wisp": 4, spiderling: 2, stalagmite: 1, pangolin: 2, "cave-toad": 1 }, { "boulder-bug": 2, "cave-wisp": 2, spiderling: 2, stalagmite: 4, pangolin: 1, "cave-toad": 1 }],
  ] as const)("alone, %s holds %i, more of the kind nearest your level at each end of its band", (map, count, low, high) => {
    expect(monstersFor(map, 1)).toBe(count);
    expect(sharesFor(map, [firstLevel(map)])).toEqual(low);
    expect(sharesFor(map, [PLAINS[map].recommended[1] ?? 0])).toEqual(high);
  });

  test("two people or more get as many as before, each kind keeping half its share and the rest going to the kind nearest their level", () => {
    expect(MAPS.map((map) => [2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor(map, people)))).toEqual([
      [12, 17, 21, 24, 24, 24, 24],
      [12, 16, 20, 23, 24, 24, 24],
      [12, 16, 21, 24, 24, 24, 24],
      [11, 14, 18, 20, 23, 24, 24],
      [10, 14, 17, 20, 22, 24, 24],
      [12, 16, 20, 23, 24, 24, 24],
    ]);
    expect([2, 4, 8].map((people) => sharesFor("desert1", Array.from({ length: people }, () => 47)))).toEqual([
      { scorpion: 7, "sand-worm": 2, tumbleweed: 1, mole: 1, antlion: 1 },
      { scorpion: 16, "sand-worm": 2, tumbleweed: 1, mole: 1, antlion: 1 },
      { scorpion: 19, "sand-worm": 2, tumbleweed: 1, mole: 1, antlion: 1 },
    ]);
    expect([2, 4, 8].map((people) => sharesFor("caverns4", Array.from({ length: people }, () => 60)))).toEqual([
      { "boulder-bug": 2, "cave-wisp": 4, spiderling: 2, stalagmite: 1, pangolin: 2, "cave-toad": 1 },
      { "boulder-bug": 3, "cave-wisp": 8, spiderling: 2, stalagmite: 1, pangolin: 5, "cave-toad": 1 },
      { "boulder-bug": 4, "cave-wisp": 10, spiderling: 2, stalagmite: 1, pangolin: 6, "cave-toad": 1 },
    ]);
  });

  test("a phone from before alone gets the map's number of the kinds it knows, and beside an updated phone the kinds it knows at their shares", () => {
    expect(MAPS.map((map) => sharesFor(map, [firstLevel(map)], 1))).toEqual([
      { scorpion: 7, "sand-worm": 2, mole: 1 },
      { "glow-worm": 5, mole: 4, "pale-newt": 2, "sand-worm": 1 },
      { "sand-worm": 6, vulture: 2 },
      { "pale-newt": 2, "crystal-crab": 7, "boulder-bug": 2 },
      { vulture: 7, "sand-worm": 2, "boulder-bug": 1 },
      { "boulder-bug": 3, "cave-wisp": 7, spiderling: 2 },
    ]);
    expect(sharesFor("caverns4", [60, 60], 2)).toEqual({ "boulder-bug": 3, "cave-wisp": 7, spiderling: 2 });
    expect(sharesFor("caverns4", [60, 60], 1)).toEqual({ "boulder-bug": 2, "cave-wisp": 5, spiderling: 2, stalagmite: 1, pangolin: 1, "cave-toad": 1 });
  });
});
