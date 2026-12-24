import type { ImageSourcePropType } from "react-native";
import { plainKind } from "@shared/plains";
import type { MonsterKind, PlainsMap, TreeKind } from "../../../shared/plains";
import { plains as colours } from "../palette";
import type { MoodTint } from "./moodLight";

type Picture = ImageSourcePropType;
type Sides = { left: Picture; right: Picture };
/** `sun`: the picture with the map's sun on that side of it. `lit`: a white mask of where a light on that side falls. */
type MoodPose = { sun: Sides; lit: Sides };
export type MoodArt = { standing: MoodPose; flying?: MoodPose; dying: Picture };

/** How fast a layer of the air blows right and down, in px a second (both above 0), and how far it sways as it goes. */
type Wind = { x: number; y: number; sway: number };
type AirLayer = { picture: Picture; wind: Wind };

/**
 * One time of day, which the maps of an area can share. Its sun is always in the upper left, where the grounds' painted
 * shadows say it is.
 */
type Look = {
  /** The sun (or moon) on an edge, the air at the back, and what shows past the field's edge. */
  sun: string;
  haze: string;
  ground: string;
  /** How much haze lies over what stands at the very back, 0 to 1. */
  hazeMost: number;
  /** A ground too dark or too blue for plain red: a bird's circle is filled and brighter, names are white, names and levels have a navy plate, and flowers are toned down. Never in daylight, where all four are as on an unlit map: a bird has its one red circle (Daniel, 23 Dec 2026). */
  dusk: boolean;
  /** One for each light, already in its colour: the web draws `tintColor` as a filter, which cost a crowded fight several frames a second. */
  glows: Record<MoodTint, Picture>;
  /** Trees with the sun on them. One left out is drawn as on any map, under the haze. */
  trees: Partial<Record<TreeKind, Picture>>;
  /** What drifts in the air, 512 px tiles behind and in front of the fight; left out, nothing does. `name` is for the staging app's switch. */
  air?: { name: string; near: AirLayer; far: AirLayer };
  /** Trees that are lamps. This lights whoever stands by one; its pool has to be in `field` already, which plains-mood.mjs can't paint yet. */
  lamps?: Partial<Record<TreeKind, { reach: number; glow: number }>>;
};

/** How one map is lit: its own ground, its monsters, and the look it has. One left out of `monsters` is drawn as on any map. */
export type MapMood = Look & { field: Picture; monsters: Partial<Record<MonsterKind, MoodArt>> };

/** A monster's lit pictures. A mini boss has its monster's, as on any map, so `monsters` never lists one. */
export const litMonster = ({ monsters }: Pick<MapMood, "monsters">, kind: MonsterKind) => monsters[plainKind(kind)];

// Every picture is baked by scripts/plains-mood.mjs from the ones the unlit maps are drawn with.
const SNOWY_DUSK: Look = {
  ...colours.moods.snowyDusk,
  hazeMost: 0.5,
  dusk: true,
  glows: {
    ember: require("../../../assets/images/plains/mood/glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/glow-heal.webp") as ImageSourcePropType,
  },
  trees: { pine: require("../../../assets/images/plains/mood/tree-pine.webp") as ImageSourcePropType },
  air: {
    name: "snow",
    near: { picture: require("../../../assets/images/plains/mood/snow-near.webp") as ImageSourcePropType, wind: { x: 46, y: 74, sway: 14 } },
    far: { picture: require("../../../assets/images/plains/mood/snow-far.webp") as ImageSourcePropType, wind: { x: 15, y: 26, sway: 6 } },
  },
};

const MOUNTAIN_MONSTERS: MapMood["monsters"] = {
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

const GOLDEN_AFTERNOON: Look = {
  ...colours.moods.goldenAfternoon,
  hazeMost: 0.2,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/golden-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/golden-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/golden-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/golden-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/golden-glow-heal.webp") as ImageSourcePropType,
  },
  trees: { round: require("../../../assets/images/plains/mood/golden-tree-round.webp") as ImageSourcePropType, autumn: require("../../../assets/images/plains/mood/golden-tree-autumn.webp") as ImageSourcePropType },
  air: {
    name: "pollen",
    near: { picture: require("../../../assets/images/plains/mood/golden-pollen-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/golden-pollen-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const PLAINS_MONSTERS: MapMood["monsters"] = {
  "green-snail": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/golden-green-snail-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-green-snail-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/golden-green-snail-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-green-snail-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/golden-green-snail-dying.webp") as ImageSourcePropType,
  },
  "blue-snail": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/golden-blue-snail-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-blue-snail-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/golden-blue-snail-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-blue-snail-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/golden-blue-snail-dying.webp") as ImageSourcePropType,
  },
  "red-snail": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/golden-red-snail-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-red-snail-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/golden-red-snail-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-red-snail-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/golden-red-snail-dying.webp") as ImageSourcePropType,
  },
  stump: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/golden-stump-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-stump-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/golden-stump-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-stump-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/golden-stump-dying.webp") as ImageSourcePropType,
  },
  "giant-snail": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/golden-giant-snail-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-giant-snail-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/golden-giant-snail-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-giant-snail-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/golden-giant-snail-dying.webp") as ImageSourcePropType,
  },
};

/** The maps that are lit. To light another: bake its pictures, and add it here. */
export const MAP_MOODS: Partial<Record<PlainsMap, MapMood>> = {
  plains1: { ...GOLDEN_AFTERNOON, field: require("../../../assets/images/plains/mood/field-plains-1.webp") as ImageSourcePropType, monsters: PLAINS_MONSTERS },
  plains2: { ...GOLDEN_AFTERNOON, field: require("../../../assets/images/plains/mood/field-plains-2.webp") as ImageSourcePropType, monsters: PLAINS_MONSTERS },
  plains3: { ...GOLDEN_AFTERNOON, field: require("../../../assets/images/plains/mood/field-plains-3.webp") as ImageSourcePropType, monsters: PLAINS_MONSTERS },
  mountains3: { ...SNOWY_DUSK, field: require("../../../assets/images/plains/mood/field-mountains-3.webp") as ImageSourcePropType, monsters: MOUNTAIN_MONSTERS },
};
