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
  mushroom: { body: require("../../../assets/images/plains/mood/forest-mushroom-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/mushroom-edge.webp") as ImageSourcePropType },
  slime: { body: require("../../../assets/images/plains/mood/forest-slime-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/slime-edge.webp") as ImageSourcePropType },
  "horned-mushroom": { body: require("../../../assets/images/plains/mood/forest-horned-mushroom-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/horned-mushroom-edge.webp") as ImageSourcePropType },
  "blue-slime": { body: require("../../../assets/images/plains/mood/forest-blue-slime-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/blue-slime-edge.webp") as ImageSourcePropType },
  monkey: { body: require("../../../assets/images/plains/mood/forest-monkey-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/monkey-edge.webp") as ImageSourcePropType },
  snake: { body: require("../../../assets/images/plains/mood/forest-snake-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/snake-edge.webp") as ImageSourcePropType },
  "giant-monkey": { body: require("../../../assets/images/plains/mood/forest-giant-monkey-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/giant-monkey-edge.webp") as ImageSourcePropType },
  pinecone: { body: require("../../../assets/images/plains/mood/forest-pinecone-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/pinecone-edge.webp") as ImageSourcePropType },
  "tree-frog": { body: require("../../../assets/images/plains/mood/forest-tree-frog-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/tree-frog-edge.webp") as ImageSourcePropType },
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
  crab: { body: require("../../../assets/images/plains/mood/beach1-crab-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/crab-edge.webp") as ImageSourcePropType },
  pig: { body: require("../../../assets/images/plains/mood/beach1-pig-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/pig-edge.webp") as ImageSourcePropType },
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
  "ribboned-pig": { body: require("../../../assets/images/plains/mood/beach2-ribboned-pig-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/ribboned-pig-edge.webp") as ImageSourcePropType },
  lobster: { body: require("../../../assets/images/plains/mood/beach2-lobster-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/lobster-edge.webp") as ImageSourcePropType },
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
  deer: { body: require("../../../assets/images/plains/mood/highlands-deer-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/deer-edge.webp") as ImageSourcePropType },
  boar: { body: require("../../../assets/images/plains/mood/highlands-boar-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/boar-edge.webp") as ImageSourcePropType },
  hawk: { body: require("../../../assets/images/plains/mood/highlands-hawk-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/hawk-edge.webp") as ImageSourcePropType, flies: true },
  bull: { body: require("../../../assets/images/plains/mood/highlands-bull-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/bull-edge.webp") as ImageSourcePropType },
  "giant-bull": { body: require("../../../assets/images/plains/mood/highlands-giant-bull-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/giant-bull-edge.webp") as ImageSourcePropType },
  thistle: { body: require("../../../assets/images/plains/mood/highlands-thistle-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/thistle-edge.webp") as ImageSourcePropType },
  haggis: { body: require("../../../assets/images/plains/mood/highlands-haggis-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/haggis-edge.webp") as ImageSourcePropType },
  cairn: { body: require("../../../assets/images/plains/mood/highlands-cairn-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/cairn-edge.webp") as ImageSourcePropType },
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
  bat: { body: require("../../../assets/images/plains/mood/ruins-bat-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/bat-edge.webp") as ImageSourcePropType, flies: true },
  skeleton: { body: require("../../../assets/images/plains/mood/ruins-skeleton-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/skeleton-edge.webp") as ImageSourcePropType },
  mummy: { body: require("../../../assets/images/plains/mood/ruins-mummy-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/mummy-edge.webp") as ImageSourcePropType },
  "stone-golem": { body: require("../../../assets/images/plains/mood/ruins-stone-golem-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/stone-golem-edge.webp") as ImageSourcePropType },
  "golem-king": { body: require("../../../assets/images/plains/mood/ruins-golem-king-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/golem-king-edge.webp") as ImageSourcePropType },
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
