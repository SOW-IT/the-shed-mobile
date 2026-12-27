import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  DEEP_SNOW_PACE,
  hasFence,
  hasMeadow,
  HUNTING_MAPS,
  isBossKind,
  isMiniKind,
  levelToEnter,
  MAX_LEVEL,
  miniOn,
  MONSTERS,
  monstersFor,
  newField,
  newFighter,
  PLAINS,
  questsOn,
  recommendedLabel,
  snowPace,
  STEP_MS,
  tooLowFor,
  walkStep,
  type Field,
  type MonsterKind,
} from "./plains";
import { isBlocked } from "./plainsGround";

const T0 = 50_000;
const HERE = PLAINS.cloudtop;
const KINDS = ["cloud-lamb", "sky-ray", "thunderhead", "sky-jelly"] as const;

describe("The Cloudtop (docs/plains/plans/cloudtop.md)", () => {
  test("is up The Mountains 1's north gate and back, for Lv. 70 to the cap, with no final boss of its own", () => {
    expect(PLAINS.mountains1.portals.find((p) => p.to === "cloudtop")).toMatchObject({ side: "N", title: "The Cloudtop" });
    expect(HERE.portals).toEqual([expect.objectContaining({ to: "mountains1", side: "S", title: "The Mountains 1" })]);
    expect(recommendedLabel("cloudtop")).toBe("Lv. 70-75");
    expect(HERE.recommended[1]).toBe(MAX_LEVEL);
    expect(levelToEnter("cloudtop")).toBe(70);
    expect([tooLowFor(69, "cloudtop"), tooLowFor(70, "cloudtop")]).toEqual([true, false]);
    expect(HUNTING_MAPS).toContain("cloudtop");
    expect(HERE.boss).toBeUndefined();
    expect(miniOn("cloudtop")).toBe("big-cloud-lamb");
  });

  test("is open sky: no fence along the top, no grass, no trees", () => {
    expect([hasFence("cloudtop"), hasMeadow("cloudtop"), HERE.trees.length]).toEqual([false, false, 0]);
  });

  test("has lambs, rays, thunderheads and sky jellies and nothing else, each with its own spoil and own move, inside the map's levels", () => {
    expect(new Set(HERE.monsters)).toEqual(new Set(KINDS));
    expect(new Set(KINDS.map((kind) => MONSTERS[kind].spoil.id)).size).toBe(KINDS.length);
    expect(KINDS.map((kind) => MONSTERS[kind].move?.kind)).toEqual(["charge", "throw", "star", "leap"]);
    for (const kind of KINDS) {
      expect(isBossKind(kind)).toBe(false);
      expect(MONSTERS[kind].level).toBeGreaterThanOrEqual(HERE.recommended[0]);
      expect(MONSTERS[kind].level).toBeLessThanOrEqual(MAX_LEVEL);
    }
  });

  test("its five quests ask for all three kinds, so none is left alone", () => {
    expect(questsOn("cloudtop")).toEqual(["counting-sheep", "head-in-the-clouds", "silver-lining", "storm-in-a-teacup", "steal-their-thunder"]);
  });

  test("a walk through soft cloud is a wade, and firm cloud isn't", () => {
    const patch = (HERE.snow ?? [])[0];
    expect(snowPace("cloudtop", patch)).toBe(DEEP_SNOW_PACE);
    expect(snowPace("cloudtop", HERE.start)).toBe(1);
  });

  test("nobody walks off the cloud, whichever way they go", () => {
    const { edges } = HERE.layout;
    for (let i = 0; i < 16; i++) {
      const dir = { x: Math.cos((i * Math.PI) / 8), z: Math.sin((i * Math.PI) / 8) };
      let at: { x: number; z: number } = HERE.start;
      for (let step = 0; step < 300; step++) {
        at = walkStep(at, dir, 0.2, "cloudtop") ?? at;
        expect(isBlocked(HERE.layout, at)).toBe(false);
      }
      expect(at.x).toBeGreaterThanOrEqual(edges.minX);
      expect(at.x).toBeLessThanOrEqual(edges.maxX);
      expect(at.z).toBeGreaterThanOrEqual(edges.minZ);
      expect(at.z).toBeLessThanOrEqual(edges.maxZ);
    }
  });

  test("its two holes and four corners are open sky", () => {
    expect(HERE.layout.blocks).toHaveLength(6);
    for (const x of [-6.5, 6.5]) expect(isBlocked(HERE.layout, { x, z: 1.6 })).toBe(true);
    const { minX, maxX, minZ, maxZ } = HERE.layout.edges;
    for (const x of [minX, maxX]) for (const z of [minZ, maxZ]) expect(isBlocked(HERE.layout, { x, z })).toBe(true);
    expect(isBlocked(HERE.layout, { x: 0, z: 1.6 })).toBe(false);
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

  test("a thunderhead's bolts leave room between them", () => {
    const move = MONSTERS.thunderhead.move;
    const rays = move?.rays ?? { count: 0, at: [] };
    expect(rays.at).toHaveLength(2);
    for (const at of rays.at) expect(2 * at * Math.sin(Math.PI / rays.count)).toBeGreaterThan(2 * (move?.radius ?? 0) + 0.4);
  });

  test("a room of its own fills up with every kind and keeps them there", () => {
    const field = newField("cloudtop", T0, 7);
    addFighter(field, newFighter("a", { level: 75, exp: 0 }, HERE.start, T0));
    while (field.now < T0 + 30_000) advance(field, field.now + STEP_MS);
    expect(new Set(field.monsters.map((m) => m.kind).filter((kind) => !isMiniKind(kind)))).toEqual(new Set(KINDS));
    expect(field.monsters.length).toBeGreaterThanOrEqual(monstersFor("cloudtop", 1));
  });
});
