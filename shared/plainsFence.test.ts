import { describe, expect, test } from "vitest";
import { isDungeonPlace } from "./world";
import {
  addFighter,
  advance,
  arrivalSpot,
  askCast,
  FENCE_Z,
  FIELD_TOP,
  inBounds,
  knockFor,
  newField,
  newFighter,
  PLAINS,
  PLAINS_MAPS,
  portalAt,
  pushEnd,
  slideStep,
  steer,
  STEP_MS,
  TREE_EDGE_CLEAR,
  TREE_TRUNK,
  treesOf,
  walkStep,
  streamStep,
  type Field,
  type PlainsMap,
} from "./plains";
import { isBlocked } from "./plainsGround";
import type { JobSkillId } from "./plainsJobs";

const T0 = 1_000_000;
const LOWEST_HORIZON_Z = -8.6;
const OLD_TOP_Z = -9.2;
const OLD_FAR_GATE = { x: 10.6, z: -8.0 };
const UP = { x: 0, z: -1 };
/**
 * Somewhere to walk straight up from to the fence: the middle, or the nearest column to it with no block, trunk or
 * cave crystal in the way, and no stream, which would push you back from the fence.
 */
const standsStill = (map: PlainsMap, at: { x: number; z: number }) => streamStep(map, at, 0.05) === at;
const underSky = (map: PlainsMap) => {
  const { layout } = PLAINS[map];
  const solid = [...treesOf(map), ...(PLAINS[map].cave?.crystals ?? [])];
  for (const from of [Math.min(0, layout.edges.maxZ), FIELD_TOP / 2]) for (let off = 0; off < layout.edges.maxX; off += 0.5) {
    for (const x of [off, -off]) {
      const clear = (z: number) => !isBlocked(layout, { x, z }) && standsStill(map, { x, z }) && solid.every((t) => Math.hypot(t.x - x, t.z - z) > TREE_TRUNK + 0.5);
      if (Array.from({ length: 100 }, (_, i) => from + (FIELD_TOP - from) * (i / 99)).every(clear)) return { x, z: from };
    }
  }
  throw new Error(`${map} has no open column to the fence`);
};

const OPEN_TO_THE_FENCE = PLAINS_MAPS.filter((map) => !isDungeonPlace(map));

const quiet = (map: PlainsMap, at = { x: 0, z: 0 }) => {
  const field = newField(map, T0, 5);
  field.monsters = [];
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  addFighter(field, newFighter("me", { level: 15, exp: 0 }, at, T0));
  return field;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);

describe("the fence along the top of every map (Daniel, 7 Dec: \"just a fence and don't allow mobs and players to go to the blue sky area\")", () => {
  test("the fence stands on the ground, below every map's sky, and the walkable top is in front of it", () => {
    expect(FENCE_Z).toBeGreaterThan(LOWEST_HORIZON_Z);
    expect(FIELD_TOP).toBeGreaterThan(FENCE_Z + 0.3);
    expect(FIELD_TOP).toBeGreaterThan(OLD_TOP_Z);
  });

  test.each(PLAINS_MAPS)("%s keeps every trunk TREE_EDGE_CLEAR from every edge and block, so nothing gets wedged between a tree and the edge (Daniel, 8 Dec)", (map) => {
    // A cave's crystals are solid like a trunk and keep the same rule (docs/plains/plans/caverns.md, "The maps").
    const trees = [...treesOf(map), ...(PLAINS[map].cave?.crystals ?? [])];
    // The Mountains 1's ledges are too narrow for any trunk to keep this rule, so it has none (plains.ts, PASS_ROAD);
    // The Metro is a station, with nothing growing in it.
    expect(trees.length > 0).toBe(map !== "mountains1" && map !== "outpost" && !map.startsWith("cloudtop") && !isDungeonPlace(map) && !map.startsWith("metro"));
    const edge = PLAINS[map].layout.edges;
    for (const tree of trees) {
      const nearestEdge = Math.min(tree.x - edge.minX, edge.maxX - tree.x, tree.z - edge.minZ, edge.maxZ - tree.z);
      expect(nearestEdge - TREE_TRUNK, tree.id).toBeGreaterThanOrEqual(TREE_EDGE_CLEAR);
      // A tree has no block within the same reach: a ring of spots round the trunk at that distance, and every ring
      // inside it. A crystal may stand by the rock it grows from (The Caverns 3's ring tunnel), so only the edges hold it.
      if (!treesOf(map).some((t) => t.id === tree.id)) continue;
      const reach = TREE_TRUNK + TREE_EDGE_CLEAR;
      for (let r = reach / 4; r <= reach + 1e-9; r += reach / 4) {
        for (let a = 0; a < 64; a++) expect(isBlocked(PLAINS[map].layout, { x: tree.x + r * Math.cos((a / 32) * Math.PI), z: tree.z + r * Math.sin((a / 32) * Math.PI) }), tree.id).toBe(false);
      }
    }
  });

  test.each(PLAINS_MAPS)("%s: no spot inside the bound is above the fence, even one an older app sends", (map) => {
    for (let x = -12; x <= 12; x += 0.5) {
      expect(inBounds({ x, z: -40 }, map).z).toBeGreaterThanOrEqual(FIELD_TOP);
      expect(inBounds({ x, z: OLD_TOP_Z }, map).z).toBeGreaterThanOrEqual(FIELD_TOP);
    }
  });

  test.each(OPEN_TO_THE_FENCE)("%s: walking straight up stops at the fence, in the room and step by step on the phone alike", (map) => {
    const from = underSky(map);
    const field = quiet(map, from);
    steer(field, "me", { stick: UP, walkTo: null, attack: false });
    run(field, 12_000);
    expect(field.fighters.me.z).toBeCloseTo(FIELD_TOP, 9);
    let phone = from;
    for (let t = 0; t < 12_000; t += 16) phone = walkStep(phone, UP, 0.016, map) ?? phone;
    expect(phone.z).toBeCloseTo(FIELD_TOP, 9);
  });

  test.each(OPEN_TO_THE_FENCE)("%s: a tap on the sky walks you to the fence and no further", (map) => {
    const from = underSky(map);
    const field = quiet(map, from);
    steer(field, "me", { stick: null, walkTo: { x: from.x, z: -11 }, attack: false });
    run(field, 12_000);
    expect(field.fighters.me.z).toBeCloseTo(FIELD_TOP, 9);
  });

  test("a knockback toward the sky slides you to the fence and stops there", () => {
    for (const map of OPEN_TO_THE_FENCE) {
      const { x } = underSky(map);
      const from = { x, z: FIELD_TOP + 0.3 };
      const push = knockFor({ x, z: FIELD_TOP + 2 }, from, 0, 5);
      expect(pushEnd(from, push, map).z).toBeGreaterThanOrEqual(FIELD_TOP);
      let at = from;
      let left: typeof push | null = push;
      while (left) ({ at, push: left } = slideStep(at, left, STEP_MS / 1000, map));
      expect(at.z).toBeCloseTo(FIELD_TOP, 9);
    }
  });

  test.each([
    ["mage", "blink"],
    ["warrior", "rush"],
    ["rogue", "dodge"],
  ] as const satisfies readonly (readonly [string, JobSkillId])[])("a %s's %s aimed at the sky stops at the fence", (job, skill) => {
    const field = newField("forest1", T0, 11);
    field.monsters = [];
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    addFighter(field, newFighter("me", { level: 15, exp: 0 }, { x: underSky("forest1").x, z: FIELD_TOP + 0.5 }, T0, undefined, {}, [], job, [{ id: skill, level: 10 }]));
    askCast(field, "me", skill, "cast", UP);
    for (let t = 0; t < 2000; t += STEP_MS) {
      run(field, STEP_MS);
      expect(field.fighters.me.z).toBeGreaterThanOrEqual(FIELD_TOP);
    }
    expect(field.fighters.me.z).toBeCloseTo(FIELD_TOP, 9);
  });

  test("a beginner's Dash at the sky stops at the fence", () => {
    const field = newField("plains1", T0, 3);
    field.monsters = [];
    field.respawns = Array.from({ length: 30 }, () => Infinity);
    addFighter(field, newFighter("me", { level: 5, exp: 0 }, { x: underSky("plains1").x, z: FIELD_TOP + 0.5 }, T0, undefined, {}, [{ id: "dash", level: 3 }]));
    askCast(field, "me", "dash", "cast", UP);
    run(field, 1000);
    expect(field.fighters.me.z).toBeCloseTo(FIELD_TOP, 9);
  });

  test.each(PLAINS_MAPS)("%s: monsters wandering, chasing and making their moves for two minutes never cross the fence", (map) => {
    const field = newField(map, T0, 17);
    addFighter(field, newFighter("bait", { level: 30, exp: 0 }, { x: 0, z: FIELD_TOP }, T0));
    for (let t = 0; t < 120_000; t += STEP_MS) {
      const bait = field.fighters.bait;
      if (bait) Object.assign(bait, { hp: bait.dead ? bait.hp : 10_000, x: bait.dead ? bait.x : (t / 4000) % 20 - 10 });
      run(field, STEP_MS);
      for (const m of field.monsters) expect(m.z, `${m.kind} ${m.id}`).toBeGreaterThanOrEqual(FIELD_TOP);
    }
  });

  test.each(PLAINS_MAPS)("%s: every portal, the signpost, the start and every arrival are on the walkable side and reachable", (map) => {
    const spec = PLAINS[map];
    for (const portal of spec.portals) {
      expect(portal.z, portal.to).toBeGreaterThanOrEqual(FIELD_TOP);
      expect(portalAt(map, inBounds(portal, map))?.to).toBe(portal.to);
      expect(arrivalSpot(map, portal.to).z).toBeGreaterThanOrEqual(FIELD_TOP);
    }
    expect(spec.start.z).toBeGreaterThanOrEqual(FIELD_TOP);
    if (spec.signpost) expect(inBounds(spec.signpost, map)).toEqual({ x: spec.signpost.x, z: spec.signpost.z });
  });

  // Only on maps still on the first drawing: on a changed one the room turns an older app away (plainsRoom.test.ts),
  // and the Caverns are new to every app that has them, so no older app ever drew their gates elsewhere.
  test.each(PLAINS_MAPS.filter((map) => PLAINS[map].portals.length > 1 && PLAINS[map].layout.round === 0 && PLAINS[map].cave === undefined))("%s: an older app walking onto its far portal, drawn where it used to be, still goes through", (map) => {
    const field = quiet(map, { x: 8, z: -6 });
    steer(field, "me", { stick: null, walkTo: OLD_FAR_GATE, attack: false });
    const far = PLAINS[map].portals.find((p) => p.x > 0 && p.z < 0);
    const events = run(field, 6000);
    expect(far).toBeDefined();
    expect(events.some((e) => e.kind === "portal" && e.fighter === "me" && e.to === far?.to)).toBe(true);
  });
});
