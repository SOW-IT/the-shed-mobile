/** A box on the ground, in the game's units: x runs right, z runs down the screen. */
export type MapBox = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Where the fence stands along the top of every map, and the furthest up anything walks, just in front of it. */
export const FENCE_Z = -8.5;
export const FIELD_TOP = -8;

/**
 * A map's own shape (docs/plains/plans/map-layouts.md). `edges`: the ground you can walk on. `art`: what its painted
 * field covers, a little past the edges and up over the fence to the sky.
 *
 * `round`: which drawing of the map this is, raised whenever its shape or gates change. A phone says the round it has
 * when it joins, and the room takes only the one it is running: the two must agree on every wall and gate.
 */
export type MapLayout = { round: number; edges: MapBox; art: MapBox };

const ART_PAST = { side: 0.6, top: 4, bottom: 0.3 };

/** The field pictures' pixels to a unit, across and down, the same for every map whatever its size. */
export const PICTURE_SCALE = { across: 1376 / 24, down: 768 / 21.6 };

/** A map `left` to `right` across and from the fence down to `bottom`. */
const layout = (round: number, left: number, right: number, bottom: number): MapLayout => ({
  round,
  edges: { minX: left, maxX: right, minZ: FIELD_TOP, maxZ: bottom },
  art: { minX: left - ART_PAST.side, maxX: right + ART_PAST.side, minZ: FIELD_TOP - ART_PAST.top, maxZ: bottom + ART_PAST.bottom },
});

/** The shape every map had before any had its own: 22.8 by 17.3 units. */
export const FIRST_LAYOUT = layout(0, -11.4, 11.4, 9.3);
