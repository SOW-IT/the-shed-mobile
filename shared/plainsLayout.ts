import { smoothLoop } from "./plainsCurve";

/** A box on the ground, in the game's units: x runs right, z runs down the screen. */
export type MapBox = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Where the fence stands along the top of every map, and the furthest up anything walks, just in front of it. */
export const FENCE_Z = -8.5;
export const FIELD_TOP = -8;

/**
 * Ground nobody can stand on: thicket, cliff, wall, water or mesa, painted on the field. Fliers cross it in the air.
 * An oval is `rx` across and `rz` up and down from its middle.
 */
export type Block = ({ shape: "box" } & MapBox) | { shape: "oval"; x: number; z: number; rx: number; rz: number } | ({ shape: "curve" | "outline" } & Curve);
export type Spot = { x: number; z: number };
export type Curve = MapBox & { points: readonly Spot[] };
type Drawn = readonly (readonly [number, number])[];

/**
 * A map's own shape (docs/plains/plans/map-layouts.md). `edges`: the ground you can walk on, less its `blocks`. `art`:
 * what its painted field covers, a little past the edges and up over the fence to the sky.
 *
 * `round`: which drawing of the map this is, raised whenever its shape or gates change, or a monster on it gets a move
 * an older app can't draw. A phone says the round it has when it joins, and the room takes only the one it is running:
 * the two must agree on every wall, gate and warning.
 */
/**
 * `crowd`: more monsters than its ground alone gives, where the shape leaves more of it far from any (clearings joined
 * by gaps): set so a monster is as near you as in The Plains 1, within 15% (map-layouts.md, "Spawn density").
 */
export type MapLayout = { round: number; edges: MapBox; art: MapBox; blocks: readonly Block[]; crowd?: number };

/** The side of a map a gate is on: N is a gap in the fence. */
export type GateSide = "W" | "E" | "N" | "S";
/** One step in from a gate on each side. */
export const INWARD: Record<GateSide, { x: number; z: number }> = { W: { x: 1, z: 0 }, E: { x: -1, z: 0 }, N: { x: 0, z: 1 }, S: { x: 0, z: -1 } };

const ART_PAST = { side: 0.6, top: 4, bottom: 0.3 };

/** The field pictures' pixels to a unit, across and down, the same for every map whatever its size. */
export const PICTURE_SCALE = { across: 1376 / 24, down: 768 / 21.6 };

/** A map `left` to `right` across and from the fence down to `bottom`. */
const layout = (round: number, left: number, right: number, bottom: number): MapLayout => ({
  round,
  edges: { minX: left, maxX: right, minZ: FIELD_TOP, maxZ: bottom },
  art: { minX: left - ART_PAST.side, maxX: right + ART_PAST.side, minZ: FIELD_TOP - ART_PAST.top, maxZ: bottom + ART_PAST.bottom },
  blocks: [],
});

/** The shape every map had before any had its own: 22.8 by 17.3 units. */
export const FIRST_LAYOUT = layout(0, -11.4, 11.4, 9.3);

/**
 * How far a block against a map's edge carries on past it, so nobody walks along the edge between the two: a spot on a
 * block's own border is open ground.
 */
const PAST_EDGE = 1;
const TOUCHING = 1e-6;

const boundsOf = (points: readonly Spot[]): MapBox => {
  const xs = points.map(({ x }) => x);
  const zs = points.map(({ z }) => z);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
};

/**
 * A map as docs/plains/plans/map-layouts/layouts.mjs draws it: `w` by `d` units, with everything measured from its top
 * left corner (the fence is the top edge). `boxes` are `[x, z, w, d]` and `ovals` `[x, z, rx, rz]`. The map is centred
 * across and hangs from the fence; `at` turns any other spot on the drawing into the game's units.
 */
export const drawnLayout = ({ round, w, d, boxes = [], ovals = [], curves = [], outline, crowd }: { round: number; w: number; d: number; boxes?: readonly (readonly [number, number, number, number])[]; ovals?: readonly (readonly [number, number, number, number])[]; curves?: readonly Drawn[]; outline?: Drawn; crowd?: number }) => {
  const at = (x: number, z: number) => ({ x: x - w / 2, z: z + FIELD_TOP });
  const shape = layout(round, -w / 2, w / 2, FIELD_TOP + d);
  const pastEdge = (v: number, far: number) => (v <= TOUCHING ? v - PAST_EDGE : v >= far - TOUCHING ? v + PAST_EDGE : v);
  const smooth = (points: Drawn) => smoothLoop(points.map(([x, z]) => at(pastEdge(x, w), pastEdge(z, d))));
  const blocks: Block[] = [
    ...boxes.map(([x, z, wide, deep]): Block => {
      const from = at(x <= TOUCHING ? x - PAST_EDGE : x, z <= TOUCHING ? z - PAST_EDGE : z);
      const to = at(x + wide >= w - TOUCHING ? x + wide + PAST_EDGE : x + wide, z + deep >= d - TOUCHING ? z + deep + PAST_EDGE : z + deep);
      return { shape: "box", minX: from.x, maxX: to.x, minZ: from.z, maxZ: to.z };
    }),
    ...ovals.map(([x, z, rx, rz]): Block => ({ shape: "oval", ...at(x, z), rx, rz })),
    ...curves.map((drawn): Block => {
      const points = smooth(drawn);
      return { shape: "curve", ...boundsOf(points), points };
    }),
    ...(outline ? [{ shape: "outline", points: smooth(outline), minX: -w / 2 - PAST_EDGE, maxX: w / 2 + PAST_EDGE, minZ: FIELD_TOP - PAST_EDGE, maxZ: FIELD_TOP + d + PAST_EDGE } as const] : []),
  ];
  return { layout: { ...shape, blocks, ...(crowd === undefined ? {} : { crowd }) }, at };
};
