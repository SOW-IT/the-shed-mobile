import type { ImageSourcePropType } from "react-native";
import type { PlainsMap } from "../../../shared/plains";
import { plains as colours } from "../palette";
import type { Look, MapMood } from "./mapMoods";

const FOREST: Look = {
  ...colours.moods.forestLight,
  hazeMost: 0.24,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/forest-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/forest-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/forest-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/forest-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/forest-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    pine: require("../../../assets/images/plains/mood/forest-tree-pine.webp") as ImageSourcePropType,
    round: require("../../../assets/images/plains/mood/forest-tree-round.webp") as ImageSourcePropType,
    palm: require("../../../assets/images/plains/mood/forest-tree-palm.webp") as ImageSourcePropType,
  },
  air: {
    name: "motes",
    near: { picture: require("../../../assets/images/plains/mood/forest-motes-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/forest-motes-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const FOREST_MONSTERS: MapMood["monsters"] = {
  mushroom: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/forest-mushroom-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-mushroom-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/forest-mushroom-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-mushroom-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/forest-mushroom-dying.webp") as ImageSourcePropType,
  },
  slime: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/forest-slime-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-slime-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/forest-slime-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-slime-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/forest-slime-dying.webp") as ImageSourcePropType,
  },
  "horned-mushroom": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/forest-horned-mushroom-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-horned-mushroom-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/forest-horned-mushroom-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-horned-mushroom-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/forest-horned-mushroom-dying.webp") as ImageSourcePropType,
  },
  "blue-slime": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/forest-blue-slime-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-blue-slime-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/forest-blue-slime-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-blue-slime-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/forest-blue-slime-dying.webp") as ImageSourcePropType,
  },
  monkey: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/forest-monkey-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-monkey-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/forest-monkey-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-monkey-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/forest-monkey-dying.webp") as ImageSourcePropType,
  },
  snake: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/forest-snake-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-snake-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/forest-snake-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-snake-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/forest-snake-dying.webp") as ImageSourcePropType,
  },
  "giant-monkey": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/forest-giant-monkey-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-giant-monkey-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/forest-giant-monkey-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-giant-monkey-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/forest-giant-monkey-dying.webp") as ImageSourcePropType,
  },
};

const SEA_NOON: Look = {
  ...colours.moods.seaNoon,
  hazeMost: 0.12,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/beach1-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/beach1-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/beach1-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/beach1-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/beach1-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    palm: require("../../../assets/images/plains/mood/beach1-tree-palm.webp") as ImageSourcePropType,
  },
  air: {
    name: "motes",
    near: { picture: require("../../../assets/images/plains/mood/beach1-motes-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/beach1-motes-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const SEA_NOON_MONSTERS: MapMood["monsters"] = {
  crab: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/beach1-crab-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/beach1-crab-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/beach1-crab-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/beach1-crab-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/beach1-crab-dying.webp") as ImageSourcePropType,
  },
  pig: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/beach1-pig-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/beach1-pig-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/beach1-pig-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/beach1-pig-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/beach1-pig-dying.webp") as ImageSourcePropType,
  },
};

const SEA_SUNSET: Look = {
  ...colours.moods.seaSunset,
  hazeMost: 0.26,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/beach2-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/beach2-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/beach2-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/beach2-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/beach2-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    palm: require("../../../assets/images/plains/mood/beach2-tree-palm.webp") as ImageSourcePropType,
  },
  air: {
    name: "motes",
    near: { picture: require("../../../assets/images/plains/mood/beach2-motes-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/beach2-motes-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const SEA_SUNSET_MONSTERS: MapMood["monsters"] = {
  "ribboned-pig": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/beach2-ribboned-pig-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/beach2-ribboned-pig-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/beach2-ribboned-pig-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/beach2-ribboned-pig-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/beach2-ribboned-pig-dying.webp") as ImageSourcePropType,
  },
  lobster: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/beach2-lobster-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/beach2-lobster-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/beach2-lobster-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/beach2-lobster-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/beach2-lobster-dying.webp") as ImageSourcePropType,
  },
};

const HIGHLAND: Look = {
  ...colours.moods.highlandMorning,
  hazeMost: 0.24,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/highlands-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/highlands-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/highlands-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/highlands-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/highlands-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    pine: require("../../../assets/images/plains/mood/highlands-tree-pine.webp") as ImageSourcePropType,
    round: require("../../../assets/images/plains/mood/highlands-tree-round.webp") as ImageSourcePropType,
  },
  air: {
    name: "motes",
    near: { picture: require("../../../assets/images/plains/mood/highlands-motes-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/highlands-motes-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const HIGHLAND_MONSTERS: MapMood["monsters"] = {
  deer: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/highlands-deer-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-deer-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/highlands-deer-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-deer-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/highlands-deer-dying.webp") as ImageSourcePropType,
  },
  boar: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/highlands-boar-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-boar-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/highlands-boar-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-boar-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/highlands-boar-dying.webp") as ImageSourcePropType,
  },
  hawk: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/highlands-hawk-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-hawk-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/highlands-hawk-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-hawk-lit-right.webp") as ImageSourcePropType },
    },
    flying: {
      sun: { left: require("../../../assets/images/plains/mood/highlands-hawk-flying-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-hawk-flying-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/highlands-hawk-flying-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-hawk-flying-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/highlands-hawk-dying.webp") as ImageSourcePropType,
  },
  bull: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/highlands-bull-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-bull-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/highlands-bull-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-bull-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/highlands-bull-dying.webp") as ImageSourcePropType,
  },
  "giant-bull": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/highlands-giant-bull-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-giant-bull-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/highlands-giant-bull-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/highlands-giant-bull-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/highlands-giant-bull-dying.webp") as ImageSourcePropType,
  },
};

const RUINS: Look = {
  ...colours.moods.dustyEvening,
  hazeMost: 0.3,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/ruins-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/ruins-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/ruins-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/ruins-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/ruins-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    pine: require("../../../assets/images/plains/mood/ruins-tree-pine.webp") as ImageSourcePropType,
    round: require("../../../assets/images/plains/mood/ruins-tree-round.webp") as ImageSourcePropType,
  },
  air: {
    name: "motes",
    near: { picture: require("../../../assets/images/plains/mood/ruins-motes-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/ruins-motes-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const RUINS_MONSTERS: MapMood["monsters"] = {
  bat: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/ruins-bat-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-bat-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/ruins-bat-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-bat-lit-right.webp") as ImageSourcePropType },
    },
    flying: {
      sun: { left: require("../../../assets/images/plains/mood/ruins-bat-flying-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-bat-flying-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/ruins-bat-flying-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-bat-flying-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/ruins-bat-dying.webp") as ImageSourcePropType,
  },
  skeleton: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/ruins-skeleton-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-skeleton-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/ruins-skeleton-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-skeleton-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/ruins-skeleton-dying.webp") as ImageSourcePropType,
  },
  mummy: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/ruins-mummy-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-mummy-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/ruins-mummy-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-mummy-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/ruins-mummy-dying.webp") as ImageSourcePropType,
  },
  "stone-golem": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/ruins-stone-golem-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-stone-golem-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/ruins-stone-golem-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-stone-golem-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/ruins-stone-golem-dying.webp") as ImageSourcePropType,
  },
  "golem-king": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/ruins-golem-king-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-golem-king-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/ruins-golem-king-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/ruins-golem-king-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/ruins-golem-king-dying.webp") as ImageSourcePropType,
  },
};

const ALPINE: Look = {
  ...colours.moods.alpineDay,
  hazeMost: 0.3,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/alpine-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/alpine-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/alpine-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/alpine-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/alpine-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    pine: require("../../../assets/images/plains/mood/alpine-tree-pine.webp") as ImageSourcePropType,
  },
  air: {
    name: "snow",
    near: { picture: require("../../../assets/images/plains/mood/alpine-snow-near.webp") as ImageSourcePropType, wind: { x: 40, y: 52, sway: 16 } },
    far: { picture: require("../../../assets/images/plains/mood/alpine-snow-far.webp") as ImageSourcePropType, wind: { x: 14, y: 20, sway: 7 } },
  },
};

const ALPINE_MONSTERS: MapMood["monsters"] = {
  "mountain-goat": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/alpine-mountain-goat-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/alpine-mountain-goat-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/alpine-mountain-goat-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/alpine-mountain-goat-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/alpine-mountain-goat-dying.webp") as ImageSourcePropType,
  },
  wolf: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/alpine-wolf-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/alpine-wolf-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/alpine-wolf-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/alpine-wolf-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/alpine-wolf-dying.webp") as ImageSourcePropType,
  },
  eagle: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/alpine-eagle-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/alpine-eagle-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/alpine-eagle-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/alpine-eagle-lit-right.webp") as ImageSourcePropType },
    },
    flying: {
      sun: { left: require("../../../assets/images/plains/mood/alpine-eagle-flying-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/alpine-eagle-flying-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/alpine-eagle-flying-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/alpine-eagle-flying-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/alpine-eagle-dying.webp") as ImageSourcePropType,
  },
};

const DESERT: Look = {
  ...colours.moods.desertHeat,
  hazeMost: 0.26,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/desert-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/desert-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/desert-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/desert-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/desert-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    cactus: require("../../../assets/images/plains/mood/desert-tree-cactus.webp") as ImageSourcePropType,
    palm: require("../../../assets/images/plains/mood/desert-tree-palm.webp") as ImageSourcePropType,
  },
  air: {
    name: "motes",
    near: { picture: require("../../../assets/images/plains/mood/desert-motes-near.webp") as ImageSourcePropType, wind: { x: 58, y: 12, sway: 10 } },
    far: { picture: require("../../../assets/images/plains/mood/desert-motes-far.webp") as ImageSourcePropType, wind: { x: 26, y: 6, sway: 6 } },
  },
};

const DESERT_MONSTERS: MapMood["monsters"] = {
  scorpion: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/desert-scorpion-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-scorpion-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/desert-scorpion-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-scorpion-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/desert-scorpion-dying.webp") as ImageSourcePropType,
  },
  "sand-worm": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/desert-sand-worm-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-sand-worm-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/desert-sand-worm-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-sand-worm-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/desert-sand-worm-dying.webp") as ImageSourcePropType,
  },
  vulture: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/desert-vulture-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-vulture-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/desert-vulture-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-vulture-lit-right.webp") as ImageSourcePropType },
    },
    flying: {
      sun: { left: require("../../../assets/images/plains/mood/desert-vulture-flying-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-vulture-flying-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/desert-vulture-flying-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-vulture-flying-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/desert-vulture-dying.webp") as ImageSourcePropType,
  },
  "sand-wyrm": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/desert-sand-wyrm-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-sand-wyrm-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/desert-sand-wyrm-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert-sand-wyrm-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/desert-sand-wyrm-dying.webp") as ImageSourcePropType,
  },
};

const CAMP: Look = {
  ...colours.moods.campAfternoon,
  hazeMost: 0.22,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/outpost-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/outpost-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/outpost-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/outpost-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/outpost-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    pine: require("../../../assets/images/plains/mood/outpost-tree-pine.webp") as ImageSourcePropType,
  },
  air: {
    name: "motes",
    near: { picture: require("../../../assets/images/plains/mood/outpost-motes-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/outpost-motes-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const CLOUDTOP: Look = {
  ...colours.moods.cloudDawn,
  hazeMost: 0.16,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/cloudtop-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/cloudtop-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/cloudtop-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/cloudtop-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/cloudtop-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {},
  air: {
    name: "motes",
    near: { picture: require("../../../assets/images/plains/mood/cloudtop-motes-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/cloudtop-motes-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const CLOUDTOP_MONSTERS: MapMood["monsters"] = {
  "cloud-lamb": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/cloudtop-cloud-lamb-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/cloudtop-cloud-lamb-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/cloudtop-cloud-lamb-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/cloudtop-cloud-lamb-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/cloudtop-cloud-lamb-dying.webp") as ImageSourcePropType,
  },
  "sky-ray": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/cloudtop-sky-ray-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/cloudtop-sky-ray-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/cloudtop-sky-ray-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/cloudtop-sky-ray-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/cloudtop-sky-ray-dying.webp") as ImageSourcePropType,
  },
  thunderhead: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/cloudtop-thunderhead-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/cloudtop-thunderhead-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/cloudtop-thunderhead-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/cloudtop-thunderhead-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/cloudtop-thunderhead-dying.webp") as ImageSourcePropType,
  },
};

const STATION: Look = {
  ...colours.moods.stationLight,
  hazeMost: 0.16,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/metro-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/metro-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/metro-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/metro-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/metro-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {},
  air: {
    name: "motes",
    near: { picture: require("../../../assets/images/plains/mood/metro-motes-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/metro-motes-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const STATION_MONSTERS: MapMood["monsters"] = {
  "tunnel-rat": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/metro-tunnel-rat-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-tunnel-rat-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/metro-tunnel-rat-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-tunnel-rat-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/metro-tunnel-rat-dying.webp") as ImageSourcePropType,
  },
  "lamp-moth": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/metro-lamp-moth-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-lamp-moth-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/metro-lamp-moth-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-lamp-moth-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/metro-lamp-moth-dying.webp") as ImageSourcePropType,
  },
  "drain-eel": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/metro-drain-eel-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-drain-eel-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/metro-drain-eel-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-drain-eel-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/metro-drain-eel-dying.webp") as ImageSourcePropType,
  },
  "track-cricket": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/metro-track-cricket-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-track-cricket-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/metro-track-cricket-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-track-cricket-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/metro-track-cricket-dying.webp") as ImageSourcePropType,
  },
  "rust-centipede": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/metro-rust-centipede-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-rust-centipede-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/metro-rust-centipede-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-rust-centipede-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/metro-rust-centipede-dying.webp") as ImageSourcePropType,
  },
  "clockwork-porter": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/metro-clockwork-porter-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-clockwork-porter-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/metro-clockwork-porter-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-clockwork-porter-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/metro-clockwork-porter-dying.webp") as ImageSourcePropType,
  },
  "fuse-sprite": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/metro-fuse-sprite-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-fuse-sprite-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/metro-fuse-sprite-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-fuse-sprite-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/metro-fuse-sprite-dying.webp") as ImageSourcePropType,
  },
  "runaway-engine": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/metro-runaway-engine-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-runaway-engine-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/metro-runaway-engine-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-runaway-engine-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/metro-runaway-engine-dying.webp") as ImageSourcePropType,
  },
};

export const AREA_MOODS: Partial<Record<PlainsMap, MapMood>> = {
  forest1: { ...FOREST, field: require("../../../assets/images/plains/mood/field-forest-1.webp") as ImageSourcePropType, monsters: FOREST_MONSTERS },
  forest2: { ...FOREST, field: require("../../../assets/images/plains/mood/field-forest-2.webp") as ImageSourcePropType, monsters: FOREST_MONSTERS },
  forest3: { ...FOREST, field: require("../../../assets/images/plains/mood/field-forest-3.webp") as ImageSourcePropType, monsters: FOREST_MONSTERS },
  beach1: { ...SEA_NOON, field: require("../../../assets/images/plains/mood/field-beach-1.webp") as ImageSourcePropType, monsters: SEA_NOON_MONSTERS },
  beach2: { ...SEA_SUNSET, field: require("../../../assets/images/plains/mood/field-beach-2.webp") as ImageSourcePropType, monsters: SEA_SUNSET_MONSTERS },
  highlands1: { ...HIGHLAND, field: require("../../../assets/images/plains/mood/field-highlands-1.webp") as ImageSourcePropType, monsters: HIGHLAND_MONSTERS },
  highlands2: { ...HIGHLAND, field: require("../../../assets/images/plains/mood/field-highlands-2.webp") as ImageSourcePropType, monsters: HIGHLAND_MONSTERS },
  highlands3: { ...HIGHLAND, field: require("../../../assets/images/plains/mood/field-highlands-3.webp") as ImageSourcePropType, monsters: HIGHLAND_MONSTERS },
  ruins1: { ...RUINS, field: require("../../../assets/images/plains/mood/field-ruins-1.webp") as ImageSourcePropType, monsters: RUINS_MONSTERS },
  ruins2: { ...RUINS, field: require("../../../assets/images/plains/mood/field-ruins-2.webp") as ImageSourcePropType, monsters: RUINS_MONSTERS },
  ruins3: { ...RUINS, field: require("../../../assets/images/plains/mood/field-ruins-3.webp") as ImageSourcePropType, monsters: RUINS_MONSTERS },
  mountains1: { ...ALPINE, field: require("../../../assets/images/plains/mood/field-mountains-1.webp") as ImageSourcePropType, monsters: ALPINE_MONSTERS },
  mountains2: { ...ALPINE, field: require("../../../assets/images/plains/mood/field-mountains-2.webp") as ImageSourcePropType, monsters: ALPINE_MONSTERS },
  desert1: { ...DESERT, field: require("../../../assets/images/plains/mood/field-desert-1.webp") as ImageSourcePropType, monsters: DESERT_MONSTERS },
  desert2: { ...DESERT, field: require("../../../assets/images/plains/mood/field-desert-2.webp") as ImageSourcePropType, monsters: DESERT_MONSTERS },
  desert3: { ...DESERT, field: require("../../../assets/images/plains/mood/field-desert-3.webp") as ImageSourcePropType, monsters: DESERT_MONSTERS },
  outpost: { ...CAMP, field: require("../../../assets/images/plains/mood/field-outpost.webp") as ImageSourcePropType, monsters: {} },
  cloudtop: { ...CLOUDTOP, field: require("../../../assets/images/plains/mood/field-cloudtop.webp") as ImageSourcePropType, monsters: CLOUDTOP_MONSTERS },
  metro1: { ...STATION, field: require("../../../assets/images/plains/mood/field-metro-1.webp") as ImageSourcePropType, monsters: STATION_MONSTERS },
  metro2: { ...STATION, field: require("../../../assets/images/plains/mood/field-metro-2.webp") as ImageSourcePropType, monsters: STATION_MONSTERS },
  metro3: { ...STATION, field: require("../../../assets/images/plains/mood/field-metro-3.webp") as ImageSourcePropType, monsters: STATION_MONSTERS },
  metro4: { ...STATION, field: require("../../../assets/images/plains/mood/field-metro-4.webp") as ImageSourcePropType, monsters: STATION_MONSTERS },
};
