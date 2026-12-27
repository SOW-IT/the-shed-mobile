// What scripts/plains-mood.mjs bakes, one entry for each look in src/world/plains/mapMoods.ts. A new area's light is an
// entry here and one there.
//
// prefix: what its pictures' names begin with, a different one for each look: with the same, one writes over the other's.
// fields: the grounds it lights, from lit/<name>.jpg, each with what it has different from the look's ground. Its pools of
//   light are mixed with the first one's colour, and keep the share glowOwn (left out: 0) of their colour: more on bright ground.
// ground.grade: how far the ground goes to the ramp's colours (dark, middle, bright). dim: its brightness after.
//   quiet: how much of its fine detail is smoothed away. haze: how thick the air is at the very back, in the colour air.
//   from, bend: the tone the ramp starts at, and how far it leans to its dark end: snow is nearly all bright, so its top
//   tones are spread out. warm: the colour warm things keep, by the share keep. warmFrom: how much redder than blue a
//   thing is before it counts as warm: grass and sand need it high. gateFrom: how bright (0 to 255) warm ground is before
//   it is taken for a gate's pool and keeps more: 256 for none, on bright sand. ice: how much of its shine blue ground
//   keeps. rich: how strong its colours are after, 1 for as they come. sunny: soft light over the whole ground, in its
//   upper left and its lower right, each written rgba(r,g,b,a).
//   own (left out: false): the sky past the back fence is painted at this hour already, and it and pink blossom keep their
//   colours.
// pools (left out: none): light painted on the ground, each `share` bright: on every gate, round every lantern, and at spots.
// sprite.rim: how bright the sun's edge is, in the colour sun. cool: how far a monster's shaded side goes to shade.
// standing, dying: the monsters' pictures as the game draws them on an unlit map, those in lit/ with it. big (left out: none): the
//   ones baked bigger than 256 px.
// treeCool: the same for a tree. air: what drifts there, one of the painters of plains-mood.mjs, or null.
// petal, sparks: the petals' colour, and whether fireflies are among them.
export const LOOKS = {
  snowyDusk: {
    prefix: "",
    fields: { "field-mountains-3": {} },
    ground: { grade: 0.94, dim: 0.74, quiet: 0.62, haze: 0.8, ramp: ["#101c4a", "#3459a6", "#b4d3fb"], air: "#86aae0", warm: "#ffc266", keep: 0.3, warmFrom: 0, gateFrom: 205, ice: 0.7, from: 0.35, bend: 2.1, rich: 1, sunny: ["rgba(255,214,160,0.3)", "rgba(10,16,52,0.5)"] },
    sprite: { rim: 1, cool: 0.38, shade: "#24408c", sun: "#ffdca0" },
    standing: ["eagle", "eagle-flying", "yeti", "great-yeti", "snow-penguin", "snowman"],
    dying: ["eagle-dying", "yeti-dying", "great-yeti-dying", "snow-penguin-dying", "snowman-dying"],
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
    glowOwn: 0.6,
    ground: { grade: 0.1, dim: 1, quiet: 0, haze: 0.22, ramp: ["#4c6b34", "#b9b850", "#fff4bc"], air: "#ffeec2", warm: "#ffc266", keep: 0.1, warmFrom: 120, gateFrom: 256, ice: 0, from: 0.2, bend: 1.2, rich: 1.2, sunny: ["rgba(255,198,90,0.65)", "rgba(200,130,30,0.18)"] },
    sprite: { rim: 0.85, cool: 0.14, shade: "#4a6a58", sun: "#ffe9a6" },
    standing: ["lit/green-snail", "lit/blue-snail", "lit/red-snail", "stump", "giant-snail", "sprout", "ladybug", "hedgehog", "leaf-pile"],
    dying: ["lit/green-snail-dying", "lit/blue-snail-dying", "lit/red-snail-dying", "stump-dying", "giant-snail-dying", "sprout-dying", "ladybug-dying", "hedgehog-dying", "leaf-pile-dying"],
    big: { "giant-snail": 384 },
    trees: ["tree-round", "tree-autumn"],
    treeCool: 0.12,
    air: "pollen",
  },
  forestLight: {
    prefix: "forest-",
    fields: {
      "field-forest-1": {},
      "field-forest-2": { grade: 0.22, dim: 0.94, haze: 0.36 },
      "field-forest-3": { grade: 0.2, air: "#f2f7b4", ramp: ["#1c4a30", "#6aa84a", "#f6ffb0"], sunny: ["rgba(255,232,120,0.65)", "rgba(20,70,50,0.35)"] },
    },
    glowOwn: 0.5,
    ground: { grade: 0.26, dim: 0.94, quiet: 0.15, haze: 0.32, ramp: ["#123f3a", "#4f9a52", "#eaffb0"], air: "#d5f2b8", warm: "#ffd98a", keep: 0.05, warmFrom: 120, gateFrom: 256, ice: 0, from: 0.15, bend: 1.25, rich: 1.2, sunny: ["rgba(255,240,150,0.6)", "rgba(10,60,70,0.4)"] },
    sprite: { rim: 0.8, cool: 0.22, shade: "#2f6a5a", sun: "#f4ffb4" },
    standing: ["mushroom", "slime", "horned-mushroom", "blue-slime", "monkey", "snake", "giant-monkey", "pinecone", "tree-frog"],
    dying: ["mushroom-dying", "slime-dying", "horned-mushroom-dying", "blue-slime-dying", "monkey-dying", "snake-dying", "giant-monkey-dying", "pinecone-dying", "tree-frog-dying"],
    big: { "giant-monkey": 384 },
    trees: ["tree-pine", "tree-round", "tree-palm"],
    treeCool: 0.24,
    air: "fireflies",
    mote: ["#fdffd2", "#c6f25a"], many: 0.4, wide: 2.1,
  },
  seaNoon: {
    prefix: "beach1-",
    fields: { "field-beach-1": {} },
    glowOwn: 0.6,
    ground: { grade: 0.1, dim: 1, quiet: 0, haze: 0.14, ramp: ["#8a6a3c", "#eac77c", "#fff8dc"], air: "#e6fbff", warm: "#ffd98a", keep: 0.05, warmFrom: 200, gateFrom: 256, ice: 0.7, own: true, from: 0.2, bend: 1.15, rich: 1.18, sunny: ["rgba(255,250,214,0.55)", "rgba(60,150,190,0.22)"] },
    sprite: { rim: 0.75, cool: 0.12, shade: "#5a8aa0", sun: "#fffbe0" },
    standing: ["crab", "pig"],
    dying: ["crab-dying", "pig-dying"],
    trees: ["tree-palm"],
    treeCool: 0.14,
    air: "spray",
    mote: ["#ffffff", "#dff6ff"], many: 1.5, wide: 0.8,
  },
  seaSunset: {
    prefix: "beach2-",
    fields: { "field-beach-2": {} },
    glowOwn: 0.5,
    ground: { grade: 0.24, dim: 0.98, quiet: 0.1, haze: 0.34, ramp: ["#6a3a58", "#e09a80", "#ffe6b8"], air: "#ffc3a0", warm: "#ffb45c", keep: 0.08, warmFrom: 200, gateFrom: 256, ice: 0.6, own: true, from: 0.18, bend: 1.2, rich: 1.25, sunny: ["rgba(255,184,104,0.75)", "rgba(110,40,120,0.42)"] },
    sprite: { rim: 0.92, cool: 0.24, shade: "#7a4a78", sun: "#ffcf94" },
    standing: ["ribboned-pig", "lobster"],
    dying: ["ribboned-pig-dying", "lobster-dying"],
    trees: ["tree-palm"],
    treeCool: 0.3,
    air: "spray",
    mote: ["#fff0dc", "#ffcf9c"], many: 1.5, wide: 0.8,
  },
  highlandMorning: {
    prefix: "highlands-",
    fields: {
      "field-highlands-1": {},
      "field-highlands-2": { haze: 0.42, air: "#dcecf0", sunny: ["rgba(255,244,196,0.5)", "rgba(40,80,130,0.36)"] },
      "field-highlands-3": { grade: 0.24, air: "#ffe4b4", ramp: ["#54502c", "#c0a648", "#fff2ba"], sunny: ["rgba(255,196,96,0.68)", "rgba(110,64,40,0.34)"] },
    },
    glowOwn: 0.55,
    ground: { grade: 0.14, dim: 0.99, quiet: 0.1, haze: 0.32, ramp: ["#3f6436", "#a5bd58", "#fbffd0"], air: "#eaf5dc", warm: "#ffd98a", keep: 0.05, warmFrom: 150, gateFrom: 256, ice: 0, from: 0.2, bend: 1.2, rich: 1.2, sunny: ["rgba(255,236,150,0.6)", "rgba(50,90,120,0.3)"] },
    sprite: { rim: 0.82, cool: 0.18, shade: "#4c6c70", sun: "#fff0b8" },
    standing: ["deer", "boar", "hawk", "hawk-flying", "bull", "giant-bull", "thistle", "haggis", "cairn"],
    dying: ["deer-dying", "boar-dying", "hawk-dying", "bull-dying", "giant-bull-dying", "thistle-dying", "haggis-dying", "cairn-dying"],
    big: { "giant-bull": 384 },
    trees: ["tree-pine", "tree-round"],
    treeCool: 0.18,
    air: "mist",
    mote: ["#ffffff", "#eef6ee"],
  },
  dustyEvening: {
    prefix: "ruins-",
    fields: {
      "field-ruins-1": {},
      "field-ruins-2": { grade: 0.3, haze: 0.42 },
      "field-ruins-3": { grade: 0.34, dim: 1, ramp: ["#4a3a5e", "#c68c64", "#ffe2b0"], sunny: ["rgba(255,160,84,0.75)", "rgba(56,28,100,0.5)"] },
    },
    glowOwn: 0.4,
    ground: { grade: 0.24, dim: 0.97, quiet: 0.2, haze: 0.38, ramp: ["#4a3a4e", "#b48e5c", "#ffe8b4"], air: "#ffcf9c", warm: "#ffc266", keep: 0.08, warmFrom: 140, gateFrom: 256, ice: 0, own: true, from: 0.18, bend: 1.25, rich: 1.25, sunny: ["rgba(255,186,96,0.7)", "rgba(70,40,90,0.42)"] },
    sprite: { rim: 0.92, cool: 0.26, shade: "#6a5478", sun: "#ffd490" },
    standing: ["bat", "bat-flying", "skeleton", "mummy", "stone-golem", "golem-king", "scarab", "gargoyle", "asp"],
    dying: ["bat-dying", "skeleton-dying", "mummy-dying", "lit/stone-golem-dying", "golem-king-dying", "scarab-dying", "gargoyle-dying", "asp-dying"],
    trees: ["tree-pine", "tree-round"],
    treeCool: 0.32,
    air: "dust",
    mote: ["#fff0cc", "#ffcf8c"], many: 1.4, wide: 0.9,
  },
  lateSnow: {
    prefix: "alpine-",
    fields: {
      "field-mountains-1": {},
      "field-mountains-2": { own: false, grade: 0.5, dim: 0.95, haze: 0.55, air: "#d2cdf0", ramp: ["#3450a0", "#8caae4", "#fff2ea"], sunny: ["rgba(255,204,146,0.62)", "rgba(26,36,120,0.5)"] },
    },
    glowOwn: 0.5,
    ground: { grade: 0.32, dim: 0.96, quiet: 0.3, haze: 0.36, ramp: ["#3c5a9c", "#9fbfe8", "#fffaf0"], air: "#ffe9d2", warm: "#ffc266", keep: 0.25, warmFrom: 0, gateFrom: 205, ice: 0.7, own: true, from: 0.3, bend: 1.6, rich: 1.15, sunny: ["rgba(255,220,164,0.6)", "rgba(50,70,170,0.4)"] },
    sprite: { rim: 0.88, cool: 0.22, shade: "#5470b0", sun: "#ffe8bc" },
    standing: ["mountain-goat", "wolf", "eagle", "eagle-flying"],
    dying: ["mountain-goat-dying", "wolf-dying", "eagle-dying"],
    trees: ["tree-pine"],
    treeCool: 0.32,
    air: "snow",
  },
  lanternEvening: {
    prefix: "outpost-",
    fields: { "field-outpost": {} },
    glowOwn: 0.2,
    ground: { grade: 0.72, dim: 0.82, quiet: 0.35, haze: 0.3, ramp: ["#101a52", "#3a62a0", "#e6d4c8"], air: "#9a78c0", warm: "#ffb45c", keep: 0.25, warmFrom: 30, gateFrom: 205, ice: 0, from: 0.16, bend: 1.3, rich: 1.15, sunny: ["rgba(255,170,110,0.45)", "rgba(10,10,60,0.55)"] },
    pools: { gates: 0.5, spots: [{ x: 2.99, z: 1.5, reach: 5.6, colour: "#ff8a1c", share: 0.85 }, { x: 2.99, z: 1.53, reach: 1.7, colour: "#ffc45c", share: 0.9, unlit: 0.4 }, { x: -3.5, z: -3.3, reach: 3, colour: "#ffa03c", share: 0.7 }] },
    sprite: { rim: 0.85, cool: 0.36, shade: "#2c3f80", sun: "#ffc79a" },
    standing: [],
    dying: [],
    trees: ["tree-pine"],
    treeCool: 0.5,
    air: "embers",
    mote: ["#ffe9b0", "#ff8a30"], many: 0.6, wide: 1.2,
  },
  // The Blossom Terraces, a time of day each.
  springMorning: {
    prefix: "terraces1-",
    fields: { "field-terraces-1": {} },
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
    fields: { "field-terraces-2": {} },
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
    fields: { "field-terraces-3": {} },
    ground: { warmFrom: 0, gateFrom: 256, ice: 0.7, own: true, grade: 0.42, dim: 0.95, quiet: 0.35, haze: 0.42, ramp: ["#33285e", "#c4784a", "#ffdf9c"], air: "#f2a583", warm: "#ffb45c", keep: 0.12, from: 0.16, bend: 1.3, rich: 1.5, sunny: ["rgba(255,170,70,0.85)", "rgba(60,20,110,0.7)"] },
    pools: { gates: 0.25, lamps: [{ reach: 2.6, colour: "#ff8a1c", share: 0.3 }, { reach: 1.5, colour: "#ffb84c", share: 0.25 }] },
    sprite: { rim: 0.95, cool: 0.3, shade: "#6a4788", sun: "#ffc46e" },
    standing: ["drum-panda", "tile-gecko", "paper-parasol"],
    dying: ["drum-panda-dying", "tile-gecko-dying", "paper-parasol-dying"],
    trees: ["tree-blossom", "stone-lantern"],
    treeCool: 0.45,
    air: "petals",
    petal: "#ffc9c4",
  },
  lanternNight: {
    prefix: "terraces4-",
    fields: { "field-terraces-4": {} },
    ground: { warmFrom: 0, gateFrom: 256, ice: 0.7, own: true, grade: 0.8, dim: 0.86, quiet: 0.45, haze: 0.2, ramp: ["#0e1a4c", "#2b6288", "#a4d4e4"], air: "#4a5cae", warm: "#ffb050", keep: 0.1, from: 0.14, bend: 1.35, rich: 1.12, sunny: ["rgba(150,180,255,0.25)", "rgba(6,8,40,0.6)"] },
    pools: { gates: 0.55, lamps: [{ reach: 4.6, colour: "#ff8a1c", share: 0.6 }, { reach: 1.5, colour: "#ffb84c", share: 0.55 }], spots: [{ x: 0, z: -4.4, reach: 7, colour: "#ff8fc0", share: 0.34 }] },
    sprite: { rim: 0.8, cool: 0.36, shade: "#27418e", sun: "#c4dcff" },
    standing: ["petal-mantis", "tile-gecko", "paper-dragon", "dango"],
    dying: ["petal-mantis-dying", "tile-gecko-dying", "paper-dragon-dying", "dango-dying"],
    trees: ["tree-blossom", "stone-lantern"],
    treeCool: 0.54,
    air: "petals",
    petal: "#ffc4dc", sparks: true,
  },
};
