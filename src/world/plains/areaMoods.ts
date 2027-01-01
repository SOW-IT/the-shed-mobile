import type { ImageSourcePropType } from "react-native";
import type { PlainsMap } from "../../../shared/plains";
import { plains as colours } from "../palette";
import type { Look, MapMood } from "./mapMoods";

const UNDERGROUND = { ground: null, dusk: false, trees: {} } satisfies Omit<Look, "glows">;

const FOREST: Look = {
  ...colours.moods.forestLight,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/forest-glows.webp") as ImageSourcePropType,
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
  mushroom: { body: require("../../../assets/images/plains/mood/forest-mushroom-body.webp") as ImageSourcePropType },
  slime: { body: require("../../../assets/images/plains/mood/forest-slime-body.webp") as ImageSourcePropType },
  "horned-mushroom": { body: require("../../../assets/images/plains/mood/forest-horned-mushroom-body.webp") as ImageSourcePropType },
  "blue-slime": { body: require("../../../assets/images/plains/mood/forest-blue-slime-body.webp") as ImageSourcePropType },
  monkey: { body: require("../../../assets/images/plains/mood/forest-monkey-body.webp") as ImageSourcePropType },
  snake: { body: require("../../../assets/images/plains/mood/forest-snake-body.webp") as ImageSourcePropType },
  "giant-monkey": { body: require("../../../assets/images/plains/mood/forest-giant-monkey-body.webp") as ImageSourcePropType },
  pinecone: { body: require("../../../assets/images/plains/mood/forest-pinecone-body.webp") as ImageSourcePropType },
  "tree-frog": { body: require("../../../assets/images/plains/mood/forest-tree-frog-body.webp") as ImageSourcePropType },
  "ribboned-pig": { body: require("../../../assets/images/plains/mood/forest-ribboned-pig-body.webp") as ImageSourcePropType },
  squirrel: { body: require("../../../assets/images/plains/mood/forest-squirrel-body.webp") as ImageSourcePropType },
};

const SEA_NOON: Look = {
  ...colours.moods.seaNoon,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/beach1-glows.webp") as ImageSourcePropType,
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
  crab: { body: require("../../../assets/images/plains/mood/beach1-crab-body.webp") as ImageSourcePropType },
  pig: { body: require("../../../assets/images/plains/mood/beach1-pig-body.webp") as ImageSourcePropType },
};

const SEA_SUNSET: Look = {
  ...colours.moods.seaSunset,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/beach2-glows.webp") as ImageSourcePropType,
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
  "ribboned-pig": { body: require("../../../assets/images/plains/mood/beach2-ribboned-pig-body.webp") as ImageSourcePropType },
  lobster: { body: require("../../../assets/images/plains/mood/beach2-lobster-body.webp") as ImageSourcePropType },
};

const HIGHLAND: Look = {
  ...colours.moods.highlandMorning,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/highlands-glows.webp") as ImageSourcePropType,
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
  deer: { body: require("../../../assets/images/plains/mood/highlands-deer-body.webp") as ImageSourcePropType },
  boar: { body: require("../../../assets/images/plains/mood/highlands-boar-body.webp") as ImageSourcePropType },
  hawk: { body: require("../../../assets/images/plains/mood/highlands-hawk-body.webp") as ImageSourcePropType, flies: true },
  bull: { body: require("../../../assets/images/plains/mood/highlands-bull-body.webp") as ImageSourcePropType },
  "giant-bull": { body: require("../../../assets/images/plains/mood/highlands-giant-bull-body.webp") as ImageSourcePropType },
  thistle: { body: require("../../../assets/images/plains/mood/highlands-thistle-body.webp") as ImageSourcePropType },
  haggis: { body: require("../../../assets/images/plains/mood/highlands-haggis-body.webp") as ImageSourcePropType },
  cairn: { body: require("../../../assets/images/plains/mood/highlands-cairn-body.webp") as ImageSourcePropType },
  snake: { body: require("../../../assets/images/plains/mood/highlands-snake-body.webp") as ImageSourcePropType },
  bagpipe: { body: require("../../../assets/images/plains/mood/highlands-bagpipe-body.webp") as ImageSourcePropType },
  wildcat: { body: require("../../../assets/images/plains/mood/highlands-wildcat-body.webp") as ImageSourcePropType },
};

const RUINS: Look = {
  ...colours.moods.dustyEvening,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/ruins-glows.webp") as ImageSourcePropType,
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
  bat: { body: require("../../../assets/images/plains/mood/ruins-bat-body.webp") as ImageSourcePropType, flies: true },
  skeleton: { body: require("../../../assets/images/plains/mood/ruins-skeleton-body.webp") as ImageSourcePropType },
  mummy: { body: require("../../../assets/images/plains/mood/ruins-mummy-body.webp") as ImageSourcePropType },
  "stone-golem": { body: require("../../../assets/images/plains/mood/ruins-stone-golem-body.webp") as ImageSourcePropType },
  "golem-king": { body: require("../../../assets/images/plains/mood/ruins-golem-king-body.webp") as ImageSourcePropType },
  scarab: { body: require("../../../assets/images/plains/mood/ruins-scarab-body.webp") as ImageSourcePropType },
  gargoyle: { body: require("../../../assets/images/plains/mood/ruins-gargoyle-body.webp") as ImageSourcePropType },
  asp: { body: require("../../../assets/images/plains/mood/ruins-asp-body.webp") as ImageSourcePropType },
  cairn: { body: require("../../../assets/images/plains/mood/ruins-cairn-body.webp") as ImageSourcePropType },
  "canopic-jar": { body: require("../../../assets/images/plains/mood/ruins-canopic-jar-body.webp") as ImageSourcePropType },
  jackal: { body: require("../../../assets/images/plains/mood/ruins-jackal-body.webp") as ImageSourcePropType },
  hawk: { body: require("../../../assets/images/plains/mood/ruins-hawk-body.webp") as ImageSourcePropType, flies: true },
  haggis: { body: require("../../../assets/images/plains/mood/ruins-haggis-body.webp") as ImageSourcePropType },
  ushabti: { body: require("../../../assets/images/plains/mood/ruins-ushabti-body.webp") as ImageSourcePropType },
};

const LATE_SNOW: Look = {
  ...colours.moods.lateSnow,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/alpine-glows.webp") as ImageSourcePropType,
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
  "mountain-goat": { body: require("../../../assets/images/plains/mood/alpine-mountain-goat-body.webp") as ImageSourcePropType },
  wolf: { body: require("../../../assets/images/plains/mood/alpine-wolf-body.webp") as ImageSourcePropType },
  eagle: { body: require("../../../assets/images/plains/mood/alpine-eagle-body.webp") as ImageSourcePropType, flies: true },
  "snow-penguin": { body: require("../../../assets/images/plains/mood/alpine-snow-penguin-body.webp") as ImageSourcePropType },
  marmot: { body: require("../../../assets/images/plains/mood/alpine-marmot-body.webp") as ImageSourcePropType },
  "blossom-hare": { body: require("../../../assets/images/plains/mood/alpine-blossom-hare-body.webp") as ImageSourcePropType },
  dango: { body: require("../../../assets/images/plains/mood/alpine-dango-body.webp") as ImageSourcePropType },
  "ice-beetle": { body: require("../../../assets/images/plains/mood/alpine-ice-beetle-body.webp") as ImageSourcePropType },
  ptarmigan: { body: require("../../../assets/images/plains/mood/alpine-ptarmigan-body.webp") as ImageSourcePropType },
};

const DESERT: Look = {
  ...colours.moods.desertHeat,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/desert-glows.webp") as ImageSourcePropType,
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
  scorpion: { body: require("../../../assets/images/plains/mood/desert-scorpion-body.webp") as ImageSourcePropType },
  "sand-worm": { body: require("../../../assets/images/plains/mood/desert-sand-worm-body.webp") as ImageSourcePropType },
  vulture: { body: require("../../../assets/images/plains/mood/desert-vulture-body.webp") as ImageSourcePropType, flies: true },
  tumbleweed: { body: require("../../../assets/images/plains/mood/desert-tumbleweed-body.webp") as ImageSourcePropType },
  "prickly-pear": { body: require("../../../assets/images/plains/mood/desert-prickly-pear-body.webp") as ImageSourcePropType },
  mole: { body: require("../../../assets/images/plains/mood/desert-mole-body.webp") as ImageSourcePropType },
  antlion: { body: require("../../../assets/images/plains/mood/desert-antlion-body.webp") as ImageSourcePropType },
  "pale-newt": { body: require("../../../assets/images/plains/mood/desert-pale-newt-body.webp") as ImageSourcePropType },
  "crystal-crab": { body: require("../../../assets/images/plains/mood/desert-crystal-crab-body.webp") as ImageSourcePropType },
  "glow-worm": { body: require("../../../assets/images/plains/mood/desert-glow-worm-body.webp") as ImageSourcePropType },
  glowcap: { body: require("../../../assets/images/plains/mood/desert-glowcap-body.webp") as ImageSourcePropType },
};

const DESERT_DUSK: Look = {
  ...colours.moods.desertDusk,
  dusk: true,
  glows: require("../../../assets/images/plains/mood/desert3-glows.webp") as ImageSourcePropType,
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
  "sand-worm": { body: require("../../../assets/images/plains/mood/desert3-sand-worm-body.webp") as ImageSourcePropType },
  vulture: { body: require("../../../assets/images/plains/mood/desert3-vulture-body.webp") as ImageSourcePropType, flies: true },
  "dust-devil": { body: require("../../../assets/images/plains/mood/desert3-dust-devil-body.webp") as ImageSourcePropType },
  "sand-wyrm": { body: require("../../../assets/images/plains/mood/desert3-sand-wyrm-body.webp") as ImageSourcePropType },
  "boulder-bug": { body: require("../../../assets/images/plains/mood/desert3-boulder-bug-body.webp") as ImageSourcePropType },
  "quartz-tortoise": { body: require("../../../assets/images/plains/mood/desert3-quartz-tortoise-body.webp") as ImageSourcePropType },
  pangolin: { body: require("../../../assets/images/plains/mood/desert3-pangolin-body.webp") as ImageSourcePropType },
  "cave-wisp": { body: require("../../../assets/images/plains/mood/desert3-cave-wisp-body.webp") as ImageSourcePropType },
};

const OUTPOST: Look = {
  ...colours.moods.lanternEvening,
  dusk: true,
  glows: require("../../../assets/images/plains/mood/outpost-glows.webp") as ImageSourcePropType,
  trees: {},
  air: {
    name: "embers",
    near: { picture: require("../../../assets/images/plains/mood/outpost-embers-near.webp") as ImageSourcePropType, wind: { x: 12, y: 10, sway: 22 } },
    far: { picture: require("../../../assets/images/plains/mood/outpost-embers-far.webp") as ImageSourcePropType, wind: { x: 6, y: 6, sway: 14 } },
  },
};

const CAVERNS: Look = {
  ...UNDERGROUND,
  glows: require("../../../assets/images/plains/mood/caverns-glows.webp") as ImageSourcePropType,
};

const METRO: Look = {
  ...UNDERGROUND,
  glows: require("../../../assets/images/plains/mood/metro-glows.webp") as ImageSourcePropType,
};

const CLOUD_AFTERGLOW: Look = {
  ...colours.moods.cloudAfterglow,
  dusk: false,
  glows: require("../../../assets/images/plains/mood/cloudtop-glows.webp") as ImageSourcePropType,
  trees: {},
  air: {
    name: "stardust",
    near: { picture: require("../../../assets/images/plains/mood/cloudtop-stardust-near.webp") as ImageSourcePropType, wind: { x: 14, y: 8, sway: 20 } },
    far: { picture: require("../../../assets/images/plains/mood/cloudtop-stardust-far.webp") as ImageSourcePropType, wind: { x: 6, y: 4, sway: 12 } },
  },
};

const CLOUDTOP_MONSTERS: MapMood["monsters"] = {
  "cloud-lamb": { body: require("../../../assets/images/plains/mood/cloudtop-cloud-lamb-body.webp") as ImageSourcePropType },
  "sky-ray": { body: require("../../../assets/images/plains/mood/cloudtop-sky-ray-body.webp") as ImageSourcePropType },
  thunderhead: { body: require("../../../assets/images/plains/mood/cloudtop-thunderhead-body.webp") as ImageSourcePropType },
  "sky-jelly": { body: require("../../../assets/images/plains/mood/cloudtop-sky-jelly-body.webp") as ImageSourcePropType },
  "sky-snail": { body: require("../../../assets/images/plains/mood/cloudtop-sky-snail-body.webp") as ImageSourcePropType },
  "sky-koi": { body: require("../../../assets/images/plains/mood/cloudtop-sky-koi-body.webp") as ImageSourcePropType },
};

export const AREA_MOODS: Partial<Record<PlainsMap, MapMood>> = {
  forest1: { ...FOREST, ground: colours.plainsEdges.forest1, field: require("../../../assets/images/plains/mood/field-forest-1.webp") as ImageSourcePropType, monsters: FOREST_MONSTERS },
  forest2: { ...FOREST, ground: colours.plainsEdges.forest2, field: require("../../../assets/images/plains/mood/field-forest-2.webp") as ImageSourcePropType, monsters: FOREST_MONSTERS },
  forest3: { ...FOREST, ground: colours.plainsEdges.forest3, field: require("../../../assets/images/plains/mood/field-forest-3.webp") as ImageSourcePropType, monsters: FOREST_MONSTERS },
  beach1: { ...SEA_NOON, ground: colours.plainsEdges.beach1, field: require("../../../assets/images/plains/mood/field-beach-1.webp") as ImageSourcePropType, monsters: SEA_NOON_MONSTERS },
  beach2: { ...SEA_SUNSET, ground: colours.plainsEdges.beach2, field: require("../../../assets/images/plains/mood/field-beach-2.webp") as ImageSourcePropType, monsters: SEA_SUNSET_MONSTERS },
  highlands1: { ...HIGHLAND, ground: colours.plainsEdges.highlands1, field: require("../../../assets/images/plains/mood/field-highlands-1.webp") as ImageSourcePropType, monsters: HIGHLAND_MONSTERS },
  highlands2: { ...HIGHLAND, ground: colours.plainsEdges.highlands2, field: require("../../../assets/images/plains/mood/field-highlands-2.webp") as ImageSourcePropType, monsters: HIGHLAND_MONSTERS },
  highlands3: { ...HIGHLAND, ground: colours.plainsEdges.highlands3, field: require("../../../assets/images/plains/mood/field-highlands-3.webp") as ImageSourcePropType, monsters: HIGHLAND_MONSTERS },
  ruins1: { ...RUINS, ground: colours.plainsEdges.ruins1, boldBirds: true, field: require("../../../assets/images/plains/mood/field-ruins-1.webp") as ImageSourcePropType, monsters: RUINS_MONSTERS },
  ruins2: { ...RUINS, ground: colours.plainsEdges.ruins2, field: require("../../../assets/images/plains/mood/field-ruins-2.webp") as ImageSourcePropType, monsters: RUINS_MONSTERS },
  ruins3: { ...RUINS, ground: colours.plainsEdges.ruins3, field: require("../../../assets/images/plains/mood/field-ruins-3.webp") as ImageSourcePropType, monsters: RUINS_MONSTERS },
  mountains1: { ...LATE_SNOW, ground: colours.plainsEdges.mountains1, field: require("../../../assets/images/plains/mood/field-mountains-1.webp") as ImageSourcePropType, monsters: LATE_SNOW_MONSTERS },
  mountains2: { ...LATE_SNOW, ground: colours.plainsEdges.mountains2, boldBirds: true, field: require("../../../assets/images/plains/mood/field-mountains-2.webp") as ImageSourcePropType, monsters: LATE_SNOW_MONSTERS },
  desert1: { ...DESERT, ground: colours.plainsEdges.desert1, field: require("../../../assets/images/plains/mood/field-desert-1.webp") as ImageSourcePropType, monsters: DESERT_MONSTERS },
  desert2: { ...DESERT, ground: colours.plainsEdges.desert2, field: require("../../../assets/images/plains/mood/field-desert-2.webp") as ImageSourcePropType, monsters: DESERT_MONSTERS },
  desert3: { ...DESERT_DUSK, ground: colours.plainsEdges.desert3, field: require("../../../assets/images/plains/mood/field-desert-3.webp") as ImageSourcePropType, monsters: DESERT_DUSK_MONSTERS },
  outpost: { ...OUTPOST, ground: colours.plainsEdges.outpost, field: require("../../../assets/images/plains/mood/field-outpost.webp") as ImageSourcePropType, monsters: {} },
  caverns1: { ...CAVERNS, monsters: {} },
  caverns2: { ...CAVERNS, monsters: {} },
  caverns3: { ...CAVERNS, monsters: {} },
  caverns4: { ...CAVERNS, monsters: {} },
  cavecamp: { ...CAVERNS, monsters: {} },
  temple: { ...CAVERNS, monsters: {} },
  cellar: { ...CAVERNS, monsters: {} },
  quarry: { ...CAVERNS, monsters: {} },
  metro1: { ...METRO, monsters: {} },
  metro2: { ...METRO, monsters: {} },
  metro3: { ...METRO, monsters: {} },
  metro4: { ...METRO, monsters: {} },
  cloudtop: { ...CLOUD_AFTERGLOW, ground: colours.plainsEdges.cloudtop, field: require("../../../assets/images/plains/mood/field-cloudtop.webp") as ImageSourcePropType, monsters: CLOUDTOP_MONSTERS },
  cloudtop2: { ...CLOUD_AFTERGLOW, ground: colours.plainsEdges.cloudtop2, field: require("../../../assets/images/plains/mood/field-cloudtop-2.webp") as ImageSourcePropType, monsters: CLOUDTOP_MONSTERS },
  cloudtop3: { ...CLOUD_AFTERGLOW, ground: colours.plainsEdges.cloudtop3, field: require("../../../assets/images/plains/mood/field-cloudtop-3.webp") as ImageSourcePropType, monsters: CLOUDTOP_MONSTERS },
};
