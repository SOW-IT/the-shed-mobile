// The Caverns' four maps as a plan (docs/plains/plans/caverns.md), not game data. Each entry has the shape of the map
// layout plan's LAYOUTS (docs/plains/plans/map-layouts/layouts.mjs on `docs/plains-map-layouts`, #927), so the build
// can move them in beside the other 21: x runs right and z runs down from the map's top left corner, `blocks` are
// solid rock, and the walkable ground is the rectangle less its blocks. `crystals` is the one new field: a solid
// crystal that lights LIGHT.crystal units round itself once it is hit.

export const LIGHT = { you: 3.5, crystal: 4.5 };

export const CAVERNS = [
  {
    id: "caverns1",
    title: "The Caverns 1",
    nick: "The Cave Mouth",
    levels: "Lv. 48-50",
    w: 26,
    d: 16,
    blocks: [
      { x: 8, z: 0, w: 18, d: 5 },
      { x: 8, z: 9, w: 10, d: 7 },
    ],
    daylight: { x: 4, z: 1.2, r: 4.2 },
    gates: [
      { x: 4, z: 0.6, side: "N", to: "The Mountains 3" },
      { x: 25.2, z: 12.5, side: "E", to: "The Caverns 2" },
    ],
    signpost: { x: 6.4, z: 3.6 },
    crystals: [{ x: 4.5, z: 12 }, { x: 13, z: 7 }, { x: 22, z: 8.4 }],
    paths: [[[4, 0], [4.4, 4.4], [7, 7], [13, 7.2], [18.5, 7.4], [22.6, 10.6], [26, 12.5]]],
    labels: [{ x: 13, z: 2.4, text: "rock" }],
    plays: "Daylight at the mouth, then one tunnel into the dark. One kind of monster, glow-worms, so the first lesson is the light: you can see them coming, and a crystal lights a whole chamber.",
  },
  {
    id: "caverns2",
    title: "The Caverns 2",
    nick: "The Burrows",
    levels: "Lv. 50-55",
    w: 30,
    d: 18,
    blocks: [
      { x: 9, z: 0, w: 4, d: 10 },
      { x: 9, z: 13.5, w: 4, d: 4.5 },
      { x: 20, z: 0, w: 4, d: 4 },
      { x: 20, z: 7.5, w: 4, d: 6.5 },
    ],
    gates: [
      { x: 0.8, z: 5, side: "W", to: "The Caverns 1" },
      { x: 29.2, z: 5, side: "E", to: "The Caverns 3" },
      { x: 22, z: 17.2, side: "S", to: "The Desert 2" },
    ],
    signpost: { x: 3.6, z: 7.6 },
    crystals: [{ x: 5, z: 13 }, { x: 16.5, z: 4.5 }, { x: 16.5, z: 14.5 }, { x: 27, z: 10 }],
    paths: [
      [[0, 5], [5, 7], [8, 11.6], [13.5, 11.8], [16.5, 9], [19.5, 5.8], [24.5, 5.6], [30, 5]],
      [[16.5, 9], [18.5, 13.5], [22, 15.6], [22, 18]],
    ],
    plays: "Three chambers and two short tunnels, zig-zag. Moles come up under you wherever you stand; the way out to The Desert 2 is a third tunnel south, so the dark is a short cut between two areas.",
  },
  {
    id: "caverns3",
    title: "The Caverns 3",
    nick: "The Crystal Ring",
    levels: "Lv. 55-60",
    w: 28,
    d: 20,
    blocks: [
      { x: 8, z: 5.5, w: 12, d: 2.5 },
      { x: 8, z: 12, w: 12, d: 2.5 },
      { x: 8, z: 8, w: 3, d: 4 },
      { x: 0, z: 0, w: 3.5, d: 3 },
      { x: 24.5, z: 0, w: 3.5, d: 3 },
      { x: 0, z: 17, w: 3.5, d: 3 },
      { x: 24.5, z: 17, w: 3.5, d: 3 },
    ],
    gates: [
      { x: 0.8, z: 10, side: "W", to: "The Caverns 2" },
      { x: 27.2, z: 10, side: "E", to: "The Caverns 4" },
    ],
    signpost: { x: 3.6, z: 7.4 },
    crystals: [{ x: 14, z: 2.6 }, { x: 14, z: 17.4 }, { x: 4.6, z: 14.6 }, { x: 23.6, z: 5.4 }, { x: 13.5, z: 10 }],
    paths: [
      [[0, 10], [4, 9], [6.6, 4.6], [14, 3.6], [21.4, 4.6], [24, 9], [28, 10]],
      [[4, 9], [6.6, 15.4], [14, 16.4], [21.4, 15.4], [24, 9]],
      [[24, 9], [20.5, 10], [15.5, 10]],
    ],
    labels: [{ x: 17, z: 9.2, text: "The Geode" }],
    plays: "A ring tunnel round a block of rock, so there are always two ways on, and boulder bugs have a track to roll round. The pocket in the middle, The Geode, has one way in and the biggest crystal.",
  },
  {
    id: "caverns4",
    title: "The Caverns 4",
    nick: "The Spider's Hollow",
    levels: "Lv. 60-65",
    w: 32,
    d: 20,
    blocks: [
      { x: 10, z: 0, w: 4, d: 8.2 },
      { x: 10, z: 11.8, w: 4, d: 8.2 },
      { x: 14, z: 0, w: 4, d: 3.5 },
      { x: 28, z: 0, w: 4, d: 3.5 },
      { x: 14, z: 16.5, w: 4, d: 3.5 },
      { x: 28, z: 16.5, w: 4, d: 3.5 },
    ],
    gates: [{ x: 0.8, z: 10, side: "W", to: "The Caverns 3" }],
    signpost: { x: 3.6, z: 7 },
    boss: { x: 23, z: 10, name: "Crystal Spider" },
    crystals: [{ x: 5, z: 14 }, { x: 23, z: 3.2 }, { x: 17.4, z: 7 }, { x: 28.6, z: 7 }, { x: 19.4, z: 15.8 }, { x: 26.6, z: 15.8 }],
    paths: [[[0, 10], [6, 10.4], [12, 10], [18.6, 10]]],
    labels: [{ x: 5, z: 3.4, text: "Antechamber" }],
    plays: "A dead end built for its boss: hunt in the antechamber, then one tunnel into a round hollow with five crystals in a ring. The Crystal Spider puts them out; you light them again.",
  },
];

/** A map's walkable ground in square units, as the layout plan's `walkable`. */
export const walkable = (map) => map.w * map.d - map.blocks.reduce((sum, b) => sum + b.w * b.d, 0);
