import { describe, expect, test } from "vitest";
import { CURVED, CURVED_DRAWING } from "../test/plainsCurvedMap";
import { crossesItself, narrowWays, thinnestWall } from "../test/plainsMapShape";
import { arrivalSpot, inBounds, PLAINS, PLAINS_MAPS, STREAM_WIDE, streamMiddle, TREE_EDGE_CLEAR, TREE_TRUNK, treesOf, type PlainsMap } from "./plains";
import { canWalk, groundShare, isBlocked, isClearBy } from "./plainsGround";
import { drawnLayout, type MapBox, type MapLayout, type Spot } from "./plainsLayout";
import { isDungeonPlace } from "./world";
import { HEALING_SPOTS } from "./plainsFountain";

const LEAST_WAY = 5;
const THINNEST = 1;
const LEAST_GROUND = 0.8;
const MOST_GROUND = 1.55;
const FIELDS = PLAINS_MAPS.filter((map) => !isDungeonPlace(map));

const shapeFaults = (layout: MapLayout) => [
  ...narrowWays(layout, LEAST_WAY).map(({ x, z }) => `a way narrower than ${LEAST_WAY} at ${x.toFixed(1)}, ${z.toFixed(1)}`),
  ...layout.blocks.flatMap((block, i) => (crossesItself(block) ? [`shape ${i} crosses itself`] : [])),
  ...layout.blocks.flatMap((block, i) => (thinnestWall(layout, block) < THINNEST ? [`shape ${i} is thinner than ${THINNEST}`] : [])),
];
const spotsOf = (map: PlainsMap): [string, Spot][] => {
  const { portals, start, signpost, keeper, boss } = PLAINS[map];
  return [
    ["start", start],
    ...portals.flatMap((gate): [string, Spot][] => [[`gate to ${gate.to}`, gate], [`arrival from ${gate.to}`, arrivalSpot(map, gate.to)]]),
    ...(signpost ? [["signpost", signpost] as [string, Spot]] : []),
    ...(keeper ? [["keeper", keeper] as [string, Spot]] : []),
    ...(boss?.at ? [["boss", boss.at] as [string, Spot]] : []),
    ...HEALING_SPOTS.filter((spot) => spot.place === map).map((spot): [string, Spot] => ["fire", spot]),
  ];
};
const blockedIn = (layout: MapLayout, box: MapBox) => {
  for (let x = box.minX + 0.05; x < box.maxX; x += 0.2) for (let z = box.minZ + 0.05; z < box.maxZ; z += 0.2) if (isBlocked(layout, { x, z })) return { x, z };
  return null;
};

const PAST_THE_EDGE = 0.6;
const ridden = (track: MapBox, { edges }: MapLayout): MapBox => ({ ...track, minZ: Math.max(track.minZ, edges.minZ - PAST_THE_EDGE), maxZ: Math.min(track.maxZ, edges.maxZ + PAST_THE_EDGE) });

const waterIn = (stream: readonly Spot[]) => {
  const water: Spot[] = [];
  for (let { z } = stream[0]; z < stream[stream.length - 1].z; z += 0.1)
    for (const off of [-1, -0.5, 0, 0.5, 1]) water.push({ x: (streamMiddle(stream, z) ?? NaN) + (off * STREAM_WIDE) / 2, z });
  return water;
};

describe("every map's shape keeps the plan's rules (map-layouts.md, \"The shape tools\")", () => {
  test.each(PLAINS_MAPS)("%s: no way through narrower than 5 units, no wall thin enough to slip through", (map) => {
    expect(shapeFaults(PLAINS[map].layout)).toEqual([]);
  });

  test.each(FIELDS)("%s: its gates, arrivals, start, signpost, keeper, fire and boss are on open ground, each a walk from every other", (map) => {
    const { layout } = PLAINS[map];
    const spots = spotsOf(map);
    for (const [name, { x, z }] of spots) {
      expect(isBlocked(layout, { x, z }), name).toBe(false);
      expect(x >= layout.edges.minX && x <= layout.edges.maxX && z >= layout.edges.minZ && z <= layout.edges.maxZ, name).toBe(true);
      for (const [other, to] of spots) expect(canWalk(layout, { x, z }, to), `${name} to ${other}`).toBe(true);
    }
  });

  test.each(PLAINS_MAPS)("%s: every trunk and crystal stands clear of its walls, its tracks have none in them, and no wall cuts into its streams, nor a curve into its boss's ground", (map) => {
    const { layout, cave, tracks = [], streams = [], boss } = PLAINS[map];
    const round = (at: Spot, far: number) => Array.from({ length: 64 }, (_, i) => ({ x: at.x + far * Math.cos((i / 32) * Math.PI), z: at.z + far * Math.sin((i / 32) * Math.PI) }));
    for (const tree of treesOf(map)) for (const far of [1, 2, TREE_EDGE_CLEAR + TREE_TRUNK]) expect(round(tree, far).some((p) => isBlocked(layout, p)), tree.id).toBe(false);
    for (const crystal of cave?.crystals ?? []) expect(isClearBy(layout, crystal, TREE_TRUNK), crystal.id).toBe(true);
    for (const track of tracks) expect(blockedIn(layout, ridden(track, layout))).toBeNull();
    const roundShapes = { ...layout, blocks: layout.blocks.filter((block) => block.shape !== "box") };
    if (boss?.keep) expect(blockedIn(roundShapes, boss.keep)).toBeNull();
    for (const stream of streams) expect(waterIn(stream).filter((p) => isBlocked(layout, p))).toEqual([]);
  });

  test.each(FIELDS.filter((map) => PLAINS[map].monsters.length > 0))("%s: 0.8 to 1.55 times the first map's ground", (map) => {
    const share = Number(groundShare(PLAINS[map].layout).toFixed(2));
    expect(share).toBeGreaterThanOrEqual(LEAST_GROUND);
    expect(share).toBeLessThanOrEqual(MOST_GROUND);
  });
});

describe("the rules see a curved map's faults", () => {
  const { w, d } = CURVED_DRAWING;
  const faultsOf = (drawn: Pick<Parameters<typeof drawnLayout>[0], "curves" | "outline">) => shapeFaults(drawnLayout({ round: 1, w, d, ...drawn }).layout).join("; ");

  test("the made-up map has none, and all of it can be walked to", () => {
    expect(shapeFaults(CURVED.layout)).toEqual([]);
    const spots = [...CURVED_DRAWING.gates, CURVED_DRAWING.signpost, CURVED_DRAWING.boss].map(({ x, z }) => CURVED.at(x, z));
    for (const from of spots) for (const to of spots) expect(canWalk(CURVED.layout, from, to)).toBe(true);
  });

  test("a gap of 4 between two rocks, or a rock and the outline's bay", () => {
    expect(faultsOf({ curves: [[[10, 10], [14, 8], [18, 10], [14, 12]], [[22, 10], [26, 8], [30, 10], [26, 12]]] })).toMatch(/^a way narrower/);
    expect(faultsOf({ outline: CURVED_DRAWING.outline.points, curves: [[[20, 9], [22, 8], [24, 9], [22, 11]]] })).toMatch(/^a way narrower/);
    expect(faultsOf({ curves: [[[10, 10], [14, 8], [18, 10], [14, 12]], [[23.2, 10], [27, 8], [31, 10], [27, 12]]] })).toBe("");
  });

  test("a wall half a unit thick, and a shape drawn across itself", () => {
    expect(faultsOf({ curves: [[[10, 10], [20, 9.75], [30, 10], [20, 10.25]]] })).toContain("thinner than 1");
    expect(faultsOf({ curves: [[[10, 8], [20, 15], [21, 8], [10, 14]]] })).toContain("crosses itself");
  });
});

test("a spot saved outside a curved map comes back onto its ground", () => {
  const real = PLAINS.ruins3;
  PLAINS.ruins3 = { ...real, layout: CURVED.layout, trees: [] };
  try {
    for (const corner of [{ x: -99, z: -99 }, { x: 99, z: 99 }, { x: -99, z: 99 }, { x: 99, z: -99 }]) expect(isBlocked(CURVED.layout, inBounds(corner, "ruins3"))).toBe(false);
  } finally {
    PLAINS.ruins3 = real;
  }
});
