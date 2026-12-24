import type { ImageSourcePropType } from "react-native";
import { plains as colours } from "../palette";
import type { MoodMonster, MoodTint } from "./moodLight";

// Baked by scripts/plains-mood.mjs from the pictures the other maps are drawn with.
type Sides = { left: ImageSourcePropType; right: ImageSourcePropType };
type MoodPose = { sun: Sides; lit: Sides };

export const MOOD_FIELD = require("../../../assets/images/plains/mood/field-mountains-3.webp") as ImageSourcePropType;
export const MOOD_PINE = require("../../../assets/images/plains/mood/tree-pine.webp") as ImageSourcePropType;
/** One for each light, already in its colour: the web draws `tintColor` as a filter, which cost a crowded fight several frames a second. */
export const MOOD_GLOWS: Record<MoodTint, ImageSourcePropType> = {
  ember: require("../../../assets/images/plains/mood/glow-ember.webp") as ImageSourcePropType,
  arcane: require("../../../assets/images/plains/mood/glow-arcane.webp") as ImageSourcePropType,
  holy: require("../../../assets/images/plains/mood/glow-holy.webp") as ImageSourcePropType,
  frost: require("../../../assets/images/plains/mood/glow-frost.webp") as ImageSourcePropType,
  heal: require("../../../assets/images/plains/mood/glow-heal.webp") as ImageSourcePropType,
};
export const MOOD_SNOW = {
  near: require("../../../assets/images/plains/mood/snow-near.webp") as ImageSourcePropType,
  far: require("../../../assets/images/plains/mood/snow-far.webp") as ImageSourcePropType,
};

export type MoodArt = { standing: MoodPose; flying?: MoodPose; dying: ImageSourcePropType };
export const MOOD_MONSTERS: Record<MoodMonster, MoodArt> = {
  eagle: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/eagle-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/eagle-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/eagle-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/eagle-lit-right.webp") as ImageSourcePropType },
    },
    flying: {
      sun: { left: require("../../../assets/images/plains/mood/eagle-flying-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/eagle-flying-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/eagle-flying-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/eagle-flying-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/eagle-dying.webp") as ImageSourcePropType,
  },
  yeti: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/yeti-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/yeti-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/yeti-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/yeti-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/yeti-dying.webp") as ImageSourcePropType,
  },
  "great-yeti": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/great-yeti-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/great-yeti-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/great-yeti-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/great-yeti-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/great-yeti-dying.webp") as ImageSourcePropType,
  },
};

export const MOOD_TINTS: Record<MoodTint, string> = colours.moodTints;
