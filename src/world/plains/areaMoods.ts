import type { ImageSourcePropType } from "react-native";
import type { PlainsMap } from "../../../shared/plains";
import { plains as colours } from "../palette";
import type { Look, MapMood } from "./mapMoods";

const UNDERGROUND = { ...colours.moods.underground, sun: null, ground: null, hazeMost: 0, dusk: false, trees: {} } satisfies Omit<Look, "glows">;

const FOREST: Look = {
  ...colours.moods.forestLight,
  hazeMost: 0.24,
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
  crab: { body: require("../../../assets/images/plains/mood/beach1-crab-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/crab-edge.webp") as ImageSourcePropType },
  pig: { body: require("../../../assets/images/plains/mood/beach1-pig-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/pig-edge.webp") as ImageSourcePropType },
};

const SEA_SUNSET: Look = {
  ...colours.moods.seaSunset,
  hazeMost: 0.26,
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
  "ribboned-pig": { body: require("../../../assets/images/plains/mood/beach2-ribboned-pig-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/ribboned-pig-edge.webp") as ImageSourcePropType },
  lobster: { body: require("../../../assets/images/plains/mood/beach2-lobster-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/lobster-edge.webp") as ImageSourcePropType },
};

const HIGHLAND: Look = {
  ...colours.moods.highlandMorning,
  hazeMost: 0.24,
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
  bat: { body: require("../../../assets/images/plains/mood/ruins-bat-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/bat-edge.webp") as ImageSourcePropType, flies: true },
  skeleton: { body: require("../../../assets/images/plains/mood/ruins-skeleton-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/skeleton-edge.webp") as ImageSourcePropType },
  mummy: { body: require("../../../assets/images/plains/mood/ruins-mummy-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/mummy-edge.webp") as ImageSourcePropType },
  "stone-golem": { body: require("../../../assets/images/plains/mood/ruins-stone-golem-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/stone-golem-edge.webp") as ImageSourcePropType },
  "golem-king": { body: require("../../../assets/images/plains/mood/ruins-golem-king-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/golem-king-edge.webp") as ImageSourcePropType },
  scarab: { body: require("../../../assets/images/plains/mood/ruins-scarab-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/scarab-edge.webp") as ImageSourcePropType },
  gargoyle: { body: require("../../../assets/images/plains/mood/ruins-gargoyle-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/gargoyle-edge.webp") as ImageSourcePropType },
  asp: { body: require("../../../assets/images/plains/mood/ruins-asp-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/asp-edge.webp") as ImageSourcePropType },
};

const LATE_SNOW: Look = {
  ...colours.moods.lateSnow,
  hazeMost: 0.3,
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
  "mountain-goat": { body: require("../../../assets/images/plains/mood/alpine-mountain-goat-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/mountain-goat-edge.webp") as ImageSourcePropType },
  wolf: { body: require("../../../assets/images/plains/mood/alpine-wolf-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/wolf-edge.webp") as ImageSourcePropType },
  eagle: { body: require("../../../assets/images/plains/mood/alpine-eagle-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/eagle-edge.webp") as ImageSourcePropType, flies: true },
};

const DESERT: Look = {
  ...colours.moods.desertHeat,
  hazeMost: 0.32,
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
  scorpion: { body: require("../../../assets/images/plains/mood/desert-scorpion-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/scorpion-edge.webp") as ImageSourcePropType },
  "sand-worm": { body: require("../../../assets/images/plains/mood/desert-sand-worm-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/sand-worm-edge.webp") as ImageSourcePropType },
  vulture: { body: require("../../../assets/images/plains/mood/desert-vulture-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/vulture-edge.webp") as ImageSourcePropType, flies: true },
  tumbleweed: { body: require("../../../assets/images/plains/mood/desert-tumbleweed-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/tumbleweed-edge.webp") as ImageSourcePropType },
  "prickly-pear": { body: require("../../../assets/images/plains/mood/desert-prickly-pear-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/prickly-pear-edge.webp") as ImageSourcePropType },
};

const DESERT_DUSK: Look = {
  ...colours.moods.desertDusk,
  hazeMost: 0.4,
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
  "sand-worm": { body: require("../../../assets/images/plains/mood/desert3-sand-worm-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/sand-worm-edge.webp") as ImageSourcePropType },
  vulture: { body: require("../../../assets/images/plains/mood/desert3-vulture-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/vulture-edge.webp") as ImageSourcePropType, flies: true },
  "dust-devil": { body: require("../../../assets/images/plains/mood/desert3-dust-devil-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/dust-devil-edge.webp") as ImageSourcePropType },
  "sand-wyrm": { body: require("../../../assets/images/plains/mood/desert3-sand-wyrm-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/sand-wyrm-edge.webp") as ImageSourcePropType },
};

const OUTPOST: Look = {
  ...colours.moods.lanternEvening,
  hazeMost: 0.4,
  dusk: true,
  glows: require("../../../assets/images/plains/mood/outpost-glows.webp") as ImageSourcePropType,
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
  glows: require("../../../assets/images/plains/mood/caverns-glows.webp") as ImageSourcePropType,
};

const CAVERNS_MONSTERS: MapMood["monsters"] = {
  "glow-worm": { edge: require("../../../assets/images/plains/mood/glow-worm-edge.webp") as ImageSourcePropType },
  mole: { edge: require("../../../assets/images/plains/mood/mole-edge.webp") as ImageSourcePropType },
  "pale-newt": { edge: require("../../../assets/images/plains/mood/pale-newt-edge.webp") as ImageSourcePropType },
  "crystal-crab": { edge: require("../../../assets/images/plains/mood/crystal-crab-edge.webp") as ImageSourcePropType },
  "boulder-bug": { edge: require("../../../assets/images/plains/mood/boulder-bug-edge.webp") as ImageSourcePropType },
  "cave-wisp": { edge: require("../../../assets/images/plains/mood/cave-wisp-edge.webp") as ImageSourcePropType },
  spiderling: { edge: require("../../../assets/images/plains/mood/spiderling-edge.webp") as ImageSourcePropType },
  glowcap: { edge: require("../../../assets/images/plains/mood/glowcap-edge.webp") as ImageSourcePropType },
  "quartz-tortoise": { edge: require("../../../assets/images/plains/mood/quartz-tortoise-edge.webp") as ImageSourcePropType },
  stalagmite: { edge: require("../../../assets/images/plains/mood/stalagmite-edge.webp") as ImageSourcePropType },
  "crystal-spider": { edge: require("../../../assets/images/plains/mood/crystal-spider-edge.webp") as ImageSourcePropType },
};

const METRO: Look = {
  ...UNDERGROUND,
  glows: require("../../../assets/images/plains/mood/metro-glows.webp") as ImageSourcePropType,
};

const METRO_MONSTERS: MapMood["monsters"] = {
  "tunnel-rat": { edge: require("../../../assets/images/plains/mood/tunnel-rat-edge.webp") as ImageSourcePropType },
  pigeon: { edge: require("../../../assets/images/plains/mood/pigeon-edge.webp") as ImageSourcePropType },
  "mop-bucket": { edge: require("../../../assets/images/plains/mood/mop-bucket-edge.webp") as ImageSourcePropType },
  "lamp-moth": { edge: require("../../../assets/images/plains/mood/lamp-moth-edge.webp") as ImageSourcePropType },
  "drain-eel": { edge: require("../../../assets/images/plains/mood/drain-eel-edge.webp") as ImageSourcePropType },
  "track-cricket": { edge: require("../../../assets/images/plains/mood/track-cricket-edge.webp") as ImageSourcePropType },
  "rust-centipede": { edge: require("../../../assets/images/plains/mood/rust-centipede-edge.webp") as ImageSourcePropType },
  "suitcase-mimic": { edge: require("../../../assets/images/plains/mood/suitcase-mimic-edge.webp") as ImageSourcePropType },
  "clockwork-porter": { edge: require("../../../assets/images/plains/mood/clockwork-porter-edge.webp") as ImageSourcePropType },
  "fuse-sprite": { edge: require("../../../assets/images/plains/mood/fuse-sprite-edge.webp") as ImageSourcePropType },
  "runaway-engine": { edge: require("../../../assets/images/plains/mood/runaway-engine-edge.webp") as ImageSourcePropType },
};

const TEMPLE_MONSTERS: MapMood["monsters"] = {
  crab: { edge: require("../../../assets/images/plains/mood/crab-edge.webp") as ImageSourcePropType },
  snake: { edge: require("../../../assets/images/plains/mood/snake-edge.webp") as ImageSourcePropType },
  skeleton: { edge: require("../../../assets/images/plains/mood/skeleton-edge.webp") as ImageSourcePropType },
  mummy: { edge: require("../../../assets/images/plains/mood/mummy-edge.webp") as ImageSourcePropType },
  "stone-golem": { edge: require("../../../assets/images/plains/mood/stone-golem-edge.webp") as ImageSourcePropType },
  bat: { edge: require("../../../assets/images/plains/mood/bat-edge.webp") as ImageSourcePropType, flies: true },
  "idol-slam": { edge: require("../../../assets/images/plains/mood/idol-slam-edge.webp") as ImageSourcePropType },
  "idol-sweep": { edge: require("../../../assets/images/plains/mood/idol-sweep-edge.webp") as ImageSourcePropType },
  "idol-fire": { edge: require("../../../assets/images/plains/mood/idol-fire-edge.webp") as ImageSourcePropType },
  "idol-frost": { edge: require("../../../assets/images/plains/mood/idol-fire-edge.webp") as ImageSourcePropType },
  "idol-mend": { edge: require("../../../assets/images/plains/mood/idol-fire-edge.webp") as ImageSourcePropType },
  "idol-call": { edge: require("../../../assets/images/plains/mood/idol-call-edge.webp") as ImageSourcePropType },
  "temple-idol": { edge: require("../../../assets/images/plains/mood/temple-idol-edge.webp") as ImageSourcePropType },
  "temple-idol-angry": { edge: require("../../../assets/images/plains/mood/temple-idol-edge.webp") as ImageSourcePropType },
};

const CELLAR_MONSTERS: MapMood["monsters"] = {
  mushroom: { edge: require("../../../assets/images/plains/mood/mushroom-edge.webp") as ImageSourcePropType },
  slime: { edge: require("../../../assets/images/plains/mood/slime-edge.webp") as ImageSourcePropType },
  "horned-mushroom": { edge: require("../../../assets/images/plains/mood/horned-mushroom-edge.webp") as ImageSourcePropType },
  "blue-slime": { edge: require("../../../assets/images/plains/mood/blue-slime-edge.webp") as ImageSourcePropType },
  "cellar-kettle": { edge: require("../../../assets/images/plains/mood/cellar-kettle-edge.webp") as ImageSourcePropType },
};

const QUARRY_MONSTERS: MapMood["monsters"] = {
  "glow-worm": { edge: require("../../../assets/images/plains/mood/glow-worm-edge.webp") as ImageSourcePropType },
  "pale-newt": { edge: require("../../../assets/images/plains/mood/pale-newt-edge.webp") as ImageSourcePropType },
  "crystal-crab": { edge: require("../../../assets/images/plains/mood/crystal-crab-edge.webp") as ImageSourcePropType },
  "boulder-bug": { edge: require("../../../assets/images/plains/mood/boulder-bug-edge.webp") as ImageSourcePropType },
  "cave-wisp": { edge: require("../../../assets/images/plains/mood/cave-wisp-edge.webp") as ImageSourcePropType },
  spiderling: { edge: require("../../../assets/images/plains/mood/spiderling-edge.webp") as ImageSourcePropType },
  "quarry-lantern": { edge: require("../../../assets/images/plains/mood/quarry-lantern-edge.webp") as ImageSourcePropType },
  "quarry-lantern-blue": { edge: require("../../../assets/images/plains/mood/quarry-lantern-edge.webp") as ImageSourcePropType },
};

const CLOUD_AFTERGLOW: Look = {
  ...colours.moods.cloudAfterglow,
  hazeMost: 0.3,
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
  "cloud-lamb": { body: require("../../../assets/images/plains/mood/cloudtop-cloud-lamb-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/cloud-lamb-edge.webp") as ImageSourcePropType },
  "sky-ray": { body: require("../../../assets/images/plains/mood/cloudtop-sky-ray-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/sky-ray-edge.webp") as ImageSourcePropType },
  thunderhead: { body: require("../../../assets/images/plains/mood/cloudtop-thunderhead-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/thunderhead-edge.webp") as ImageSourcePropType },
  "sky-jelly": { body: require("../../../assets/images/plains/mood/cloudtop-sky-jelly-body.webp") as ImageSourcePropType, edge: require("../../../assets/images/plains/mood/sky-jelly-edge.webp") as ImageSourcePropType },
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
  mountains2: { ...LATE_SNOW, boldBirds: true, field: require("../../../assets/images/plains/mood/field-mountains-2.webp") as ImageSourcePropType, monsters: LATE_SNOW_MONSTERS },
  desert1: { ...DESERT, field: require("../../../assets/images/plains/mood/field-desert-1.webp") as ImageSourcePropType, monsters: DESERT_MONSTERS },
  desert2: { ...DESERT, field: require("../../../assets/images/plains/mood/field-desert-2.webp") as ImageSourcePropType, monsters: DESERT_MONSTERS },
  desert3: { ...DESERT_DUSK, field: require("../../../assets/images/plains/mood/field-desert-3.webp") as ImageSourcePropType, monsters: DESERT_DUSK_MONSTERS },
  outpost: { ...OUTPOST, field: require("../../../assets/images/plains/mood/field-outpost.webp") as ImageSourcePropType, monsters: {} },
  caverns1: { ...CAVERNS, monsters: CAVERNS_MONSTERS },
  caverns2: { ...CAVERNS, monsters: CAVERNS_MONSTERS },
  caverns3: { ...CAVERNS, monsters: CAVERNS_MONSTERS },
  caverns4: { ...CAVERNS, monsters: CAVERNS_MONSTERS },
  cavecamp: { ...CAVERNS, monsters: {} },
  temple: { ...CAVERNS, monsters: TEMPLE_MONSTERS },
  cellar: { ...CAVERNS, monsters: CELLAR_MONSTERS },
  quarry: { ...CAVERNS, monsters: QUARRY_MONSTERS },
  metro1: { ...METRO, monsters: METRO_MONSTERS },
  metro2: { ...METRO, monsters: METRO_MONSTERS },
  metro3: { ...METRO, monsters: METRO_MONSTERS },
  metro4: { ...METRO, monsters: METRO_MONSTERS },
  cloudtop: { ...CLOUD_AFTERGLOW, field: require("../../../assets/images/plains/mood/field-cloudtop.webp") as ImageSourcePropType, monsters: CLOUDTOP_MONSTERS },
};
