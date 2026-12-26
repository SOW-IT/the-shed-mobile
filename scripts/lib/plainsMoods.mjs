// What scripts/plains-mood.mjs bakes, one entry for each look in src/world/plains/mapMoods.ts. A new area's light is an
// entry here and one there.
//
// prefix: what its pictures' names begin with, a different one for each look: with the same, one writes over the other's.
// fields: the grounds it lights, from lit/<name>.jpg. Its pools of light are mixed with the first one's colour.
// ground.grade: how far the ground goes to the ramp's colours (dark, middle, bright). dim: its brightness after.
//   quiet: how much of its fine detail is smoothed away. haze: how thick the air is at the very back, in the colour air.
//   from, bend: the tone the ramp starts at, and how far it leans to its dark end: snow is nearly all bright, so its top
//   tones are spread out. warm: the colour warm things keep, by the share keep. warmFrom: how much redder than blue a
//   thing is before it counts as warm: grass and sand need it high. gateFrom: how bright (0 to 255) warm ground is before
//   it is taken for a gate's pool and keeps more: 256 for none, on bright sand. ice: how much of its shine blue ground keeps. sunny: soft light over the whole ground,
//   in its upper left and its lower right, each written rgba(r,g,b,a).
//   own (left out: false): the sky past the back fence is painted at this hour already, and it and pink blossom keep their
//   colours. rich (1): how strong the ground's colours are after.
// pools (left out: none): light painted on the ground, each `share` bright: on every gate, round every lantern, and at spots.
// sprite.rim: how bright the sun's edge is, in the colour sun. cool: how far a monster's shaded side goes to shade.
// treeCool: the same for a tree. air: what drifts there, one of the painters of plains-mood.mjs, or null.
// petal, sparks: the petals' colour, and whether fireflies are among them.
export const LOOKS = {
  snowyDusk: {
    prefix: "",
    fields: ["field-mountains-3"],
    ground: { grade: 0.94, dim: 0.74, quiet: 0.62, haze: 0.8, ramp: ["#101c4a", "#3459a6", "#b4d3fb"], air: "#86aae0", warm: "#ffc266", keep: 0.3, warmFrom: 0, gateFrom: 205, ice: 0.7, from: 0.35, bend: 2.1, sunny: ["rgba(255,214,160,0.3)", "rgba(10,16,52,0.5)"] },
    sprite: { rim: 1, cool: 0.38, shade: "#24408c", sun: "#ffdca0" },
    standing: ["eagle", "eagle-flying", "yeti", "great-yeti"],
    dying: ["eagle-dying", "yeti-dying", "great-yeti-dying"],
    trees: ["tree-pine"],
    treeCool: 0.62,
    air: "snow",
  },
  // The Blossom Terraces, a time of day each.
  springMorning: {
    prefix: "terraces1-",
    fields: ["field-terraces-1"],
    ground: { warmFrom: 0, gateFrom: 256, ice: 0.7, own: true, grade: 0.2, dim: 1, quiet: 0.3, haze: 0.3, ramp: ["#2c6b72", "#86c08a", "#f4ffd8"], air: "#d9f0f6", warm: "#ffe9a8", keep: 0.05, from: 0.2, bend: 1.2, rich: 1.35, sunny: ["rgba(255,246,196,0.4)", "rgba(40,100,150,0.35)"] },
    pools: { gates: 0.25 },
    sprite: { rim: 0.6, cool: 0.12, shade: "#4a7f9c", sun: "#fff6cf" },
    standing: ["blossom-hare", "stray-kite"],
    dying: ["blossom-hare-dying", "stray-kite-dying"],
    trees: ["tree-blossom"],
    treeCool: 0.18,
    air: "petals",
    petal: "#ffd9e4",
  },
  petalAfternoon: {
    prefix: "terraces2-",
    fields: ["field-terraces-2"],
    ground: { warmFrom: 0, gateFrom: 256, ice: 0.7, own: true, grade: 0.26, dim: 0.99, quiet: 0.3, haze: 0.34, ramp: ["#4d5b34", "#b3b552", "#fff3b4"], air: "#ffe9bd", warm: "#ffd98a", keep: 0.1, from: 0.2, bend: 1.25, rich: 1.35, sunny: ["rgba(255,210,110,0.6)", "rgba(120,70,40,0.4)"] },
    pools: { gates: 0.25 },
    sprite: { rim: 0.75, cool: 0.16, shade: "#7a6a5c", sun: "#ffe7a0" },
    standing: ["lantern-keeper", "stray-kite", "drum-panda"],
    dying: ["lantern-keeper-dying", "stray-kite-dying", "drum-panda-dying"],
    trees: ["tree-blossom"],
    treeCool: 0.24,
    air: "petals",
    petal: "#ffdbe0",
  },
  goldenEvening: {
    prefix: "terraces3-",
    fields: ["field-terraces-3"],
    ground: { warmFrom: 0, gateFrom: 256, ice: 0.7, own: true, grade: 0.42, dim: 0.95, quiet: 0.35, haze: 0.42, ramp: ["#33285e", "#c4784a", "#ffdf9c"], air: "#f2a583", warm: "#ffb45c", keep: 0.12, from: 0.16, bend: 1.3, rich: 1.5, sunny: ["rgba(255,170,70,0.85)", "rgba(60,20,110,0.7)"] },
    pools: { gates: 0.25, lamps: [{ reach: 2.6, colour: "#ff8a1c", share: 0.3 }, { reach: 1.5, colour: "#ffb84c", share: 0.25 }] },
    sprite: { rim: 0.95, cool: 0.3, shade: "#6a4788", sun: "#ffc46e" },
    standing: ["drum-panda", "tile-gecko"],
    dying: ["drum-panda-dying", "tile-gecko-dying"],
    trees: ["tree-blossom", "stone-lantern"],
    treeCool: 0.45,
    air: "petals",
    petal: "#ffc9c4",
  },
  lanternNight: {
    prefix: "terraces4-",
    fields: ["field-terraces-4"],
    ground: { warmFrom: 0, gateFrom: 256, ice: 0.7, own: true, grade: 0.8, dim: 0.86, quiet: 0.45, haze: 0.2, ramp: ["#0e1a4c", "#2b6288", "#a4d4e4"], air: "#4a5cae", warm: "#ffb050", keep: 0.1, from: 0.14, bend: 1.35, rich: 1.12, sunny: ["rgba(150,180,255,0.25)", "rgba(6,8,40,0.6)"] },
    pools: { gates: 0.55, lamps: [{ reach: 4.6, colour: "#ff8a1c", share: 0.6 }, { reach: 1.5, colour: "#ffb84c", share: 0.55 }], spots: [{ x: 0, z: -4.4, reach: 7, colour: "#ff8fc0", share: 0.34 }] },
    sprite: { rim: 0.8, cool: 0.36, shade: "#27418e", sun: "#c4dcff" },
    standing: ["petal-mantis", "tile-gecko", "paper-dragon"],
    dying: ["petal-mantis-dying", "tile-gecko-dying", "paper-dragon-dying"],
    trees: ["tree-blossom", "stone-lantern"],
    treeCool: 0.54,
    air: "petals",
    petal: "#ffc4dc", sparks: true,
  },
};
