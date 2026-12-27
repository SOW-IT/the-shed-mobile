import type { ImageSourcePropType } from "react-native";
import type { PlainsMap } from "../../../shared/plains";
import { plains as colours } from "../palette";
import type { Look, MapMood, MoodArt } from "./mapMoods";

const UNDERGROUND = { ...colours.moods.underground, sun: null, ground: null, hazeMost: 0, dusk: false, trees: {} } satisfies Omit<Look, "glows">;

const unpainted = (picture: ImageSourcePropType, dying: ImageSourcePropType, lit: { left: ImageSourcePropType; right: ImageSourcePropType }): MoodArt => ({ standing: { sun: { left: picture, right: picture }, lit }, dying });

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

const DESERT: Look = {
  ...colours.moods.desertHeat,
  hazeMost: 0.32,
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
    name: "dust",
    near: { picture: require("../../../assets/images/plains/mood/desert-dust-near.webp") as ImageSourcePropType, wind: { x: 40, y: 8, sway: 12 } },
    far: { picture: require("../../../assets/images/plains/mood/desert-dust-far.webp") as ImageSourcePropType, wind: { x: 18, y: 5, sway: 8 } },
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
};

const DESERT_DUSK: Look = {
  ...colours.moods.desertDusk,
  hazeMost: 0.4,
  dusk: true,
  glows: {
    ember: require("../../../assets/images/plains/mood/desert3-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/desert3-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/desert3-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/desert3-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/desert3-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    cactus: require("../../../assets/images/plains/mood/desert3-tree-cactus.webp") as ImageSourcePropType,
    palm: require("../../../assets/images/plains/mood/desert3-tree-palm.webp") as ImageSourcePropType,
  },
  air: {
    name: "dust",
    near: { picture: require("../../../assets/images/plains/mood/desert3-dust-near.webp") as ImageSourcePropType, wind: { x: 40, y: 8, sway: 12 } },
    far: { picture: require("../../../assets/images/plains/mood/desert3-dust-far.webp") as ImageSourcePropType, wind: { x: 18, y: 5, sway: 8 } },
  },
};

const DESERT_DUSK_MONSTERS: MapMood["monsters"] = {
  "sand-worm": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/desert3-sand-worm-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert3-sand-worm-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/desert3-sand-worm-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert3-sand-worm-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/desert3-sand-worm-dying.webp") as ImageSourcePropType,
  },
  vulture: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/desert3-vulture-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert3-vulture-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/desert3-vulture-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert3-vulture-lit-right.webp") as ImageSourcePropType },
    },
    flying: {
      sun: { left: require("../../../assets/images/plains/mood/desert3-vulture-flying-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert3-vulture-flying-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/desert3-vulture-flying-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert3-vulture-flying-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/desert3-vulture-dying.webp") as ImageSourcePropType,
  },
  "sand-wyrm": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/desert3-sand-wyrm-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert3-sand-wyrm-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/desert3-sand-wyrm-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/desert3-sand-wyrm-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/desert3-sand-wyrm-dying.webp") as ImageSourcePropType,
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

const CAVERNS: Look = {
  ...UNDERGROUND,
  glows: {
    ember: require("../../../assets/images/plains/mood/caverns-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/caverns-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/caverns-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/caverns-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/caverns-glow-heal.webp") as ImageSourcePropType,
  },
};

const CAVERNS_MONSTERS: MapMood["monsters"] = {
  "glow-worm": unpainted(require("../../../assets/images/plains/glow-worm.png") as ImageSourcePropType, require("../../../assets/images/plains/glow-worm-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/caverns-glow-worm-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/caverns-glow-worm-lit-right.webp") as ImageSourcePropType }),
  mole: unpainted(require("../../../assets/images/plains/mole.png") as ImageSourcePropType, require("../../../assets/images/plains/mole-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/caverns-mole-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/caverns-mole-lit-right.webp") as ImageSourcePropType }),
  "pale-newt": unpainted(require("../../../assets/images/plains/pale-newt.png") as ImageSourcePropType, require("../../../assets/images/plains/pale-newt-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/caverns-pale-newt-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/caverns-pale-newt-lit-right.webp") as ImageSourcePropType }),
  "crystal-crab": unpainted(require("../../../assets/images/plains/crystal-crab.png") as ImageSourcePropType, require("../../../assets/images/plains/crystal-crab-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/caverns-crystal-crab-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/caverns-crystal-crab-lit-right.webp") as ImageSourcePropType }),
  "boulder-bug": unpainted(require("../../../assets/images/plains/boulder-bug.png") as ImageSourcePropType, require("../../../assets/images/plains/boulder-bug-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/caverns-boulder-bug-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/caverns-boulder-bug-lit-right.webp") as ImageSourcePropType }),
  "cave-wisp": unpainted(require("../../../assets/images/plains/cave-wisp.png") as ImageSourcePropType, require("../../../assets/images/plains/cave-wisp-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/caverns-cave-wisp-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/caverns-cave-wisp-lit-right.webp") as ImageSourcePropType }),
  spiderling: unpainted(require("../../../assets/images/plains/spiderling.png") as ImageSourcePropType, require("../../../assets/images/plains/spiderling-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/caverns-spiderling-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/caverns-spiderling-lit-right.webp") as ImageSourcePropType }),
  "crystal-spider": unpainted(require("../../../assets/images/plains/crystal-spider.png") as ImageSourcePropType, require("../../../assets/images/plains/crystal-spider-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/caverns-crystal-spider-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/caverns-crystal-spider-lit-right.webp") as ImageSourcePropType }),
};

const METRO: Look = {
  ...UNDERGROUND,
  glows: {
    ember: require("../../../assets/images/plains/mood/metro-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/metro-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/metro-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/metro-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/metro-glow-heal.webp") as ImageSourcePropType,
  },
};

const METRO_MONSTERS: MapMood["monsters"] = {
  "tunnel-rat": unpainted(require("../../../assets/images/plains/tunnel-rat.png") as ImageSourcePropType, require("../../../assets/images/plains/tunnel-rat-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/metro-tunnel-rat-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-tunnel-rat-lit-right.webp") as ImageSourcePropType }),
  "lamp-moth": unpainted(require("../../../assets/images/plains/lamp-moth.png") as ImageSourcePropType, require("../../../assets/images/plains/lamp-moth-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/metro-lamp-moth-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-lamp-moth-lit-right.webp") as ImageSourcePropType }),
  "drain-eel": unpainted(require("../../../assets/images/plains/drain-eel.png") as ImageSourcePropType, require("../../../assets/images/plains/drain-eel-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/metro-drain-eel-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-drain-eel-lit-right.webp") as ImageSourcePropType }),
  "track-cricket": unpainted(require("../../../assets/images/plains/track-cricket.png") as ImageSourcePropType, require("../../../assets/images/plains/track-cricket-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/metro-track-cricket-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-track-cricket-lit-right.webp") as ImageSourcePropType }),
  "rust-centipede": unpainted(require("../../../assets/images/plains/rust-centipede.png") as ImageSourcePropType, require("../../../assets/images/plains/rust-centipede-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/metro-rust-centipede-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-rust-centipede-lit-right.webp") as ImageSourcePropType }),
  "suitcase-mimic": unpainted(require("../../../assets/images/plains/suitcase-mimic.png") as ImageSourcePropType, require("../../../assets/images/plains/suitcase-mimic-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/metro-suitcase-mimic-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-suitcase-mimic-lit-right.webp") as ImageSourcePropType }),
  "clockwork-porter": unpainted(require("../../../assets/images/plains/clockwork-porter.png") as ImageSourcePropType, require("../../../assets/images/plains/clockwork-porter-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/metro-clockwork-porter-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-clockwork-porter-lit-right.webp") as ImageSourcePropType }),
  "fuse-sprite": unpainted(require("../../../assets/images/plains/fuse-sprite.png") as ImageSourcePropType, require("../../../assets/images/plains/fuse-sprite-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/metro-fuse-sprite-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-fuse-sprite-lit-right.webp") as ImageSourcePropType }),
  "runaway-engine": unpainted(require("../../../assets/images/plains/runaway-engine.png") as ImageSourcePropType, require("../../../assets/images/plains/runaway-engine-dying.png") as ImageSourcePropType, { left: require("../../../assets/images/plains/mood/metro-runaway-engine-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/metro-runaway-engine-lit-right.webp") as ImageSourcePropType }),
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
  desert1: { ...DESERT, field: require("../../../assets/images/plains/mood/field-desert-1.webp") as ImageSourcePropType, monsters: DESERT_MONSTERS },
  desert2: { ...DESERT, field: require("../../../assets/images/plains/mood/field-desert-2.webp") as ImageSourcePropType, monsters: DESERT_MONSTERS },
  desert3: { ...DESERT_DUSK, field: require("../../../assets/images/plains/mood/field-desert-3.webp") as ImageSourcePropType, monsters: DESERT_DUSK_MONSTERS },
  outpost: { ...OUTPOST, field: require("../../../assets/images/plains/mood/field-outpost.webp") as ImageSourcePropType, monsters: {} },
  caverns1: { ...CAVERNS, monsters: CAVERNS_MONSTERS },
  caverns2: { ...CAVERNS, monsters: CAVERNS_MONSTERS },
  caverns3: { ...CAVERNS, monsters: CAVERNS_MONSTERS },
  caverns4: { ...CAVERNS, monsters: CAVERNS_MONSTERS },
  cavecamp: { ...CAVERNS, monsters: {} },
  metro1: { ...METRO, monsters: METRO_MONSTERS },
  metro2: { ...METRO, monsters: METRO_MONSTERS },
  metro3: { ...METRO, monsters: METRO_MONSTERS },
  metro4: { ...METRO, monsters: METRO_MONSTERS },
};
