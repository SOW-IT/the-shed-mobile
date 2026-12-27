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
    name: "fireflies",
    near: { picture: require("../../../assets/images/plains/mood/forest-fireflies-near.webp") as ImageSourcePropType, wind: { x: 9, y: 5, sway: 30 } },
    far: { picture: require("../../../assets/images/plains/mood/forest-fireflies-far.webp") as ImageSourcePropType, wind: { x: 5, y: 3, sway: 18 } },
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
  pinecone: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/forest-pinecone-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-pinecone-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/forest-pinecone-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-pinecone-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/forest-pinecone-dying.webp") as ImageSourcePropType,
  },
  "tree-frog": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/forest-tree-frog-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-tree-frog-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/forest-tree-frog-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/forest-tree-frog-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/forest-tree-frog-dying.webp") as ImageSourcePropType,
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
    name: "spray",
    near: { picture: require("../../../assets/images/plains/mood/beach1-spray-near.webp") as ImageSourcePropType, wind: { x: 26, y: 9, sway: 16 } },
    far: { picture: require("../../../assets/images/plains/mood/beach1-spray-far.webp") as ImageSourcePropType, wind: { x: 12, y: 5, sway: 10 } },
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
    name: "spray",
    near: { picture: require("../../../assets/images/plains/mood/beach2-spray-near.webp") as ImageSourcePropType, wind: { x: 26, y: 9, sway: 16 } },
    far: { picture: require("../../../assets/images/plains/mood/beach2-spray-far.webp") as ImageSourcePropType, wind: { x: 12, y: 5, sway: 10 } },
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
    name: "mist",
    near: { picture: require("../../../assets/images/plains/mood/highlands-mist-near.webp") as ImageSourcePropType, wind: { x: 14, y: 2, sway: 10 } },
    far: { picture: require("../../../assets/images/plains/mood/highlands-mist-far.webp") as ImageSourcePropType, wind: { x: 6, y: 1, sway: 8 } },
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
    name: "dust",
    near: { picture: require("../../../assets/images/plains/mood/ruins-dust-near.webp") as ImageSourcePropType, wind: { x: 40, y: 8, sway: 12 } },
    far: { picture: require("../../../assets/images/plains/mood/ruins-dust-far.webp") as ImageSourcePropType, wind: { x: 18, y: 5, sway: 8 } },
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

const LATE_SNOW: Look = {
  ...colours.moods.lateSnow,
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

const LATE_SNOW_MONSTERS: MapMood["monsters"] = {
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

const OUTPOST: Look = {
  ...colours.moods.lanternEvening,
  hazeMost: 0.4,
  dusk: true,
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
    name: "embers",
    near: { picture: require("../../../assets/images/plains/mood/outpost-embers-near.webp") as ImageSourcePropType, wind: { x: 12, y: 10, sway: 22 } },
    far: { picture: require("../../../assets/images/plains/mood/outpost-embers-far.webp") as ImageSourcePropType, wind: { x: 6, y: 6, sway: 14 } },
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
  mountains1: { ...LATE_SNOW, field: require("../../../assets/images/plains/mood/field-mountains-1.webp") as ImageSourcePropType, monsters: LATE_SNOW_MONSTERS },
  mountains2: { ...LATE_SNOW, field: require("../../../assets/images/plains/mood/field-mountains-2.webp") as ImageSourcePropType, monsters: LATE_SNOW_MONSTERS },
  outpost: { ...OUTPOST, field: require("../../../assets/images/plains/mood/field-outpost.webp") as ImageSourcePropType, monsters: {} },
};
