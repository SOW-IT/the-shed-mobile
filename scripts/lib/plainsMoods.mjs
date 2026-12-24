// What scripts/plains-mood.mjs bakes, one entry for each look in src/world/plains/mapMoods.ts. A new area's light is an
// entry here and one there.
//
// prefix: what its pictures' names begin with, so two looks can share a tree or an air.
// fields: the grounds it lights, from lit/<name>.jpg. Its pools of light are mixed with the first one's colour.
// ground.grade: how far the ground goes to the ramp's colours (dark, middle, bright). dim: its brightness after.
//   quiet: how much of its fine detail is smoothed away. haze: how thick the air is at the very back, in the colour air.
//   from, bend: the tone the ramp starts at, and how far it leans to its dark end: snow is nearly all bright, so its top
//   tones are spread out. warm: the colour warm things keep, by the share keep. sunny: soft light over the whole ground,
//   in its upper left and its lower right.
// sprite.rim: how bright the sun's edge is, in the colour sun. cool: how far a monster's shaded side goes to shade.
// treeCool: the same for a tree. air: what drifts there, one of the painters of plains-mood.mjs.
export const LOOKS = {
  snowyDusk: {
    prefix: "",
    fields: ["field-mountains-3"],
    ground: { grade: 0.94, dim: 0.74, quiet: 0.62, haze: 0.8, ramp: ["#101c4a", "#3459a6", "#b4d3fb"], air: "#86aae0", warm: "#ffc266", keep: 0.3, from: 0.35, bend: 2.1, sunny: ["rgba(255,214,160,0.3)", "rgba(10,16,52,0.5)"] },
    sprite: { rim: 1, cool: 0.38, shade: "#24408c", sun: "#ffdca0" },
    standing: ["eagle", "eagle-flying", "yeti", "great-yeti"],
    dying: ["eagle-dying", "yeti-dying", "great-yeti-dying"],
    trees: ["tree-pine"],
    treeCool: 0.62,
    air: "snow",
  },
};
