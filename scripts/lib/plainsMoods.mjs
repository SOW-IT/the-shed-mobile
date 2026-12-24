// What scripts/plains-mood.mjs bakes, one entry for each look in src/world/plains/mapMoods.ts. A new area's light is an
// entry here and one there.
//
// prefix: what its pictures' names begin with, a different one for each look: with the same, one writes over the other's.
// fields: the grounds it lights, from lit/<name>.jpg, each with what it has different from the look's ground. Its pools of
//   light are mixed with the first one's colour, and keep the share own of their colour: more on bright ground.
// ground.grade: how far the ground goes to the ramp's colours (dark, middle, bright). dim: its brightness after.
//   quiet: how much of its fine detail is smoothed away. haze: how thick the air is at the very back, in the colour air.
//   from, bend: the tone the ramp starts at, and how far it leans to its dark end: snow is nearly all bright, so its top
//   tones are spread out. warm: the colour warm things keep, by the share keep. warmFrom: how much redder than blue a
//   thing is before it counts as warm: grass and sand need it high. gateFrom: how bright (0 to 255) warm ground is before
//   it is taken for a gate's pool and keeps more: 256 for none, on bright sand. ice: how much of its shine blue ground
//   keeps. rich: how strong its colours are after, 1 for as they come. sunny: soft light over the whole ground, in its
//   upper left and its lower right, each written rgba(r,g,b,a).
// sprite.rim: how bright the sun's edge is, in the colour sun. cool: how far a monster's shaded side goes to shade.
// standing, dying: the monsters' pictures as the game draws them on an unlit map, those in lit/ with it. big: the ones
//   baked bigger than 256 px.
// treeCool: the same for a tree. air: what drifts there, one of the painters of plains-mood.mjs, or null.
export const LOOKS = {
  snowyDusk: {
    prefix: "",
    fields: { "field-mountains-3": {} },
    own: 0,
    ground: { grade: 0.94, dim: 0.74, quiet: 0.62, haze: 0.8, ramp: ["#101c4a", "#3459a6", "#b4d3fb"], air: "#86aae0", warm: "#ffc266", keep: 0.3, warmFrom: 0, gateFrom: 205, ice: 0.7, from: 0.35, bend: 2.1, rich: 1, sunny: ["rgba(255,214,160,0.3)", "rgba(10,16,52,0.5)"] },
    sprite: { rim: 1, cool: 0.38, shade: "#24408c", sun: "#ffdca0" },
    standing: ["eagle", "eagle-flying", "yeti", "great-yeti"],
    dying: ["eagle-dying", "yeti-dying", "great-yeti-dying"],
    big: {},
    trees: ["tree-pine"],
    treeCool: 0.62,
    air: "snow",
  },
  // The Plains 1 is the first map a player sees: the lightest of the three, and nowhere darker than it was.
  goldenAfternoon: {
    prefix: "golden-",
    fields: {
      "field-plains-1": { haze: 0.14, sunny: ["rgba(255,206,110,0.5)", "rgba(255,206,110,0.15)"] },
      "field-plains-2": {},
      "field-plains-3": { grade: 0.26, haze: 0.3, air: "#ffdcae", rich: 1.25, ramp: ["#5a4a30", "#cf9a55", "#ffe6b0"], sunny: ["rgba(255,176,92,0.6)", "rgba(196,92,40,0.28)"] },
    },
    own: 0.6,
    ground: { grade: 0.1, dim: 1, quiet: 0, haze: 0.22, ramp: ["#4c6b34", "#b9b850", "#fff4bc"], air: "#ffeec2", warm: "#ffc266", keep: 0.1, warmFrom: 120, gateFrom: 256, ice: 0, from: 0.2, bend: 1.2, rich: 1.2, sunny: ["rgba(255,198,90,0.65)", "rgba(200,130,30,0.18)"] },
    sprite: { rim: 0.85, cool: 0.14, shade: "#4a6a58", sun: "#ffe9a6" },
    standing: ["lit/green-snail", "lit/blue-snail", "lit/red-snail", "stump", "giant-snail"],
    dying: ["lit/green-snail-dying", "lit/blue-snail-dying", "lit/red-snail-dying", "stump-dying", "giant-snail-dying"],
    big: { "giant-snail": 384, "giant-snail-dying": 384 },
    trees: ["tree-round", "tree-autumn"],
    treeCool: 0.12,
    air: "pollen",
  },
};
