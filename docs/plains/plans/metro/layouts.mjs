// The Metro's four maps as a plan (docs/plains/plans/metro.md), not game data. Each entry has the shape of the map
// layout plan's LAYOUTS (docs/plains/plans/map-layouts/layouts.mjs, #927) and The Caverns' plan: x runs right and z
// runs down from the map's top left corner, `blocks` are solid, and the walkable ground is the rectangle less its
// blocks. New fields, all walkable ground:
// - `tracks`: a band a train runs along, from one edge of the map to the other (`dir` "x" or "z"). Standing on it is
//   safe until its signal shows a train is coming.
// - `drains`: a grate a drain eel lives in.
// - `levers`: a set of points the boss map's fight uses (not solid).
// - `spurs`: a dead-end siding off the loop, with a buffer stop at its end.
//
// They keep #927's rules: no way through narrower than 5 units, no room smaller than 8 by 8, walkable ground between
// 0.8 and 1.55 times today's, and a gate left by one side arriving on the facing side of the next map (The Desert 3's
// new north gate comes in on the south of The Metro 1; then each map's east gate is the next one's west).

export const TRACK = 2.5;

export const METRO = [
  {
    id: "metro1",
    title: "The Metro 1",
    nick: "The Sunken Platform",
    levels: "Lv. 65-67",
    w: 30,
    d: 16,
    blocks: [
      { x: 0, z: 0, w: 6, d: 4 },
      { x: 24, z: 12, w: 6, d: 4 },
    ],
    tracks: [{ dir: "x", at: 7, from: 0, to: 30 }],
    gates: [
      { x: 9, z: 15.2, side: "S", to: "The Desert 3" },
      { x: 29.2, z: 3, side: "E", to: "The Metro 2" },
    ],
    signpost: { x: 12, z: 12.6 },
    drains: [],
    paths: [
      [[9, 16], [10, 12.5], [14, 10.5], [18, 8.2], [22, 5.5], [26, 3.4], [30, 3]],
    ],
    labels: [
      { x: 15, z: 2.6, text: "north platform" },
      { x: 18, z: 13.4, text: "south platform" },
    ],
    plays: "Stairs down from The Desert 3 onto the south platform, one line across the middle, and the way on from the north platform. The first thing you learn is to cross when the signal is green. One kind of monster, tunnel rats.",
  },
  {
    id: "metro2",
    title: "The Metro 2",
    nick: "The Junction",
    levels: "Lv. 67-70",
    w: 34,
    d: 20,
    blocks: [
      { x: 0, z: 16, w: 5, d: 4 },
      { x: 29, z: 0, w: 5, d: 4 },
      { x: 0, z: 0, w: 5, d: 3.5 },
      { x: 29, z: 16.5, w: 5, d: 3.5 },
    ],
    tracks: [
      { dir: "x", at: 8.75, from: 0, to: 34 },
      { dir: "z", at: 15.75, from: 0, to: 20 },
    ],
    gates: [
      { x: 0.8, z: 6, side: "W", to: "The Metro 1" },
      { x: 33.2, z: 13.5, side: "E", to: "The Metro 3" },
    ],
    signpost: { x: 4.4, z: 7 },
    drains: [{ x: 9, z: 15 }, { x: 25, z: 4.5 }, { x: 24, z: 15.5 }],
    paths: [
      [[0, 6], [6, 5.8], [11, 6], [14.5, 8], [19, 12], [24, 13.6], [29, 13.6], [34, 13.5]],
    ],
    labels: [{ x: 17, z: 7.4, text: "the crossing" }],
    plays: "Two lines cross in the middle, so the map is four platforms and the trains come from two ways. Lamp moths gather round the lamps; drain eels wait in the grates. The quickest way across is through the crossing, the riskiest.",
  },
  {
    id: "metro3",
    title: "The Metro 3",
    nick: "The Depot",
    levels: "Lv. 70-73",
    w: 34,
    d: 20,
    blocks: [
      { x: 6, z: 5, w: 9, d: 2.5 },
      { x: 20, z: 5, w: 9, d: 2.5 },
      { x: 5, z: 12.5, w: 9, d: 2.5 },
      { x: 19, z: 12.5, w: 9, d: 2.5 },
    ],
    carriages: true,
    tracks: [{ dir: "x", at: 8.75, from: 0, to: 34 }],
    gates: [
      { x: 0.8, z: 2.5, side: "W", to: "The Metro 2" },
      { x: 33.2, z: 17.5, side: "E", to: "The Metro 4" },
    ],
    signpost: { x: 3.6, z: 5 },
    drains: [{ x: 15.5, z: 17 }, { x: 25, z: 2.5 }, { x: 8, z: 17.5 }, { x: 31, z: 6.5 }],
    paths: [
      [[0, 2.5], [8, 2.5], [17.5, 3.2], [17.5, 7], [16, 10], [16.5, 16.8], [22, 17.4], [28, 17.4], [34, 17.5]],
    ],
    labels: [{ x: 17, z: 1.4, text: "old carriages, parked" }],
    plays: "A yard of parked carriages on sidings, with one live line between them. The carriages are cover: walls to fight round, and a track cricket can't leap over them. Rust centipedes run fast along the live line and slow on the concrete.",
  },
  {
    id: "metro4",
    title: "The Metro 4",
    nick: "The Terminus",
    levels: "Lv. 73-75",
    w: 34,
    d: 20,
    blocks: [
      { x: 11, z: 7.75, w: 10, d: 4.5 },
      { x: 27, z: 0, w: 2, d: 7 },
      { x: 27, z: 13, w: 2, d: 7 },
    ],
    loop: { x: 6.5, z: 3.5, w: 18, d: 13 },
    spurs: [
      { dir: "x", at: 8.75, from: 0.6, to: 6.5, buffer: { x: 1, z: 10 } },
      { dir: "z", at: 14.75, from: 0.6, to: 3.5, buffer: { x: 16, z: 1 } },
    ],
    tracks: [],
    gates: [{ x: 33.2, z: 10, side: "E", to: "The Metro 3" }],
    signpost: { x: 30.6, z: 6.4 },
    drains: [],
    levers: [{ x: 3.5, z: 5.5 }, { x: 20.5, z: 1.8 }],
    boss: { x: 15.5, z: 4.75, name: "The Runaway Engine" },
    paths: [
      [[34, 10], [30, 10], [27.5, 10], [25, 10]],
    ],
    labels: [
      { x: 30.5, z: 15.6, text: "Concourse" },
      { x: 16, z: 10.4, text: "the old booking hall (solid)" },
    ],
    plays: "A dead end built for its boss: through the barrier from the concourse, over a strip of platform, onto a loop of track round the old booking hall, with room to hunt all round it. The Runaway Engine circles the loop. Throw a lever as it comes and it runs into a siding's buffer stop.",
  },
];

/** A map's walkable ground in square units, as the layout plan's `walkable`. */
export const walkable = (map) => map.w * map.d - map.blocks.reduce((sum, b) => sum + b.w * b.d, 0);
