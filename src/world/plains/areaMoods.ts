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

export const AREA_MOODS: Partial<Record<PlainsMap, MapMood>> = {
  forest1: { ...FOREST, field: require("../../../assets/images/plains/mood/field-forest-1.webp") as ImageSourcePropType, monsters: FOREST_MONSTERS },
  forest2: { ...FOREST, field: require("../../../assets/images/plains/mood/field-forest-2.webp") as ImageSourcePropType, monsters: FOREST_MONSTERS },
  forest3: { ...FOREST, field: require("../../../assets/images/plains/mood/field-forest-3.webp") as ImageSourcePropType, monsters: FOREST_MONSTERS },
};
