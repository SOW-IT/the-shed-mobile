import type { ImageSourcePropType } from "react-native";
import { plainKind } from "@shared/plains";
import type { MonsterKind, PlainsMap, TreeKind } from "../../../shared/plains";
import { plains as colours } from "../palette";
import { AREA_MOODS } from "./areaMoods";

type Picture = ImageSourcePropType;
export type MoodArt = { body: Picture; flies?: boolean };

/** How fast a layer of the air blows right and down, in px a second (both above 0), and how far it sways as it goes. */
type Wind = { x: number; y: number; sway: number };
type AirLayer = { picture: Picture; wind: Wind };

/**
 * One time of day, which the maps of an area can share. Its sun is always in the upper left, where the grounds' painted
 * shadows say it is.
 */
export type Look = {
  ground: string | null;
  /** A ground too dark or too blue for plain red: a bird's circle is filled and brighter, names are white, names and levels have a navy plate, and flowers are toned down. Never in daylight, where all four are as on an unlit map: a bird has its one red circle (Daniel, 23 Dec 2026). */
  dusk: boolean;
  /** One for each light, already in its colour: the web draws `tintColor` as a filter, which cost a crowded fight several frames a second. */
  glows: Picture;
  /** Trees in the light of the hour. One left out is drawn as on any map. */
  trees: Partial<Record<TreeKind, Picture>>;
  /** What drifts in the air, 512 px tiles behind and in front of the fight; left out, nothing does. `name` is for the staging app's switch. */
  air?: { name: string; near: AirLayer; far: AirLayer };
  /** Trees that are lamps. This lights whoever stands by one; its pool has to be in `field` already: `pools` in plainsMoods.mjs. */
  lamps?: Partial<Record<TreeKind, { reach: number; glow: number }>>;
};

/** How one map is lit: its own ground, its monsters, and the look it has. One left out of `monsters` is drawn as on any map. */
export type MapMood = Look & { field?: Picture; boldBirds?: true; monsters: Partial<Record<MonsterKind, MoodArt>> };

/** A monster's lit pictures. A mini boss has its monster's, as on any map, so `monsters` never lists one. */
export const litMonster = ({ monsters }: Pick<MapMood, "monsters">, kind: MonsterKind) => monsters[plainKind(kind)];

// Every picture is baked by scripts/plains-mood.mjs from the ones the unlit maps are drawn with.
const SNOWY_DUSK: Look = {
  ...colours.moods.snowyDusk,
  dusk: true,
  glows: require("../../../assets/images/plains/mood/glows.webp") as ImageSourcePropType,
  trees: { pine: require("../../../assets/images/plains/mood/tree-pine.webp") as ImageSourcePropType },
  air: {
    name: "snow",
    near: { picture: require("../../../assets/images/plains/mood/snow-near.webp") as ImageSourcePropType, wind: { x: 46, y: 74, sway: 14 } },
    far: { picture: require("../../../assets/images/plains/mood/snow-far.webp") as ImageSourcePropType, wind: { x: 15, y: 26, sway: 6 } },
  },
};

const MOUNTAIN_MONSTERS: MapMood["monsters"] = {
  eagle: { body: require("../../../assets/images/plains/mood/eagle-body.webp") as ImageSourcePropType, flies: true },
  yeti: { body: require("../../../assets/images/plains/mood/yeti-body.webp") as ImageSourcePropType },
  "great-yeti": { body: require("../../../assets/images/plains/mood/great-yeti-body.webp") as ImageSourcePropType },
  "snow-penguin": { body: require("../../../assets/images/plains/mood/snow-penguin-body.webp") as ImageSourcePropType },
  "snow-fox": { body: require("../../../assets/images/plains/mood/snow-fox-body.webp") as ImageSourcePropType },
  snowman: { body: require("../../../assets/images/plains/mood/snowman-body.webp") as ImageSourcePropType },
  "snow-yak": { body: require("../../../assets/images/plains/mood/snow-yak-body.webp") as ImageSourcePropType },
};

const GOLDEN_AFTERNOON: Look = {
  ...colours.moods.goldenAfternoon,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/golden-glows.webp") as ImageSourcePropType,
  trees: { round: require("../../../assets/images/plains/mood/golden-tree-round.webp") as ImageSourcePropType, autumn: require("../../../assets/images/plains/mood/golden-tree-autumn.webp") as ImageSourcePropType },
  air: {
    name: "pollen",
    near: { picture: require("../../../assets/images/plains/mood/golden-pollen-near.webp") as ImageSourcePropType, wind: { x: 16, y: 9, sway: 18 } },
    far: { picture: require("../../../assets/images/plains/mood/golden-pollen-far.webp") as ImageSourcePropType, wind: { x: 7, y: 4, sway: 10 } },
  },
};

const PLAINS_MONSTERS: MapMood["monsters"] = {
  "green-snail": { body: require("../../../assets/images/plains/mood/golden-green-snail-body.webp") as ImageSourcePropType },
  "blue-snail": { body: require("../../../assets/images/plains/mood/golden-blue-snail-body.webp") as ImageSourcePropType },
  "red-snail": { body: require("../../../assets/images/plains/mood/golden-red-snail-body.webp") as ImageSourcePropType },
  stump: { body: require("../../../assets/images/plains/mood/golden-stump-body.webp") as ImageSourcePropType },
  "giant-snail": { body: require("../../../assets/images/plains/mood/golden-giant-snail-body.webp") as ImageSourcePropType },
  sprout: { body: require("../../../assets/images/plains/mood/golden-sprout-body.webp") as ImageSourcePropType },
  ladybug: { body: require("../../../assets/images/plains/mood/golden-ladybug-body.webp") as ImageSourcePropType },
  hedgehog: { body: require("../../../assets/images/plains/mood/golden-hedgehog-body.webp") as ImageSourcePropType },
  "leaf-pile": { body: require("../../../assets/images/plains/mood/golden-leaf-pile-body.webp") as ImageSourcePropType },
  mushroom: { body: require("../../../assets/images/plains/mood/golden-mushroom-body.webp") as ImageSourcePropType },
};

// The Blossom Terraces: morning, afternoon, evening and night as you climb.
const PETAL_WIND = { near: { x: 44, y: 46, sway: 24 }, far: { x: 17, y: 20, sway: 10 } };
const LANTERNS: Look["lamps"] = { lantern: { reach: 3.4, glow: 0.8 } };

const SPRING_MORNING: Look = {
  ...colours.moods.springMorning,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/terraces1-glows.webp") as ImageSourcePropType,
  trees: { blossom: require("../../../assets/images/plains/mood/terraces1-tree-blossom.webp") as ImageSourcePropType },
  air: {
    name: "blossom",
    near: { picture: require("../../../assets/images/plains/mood/terraces1-petals-near.webp") as ImageSourcePropType, wind: PETAL_WIND.near },
    far: { picture: require("../../../assets/images/plains/mood/terraces1-petals-far.webp") as ImageSourcePropType, wind: PETAL_WIND.far },
  },
};

const PETAL_AFTERNOON: Look = {
  ...colours.moods.petalAfternoon,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/terraces2-glows.webp") as ImageSourcePropType,
  trees: { blossom: require("../../../assets/images/plains/mood/terraces2-tree-blossom.webp") as ImageSourcePropType },
  air: {
    name: "blossom",
    near: { picture: require("../../../assets/images/plains/mood/terraces2-petals-near.webp") as ImageSourcePropType, wind: PETAL_WIND.near },
    far: { picture: require("../../../assets/images/plains/mood/terraces2-petals-far.webp") as ImageSourcePropType, wind: PETAL_WIND.far },
  },
};

const GOLDEN_EVENING: Look = {
  ...colours.moods.goldenEvening,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/terraces3-glows.webp") as ImageSourcePropType,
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
  dusk: true,
  glows: require("../../../assets/images/plains/mood/terraces4-glows.webp") as ImageSourcePropType,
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
  "blossom-hare": { body: require("../../../assets/images/plains/mood/terraces1-blossom-hare-body.webp") as ImageSourcePropType },
  "stray-kite": { body: require("../../../assets/images/plains/mood/terraces1-stray-kite-body.webp") as ImageSourcePropType },
  "stone-golem": { body: require("../../../assets/images/plains/mood/terraces1-stone-golem-body.webp") as ImageSourcePropType },
};

const AFTERNOON_MONSTERS: MapMood["monsters"] = {
  "lantern-keeper": { body: require("../../../assets/images/plains/mood/terraces2-lantern-keeper-body.webp") as ImageSourcePropType },
  "stray-kite": { body: require("../../../assets/images/plains/mood/terraces2-stray-kite-body.webp") as ImageSourcePropType },
  "drum-panda": { body: require("../../../assets/images/plains/mood/terraces2-drum-panda-body.webp") as ImageSourcePropType },
};

const EVENING_MONSTERS: MapMood["monsters"] = {
  "drum-panda": { body: require("../../../assets/images/plains/mood/terraces3-drum-panda-body.webp") as ImageSourcePropType },
  "tile-gecko": { body: require("../../../assets/images/plains/mood/terraces3-tile-gecko-body.webp") as ImageSourcePropType },
  "paper-parasol": { body: require("../../../assets/images/plains/mood/terraces3-paper-parasol-body.webp") as ImageSourcePropType },
};

const NIGHT_MONSTERS: MapMood["monsters"] = {
  "petal-mantis": { body: require("../../../assets/images/plains/mood/terraces4-petal-mantis-body.webp") as ImageSourcePropType },
  "tile-gecko": { body: require("../../../assets/images/plains/mood/terraces4-tile-gecko-body.webp") as ImageSourcePropType },
  "paper-dragon": { body: require("../../../assets/images/plains/mood/terraces4-paper-dragon-body.webp") as ImageSourcePropType },
  dango: { body: require("../../../assets/images/plains/mood/terraces4-dango-body.webp") as ImageSourcePropType },
};

/** The maps that are lit. To light another: bake its pictures, and add it here. */
export const MAP_MOODS: Partial<Record<PlainsMap, MapMood>> = {
  plains1: { ...GOLDEN_AFTERNOON, ground: colours.plainsEdges.plains1, field: require("../../../assets/images/plains/mood/field-plains-1.webp") as ImageSourcePropType, monsters: PLAINS_MONSTERS },
  plains2: { ...GOLDEN_AFTERNOON, ground: colours.plainsEdges.plains2, field: require("../../../assets/images/plains/mood/field-plains-2.webp") as ImageSourcePropType, monsters: PLAINS_MONSTERS },
  plains3: { ...GOLDEN_AFTERNOON, ground: colours.plainsEdges.plains3, field: require("../../../assets/images/plains/mood/field-plains-3.webp") as ImageSourcePropType, monsters: PLAINS_MONSTERS },
  ...AREA_MOODS,
  mountains3: { ...SNOWY_DUSK, ground: colours.plainsEdges.mountains3, field: require("../../../assets/images/plains/mood/field-mountains-3.webp") as ImageSourcePropType, monsters: MOUNTAIN_MONSTERS },
  terraces1: { ...SPRING_MORNING, ground: colours.plainsEdges.terraces1, field: require("../../../assets/images/plains/mood/field-terraces-1.webp") as ImageSourcePropType, monsters: SPRING_MONSTERS },
  terraces2: { ...PETAL_AFTERNOON, ground: colours.plainsEdges.terraces2, field: require("../../../assets/images/plains/mood/field-terraces-2.webp") as ImageSourcePropType, monsters: AFTERNOON_MONSTERS },
  terraces3: { ...GOLDEN_EVENING, ground: colours.plainsEdges.terraces3, field: require("../../../assets/images/plains/mood/field-terraces-3.webp") as ImageSourcePropType, monsters: EVENING_MONSTERS },
  terraces4: { ...LANTERN_NIGHT, ground: colours.plainsEdges.terraces4, field: require("../../../assets/images/plains/mood/field-terraces-4.webp") as ImageSourcePropType, monsters: NIGHT_MONSTERS },
};
