import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  gaitLift,
  gaitPace,
  gaitTilt,
  HIT_AT_MS,
  isBossKind,
  isMiniKind,
  maxHp,
  MONSTER_SET,
  monsterSetOf,
  monstersFor,
  MONSTERS,
  newField,
  newFighter,
  PLAINS,
  PLAINS_MAPS,
  questExp,
  questsOn,
  QUESTS,
  removeFighter,
  RESPAWN_MS,
  sharesHere,
  spoilPrice,
  STEP_MS,
  tiltsForward,
  unseenBy,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type MoveKind,
  type PlainsMap,
} from "./plains";
import { WALK_SPEED } from "./world";

const T0 = 1_000_000;
const OLD = "2.17.349";
const NEW: readonly { kind: MonsterKind; level: number; map: PlainsMap; below: MonsterKind; above: MonsterKind }[] = [
  { kind: "tumbleweed", level: 50, map: "desert1", below: "glow-worm", above: "mole" },
  { kind: "glowcap", level: 54, map: "caverns2", below: "pale-newt", above: "crystal-crab" },
  { kind: "prickly-pear", level: 55, map: "desert2", below: "pale-newt", above: "crystal-crab" },
  { kind: "quartz-tortoise", level: 59, map: "caverns3", below: "boulder-bug", above: "cave-wisp" },
  { kind: "dust-devil", level: 62, map: "desert3", below: "cave-wisp", above: "spiderling" },
  { kind: "stalagmite", level: 65, map: "caverns4", below: "spiderling", above: "tunnel-rat" },
];
const MAPS = NEW.map(({ map }) => map);
const PERIODS: Partial<Record<MonsterKind, number>> = { tumbleweed: 1600, glowcap: 2000, "prickly-pear": 1400, "quartz-tortoise": 2200, "dust-devil": 700, stalagmite: 2400 };
const OPEN: Partial<Record<PlainsMap, { x: number; z: number }>> = {};
const openOn = (map: PlainsMap) => OPEN[map] ?? PLAINS[map].start;
const between = (value: number, a: number, b: number) => value > Math.min(a, b) && value < Math.max(a, b);
const movesOf = (kind: MonsterKind): MoveKind[] => (MONSTERS[kind].moves ?? (MONSTERS[kind].move ? [MONSTERS[kind].move] : [])).map((move) => move.kind);
const listed = (kind: MonsterKind) => !isBossKind(kind) && !isMiniKind(kind);

describe("a monster for Lv. 50, 54, 55, 59, 62 and 65", () => {
  test("every level from 47 to 65 has an ordinary monster but 48, 60 and 64", () => {
    const levels = new Set(PLAINS_MAPS.filter((map) => !PLAINS[map].dungeon).flatMap((map) => PLAINS[map].monsters.filter(listed).map((kind) => MONSTERS[kind].level)));
    expect(Array.from({ length: 19 }, (_, i) => 47 + i).filter((level) => !levels.has(level))).toEqual([48, 60, 64]);
  });

  test("each lives on one map, whose levels hold its own, and each of those maps has one new monster", () => {
    for (const { kind, map, level } of NEW) {
      expect(PLAINS_MAPS.filter((one) => PLAINS[one].monsters.includes(kind)), kind).toEqual([map]);
      expect(level).toBeGreaterThanOrEqual(PLAINS[map].recommended[0]);
      expect(level).toBeLessThanOrEqual(PLAINS[map].recommended[1] ?? 0);
    }
    expect(new Set(MAPS).size).toBe(NEW.length);
  });

  test.each(NEW)("the $kind sits between the $below and the $above: HP, touch and EXP, spoils no likelier and no dearer", ({ kind, level, below, above }) => {
    const [low, me, high] = [below, kind, above].map((one) => MONSTERS[one]);
    expect(me.level).toBe(level);
    expect(low.level).toBeLessThan(level);
    expect(high.level).toBeGreaterThan(level);
    for (const pick of [(m: typeof me) => m.hp, (m: typeof me) => m.exp, (m: typeof me) => m.touch.min, (m: typeof me) => m.touch.max]) expect(between(pick(me), pick(low), pick(high)), String(pick(me))).toBe(true);
    expect(me.spoil.chance).toBeLessThanOrEqual(Math.min(low.spoil.chance, high.spoil.chance));
    expect(spoilPrice(me.spoil.id)).toBeLessThanOrEqual(Math.max(spoilPrice(low.spoil.id), spoilPrice(high.spoil.id)));
    expect(spoilPrice(me.spoil.id)).toBeGreaterThanOrEqual(Math.min(spoilPrice(low.spoil.id), spoilPrice(high.spoil.id)));
    expect(me.chaseSpeed).toBeLessThanOrEqual(Math.max(low.chaseSpeed, high.chaseSpeed));
  });

  test("the prickly pear is harder than the glowcap a level below it", () => {
    for (const pick of [(kind: MonsterKind) => MONSTERS[kind].hp, (kind: MonsterKind) => MONSTERS[kind].exp, (kind: MonsterKind) => MONSTERS[kind].touch.max]) expect(pick("prickly-pear")).toBeGreaterThan(pick("glowcap"));
  });

  test("each has one move, and no other ordinary monster of its map has it", () => {
    expect(NEW.map(({ kind }) => movesOf(kind))).toEqual([["charge"], ["barrage"], ["throw"], ["star"], ["lunge"], ["leap"]]);
    for (const { kind, map } of NEW) for (const other of new Set(PLAINS[map].monsters)) if (other !== kind) expect(movesOf(other), `${kind} ${other}`).not.toContain(movesOf(kind)[0]);
  });

  test("each walks its own way and keeps its own speed on average", () => {
    const gaits = NEW.map(({ kind }) => MONSTERS[kind].gait);
    expect(new Set(gaits).size).toBe(NEW.length);
    for (const [kind, spec] of Object.entries(MONSTERS)) if (!NEW.some((one) => one.kind === kind)) expect(gaits).not.toContain(spec.gait);
    expect(gaits.map(tiltsForward)).toEqual([true, false, true, false, false, true]);
    for (const { kind } of NEW) {
      const samples = Array.from({ length: (PERIODS[kind] ?? 0) * 4 }, (_, i) => gaitPace(kind, 0, i));
      expect(samples.reduce((a, b) => a + b, 0) / samples.length, kind).toBeCloseTo(1, 2);
    }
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

  test("a tilt or a lift never jumps as one step runs into the next", () => {
    for (const { kind } of NEW) {
      for (let t = 0; t < 2 * (PERIODS[kind] ?? 0); t++) {
        expect(Math.abs(gaitTilt(kind, 0, T0 + t + 1) - gaitTilt(kind, 0, T0 + t)), `${kind} tilt ${t}`).toBeLessThan(0.6);
        expect(Math.abs(gaitLift(kind, 0, T0 + t + 1) - gaitLift(kind, 0, T0 + t)), `${kind} lift ${t}`).toBeLessThan(0.02);
      }
    }
  });
});

const alone = (map: PlainsMap, me: { x: number; z: number }) => {
  const field = newField(map, T0, 7);
  field.miniAt = null;
  field.bossAt = null;
  addFighter(field, newFighter("me", { level: 65, exp: 0 }, me, field.now));
  field.monsters = [];
  field.respawns = [];
  field.owed = [];
  return field;
};
const put = (field: Field, kind: MonsterKind, at: { x: number; z: number }, chasing = "me"): Monster => {
  const m: Monster = { id: field.nextId++, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: MONSTERS[kind].hp, chasing, farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: T0 - 10_000, nextMoveAt: 0 };
  field.monsters.push(m);
  return m;
};

describe("their moves", () => {
  const fight = (kind: MonsterKind, map: PlainsMap, off: number, walk: "still" | "aside") => {
    const at = openOn(map);
    const field = alone(map, at);
    const m = put(field, kind, { x: at.x - off, z: at.z });
    const me = field.fighters.me;
    const spec = MONSTERS[kind].move;
    if (!spec) throw new Error(`expected a move for the ${kind}`);
    let started: number | null = null;
    let marked = false;
    const events: FieldEvent[] = [];
    for (let t = 0; t < 6000; t += STEP_MS) {
      if (m.move) started ??= t;
      if (started !== null && !m.move) break;
      if (m.move && (!spec.shots || m.move.shots?.length)) marked = true;
      if (marked && walk === "aside") me.z += (WALK_SPEED * STEP_MS) / 1000;
      me.hp = maxHp(65);
      field.monsters = [m];
      const during = Boolean(m.move);
      const stepped = advance(field, field.now + STEP_MS);
      if (during) events.push(...stepped);
    }
    expect(started).not.toBeNull();
    expect(marked).toBe(true);
    return events.filter((e) => e.kind === "hurt" && e.fighter === "me").length;
  };

  test.each([
    ["tumbleweed", 3.5],
    ["glowcap", 4],
    ["prickly-pear", 3.5],
    ["quartz-tortoise", 2.6],
    ["dust-devil", 2.5],
    ["stalagmite", 3],
  ] as const)("the %s hurts whoever stands still, and nobody who walks aside as its mark shows", (kind, off) => {
    const map = NEW.find((one) => one.kind === kind)?.map ?? "desert1";
    expect(fight(kind, map, off, "still")).toBeGreaterThan(0);
    expect(fight(kind, map, off, "aside")).toBe(0);
  });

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
  test("keep their EXP and coins; the follow-ups climb through the new monsters, each keeping its old goal for older phones (28 Dec)", () => {
    const now = Object.fromEntries(MAPS.flatMap(questsOn).map((id) => [id, { goal: QUESTS[id].goal, ...("before" in QUESTS[id] ? { before: QUESTS[id].before } : {}), exp: questExp(id), coins: QUESTS[id].coins }]));
    expect(now).toEqual({
      "sting-operation": { goal: { scorpion: 10, "sand-worm": 5 }, exp: 29580, coins: 1 },
      "shifting-sands": { goal: { scorpion: 12, tumbleweed: 8, "sand-worm": 10 }, before: { scorpion: 20, "sand-worm": 10 }, exp: 35495, coins: 1 },
      "a-sting-in-the-tail": { goal: { scorpion: 20, tumbleweed: 10, "sand-worm": 18 }, before: { scorpion: 32, "sand-worm": 16 }, exp: 42595, coins: 1 },
      "sand-in-your-boots": { goal: { scorpion: 20, tumbleweed: 15, "sand-worm": 20 }, before: { scorpion: 36, "sand-worm": 18 }, exp: 51115, coins: 1 },
      "desert-storm": { goal: { scorpion: 24, tumbleweed: 18, "sand-worm": 24 }, before: { scorpion: 44, "sand-worm": 22 }, exp: 61340, coins: 1 },
      "molehills": { goal: { "glow-worm": 8, mole: 5, "pale-newt": 2 }, exp: 38305, coins: 1 },
      "under-your-feet": { goal: { mole: 10, "pale-newt": 10, glowcap: 8 }, before: { "glow-worm": 15, mole: 10, "pale-newt": 5 }, exp: 45970, coins: 1 },
      "the-burrows": { goal: { mole: 20, "pale-newt": 15, glowcap: 10 }, before: { "glow-worm": 24, mole: 16, "pale-newt": 8 }, exp: 55160, coins: 1 },
      "tunnel-vision": { goal: { mole: 18, "pale-newt": 20, glowcap: 12 }, before: { "glow-worm": 27, mole: 18, "pale-newt": 9 }, exp: 66195, coins: 1 },
      "down-the-hole": { goal: { mole: 30, "pale-newt": 18, glowcap: 15 }, before: { "glow-worm": 33, mole: 22, "pale-newt": 11 }, exp: 79435, coins: 1 },
      "can-of-worms": { goal: { "sand-worm": 10, vulture: 5 }, exp: 45515, coins: 1 },
      "circling-overhead": { goal: { "sand-worm": 10, "prickly-pear": 6, vulture: 12 }, before: { "sand-worm": 20, vulture: 10 }, exp: 54615, coins: 1 },
      "dust-to-dust": { goal: { "sand-worm": 15, "prickly-pear": 12, vulture: 18 }, before: { "sand-worm": 32, vulture: 16 }, exp: 65540, coins: 1 },
      "the-worm-turns": { goal: { "sand-worm": 24, "prickly-pear": 10, vulture: 18 }, before: { "sand-worm": 36, vulture: 18 }, exp: 78645, coins: 1 },
      "bone-yard": { goal: { "sand-worm": 18, "prickly-pear": 12, vulture: 30 }, before: { "sand-worm": 44, vulture: 22 }, exp: 94375, coins: 1 },
      "pale-and-blind": { goal: { "pale-newt": 8, "crystal-crab": 5, "boulder-bug": 2 }, exp: 58940, coins: 1 },
      "hard-shells": { goal: { "crystal-crab": 10, "boulder-bug": 8, "quartz-tortoise": 6 }, before: { "pale-newt": 15, "crystal-crab": 10, "boulder-bug": 5 }, exp: 70730, coins: 1 },
      "the-crystal-ring": { goal: { "crystal-crab": 20, "boulder-bug": 12, "quartz-tortoise": 8 }, before: { "pale-newt": 24, "crystal-crab": 16, "boulder-bug": 8 }, exp: 84875, coins: 1 },
      "crystal-clear": { goal: { "crystal-crab": 20, "boulder-bug": 12, "quartz-tortoise": 12 }, before: { "pale-newt": 27, "crystal-crab": 18, "boulder-bug": 9 }, exp: 101850, coins: 1 },
      "shell-shock": { goal: { "crystal-crab": 24, "boulder-bug": 18, "quartz-tortoise": 12 }, before: { "pale-newt": 33, "crystal-crab": 22, "boulder-bug": 11 }, exp: 122220, coins: 1 },
      "picked-clean": { goal: { vulture: 10, "sand-worm": 5 }, exp: 70025, coins: 1 },
      "high-noon": { goal: { "sand-worm": 10, vulture: 12, "dust-devil": 6 }, before: { vulture: 20, "sand-worm": 10 }, exp: 84035, coins: 1 },
      "lord-of-the-dunes": { goal: { "sand-worm": 18, vulture: 15, "dust-devil": 12 }, before: { vulture: 32, "sand-worm": 16 }, exp: 100840, coins: 1 },
      "heat-wave": { goal: { "sand-worm": 18, vulture: 20, "dust-devil": 12 }, before: { vulture: 36, "sand-worm": 18 }, exp: 121005, coins: 1 },
      mirage: { goal: { "sand-worm": 20, vulture: 25, "dust-devil": 15 }, before: { vulture: 44, "sand-worm": 22 }, exp: 145210, coins: 1 },
      "rolling-stones": { goal: { "boulder-bug": 8, "cave-wisp": 5, spiderling: 2 }, exp: 90685, coins: 1 },
      "will-o-the-wisp": { goal: { "cave-wisp": 12, spiderling: 8, stalagmite: 6 }, before: { "boulder-bug": 15, "cave-wisp": 10, spiderling: 5 }, exp: 108825, coins: 1 },
      "the-spiders-hollow": { goal: { "cave-wisp": 12, spiderling: 18, stalagmite: 10 }, before: { "boulder-bug": 24, "cave-wisp": 16, spiderling: 8 }, exp: 130590, coins: 1 },
      "tangled-web": { goal: { "cave-wisp": 15, spiderling: 20, stalagmite: 10 }, before: { "boulder-bug": 27, "cave-wisp": 18, spiderling: 9 }, exp: 156705, coins: 1 },
      "into-the-web": { goal: { "cave-wisp": 18, spiderling: 25, stalagmite: 12 }, before: { "boulder-bug": 33, "cave-wisp": 22, spiderling: 11 }, exp: 188050, coins: 1 },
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
    ["desert1", 9, { scorpion: 5, "sand-worm": 3, tumbleweed: 1 }],
    ["caverns2", 8, { "glow-worm": 3, mole: 2, "pale-newt": 2, glowcap: 1 }],
    ["desert2", 7, { "sand-worm": 4, vulture: 2, "prickly-pear": 1 }],
    ["caverns3", 6, { "pale-newt": 2, "crystal-crab": 2, "boulder-bug": 1, "quartz-tortoise": 1 }],
    ["desert3", 7, { vulture: 4, "sand-worm": 2, "dust-devil": 1 }],
    ["caverns4", 8, { "boulder-bug": 3, "cave-wisp": 2, spiderling: 2, stalagmite: 1 }],
  ] as const)("alone, %s holds %i", (map, count, mix) => {
    expect(monstersFor(map, 1)).toBe(count);
    expect(sharesFor(map, [firstLevel(map)])).toEqual(mix);
    for (const level of [firstLevel(map), PLAINS[map].recommended[1] ?? 0]) expect(sharesFor(map, [level])).toEqual(mix);
  });

  test("one person gets one more than before on four maps, and as many on The Desert 2 and The Caverns 3", () => {
    const before = [8, 7, 7, 6, 6, 7];
    expect(MAPS.map((map) => monstersFor(map, 1))).toEqual([9, 8, 7, 6, 7, 8]);
    expect(MAPS.map((map, i) => monstersFor(map, 1) - before[i])).toEqual([1, 1, 0, 0, 1, 1]);
    expect(MAPS.map((map) => PLAINS[map].alone)).toEqual([9, 8, undefined, undefined, 7, 8]);
  });

  test("two people or more get as many as before, the new kinds taking a share of them", () => {
    expect(MAPS.map((map) => [2, 3, 4, 5, 6, 7, 8].map((people) => monstersFor(map, people)))).toEqual([
      [12, 17, 21, 24, 24, 24, 24],
      [11, 16, 20, 23, 24, 24, 24],
      [12, 16, 21, 24, 24, 24, 24],
      [10, 14, 18, 20, 23, 24, 24],
      [10, 14, 17, 20, 22, 24, 24],
      [11, 16, 20, 23, 24, 24, 24],
    ]);
    expect([2, 4, 8].map((people) => sharesFor("desert1", Array.from({ length: people }, () => 47)))).toEqual([
      { scorpion: 7, "sand-worm": 3, tumbleweed: 2 },
      { scorpion: 12, "sand-worm": 6, tumbleweed: 3 },
      { scorpion: 14, "sand-worm": 7, tumbleweed: 3 },
    ]);
    expect([2, 4, 8].map((people) => sharesFor("caverns4", Array.from({ length: people }, () => 60)))).toEqual([
      { "boulder-bug": 5, "cave-wisp": 3, spiderling: 2, stalagmite: 1 },
      { "boulder-bug": 8, "cave-wisp": 6, spiderling: 3, stalagmite: 3 },
      { "boulder-bug": 10, "cave-wisp": 7, spiderling: 4, stalagmite: 3 },
    ]);
  });

  test("a phone from before alone gets the map's number of the kinds it knows, and beside an updated phone the kinds it knows at their shares", () => {
    expect(MAPS.map((map) => sharesFor(map, [firstLevel(map)], 1))).toEqual([
      { scorpion: 6, "sand-worm": 3 },
      { "glow-worm": 3, mole: 3, "pale-newt": 2 },
      { "sand-worm": 5, vulture: 2 },
      { "pale-newt": 2, "crystal-crab": 2, "boulder-bug": 2 },
      { vulture: 5, "sand-worm": 2 },
      { "boulder-bug": 3, "cave-wisp": 3, spiderling: 2 },
    ]);
    expect(sharesFor("caverns4", [60, 60], 2)).toEqual({ "boulder-bug": 5, "cave-wisp": 4, spiderling: 2 });
    expect(sharesFor("caverns4", [60, 60], 1)).toEqual({ "boulder-bug": 5, "cave-wisp": 3, spiderling: 2, stalagmite: 1 });
  });
});

describe("phones from before them", () => {
  test("the six are set 5: a phone on set 4 or less never sees them, and today's sees them all", () => {
    expect(MONSTER_SET).toBeGreaterThanOrEqual(5);
    expect(NEW.map(({ kind }) => monsterSetOf(kind))).toEqual([5, 5, 5, 5, 5, 5]);
    for (const set of [0, 1, 2, 3, 4]) expect(unseenBy(OLD, true, true, set)).toEqual(expect.arrayContaining(NEW.map(({ kind }) => kind)));
    expect(unseenBy(OLD, true, true, 4).filter((kind) => monsterSetOf(kind) <= 5)).toEqual(NEW.map(({ kind }) => kind));
    expect(unseenBy(OLD, true, true, MONSTER_SET)).toEqual([]);
  });

  test.each(NEW)("the $kind never hurts a fighter on set 4 beside the one it chases, and that fighter never hits it", ({ kind, map }) => {
    const at = openOn(map);
    const field = alone(map, at);
    addFighter(field, Object.assign(newFighter("old", { level: 65, exp: 0 }, at, field.now), { unseen: unseenBy(OLD, true, true, 4) }));
    const m = put(field, kind, { x: at.x - 2.5, z: at.z });
    const { me, old } = field.fighters;
    const events: FieldEvent[] = [];
    for (let t = 0; t < 15_000; t += STEP_MS) {
      Object.assign(me, { hp: 1_000_000 });
      Object.assign(old, { x: me.x, z: me.z, heading: -Math.PI / 2 });
      old.input.attack = true;
      field.monsters = [m];
      events.push(...advance(field, field.now + STEP_MS));
    }
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "me")).toBe(true);
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "old")).toBe(false);
    expect(m.hp).toBe(MONSTERS[kind].hp);
    expect(old.lockedOn).toBeNull();
  });

  test.each([
    ["desert1", 2, 4],
    ["desert1", 8, 0],
    ["caverns2", 4, 3],
    ["desert2", 4, 4],
    ["caverns3", 2, 4],
    ["desert3", 8, 2],
    ["caverns4", 4, 4],
    ["caverns4", 8, 0],
  ] as const)("%s after %i people, everyone else gone, a phone on set %i hunting for six minutes always has a whole map's worth to fight", (map, people, set) => {
    const field = newField(map, T0, 7);
    field.miniAt = null;
    field.bossAt = null;
    const start = PLAINS[map].start;
    addFighter(field, Object.assign(newFighter("old", { level: 65, exp: 0 }, start, T0), { unseen: unseenBy(OLD, true, true, set) }));
    for (let i = 1; i < people; i++) addFighter(field, newFighter(`p${i}`, { level: 65, exp: 0 }, start, T0));
    advance(field, field.now + 5000);
    for (let i = 1; i < people; i++) removeFighter(field, `p${i}`);
    const me = field.fighters.old;
    const seen = () => field.monsters.filter((m) => listed(m.kind) && !me.unseen?.includes(m.kind)).length;
    const counts: number[] = [];
    let kills = 0;
    for (let t = 0; t < 6 * 60_000; t += 3000) {
      Object.assign(me, { x: start.x, z: start.z, heading: 0, hp: maxHp(65), dead: false, lockedOn: null });
      const target = field.monsters.find((m) => listed(m.kind) && !me.unseen?.includes(m.kind));
      if (target) {
        Object.assign(target, { x: start.x, z: start.z + 1, hp: 1, bornAt: -Infinity, restUntil: Infinity, chasing: null, push: null, stunUntil: 0, moving: false, wanderTo: null, move: null });
        me.input.attack = true;
        kills += advance(field, field.now + HIT_AT_MS + STEP_MS).filter((e) => e.kind === "kill").length;
        me.input.attack = false;
      }
      advance(field, field.now + 3000 - HIT_AT_MS - STEP_MS);
      counts.push(seen());
    }
    const want = monstersFor(map, 1);
    expect(kills).toBeGreaterThan(0);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(want - 2);
    advance(field, field.now + RESPAWN_MS + STEP_MS);
    expect(seen()).toBe(want);
  });
});
