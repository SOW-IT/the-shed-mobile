import type { ImageSourcePropType } from "react-native";
import type { MonsterKind, PlainsMap, TreeKind } from "@shared/plains";
import { plains as colours } from "../palette";
import { MOOD_FIELD, MOOD_GLOWS, MOOD_MONSTERS, MOOD_PINE, MOOD_SNOW, type MoodArt } from "./moodArt";
import type { MoodTint } from "./moodLight";

/** One map's light: its ground, its trees and monsters with the sun on their edge, its pools of light and what drifts in its air. */
export type MapMood = {
  field: ImageSourcePropType;
  trees: Partial<Record<TreeKind, ImageSourcePropType>>;
  glows: Record<MoodTint, ImageSourcePropType>;
  air: { near: ImageSourcePropType; far: ImageSourcePropType };
  monsters: Partial<Record<MonsterKind, MoodArt>>;
  sun: string;
  haze: string;
  ground: string;
};

// Baked by scripts/plains-mood.mjs.
export const MAP_MOODS: Partial<Record<PlainsMap, MapMood>> = {
  mountains3: { field: MOOD_FIELD, trees: { pine: MOOD_PINE }, glows: MOOD_GLOWS, air: MOOD_SNOW, monsters: MOOD_MONSTERS, sun: colours.moodSun, haze: colours.moodAir, ground: colours.moodGround },
  terraces1: {
    field: require("../../../assets/images/plains/mood/field-terraces-1.webp") as ImageSourcePropType,
    trees: { blossom: require("../../../assets/images/plains/mood/terraces1-tree-blossom.webp") as ImageSourcePropType },
    glows: {
      ember: require("../../../assets/images/plains/mood/terraces1-glow-ember.webp") as ImageSourcePropType,
      arcane: require("../../../assets/images/plains/mood/terraces1-glow-arcane.webp") as ImageSourcePropType,
      holy: require("../../../assets/images/plains/mood/terraces1-glow-holy.webp") as ImageSourcePropType,
      frost: require("../../../assets/images/plains/mood/terraces1-glow-frost.webp") as ImageSourcePropType,
      heal: require("../../../assets/images/plains/mood/terraces1-glow-heal.webp") as ImageSourcePropType,
    },
    air: { near: require("../../../assets/images/plains/mood/terraces1-petals-near.webp") as ImageSourcePropType, far: require("../../../assets/images/plains/mood/terraces1-petals-far.webp") as ImageSourcePropType },
    monsters: {
      "blossom-hare": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces1-blossom-hare-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces1-blossom-hare-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/blossom-hare-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/blossom-hare-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces1-blossom-hare-dying.webp") as ImageSourcePropType,
      },
      "stray-kite": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces1-stray-kite-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces1-stray-kite-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/stray-kite-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/stray-kite-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces1-stray-kite-dying.webp") as ImageSourcePropType,
      },
    },
    sun: "#FFF6CF",
    haze: "#D9F0F6",
    ground: "#8FBF8A",
  },
  terraces2: {
    field: require("../../../assets/images/plains/mood/field-terraces-2.webp") as ImageSourcePropType,
    trees: { blossom: require("../../../assets/images/plains/mood/terraces2-tree-blossom.webp") as ImageSourcePropType },
    glows: {
      ember: require("../../../assets/images/plains/mood/terraces2-glow-ember.webp") as ImageSourcePropType,
      arcane: require("../../../assets/images/plains/mood/terraces2-glow-arcane.webp") as ImageSourcePropType,
      holy: require("../../../assets/images/plains/mood/terraces2-glow-holy.webp") as ImageSourcePropType,
      frost: require("../../../assets/images/plains/mood/terraces2-glow-frost.webp") as ImageSourcePropType,
      heal: require("../../../assets/images/plains/mood/terraces2-glow-heal.webp") as ImageSourcePropType,
    },
    air: { near: require("../../../assets/images/plains/mood/terraces2-petals-near.webp") as ImageSourcePropType, far: require("../../../assets/images/plains/mood/terraces2-petals-far.webp") as ImageSourcePropType },
    monsters: {
      "lantern-keeper": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces2-lantern-keeper-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces2-lantern-keeper-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/lantern-keeper-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/lantern-keeper-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces2-lantern-keeper-dying.webp") as ImageSourcePropType,
      },
      "stray-kite": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces2-stray-kite-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces2-stray-kite-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/stray-kite-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/stray-kite-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces2-stray-kite-dying.webp") as ImageSourcePropType,
      },
      "drum-panda": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces2-drum-panda-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces2-drum-panda-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/drum-panda-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/drum-panda-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces2-drum-panda-dying.webp") as ImageSourcePropType,
      },
    },
    sun: "#FFE7A0",
    haze: "#FFE9BD",
    ground: "#A9B45E",
  },
  terraces3: {
    field: require("../../../assets/images/plains/mood/field-terraces-3.webp") as ImageSourcePropType,
    trees: { blossom: require("../../../assets/images/plains/mood/terraces3-tree-blossom.webp") as ImageSourcePropType, lantern: require("../../../assets/images/plains/mood/terraces3-stone-lantern.webp") as ImageSourcePropType },
    glows: {
      ember: require("../../../assets/images/plains/mood/terraces3-glow-ember.webp") as ImageSourcePropType,
      arcane: require("../../../assets/images/plains/mood/terraces3-glow-arcane.webp") as ImageSourcePropType,
      holy: require("../../../assets/images/plains/mood/terraces3-glow-holy.webp") as ImageSourcePropType,
      frost: require("../../../assets/images/plains/mood/terraces3-glow-frost.webp") as ImageSourcePropType,
      heal: require("../../../assets/images/plains/mood/terraces3-glow-heal.webp") as ImageSourcePropType,
    },
    air: { near: require("../../../assets/images/plains/mood/terraces3-petals-near.webp") as ImageSourcePropType, far: require("../../../assets/images/plains/mood/terraces3-petals-far.webp") as ImageSourcePropType },
    monsters: {
      "drum-panda": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces3-drum-panda-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces3-drum-panda-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/drum-panda-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/drum-panda-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces3-drum-panda-dying.webp") as ImageSourcePropType,
      },
      "tile-gecko": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces3-tile-gecko-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces3-tile-gecko-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/tile-gecko-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/tile-gecko-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces3-tile-gecko-dying.webp") as ImageSourcePropType,
      },
    },
    sun: "#FFC46E",
    haze: "#F2A583",
    ground: "#8A7A4C",
  },
  terraces4: {
    field: require("../../../assets/images/plains/mood/field-terraces-4.webp") as ImageSourcePropType,
    trees: { blossom: require("../../../assets/images/plains/mood/terraces4-tree-blossom.webp") as ImageSourcePropType, lantern: require("../../../assets/images/plains/mood/terraces4-stone-lantern.webp") as ImageSourcePropType },
    glows: {
      ember: require("../../../assets/images/plains/mood/terraces4-glow-ember.webp") as ImageSourcePropType,
      arcane: require("../../../assets/images/plains/mood/terraces4-glow-arcane.webp") as ImageSourcePropType,
      holy: require("../../../assets/images/plains/mood/terraces4-glow-holy.webp") as ImageSourcePropType,
      frost: require("../../../assets/images/plains/mood/terraces4-glow-frost.webp") as ImageSourcePropType,
      heal: require("../../../assets/images/plains/mood/terraces4-glow-heal.webp") as ImageSourcePropType,
    },
    air: { near: require("../../../assets/images/plains/mood/terraces4-petals-near.webp") as ImageSourcePropType, far: require("../../../assets/images/plains/mood/terraces4-petals-far.webp") as ImageSourcePropType },
    monsters: {
      "petal-mantis": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces4-petal-mantis-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-petal-mantis-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/petal-mantis-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/petal-mantis-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces4-petal-mantis-dying.webp") as ImageSourcePropType,
      },
      "tile-gecko": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces4-tile-gecko-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-tile-gecko-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/tile-gecko-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/tile-gecko-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces4-tile-gecko-dying.webp") as ImageSourcePropType,
      },
      "paper-dragon": {
        standing: {
          sun: { left: require("../../../assets/images/plains/mood/terraces4-paper-dragon-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-paper-dragon-sun-right.webp") as ImageSourcePropType },
          lit: { left: require("../../../assets/images/plains/mood/paper-dragon-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/paper-dragon-lit-right.webp") as ImageSourcePropType },
        },
        dying: require("../../../assets/images/plains/mood/terraces4-paper-dragon-dying.webp") as ImageSourcePropType,
      },
    },
    sun: "#C4DCFF",
    haze: "#4A5CAE",
    ground: "#22406A",
  },
};
