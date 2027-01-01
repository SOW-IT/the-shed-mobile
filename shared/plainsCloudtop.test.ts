import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  arrivalSpot,
  DEEP_SNOW_PACE,
  hasFence,
  hasMeadow,
  HUNTING_MAPS,
  isBossKind,
  isMiniKind,
  kindsNear,
  levelToEnter,
  MAX_LEVEL,
  MINI_BOSSES,
  miniOn,
  MONSTERS,
  monstersFor,
  newField,
  newFighter,
  PLAINS,
  questReady,
  questsAfterKills,
  questsOn,
  questTargets,
  recommendedLabel,
  snowPace,
  STEP_MS,
  tooLowFor,
  walkStep,
  type Field,
  type MonsterKind,
  type QuestId,
} from "./plains";
import { isBlocked } from "./plainsGround";
import { narrowWays } from "../test/plainsMapShape";

const T0 = 50_000;
const LINE = ["cloudtop", "cloudtop2", "cloudtop3"] as const;
const KINDS = ["cloud-lamb", "sky-ray", "thunderhead", "sky-jelly", "sky-snail", "sky-koi"] as const;
const OWN: Record<(typeof LINE)[number], readonly MonsterKind[]> = { cloudtop: ["sky-jelly", "cloud-lamb", "sky-snail"], cloudtop2: ["cloud-lamb", "sky-ray", "sky-snail"], cloudtop3: ["sky-ray", "sky-koi", "thunderhead"] };
const OLD_GOALS: Record<string, Partial<Record<MonsterKind, number>>> = {
  "counting-sheep": { "cloud-lamb": 10, "sky-ray": 6, thunderhead: 3 },
  "head-in-the-clouds": { "cloud-lamb": 18, "sky-ray": 12, thunderhead: 6 },
  "silver-lining": { "cloud-lamb": 24, "sky-ray": 16, thunderhead: 8 },
  "storm-in-a-teacup": { "cloud-lamb": 27, "sky-ray": 18, thunderhead: 9 },
  "steal-their-thunder": { "cloud-lamb": 33, "sky-ray": 22, thunderhead: 11 },
};

describe("The Cloudtop 1 to 3 (docs/plains/plans/cloudtop.md)", () => {
  test("a line up from The Metro 3's south stairs: The Cloudtop 1, 2 and 3, each gate both ways, and none from The Mountains 1", () => {
    expect(PLAINS.metro3.portals.find((p) => p.to === "cloudtop")).toMatchObject({ side: "S", title: "The Cloudtop 1" });
    expect(PLAINS.mountains1.portals.some((p) => p.to === "cloudtop")).toBe(false);
    expect(PLAINS.cloudtop.portals.map((p) => [p.to, p.side])).toEqual([["metro3", "S"], ["cloudtop2", "N"]]);
    expect(PLAINS.cloudtop2.portals.map((p) => [p.to, p.side])).toEqual([["cloudtop", "S"], ["cloudtop3", "N"]]);
    expect(PLAINS.cloudtop3.portals.map((p) => [p.to, p.side])).toEqual([["cloudtop2", "S"]]);
    expect(LINE.map((map) => PLAINS[map].title)).toEqual(["The Cloudtop 1", "The Cloudtop 2", "The Cloudtop 3"]);
    for (const map of LINE) {
      for (const gate of PLAINS[map].portals) {
        const spot = arrivalSpot(map, gate.to);
        expect(isBlocked(PLAINS[map].layout, spot), `${map} from ${gate.to}`).toBe(false);
        expect(Math.hypot(spot.x - gate.x, spot.z - gate.z), `${map} from ${gate.to}`).toBeGreaterThan(1);
      }
    }
  });

  test("Lv. 70-72, 71-73 and 73-75, a teleport away from each's first level, with no final boss, and a mini boss of each map's own", () => {
    expect(LINE.map(recommendedLabel)).toEqual(["Lv. 70-72", "Lv. 71-73", "Lv. 73-75"]);
    expect(LINE.map(levelToEnter)).toEqual([70, 71, 73]);
    expect(PLAINS.cloudtop3.recommended[1]).toBe(MAX_LEVEL);
    for (const map of LINE) {
      expect([tooLowFor(levelToEnter(map) - 1, map), tooLowFor(levelToEnter(map), map)], map).toEqual([true, false]);
      expect(HUNTING_MAPS).toContain(map);
      expect(PLAINS[map].boss, map).toBeUndefined();
    }
    expect(LINE.map(miniOn)).toEqual(["big-cloud-lamb", "big-sky-ray", "big-thunderhead"]);
    expect(new Set(LINE.map((map) => MINI_BOSSES[miniOn(map)?.replace("big-", "") as keyof typeof MINI_BOSSES].name))).toEqual(new Set(["Big Cloud Lamb", "Big Sky Ray", "Big Thunderhead"]));
  });

  test.each(LINE)("%s is open sky: no fence along the top, no grass, no trees", (map) => {
    expect([hasFence(map), hasMeadow(map), PLAINS[map].trees.length]).toEqual([false, false, 0]);
  });

  test("each map has two of the four kinds, and the first two the sky snail too, a step up the levels from the one before, each kind inside its map's levels with its own spoil and move", () => {
    for (const map of LINE) {
      expect(new Set(PLAINS[map].monsters), map).toEqual(new Set(OWN[map]));
      for (const kind of PLAINS[map].monsters) {
        expect(MONSTERS[kind].level, `${map} ${kind}`).toBeGreaterThanOrEqual(PLAINS[map].recommended[0]);
        expect(MONSTERS[kind].level, `${map} ${kind}`).toBeLessThanOrEqual(PLAINS[map].recommended[1] ?? MAX_LEVEL);
      }
    }
    expect(new Set(LINE.flatMap((map) => PLAINS[map].monsters))).toEqual(new Set(KINDS));
    expect(new Set(KINDS.map((kind) => MONSTERS[kind].spoil.id)).size).toBe(KINDS.length);
    expect(KINDS.map((kind) => MONSTERS[kind].move?.kind)).toEqual(["charge", "throw", "star", "leap", "barrage", "lunge"]);
    for (const kind of KINDS) expect(isBossKind(kind)).toBe(false);
  });

  test("three quests a map, asking between them for every kind the map lists", () => {
    expect(LINE.map(questsOn)).toEqual([
      ["jelly-legs", "walking-on-air", "cloud-nine"],
      ["counting-sheep", "head-in-the-clouds", "silver-lining"],
      ["storm-in-a-teacup", "steal-their-thunder", "eye-of-the-storm"],
    ]);
    for (const map of LINE) expect(new Set(questsOn(map).flatMap((id) => questTargets(id).map(([kind]) => kind))), map).toEqual(new Set(OWN[map]));
  });

  test("the five quests from when it was one map keep their ids, so a quest that was ready then still is", () => {
    for (const [id, old] of Object.entries(OLD_GOALS) as [QuestId, Partial<Record<MonsterKind, number>>][]) {
      expect(questReady(id, { kills: 0, killsBy: old, acceptedAt: T0 }), id).toBe(true);
    }
  });

  test("a quest taken when it was one map, half done, is finished on its new map, and kills on another map don't count", () => {
    for (const [id, old] of Object.entries(OLD_GOALS) as [QuestId, Partial<Record<MonsterKind, number>>][]) {
      const half = Object.fromEntries(Object.entries(old).map(([kind, count]) => [kind, Math.floor((count ?? 0) / 2)]));
      const saved = { [id]: { kills: Object.values(half).reduce((a, b) => a + b, 0), killsBy: half, acceptedAt: T0 } };
      const map = LINE.find((one) => questsOn(one).includes(id));
      if (!map) throw new Error(`${id} is on no Cloudtop map`);
      const enough = Object.fromEntries(questTargets(id).map(([kind, count]) => [kind, count]));
      const elsewhere = LINE.find((one) => one !== map) ?? "cloudtop";
      expect(questsAfterKills(saved, enough, undefined, elsewhere).ready, id).toEqual([]);
      const once = questsAfterKills(saved, { [questTargets(id)[0][0]]: 1 }, undefined, map);
      expect(once.ready, id).toEqual([]);
      const twice = questsAfterKills(once.quests, enough, undefined, map);
      expect(twice.ready, id).toEqual([id]);
      expect(questReady(id, twice.quests[id]), id).toBe(true);
    }
  });

  test.each(LINE)("%s: a walk through soft cloud is a wade, and firm cloud isn't", (map) => {
    const patch = (PLAINS[map].snow ?? [])[0];
    expect(snowPace(map, patch)).toBe(DEEP_SNOW_PACE);
    expect(snowPace(map, PLAINS[map].start)).toBe(1);
  });

  test.each(LINE)("%s: nobody walks off the cloud, whichever way they go", (map) => {
    const here = PLAINS[map];
    const { edges } = here.layout;
    for (let i = 0; i < 16; i++) {
      const dir = { x: Math.cos((i * Math.PI) / 8), z: Math.sin((i * Math.PI) / 8) };
      let at: { x: number; z: number } = here.start;
      for (let step = 0; step < 300; step++) {
        at = walkStep(at, dir, 0.2, map) ?? at;
        expect(isBlocked(here.layout, at)).toBe(false);
      }
      expect(at.x).toBeGreaterThanOrEqual(edges.minX);
      expect(at.x).toBeLessThanOrEqual(edges.maxX);
      expect(at.z).toBeGreaterThanOrEqual(edges.minZ);
      expect(at.z).toBeLessThanOrEqual(edges.maxZ);
    }
  });

  const at = (map: (typeof LINE)[number], x: number, z: number) => {
    const { edges } = PLAINS[map].layout;
    return { x: x + edges.minX, z: z + edges.minZ };
  };
  const open = (map: (typeof LINE)[number], ...spots: [number, number][]) => spots.map(([x, z]) => !isBlocked(PLAINS[map].layout, at(map, x, z)));

  test.each(LINE)("%s is one island with one hole in it, its corners cut off by sky", (map) => {
    const { layout } = PLAINS[map];
    expect(layout.blocks.map(({ shape }) => shape)).toEqual(["curve", "outline"]);
    const { minX, maxX, minZ, maxZ } = layout.edges;
    for (const x of [minX, maxX]) for (const z of [minZ, maxZ]) expect(isBlocked(layout, { x, z })).toBe(true);
  });

  test("The Cloudtop 1 has four arms, a bay of sky between each two, and its hole by the road", () => {
    expect(open("cloudtop", [5, 4], [30, 4], [5, 16], [30, 16], [17.5, 9])).toEqual([true, true, true, true, true]);
    expect(open("cloudtop", [15.5, 4], [1.5, 10], [34, 10], [9.5, 19.5], [19.9, 12.8])).toEqual([false, false, false, false, false]);
  });

  test("The Cloudtop 2 is a claw round one great bay, with a ring round a hole in its west", () => {
    expect(open("cloudtop2", [28, 4], [28, 17.5], [14.5, 10.5], [4, 10.5], [9.4, 6], [9.4, 15])).toEqual([true, true, true, true, true, true]);
    expect(open("cloudtop2", [20, 10.5], [26, 10.5], [31.5, 10.5], [9.4, 10.6])).toEqual([false, false, false, false]);
  });

  test("The Cloudtop 3 is a star round the eye of the storm", () => {
    expect(open("cloudtop3", [5.5, 4.5], [26.5, 4.5], [5, 18], [27, 18], [16, 7], [16, 17.5], [10, 12], [22, 12])).toEqual([true, true, true, true, true, true, true, true]);
    expect(open("cloudtop3", [16, 2], [3, 11], [29, 11], [16, 12.2])).toEqual([false, false, false, false]);
  });

  test.each(LINE)("%s: no way through is narrower than 5 units, between two holes or a hole and the edge (map-layouts.md)", (map) => {
    expect(narrowWays(PLAINS[map].layout, 5)).toEqual([]);
  });

  test.each(LINE)("%s: its start, signpost and gates stand on open cloud, clear of the holes", (map) => {
    const here = PLAINS[map];
    for (const spot of [here.start, ...here.portals, ...(here.signpost ? [here.signpost] : [])]) expect(isBlocked(here.layout, spot), `${map} ${JSON.stringify(spot)}`).toBe(false);
  });

  const facing = (kind: MonsterKind, me: { x: number; z: number }, at: { x: number; z: number }) => {
    const field = newField("cloudtop", T0, 7);
    addFighter(field, newFighter("me", { level: 74, exp: 0 }, me, T0));
    field.monsters = [{ id: 900, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: MONSTERS[kind].hp, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: T0 - 10_000, nextMoveAt: 0 }];
    field.respawns = [];
    field.owed = [];
    return field;
  };
  const landed = (field: Field, during: (field: Field) => void = () => undefined) => {
    const hurts = [];
    while (field.now < T0 + 1600) {
      during(field);
      for (const event of advance(field, field.now + STEP_MS)) if (event.kind === "hurt") hurts.push(event);
    }
    return hurts;
  };

  test.each([
    ["cloud-lamb", 3.5],
    ["sky-ray", 4],
    ["thunderhead", 2],
  ] as const)("a %s's move hurts someone who stands still for it, and misses someone who steps out of its marks", (kind, gap) => {
    const me = { x: 0, z: 4 };
    const stood = facing(kind, me, { x: -gap, z: 4 });
    expect(landed(stood).length).toBeGreaterThan(0);
    const moved = facing(kind, me, { x: -gap, z: 4 });
    const away = kind === "thunderhead" ? { x: -gap + 5.5, z: 4 } : { x: 0, z: 7.5 };
    const hurts = landed(moved, (field) => {
      if (field.monsters[0].move) Object.assign(field.fighters.me, away);
    });
    expect(hurts).toEqual([]);
  });

  test("a thunderhead's bolts leave room between them, the Big Thunderhead's too", () => {
    for (const move of [MONSTERS.thunderhead.move, MONSTERS["big-thunderhead"].move]) {
      const rays = move?.rays ?? { count: 0, at: [] };
      expect(rays.at).toHaveLength(2);
      for (const at of rays.at) expect(2 * at * Math.sin(Math.PI / rays.count)).toBeGreaterThan(2 * (move?.radius ?? 0) + 0.4);
    }
  });

  test.each(LINE)("%s: a room of its own fills up with its kinds near a Lv. 75's level and keeps them there", (map) => {
    const field = newField(map, T0, 7);
    addFighter(field, newFighter("a", { level: 75, exp: 0 }, PLAINS[map].start, T0));
    while (field.now < T0 + 30_000) advance(field, field.now + STEP_MS);
    const { own, beside } = kindsNear(OWN[map], { level: 75 });
    expect(new Set(field.monsters.map((m) => m.kind).filter((kind) => !isMiniKind(kind)))).toEqual(new Set([...own, ...beside]));
    expect(field.monsters.length).toBeGreaterThanOrEqual(monstersFor(map, 1));
  });
});
