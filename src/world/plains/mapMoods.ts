import type { ImageSourcePropType } from "react-native";
import { plainKind } from "@shared/plains";
import type { MonsterKind, PlainsMap, TreeKind } from "../../../shared/plains";
import { plains as colours } from "../palette";
import { AREA_MOODS } from "./areaMoods";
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
export type Look = {
  /** The sun (or moon) on an edge, the air at the back, and what shows past the field's edge. */
  sun: string | null;
  haze: string;
  ground: string | null;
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
  /** Trees that are lamps. This lights whoever stands by one; its pool has to be in `field` already: `pools` in plainsMoods.mjs. */
  lamps?: Partial<Record<TreeKind, { reach: number; glow: number }>>;
};

/** How one map is lit: its own ground, its monsters, and the look it has. One left out of `monsters` is drawn as on any map. */
export type MapMood = Look & { field?: Picture; monsters: Partial<Record<MonsterKind, MoodArt>> };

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
  "snow-penguin": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/snow-penguin-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/snow-penguin-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/snow-penguin-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/snow-penguin-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/snow-penguin-dying.webp") as ImageSourcePropType,
  },
  snowman: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/snowman-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/snowman-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/snowman-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/snowman-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/snowman-dying.webp") as ImageSourcePropType,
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
  sprout: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/golden-sprout-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-sprout-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/golden-sprout-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-sprout-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/golden-sprout-dying.webp") as ImageSourcePropType,
  },
  ladybug: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/golden-ladybug-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-ladybug-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/golden-ladybug-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-ladybug-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/golden-ladybug-dying.webp") as ImageSourcePropType,
  },
  hedgehog: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/golden-hedgehog-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-hedgehog-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/golden-hedgehog-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-hedgehog-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/golden-hedgehog-dying.webp") as ImageSourcePropType,
  },
  "leaf-pile": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/golden-leaf-pile-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-leaf-pile-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/golden-leaf-pile-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/golden-leaf-pile-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/golden-leaf-pile-dying.webp") as ImageSourcePropType,
  },
};

// The Blossom Terraces: morning, afternoon, evening and night as you climb.
const PETAL_WIND = { near: { x: 44, y: 46, sway: 24 }, far: { x: 17, y: 20, sway: 10 } };
const LANTERNS: Look["lamps"] = { lantern: { reach: 3.4, glow: 0.8 } };

const SPRING_MORNING: Look = {
  ...colours.moods.springMorning,
  hazeMost: 0.5,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/terraces1-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/terraces1-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/terraces1-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/terraces1-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/terraces1-glow-heal.webp") as ImageSourcePropType,
  },
  trees: { blossom: require("../../../assets/images/plains/mood/terraces1-tree-blossom.webp") as ImageSourcePropType },
  air: {
    name: "blossom",
    near: { picture: require("../../../assets/images/plains/mood/terraces1-petals-near.webp") as ImageSourcePropType, wind: PETAL_WIND.near },
    far: { picture: require("../../../assets/images/plains/mood/terraces1-petals-far.webp") as ImageSourcePropType, wind: PETAL_WIND.far },
  },
};

const PETAL_AFTERNOON: Look = {
  ...colours.moods.petalAfternoon,
  hazeMost: 0.5,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/terraces2-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/terraces2-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/terraces2-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/terraces2-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/terraces2-glow-heal.webp") as ImageSourcePropType,
  },
  trees: { blossom: require("../../../assets/images/plains/mood/terraces2-tree-blossom.webp") as ImageSourcePropType },
  air: {
    name: "blossom",
    near: { picture: require("../../../assets/images/plains/mood/terraces2-petals-near.webp") as ImageSourcePropType, wind: PETAL_WIND.near },
    far: { picture: require("../../../assets/images/plains/mood/terraces2-petals-far.webp") as ImageSourcePropType, wind: PETAL_WIND.far },
  },
};

const GOLDEN_EVENING: Look = {
  ...colours.moods.goldenEvening,
  hazeMost: 0.5,
  dusk: false,
  glows: {
    ember: require("../../../assets/images/plains/mood/terraces3-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/terraces3-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/terraces3-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/terraces3-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/terraces3-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    blossom: require("../../../assets/images/plains/mood/terraces3-tree-blossom.webp") as ImageSourcePropType,
    lantern: require("../../../assets/images/plains/mood/terraces3-stone-lantern.webp") as ImageSourcePropType,
  },
  air: {
    name: "blossom",
    near: { picture: require("../../../assets/images/plains/mood/terraces3-petals-near.webp") as ImageSourcePropType, wind: PETAL_WIND.near },
    far: { picture: require("../../../assets/images/plains/mood/terraces3-petals-far.webp") as ImageSourcePropType, wind: PETAL_WIND.far },
  },
  lamps: LANTERNS,
};

const LANTERN_NIGHT: Look = {
  ...colours.moods.lanternNight,
  hazeMost: 0.5,
  dusk: true,
  glows: {
    ember: require("../../../assets/images/plains/mood/terraces4-glow-ember.webp") as ImageSourcePropType,
    arcane: require("../../../assets/images/plains/mood/terraces4-glow-arcane.webp") as ImageSourcePropType,
    holy: require("../../../assets/images/plains/mood/terraces4-glow-holy.webp") as ImageSourcePropType,
    frost: require("../../../assets/images/plains/mood/terraces4-glow-frost.webp") as ImageSourcePropType,
    heal: require("../../../assets/images/plains/mood/terraces4-glow-heal.webp") as ImageSourcePropType,
  },
  trees: {
    blossom: require("../../../assets/images/plains/mood/terraces4-tree-blossom.webp") as ImageSourcePropType,
    lantern: require("../../../assets/images/plains/mood/terraces4-stone-lantern.webp") as ImageSourcePropType,
  },
  air: {
    name: "blossom",
    near: { picture: require("../../../assets/images/plains/mood/terraces4-petals-near.webp") as ImageSourcePropType, wind: PETAL_WIND.near },
    far: { picture: require("../../../assets/images/plains/mood/terraces4-petals-far.webp") as ImageSourcePropType, wind: PETAL_WIND.far },
  },
  lamps: LANTERNS,
};

const SPRING_MONSTERS: MapMood["monsters"] = {
  "blossom-hare": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces1-blossom-hare-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces1-blossom-hare-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces1-blossom-hare-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces1-blossom-hare-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces1-blossom-hare-dying.webp") as ImageSourcePropType,
  },
  "stray-kite": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces1-stray-kite-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces1-stray-kite-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces1-stray-kite-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces1-stray-kite-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces1-stray-kite-dying.webp") as ImageSourcePropType,
  },
};

const AFTERNOON_MONSTERS: MapMood["monsters"] = {
  "lantern-keeper": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces2-lantern-keeper-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces2-lantern-keeper-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces2-lantern-keeper-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces2-lantern-keeper-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces2-lantern-keeper-dying.webp") as ImageSourcePropType,
  },
  "stray-kite": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces2-stray-kite-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces2-stray-kite-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces2-stray-kite-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces2-stray-kite-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces2-stray-kite-dying.webp") as ImageSourcePropType,
  },
  "drum-panda": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces2-drum-panda-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces2-drum-panda-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces2-drum-panda-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces2-drum-panda-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces2-drum-panda-dying.webp") as ImageSourcePropType,
  },
};

const EVENING_MONSTERS: MapMood["monsters"] = {
  "drum-panda": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces3-drum-panda-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces3-drum-panda-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces3-drum-panda-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces3-drum-panda-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces3-drum-panda-dying.webp") as ImageSourcePropType,
  },
  "tile-gecko": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces3-tile-gecko-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces3-tile-gecko-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces3-tile-gecko-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces3-tile-gecko-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces3-tile-gecko-dying.webp") as ImageSourcePropType,
  },
  "paper-parasol": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces3-paper-parasol-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces3-paper-parasol-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces3-paper-parasol-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces3-paper-parasol-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces3-paper-parasol-dying.webp") as ImageSourcePropType,
  },
};

const NIGHT_MONSTERS: MapMood["monsters"] = {
  "petal-mantis": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces4-petal-mantis-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-petal-mantis-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces4-petal-mantis-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-petal-mantis-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces4-petal-mantis-dying.webp") as ImageSourcePropType,
  },
  "tile-gecko": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces4-tile-gecko-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-tile-gecko-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces4-tile-gecko-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-tile-gecko-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces4-tile-gecko-dying.webp") as ImageSourcePropType,
  },
  "paper-dragon": {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces4-paper-dragon-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-paper-dragon-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces4-paper-dragon-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-paper-dragon-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces4-paper-dragon-dying.webp") as ImageSourcePropType,
  },
  dango: {
    standing: {
      sun: { left: require("../../../assets/images/plains/mood/terraces4-dango-sun-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-dango-sun-right.webp") as ImageSourcePropType },
      lit: { left: require("../../../assets/images/plains/mood/terraces4-dango-lit-left.webp") as ImageSourcePropType, right: require("../../../assets/images/plains/mood/terraces4-dango-lit-right.webp") as ImageSourcePropType },
    },
    dying: require("../../../assets/images/plains/mood/terraces4-dango-dying.webp") as ImageSourcePropType,
  },
};

/** The maps that are lit. To light another: bake its pictures, and add it here. */
export const MAP_MOODS: Partial<Record<PlainsMap, MapMood>> = {
  plains1: { ...GOLDEN_AFTERNOON, field: require("../../../assets/images/plains/mood/field-plains-1.webp") as ImageSourcePropType, monsters: PLAINS_MONSTERS },
  plains2: { ...GOLDEN_AFTERNOON, field: require("../../../assets/images/plains/mood/field-plains-2.webp") as ImageSourcePropType, monsters: PLAINS_MONSTERS },
  plains3: { ...GOLDEN_AFTERNOON, field: require("../../../assets/images/plains/mood/field-plains-3.webp") as ImageSourcePropType, monsters: PLAINS_MONSTERS },
  ...AREA_MOODS,
  mountains3: { ...SNOWY_DUSK, field: require("../../../assets/images/plains/mood/field-mountains-3.webp") as ImageSourcePropType, monsters: MOUNTAIN_MONSTERS },
  terraces1: { ...SPRING_MORNING, field: require("../../../assets/images/plains/mood/field-terraces-1.webp") as ImageSourcePropType, monsters: SPRING_MONSTERS },
  terraces2: { ...PETAL_AFTERNOON, field: require("../../../assets/images/plains/mood/field-terraces-2.webp") as ImageSourcePropType, monsters: AFTERNOON_MONSTERS },
  terraces3: { ...GOLDEN_EVENING, field: require("../../../assets/images/plains/mood/field-terraces-3.webp") as ImageSourcePropType, monsters: EVENING_MONSTERS },
  terraces4: { ...LANTERN_NIGHT, field: require("../../../assets/images/plains/mood/field-terraces-4.webp") as ImageSourcePropType, monsters: NIGHT_MONSTERS },
};
