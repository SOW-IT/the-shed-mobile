// The Caverns' four maps as a plan (docs/plains/plans/caverns.md), not game data. Each entry has the shape of the map
// layout plan's LAYOUTS (docs/plains/plans/map-layouts/layouts.mjs on `docs/plains-map-layouts`, #927), so the build
// can move them in beside the other 21: x runs right and z runs down from the map's top left corner, `blocks` are
// solid rock, and the walkable ground is the rectangle less its blocks. `crystals` is the one new field: a solid
// crystal that lights LIGHT.crystal units round itself once it is hit.
//
// They keep that plan's rules: no way through narrower than 5 units, no room smaller than 8 by 8, walkable ground
// between 0.8 and 1.55 times today's, a gate left by one side arriving on the facing side of the next map (The
// Mountains 3's west gate comes in on the east of The Caverns 1; The Desert 2's south gate is The Caverns 2's north
// one), and a crystal, being solid like a trunk, 3 units from every edge and block.

export const LIGHT = { you: 3.5, crystal: 4.5 };

export const CAVERNS = [
  {
    id: "caverns1",
    title: "The Caverns 1",
    nick: "The Cave Mouth",
    levels: "Lv. 48-50",
    w: 30,
    d: 16,
    blocks: [
      { x: 8, z: 0, w: 12, d: 5.5 },
      { x: 8, z: 10.5, w: 12, d: 5.5 },
    ],
    daylight: { x: 29.2, z: 8, r: 4.2 },
    gates: [
      { x: 29.2, z: 8, side: "E", to: "The Mountains 3" },
      { x: 0.8, z: 8, side: "W", to: "The Caverns 2" },
    ],
    signpost: { x: 26.4, z: 4.4 },
    crystals: [{ x: 25, z: 12.5 }, { x: 4, z: 3.5 }, { x: 4, z: 12.5 }],
    paths: [
      [[30, 8], [24, 8.4], [20, 8], [14, 7.8], [8, 8], [4, 8.2], [0, 8]],
    ],
    labels: [{ x: 14, z: 2.8, text: "rock" }],
    plays: "Daylight at the mouth, then one tunnel into the dark. One kind of monster, glow-worms, so the first lesson is the light: you can see them coming, and a crystal lights a whole chamber.",
  },
  {
    id: "caverns2",
    title: "The Caverns 2",
    nick: "The Burrows",
    levels: "Lv. 50-55",
    w: 34,
    d: 20,
    blocks: [
      { x: 21, z: 0, w: 4, d: 10.5 },
      { x: 21, z: 15.5, w: 4, d: 4.5 },
      { x: 8, z: 0, w: 4, d: 3.5 },
      { x: 8, z: 8.5, w: 4, d: 11.5 },
    ],
    gates: [
      { x: 33.2, z: 5, side: "E", to: "The Caverns 1" },
      { x: 0.8, z: 6, side: "W", to: "The Caverns 3" },
      { x: 16.5, z: 0.6, side: "N", to: "The Desert 2" },
    ],
    signpost: { x: 30.4, z: 8.4 },
    crystals: [{ x: 29.5, z: 15 }, { x: 16.5, z: 15 }, { x: 4, z: 14.5 }],
    paths: [
      [[34, 5], [29, 8], [25, 13], [21, 13], [16.5, 10], [12, 6], [8, 6], [4, 6.5], [0, 6]],
      [[16.5, 10], [16.5, 5], [16.5, 0]],
    ],
    plays: "Three chambers and two short tunnels, zig-zag. Moles come up under you wherever you stand. The way up to The Desert 2 is in the roof of the middle chamber, so the dark is a short cut between two areas.",
  },
  {
    id: "caverns3",
    title: "The Caverns 3",
    nick: "The Crystal Ring",
    levels: "Lv. 55-60",
    w: 30,
    d: 20,
    blocks: [
      { x: 9, z: 5, w: 12, d: 2 },
      { x: 9, z: 13, w: 12, d: 2 },
      { x: 18, z: 7, w: 3, d: 6 },
      { x: 27, z: 0, w: 3, d: 3 },
      { x: 0, z: 0, w: 3, d: 3 },
      { x: 27, z: 17, w: 3, d: 3 },
      { x: 0, z: 17, w: 3, d: 3 },
    ],
    gates: [
      { x: 29.2, z: 10, side: "E", to: "The Caverns 2" },
      { x: 0.8, z: 10, side: "W", to: "The Caverns 4" },
    ],
    signpost: { x: 26.4, z: 7.2 },
    crystals: [{ x: 25, z: 14 }, { x: 5, z: 6 }, { x: 5, z: 14 }, { x: 13.5, z: 10 }],
    paths: [
      [[30, 10], [25.5, 9], [24, 3.5], [15, 2.5], [6, 3.5], [4.5, 9], [0, 10]],
      [[25.5, 9], [24, 16.5], [15, 17.5], [6, 16.5], [4.5, 9]],
      [[4.5, 9], [8.5, 10], [11.2, 10]],
    ],
    labels: [{ x: 13.5, z: 8.1, text: "The Geode" }],
    plays: "A ring tunnel round a block of rock, so there are always two ways on, and boulder bugs have a track to roll round. The pocket in the middle, The Geode, has one way in and a crystal of its own.",
  },
  {
    id: "caverns4",
    title: "The Caverns 4",
    nick: "The Spider's Hollow",
    levels: "Lv. 60-65",
    w: 34,
    d: 20,
    blocks: [
      { x: 20, z: 0, w: 4, d: 7.5 },
      { x: 20, z: 12.5, w: 4, d: 7.5 },
      { x: 16, z: 0, w: 4, d: 3.5 },
      { x: 0, z: 0, w: 4, d: 3.5 },
      { x: 16, z: 16.5, w: 4, d: 3.5 },
      { x: 0, z: 16.5, w: 4, d: 3.5 },
    ],
    gates: [
      { x: 33.2, z: 10, side: "E", to: "The Caverns 3" },
    ],
    signpost: { x: 30.4, z: 6.6 },
    boss: { x: 10, z: 10, name: "Crystal Spider" },
    crystals: [{ x: 29, z: 15 }, { x: 10, z: 3.5 }, { x: 15.5, z: 7 }, { x: 4.5, z: 7 }, { x: 13, z: 15.5 }, { x: 7, z: 15.5 }],
    paths: [
      [[34, 10], [28, 10.3], [22, 10], [14.4, 10]],
    ],
    labels: [{ x: 29, z: 3.4, text: "Antechamber" }],
    plays: "A dead end built for its boss: hunt in the antechamber, then one tunnel into a round hollow with five crystals in a ring. The Crystal Spider puts them out; you light them again.",
  },
];

/** A map's walkable ground in square units, as the layout plan's `walkable`. */
export const walkable = (map) => map.w * map.d - map.blocks.reduce((sum, b) => sum + b.w * b.d, 0);
