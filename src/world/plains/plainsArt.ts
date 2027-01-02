import type { ImageSourcePropType } from "react-native";
import { areaOf, isMiniKind, MINI_BOSSES, PLAINS, PLAINS_MAPS, type MiniKind, type MonsterKind, type PlainsMap, type SpoilId, type TreeKind } from "@shared/plains";
import type { Picture } from "./litSheets";
import { TREE_HALF } from "./treeSize";

/**
 * Where a monster's eyes are in its picture, for a dark map's glowing eyes (Dark.tsx): their middle as shares of the
 * picture's width and height from its top left, and how far each is from that middle as a share of its width (0 for
 * one eye). Without it, two eyes a little above the picture's middle.
 */
export type EyeSpot = { x: number; y: number; gap: number };

type MonsterArt = { source: Picture; dying: Picture; aspect: number; width: number; flying?: ImageSourcePropType; flyingWidth?: number; eyes?: EyeSpot; /** Under ground (the mole): its mound. */ buried?: ImageSourcePropType; /** Curled up for its roll (the boulder bug). */ curled?: ImageSourcePropType; sealed?: ImageSourcePropType };

const SNAIL_ASPECT = 229 / 256;

const PACKED_SHEETS = {
  bagpipe: require("../../../assets/images/plains/bagpipe-sheet.png") as ImageSourcePropType,
  canopic_jar: require("../../../assets/images/plains/canopic-jar-sheet.png") as ImageSourcePropType,
  jackal: require("../../../assets/images/plains/jackal-sheet.png") as ImageSourcePropType,
  snow_fox: require("../../../assets/images/plains/snow-fox-sheet.png") as ImageSourcePropType,
  antlion: require("../../../assets/images/plains/antlion-sheet.png") as ImageSourcePropType,
  pangolin: require("../../../assets/images/plains/pangolin-sheet.png") as ImageSourcePropType,
  cave_toad: require("../../../assets/images/plains/cave-toad-sheet.png") as ImageSourcePropType,
  wildcat: require("../../../assets/images/plains/wildcat-sheet.png") as ImageSourcePropType,
  marmot: require("../../../assets/images/plains/marmot-sheet.png") as ImageSourcePropType,
  firefly: require("../../../assets/images/plains/firefly-sheet.png") as ImageSourcePropType,
  cave_slug: require("../../../assets/images/plains/cave-slug-sheet.png") as ImageSourcePropType,
  raccoon: require("../../../assets/images/plains/raccoon-sheet.png") as ImageSourcePropType,
  sky_snail: require("../../../assets/images/plains/sky-snail-sheet.png") as ImageSourcePropType,
  ice_beetle: require("../../../assets/images/plains/ice-beetle-sheet.png") as ImageSourcePropType,
  spanner_crab: require("../../../assets/images/plains/spanner-crab-sheet.png") as ImageSourcePropType,
  sky_koi: require("../../../assets/images/plains/sky-koi-sheet.png") as ImageSourcePropType,
  squirrel: require("../../../assets/images/plains/squirrel-sheet.png") as ImageSourcePropType,
  ushabti: require("../../../assets/images/plains/ushabti-sheet.png") as ImageSourcePropType,
  ptarmigan: require("../../../assets/images/plains/ptarmigan-sheet.png") as ImageSourcePropType,
  snow_yak: require("../../../assets/images/plains/snow-yak-sheet.png") as ImageSourcePropType,
};
const packed = (sheet: ImageSourcePropType, of: string) => ({ source: { sheet, part: "standing", of }, dying: { sheet, part: "dying", of } }) as const;
const packedSpoil = (sheet: ImageSourcePropType, of: string): Picture => ({ sheet, part: "spoil", of });

type MiniOf = keyof typeof MINI_BOSSES;
type ListedKind = Exclude<MonsterKind, MiniKind>;

const LISTED_ART: Record<ListedKind, MonsterArt> = {
  "green-snail": {
    source: require("../../../assets/images/plains/lit/green-snail.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/lit/green-snail-dying.png") as ImageSourcePropType,
    aspect: SNAIL_ASPECT,
    width: 0.8,
  },
  sprout: {
    source: require("../../../assets/images/plains/sprout.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/sprout-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 0.86,
  },
  "blue-snail": {
    source: require("../../../assets/images/plains/lit/blue-snail.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/lit/blue-snail-dying.png") as ImageSourcePropType,
    aspect: SNAIL_ASPECT,
    width: 0.85,
  },
  ladybug: {
    source: require("../../../assets/images/plains/ladybug.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/ladybug-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 0.85,
  },
  "red-snail": {
    source: require("../../../assets/images/plains/lit/red-snail.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/lit/red-snail-dying.png") as ImageSourcePropType,
    aspect: SNAIL_ASPECT,
    width: 0.9,
  },
  hedgehog: {
    source: require("../../../assets/images/plains/hedgehog.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/hedgehog-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 0.95,
  },
  stump: {
    source: require("../../../assets/images/plains/stump.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/stump-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.05,
  },
  "leaf-pile": {
    source: require("../../../assets/images/plains/leaf-pile.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/leaf-pile-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
  },
  mushroom: {
    source: require("../../../assets/images/plains/mushroom.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/mushroom-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.0,
  },
  pinecone: {
    source: require("../../../assets/images/plains/pinecone.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/pinecone-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.05,
  },
  slime: {
    source: require("../../../assets/images/plains/slime.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/slime-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.05,
  },
  "horned-mushroom": {
    source: require("../../../assets/images/plains/horned-mushroom.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/horned-mushroom-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.1,
  },
  "blue-slime": {
    source: require("../../../assets/images/plains/blue-slime.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/blue-slime-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.12,
  },
  monkey: {
    source: require("../../../assets/images/plains/monkey.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/monkey-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.1,
  },
  "tree-frog": {
    source: require("../../../assets/images/plains/tree-frog.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/tree-frog-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.05,
  },
  snake: {
    source: require("../../../assets/images/plains/snake.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/snake-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.15,
  },
  crab: {
    source: require("../../../assets/images/plains/crab.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/crab-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.0,
  },
  pig: {
    source: require("../../../assets/images/plains/pig.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/pig-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.1,
  },
  "ribboned-pig": {
    source: require("../../../assets/images/plains/ribboned-pig.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/ribboned-pig-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.12,
  },
  lobster: {
    source: require("../../../assets/images/plains/lobster.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/lobster-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.2,
  },
  deer: {
    source: require("../../../assets/images/plains/deer.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/deer-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.25,
  },
  boar: {
    source: require("../../../assets/images/plains/boar.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/boar-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.15,
  },
  hawk: {
    source: require("../../../assets/images/plains/hawk.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/hawk-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 0.9,
    flying: require("../../../assets/images/plains/hawk-flying.png") as ImageSourcePropType,
    flyingWidth: 1.3,
  },
  bull: {
    source: require("../../../assets/images/plains/bull.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/bull-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.5,
  },
  "giant-snail": {
    source: require("../../../assets/images/plains/giant-snail.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/giant-snail-dying.png") as ImageSourcePropType,
    aspect: 490 / 512,
    width: 1.9,
  },
  "giant-monkey": {
    source: require("../../../assets/images/plains/giant-monkey.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/giant-monkey-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.2,
  },
  "giant-bull": {
    source: require("../../../assets/images/plains/giant-bull.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/giant-bull-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.2,
  },
  bat: {
    source: require("../../../assets/images/plains/bat.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/bat-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 0.85,
    flying: require("../../../assets/images/plains/bat-flying.png") as ImageSourcePropType,
    flyingWidth: 1.3,
  },
  skeleton: {
    source: require("../../../assets/images/plains/skeleton.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/skeleton-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.15,
    eyes: { x: 0.41, y: 0.31, gap: 0.076 },
  },
  mummy: {
    source: require("../../../assets/images/plains/mummy.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/mummy-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.2,
    eyes: { x: 0.54, y: 0.35, gap: 0 },
  },
  "stone-golem": {
    source: require("../../../assets/images/plains/stone-golem.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/lit/stone-golem-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.55,
    eyes: { x: 0.384, y: 0.36, gap: 0.05 },
  },
  "golem-king": {
    source: require("../../../assets/images/plains/golem-king.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/golem-king-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.4,
  },
  "mountain-goat": {
    source: require("../../../assets/images/plains/mountain-goat.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/mountain-goat-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.35,
  },
  wolf: {
    source: require("../../../assets/images/plains/wolf.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/wolf-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
  },
  eagle: {
    source: require("../../../assets/images/plains/eagle.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/eagle-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.1,
    flying: require("../../../assets/images/plains/eagle-flying.png") as ImageSourcePropType,
    flyingWidth: 1.7,
  },
  pigeon: {
    source: require("../../../assets/images/plains/pigeon.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/pigeon-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.15,
  },
  "mop-bucket": {
    source: require("../../../assets/images/plains/mop-bucket.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/mop-bucket-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.45,
  },
  "sky-jelly": {
    source: require("../../../assets/images/plains/sky-jelly.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/sky-jelly-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.5,
  },
  scarab: {
    source: require("../../../assets/images/plains/scarab.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/scarab-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.05,
  },
  gargoyle: {
    source: require("../../../assets/images/plains/gargoyle.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/gargoyle-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.2,
  },
  asp: {
    source: require("../../../assets/images/plains/asp.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/asp-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.15,
  },
  bagpipe: {
    ...packed(PACKED_SHEETS.bagpipe, "bagpipe"),
    aspect: 1,
    width: 1.15,
  },
  "canopic-jar": {
    ...packed(PACKED_SHEETS.canopic_jar, "canopic-jar"),
    aspect: 1,
    width: 1.05,
  },
  jackal: {
    ...packed(PACKED_SHEETS.jackal, "jackal"),
    aspect: 1,
    width: 1.2,
  },
  "snow-fox": {
    ...packed(PACKED_SHEETS.snow_fox, "snow-fox"),
    aspect: 1,
    width: 1.15,
  },
  antlion: {
    ...packed(PACKED_SHEETS.antlion, "antlion"),
    aspect: 1,
    width: 1.1,
  },
  pangolin: {
    ...packed(PACKED_SHEETS.pangolin, "pangolin"),
    aspect: 1,
    width: 1.35,
  },
  "cave-toad": {
    ...packed(PACKED_SHEETS.cave_toad, "cave-toad"),
    aspect: 1,
    width: 1.3,
  },
  wildcat: {
    ...packed(PACKED_SHEETS.wildcat, "wildcat"),
    aspect: 1,
    width: 1.2,
  },
  marmot: {
    ...packed(PACKED_SHEETS.marmot, "marmot"),
    aspect: 1,
    width: 1.1,
  },
  firefly: {
    ...packed(PACKED_SHEETS.firefly, "firefly"),
    aspect: 1,
    width: 1.35,
  },
  "cave-slug": {
    ...packed(PACKED_SHEETS.cave_slug, "cave-slug"),
    aspect: 1,
    width: 1.3,
  },
  raccoon: {
    ...packed(PACKED_SHEETS.raccoon, "raccoon"),
    aspect: 1,
    width: 1.4,
  },
  "sky-snail": {
    ...packed(PACKED_SHEETS.sky_snail, "sky-snail"),
    aspect: 1,
    width: 1.6,
  },
  "ice-beetle": {
    ...packed(PACKED_SHEETS.ice_beetle, "ice-beetle"),
    aspect: 1,
    width: 1.35,
  },
  "spanner-crab": {
    ...packed(PACKED_SHEETS.spanner_crab, "spanner-crab"),
    aspect: 1,
    width: 1.45,
  },
  "sky-koi": {
    ...packed(PACKED_SHEETS.sky_koi, "sky-koi"),
    aspect: 1,
    width: 1.9,
  },
  squirrel: {
    ...packed(PACKED_SHEETS.squirrel, "squirrel"),
    aspect: 1,
    width: 1.25,
  },
  ushabti: {
    ...packed(PACKED_SHEETS.ushabti, "ushabti"),
    aspect: 1,
    width: 1.3,
  },
  ptarmigan: {
    ...packed(PACKED_SHEETS.ptarmigan, "ptarmigan"),
    aspect: 1,
    width: 1.25,
  },
  "snow-yak": {
    ...packed(PACKED_SHEETS.snow_yak, "snow-yak"),
    aspect: 1,
    width: 1.7,
  },
  tumbleweed: {
    source: require("../../../assets/images/plains/tumbleweed.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/tumbleweed-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.2,
  },
  glowcap: {
    source: require("../../../assets/images/plains/glowcap.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/glowcap-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.2,
    eyes: { x: 0.35, y: 0.62, gap: 0.08 },
  },
  "prickly-pear": {
    source: require("../../../assets/images/plains/prickly-pear.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/prickly-pear-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.25,
  },
  "quartz-tortoise": {
    source: require("../../../assets/images/plains/quartz-tortoise.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/quartz-tortoise-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.35,
    eyes: { x: 0.16, y: 0.51, gap: 0.087 },
  },
  "dust-devil": {
    source: require("../../../assets/images/plains/dust-devil.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/dust-devil-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
  },
  stalagmite: {
    source: require("../../../assets/images/plains/stalagmite.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/stalagmite-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
    eyes: { x: 0.435, y: 0.49, gap: 0.075 },
  },
  thistle: {
    source: require("../../../assets/images/plains/thistle.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/thistle-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.15,
  },
  haggis: {
    source: require("../../../assets/images/plains/haggis.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/haggis-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.1,
  },
  cairn: {
    source: require("../../../assets/images/plains/cairn.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/cairn-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.1,
  },
  "snow-penguin": {
    source: require("../../../assets/images/plains/snow-penguin.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/snow-penguin-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.15,
  },
  snowman: {
    source: require("../../../assets/images/plains/snowman.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/snowman-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.45,
  },
  yeti: {
    source: require("../../../assets/images/plains/yeti.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/yeti-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.6,
  },
  "great-yeti": {
    source: require("../../../assets/images/plains/great-yeti.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/great-yeti-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.6,
  },
  scorpion: {
    source: require("../../../assets/images/plains/scorpion.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/scorpion-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
  },
  "sand-worm": {
    source: require("../../../assets/images/plains/sand-worm.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/sand-worm-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.35,
  },
  vulture: {
    source: require("../../../assets/images/plains/vulture.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/vulture-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.15,
    flying: require("../../../assets/images/plains/vulture-flying.png") as ImageSourcePropType,
    flyingWidth: 1.7,
  },
  "sand-wyrm": {
    source: require("../../../assets/images/plains/sand-wyrm.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/sand-wyrm-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.7,
  },
  "glow-worm": {
    source: require("../../../assets/images/plains/glow-worm.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/glow-worm-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
  },
  // Stand-ins drawn by scripts/plains-cave-art.mjs until The Caverns 2's and 3's painted art comes.
  mole: {
    source: require("../../../assets/images/plains/mole.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/mole-dying.png") as ImageSourcePropType,
    buried: require("../../../assets/images/plains/mole-mound.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.2,
    // Measured from mole.png: one eye just behind the star nose, the other on the cheek.
    eyes: { x: 0.31, y: 0.31, gap: 0.105 },
  },
  "pale-newt": {
    source: require("../../../assets/images/plains/pale-newt.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/pale-newt-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
    eyes: { x: 0.18, y: 0.68, gap: 0 },
  },
  "crystal-crab": {
    source: require("../../../assets/images/plains/crystal-crab.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/crystal-crab-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
    eyes: { x: 0.5, y: 0.5, gap: 0.09 },
  },
  "boulder-bug": {
    source: require("../../../assets/images/plains/boulder-bug.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/boulder-bug-dying.png") as ImageSourcePropType,
    curled: require("../../../assets/images/plains/boulder-bug-curled.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.5,
    eyes: { x: 0.5, y: 0.74, gap: 0.07 },
  },
  "cave-wisp": {
    source: require("../../../assets/images/plains/cave-wisp.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/cave-wisp-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
  },
  spiderling: {
    source: require("../../../assets/images/plains/spiderling.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/spiderling-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.4,
  },
  "crystal-spider": {
    source: require("../../../assets/images/plains/crystal-spider.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/crystal-spider-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 3.4,
    // Measured from crystal-spider.png: its two big red eyes, low on the face under the crystals.
    eyes: { x: 0.5, y: 0.68, gap: 0.064 },
  },
  // A stand-in drawn by scripts/plains-metro-art.mjs until The Metro's painted art comes.
  "tunnel-rat": {
    source: require("../../../assets/images/plains/tunnel-rat.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/tunnel-rat-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.3,
    eyes: { x: 0.27, y: 0.66, gap: 0 },
  },
  "lamp-moth": {
    source: require("../../../assets/images/plains/lamp-moth.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/lamp-moth-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.4,
  },
  // Out of its grate it lies on the floor; in it, only its eyes show over the bars (`buried`).
  "drain-eel": {
    source: require("../../../assets/images/plains/drain-eel.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/drain-eel-dying.png") as ImageSourcePropType,
    buried: require("../../../assets/images/plains/drain-eel-eyes.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.6,
  },
  "track-cricket": {
    source: require("../../../assets/images/plains/track-cricket.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/track-cricket-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.5,
  },
  "rust-centipede": {
    source: require("../../../assets/images/plains/rust-centipede.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/rust-centipede-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.8,
  },
  "suitcase-mimic": {
    source: require("../../../assets/images/plains/suitcase-mimic.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/suitcase-mimic-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.5,
  },
  "clockwork-porter": {
    source: require("../../../assets/images/plains/clockwork-porter.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/clockwork-porter-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.7,
  },
  "fuse-sprite": {
    source: require("../../../assets/images/plains/fuse-sprite.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/fuse-sprite-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.2,
  },
  "cloud-lamb": {
    source: require("../../../assets/images/plains/cloud-lamb.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/cloud-lamb-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.7,
  },
  "sky-ray": {
    source: require("../../../assets/images/plains/sky-ray.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/sky-ray-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.9,
  },
  thunderhead: {
    source: require("../../../assets/images/plains/thunderhead.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/thunderhead-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.7,
  },
  "runaway-engine": {
    source: require("../../../assets/images/plains/runaway-engine.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/runaway-engine-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 3.6,
  },
  "paper-dragon": {
    source: require("../../../assets/images/plains/paper-dragon.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/paper-dragon-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 3.2,
  },
  "blossom-hare": {
    source: require("../../../assets/images/plains/blossom-hare.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/blossom-hare-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.25,
  },
  "stray-kite": {
    source: require("../../../assets/images/plains/stray-kite.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/stray-kite-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.45,
  },
  "lantern-keeper": {
    source: require("../../../assets/images/plains/lantern-keeper.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/lantern-keeper-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.35,
  },
  "drum-panda": {
    source: require("../../../assets/images/plains/drum-panda.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/drum-panda-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.5,
  },
  "paper-parasol": {
    source: require("../../../assets/images/plains/paper-parasol.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/paper-parasol-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.5,
  },
  dango: {
    source: require("../../../assets/images/plains/dango.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/dango-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.75,
  },
  "tile-gecko": {
    source: require("../../../assets/images/plains/tile-gecko.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/tile-gecko-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.55,
  },
  "petal-mantis": {
    source: require("../../../assets/images/plains/petal-mantis.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/petal-mantis-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 1.65,
  },
  "idol-slam": {
    source: require("../../../assets/images/plains/idol-slam.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/idol-slam-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.2,
  },
  "idol-sweep": {
    source: require("../../../assets/images/plains/idol-sweep.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/idol-sweep-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.2,
  },
  "idol-fire": {
    source: require("../../../assets/images/plains/idol-fire.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/idol-fire-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.2,
  },
  "idol-frost": {
    source: require("../../../assets/images/plains/idol-frost.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/idol-frost-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.2,
  },
  "idol-mend": {
    source: require("../../../assets/images/plains/idol-mend.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/idol-mend-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.2,
  },
  "idol-call": {
    source: require("../../../assets/images/plains/idol-call.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/idol-call-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 2.2,
  },
  "temple-idol": {
    source: require("../../../assets/images/plains/temple-idol.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/temple-idol-dying.png") as ImageSourcePropType,
    sealed: require("../../../assets/images/plains/temple-idol-asleep.png") as ImageSourcePropType,
    aspect: 1,
    width: 4,
  },
  "temple-idol-angry": {
    source: require("../../../assets/images/plains/temple-idol-angry.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/temple-idol-angry-dying.png") as ImageSourcePropType,
    aspect: 1,
    width: 4.2,
  },
  "cellar-kettle": {
    source: require("../../../assets/images/plains/cellar-kettle.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/cellar-kettle-dying.png") as ImageSourcePropType,
    sealed: require("../../../assets/images/plains/cellar-kettle-shut.png") as ImageSourcePropType,
    aspect: 1,
    width: 3.4,
  },
  "quarry-lantern": {
    source: require("../../../assets/images/plains/quarry-lantern.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/quarry-lantern-dying.png") as ImageSourcePropType,
    sealed: require("../../../assets/images/plains/quarry-lantern-shut.png") as ImageSourcePropType,
    aspect: 1,
    width: 4,
  },
  "quarry-lantern-blue": {
    source: require("../../../assets/images/plains/quarry-lantern-blue.png") as ImageSourcePropType,
    dying: require("../../../assets/images/plains/quarry-lantern-dying.png") as ImageSourcePropType,
    sealed: require("../../../assets/images/plains/quarry-lantern-shut.png") as ImageSourcePropType,
    aspect: 1,
    width: 4.2,
  },
};

/** The Beach has no final boss: its mini bosses are measured against The Forest's, which it opens off. */
const BOSS_AREA: Partial<Record<string, string>> = { beach: "forest", cloudtop: "mountains" };
/** The final boss a mini boss is kept smaller than: the one of its own area. */
export const areaBossOf = (of: MiniOf): ListedKind => {
  const own = areaOf(MINI_BOSSES[of].map);
  const area = BOSS_AREA[own] ?? own;
  const boss = PLAINS_MAPS.map((map) => (areaOf(map) === area ? PLAINS[map].boss?.kind : undefined)).find((kind) => kind !== undefined);
  if (!boss || isMiniKind(boss)) throw new Error(`No final boss in ${area}`);
  return boss;
};
/** A mini boss is drawn halfway between its monster and its area's final boss (Daniel, 25 Dec 2026), on the wing as well. */
const miniArt = (of: MiniOf): MonsterArt => {
  const art = LISTED_ART[of];
  const boss = LISTED_ART[areaBossOf(of)].width;
  return { ...art, width: (art.width + boss) / 2, ...(art.flyingWidth ? { flyingWidth: (art.flyingWidth + boss) / 2 } : {}) };
};

/** A mini boss is its monster's own pictures, bigger. */
export const MONSTER_ART = {
  ...LISTED_ART,
  ...Object.fromEntries((Object.keys(MINI_BOSSES) as MiniOf[]).map((of) => [`big-${of}`, miniArt(of)])),
} as Record<MonsterKind, MonsterArt>;

export const SPOIL_ASPECT = 139 / 160;

export const SPOIL_ART: Record<SpoilId, Picture> = {
  "pipe-reed": packedSpoil(PACKED_SHEETS.bagpipe, "bagpipe"),
  "painted-shard": packedSpoil(PACKED_SHEETS.canopic_jar, "canopic-jar"),
  "gold-collar": packedSpoil(PACKED_SHEETS.jackal, "jackal"),
  "frost-tuft": packedSpoil(PACKED_SHEETS.snow_fox, "snow-fox"),
  "antlion-jaw": packedSpoil(PACKED_SHEETS.antlion, "antlion"),
  "pangolin-scale": packedSpoil(PACKED_SHEETS.pangolin, "pangolin"),
  "toad-spawn": packedSpoil(PACKED_SHEETS.cave_toad, "cave-toad"),
  "wool-ball": packedSpoil(PACKED_SHEETS.wildcat, "wildcat"),
  edelweiss: packedSpoil(PACKED_SHEETS.marmot, "marmot"),
  "wing-case": packedSpoil(PACKED_SHEETS.firefly, "firefly"),
  "cave-moss": packedSpoil(PACKED_SHEETS.cave_slug, "cave-slug"),
  "bottle-cap": packedSpoil(PACKED_SHEETS.raccoon, "raccoon"),
  "rain-pearl": packedSpoil(PACKED_SHEETS.sky_snail, "sky-snail"),
  "frost-shell": packedSpoil(PACKED_SHEETS.ice_beetle, "ice-beetle"),
  "rusty-bolt": packedSpoil(PACKED_SHEETS.spanner_crab, "spanner-crab"),
  "koi-scale": packedSpoil(PACKED_SHEETS.sky_koi, "sky-koi"),
  acorn: packedSpoil(PACKED_SHEETS.squirrel, "squirrel"),
  "faience-bead": packedSpoil(PACKED_SHEETS.ushabti, "ushabti"),
  "white-feather": packedSpoil(PACKED_SHEETS.ptarmigan, "ptarmigan"),
  "yak-wool": packedSpoil(PACKED_SHEETS.snow_yak, "snow-yak"),
  "green-snail-shell": require("../../../assets/images/plains/green-snail-shell.png") as ImageSourcePropType,
  "sprout-leaf": require("../../../assets/images/plains/sprout-leaf.png") as ImageSourcePropType,
  "spotted-wing": require("../../../assets/images/plains/spotted-wing.png") as ImageSourcePropType,
  "hedgehog-quill": require("../../../assets/images/plains/hedgehog-quill.png") as ImageSourcePropType,
  "autumn-leaf": require("../../../assets/images/plains/autumn-leaf.png") as ImageSourcePropType,
  "blue-snail-shell": require("../../../assets/images/plains/blue-snail-shell.png") as ImageSourcePropType,
  "red-snail-shell": require("../../../assets/images/plains/red-snail-shell.png") as ImageSourcePropType,
  "tree-branch": require("../../../assets/images/plains/tree-branch.png") as ImageSourcePropType,
  "mushroom-cap": require("../../../assets/images/plains/mushroom-cap.png") as ImageSourcePropType,
  "pine-nut": require("../../../assets/images/plains/pine-nut.png") as ImageSourcePropType,
  "lily-pad": require("../../../assets/images/plains/lily-pad.png") as ImageSourcePropType,
  "slime-gel": require("../../../assets/images/plains/slime-gel.png") as ImageSourcePropType,
  "mushroom-horn": require("../../../assets/images/plains/mushroom-horn.png") as ImageSourcePropType,
  "blue-slime-gel": require("../../../assets/images/plains/blue-slime-gel.png") as ImageSourcePropType,
  banana: require("../../../assets/images/plains/banana.png") as ImageSourcePropType,
  "snake-skin": require("../../../assets/images/plains/snake-skin.png") as ImageSourcePropType,
  "crab-claw": require("../../../assets/images/plains/crab-claw.png") as ImageSourcePropType,
  truffle: require("../../../assets/images/plains/truffle.png") as ImageSourcePropType,
  "pink-ribbon": require("../../../assets/images/plains/pink-ribbon.png") as ImageSourcePropType,
  "lobster-tail": require("../../../assets/images/plains/lobster-tail.png") as ImageSourcePropType,
  antler: require("../../../assets/images/plains/antler.png") as ImageSourcePropType,
  "boar-tusk": require("../../../assets/images/plains/boar-tusk.png") as ImageSourcePropType,
  "hawk-feather": require("../../../assets/images/plains/hawk-feather.png") as ImageSourcePropType,
  "bull-horn": require("../../../assets/images/plains/bull-horn.png") as ImageSourcePropType,
  "bat-wing": require("../../../assets/images/plains/bat-wing.png") as ImageSourcePropType,
  "old-bone": require("../../../assets/images/plains/old-bone.png") as ImageSourcePropType,
  "linen-wrap": require("../../../assets/images/plains/linen-wrap.png") as ImageSourcePropType,
  "golem-core": require("../../../assets/images/plains/golem-core.png") as ImageSourcePropType,
  "goat-horn": require("../../../assets/images/plains/goat-horn.png") as ImageSourcePropType,
  "wolf-pelt": require("../../../assets/images/plains/wolf-pelt.png") as ImageSourcePropType,
  "eagle-talon": require("../../../assets/images/plains/eagle-talon.png") as ImageSourcePropType,
  "scarab-shell": require("../../../assets/images/plains/scarab-shell.png") as ImageSourcePropType,
  "stone-horn": require("../../../assets/images/plains/stone-horn.png") as ImageSourcePropType,
  "asp-fang": require("../../../assets/images/plains/asp-fang.png") as ImageSourcePropType,
  "grey-feather": require("../../../assets/images/plains/grey-feather.png") as ImageSourcePropType,
  "mop-head": require("../../../assets/images/plains/mop-head.png") as ImageSourcePropType,
  "jelly-tendril": require("../../../assets/images/plains/jelly-tendril.png") as ImageSourcePropType,
  "dry-twig": require("../../../assets/images/plains/dry-twig.png") as ImageSourcePropType,
  "glow-spores": require("../../../assets/images/plains/glow-spores.png") as ImageSourcePropType,
  "cactus-fruit": require("../../../assets/images/plains/cactus-fruit.png") as ImageSourcePropType,
  amethyst: require("../../../assets/images/plains/amethyst.png") as ImageSourcePropType,
  "desert-glass": require("../../../assets/images/plains/desert-glass.png") as ImageSourcePropType,
  "cave-pearl": require("../../../assets/images/plains/cave-pearl.png") as ImageSourcePropType,
  "thistle-burr": require("../../../assets/images/plains/thistle-burr.png") as ImageSourcePropType,
  oatcake: require("../../../assets/images/plains/oatcake.png") as ImageSourcePropType,
  "mossy-pebble": require("../../../assets/images/plains/mossy-pebble.png") as ImageSourcePropType,
  "frozen-fish": require("../../../assets/images/plains/frozen-fish.png") as ImageSourcePropType,
  "carrot-nose": require("../../../assets/images/plains/carrot-nose.png") as ImageSourcePropType,
  "yeti-fur": require("../../../assets/images/plains/yeti-fur.png") as ImageSourcePropType,
  "scorpion-stinger": require("../../../assets/images/plains/scorpion-stinger.png") as ImageSourcePropType,
  "worm-tooth": require("../../../assets/images/plains/worm-tooth.png") as ImageSourcePropType,
  "vulture-talon": require("../../../assets/images/plains/vulture-talon.png") as ImageSourcePropType,
  "glow-sac": require("../../../assets/images/plains/glow-sac.png") as ImageSourcePropType,
  "mole-claw": require("../../../assets/images/plains/mole-claw.png") as ImageSourcePropType,
  "newt-tail": require("../../../assets/images/plains/newt-tail.png") as ImageSourcePropType,
  "crystal-shard": require("../../../assets/images/plains/crystal-shard.png") as ImageSourcePropType,
  "bug-plate": require("../../../assets/images/plains/bug-plate.png") as ImageSourcePropType,
  "wisp-ember": require("../../../assets/images/plains/wisp-ember.png") as ImageSourcePropType,
  "spider-silk": require("../../../assets/images/plains/spider-silk.png") as ImageSourcePropType,
  "chewed-ticket": require("../../../assets/images/plains/chewed-ticket.png") as ImageSourcePropType,
  "moth-dust": require("../../../assets/images/plains/moth-dust.png") as ImageSourcePropType,
  "eel-fin": require("../../../assets/images/plains/eel-fin.png") as ImageSourcePropType,
  "cricket-wing": require("../../../assets/images/plains/cricket-wing.png") as ImageSourcePropType,
  "rusty-segment": require("../../../assets/images/plains/rusty-segment.png") as ImageSourcePropType,
  "odd-boot": require("../../../assets/images/plains/odd-boot.png") as ImageSourcePropType,
  "brass-cog": require("../../../assets/images/plains/brass-cog.png") as ImageSourcePropType,
  "spark-coil": require("../../../assets/images/plains/spark-coil.png") as ImageSourcePropType,
  "cloud-wool": require("../../../assets/images/plains/cloud-wool.png") as ImageSourcePropType,
  "silver-fin": require("../../../assets/images/plains/silver-fin.png") as ImageSourcePropType,
  "bottled-thunder": require("../../../assets/images/plains/bottled-thunder.png") as ImageSourcePropType,
  "engine-whistle": require("../../../assets/images/plains/engine-whistle.png") as ImageSourcePropType,
  "blossom-tuft": require("../../../assets/images/plains/blossom-tuft.png") as ImageSourcePropType,
  "kite-ribbon": require("../../../assets/images/plains/kite-ribbon.png") as ImageSourcePropType,
  "lantern-wick": require("../../../assets/images/plains/lantern-wick.png") as ImageSourcePropType,
  "drum-skin": require("../../../assets/images/plains/drum-skin.png") as ImageSourcePropType,
  "oiled-paper": require("../../../assets/images/plains/oiled-paper.png") as ImageSourcePropType,
  "rice-dumpling": require("../../../assets/images/plains/rice-dumpling.png") as ImageSourcePropType,
  "roof-tile": require("../../../assets/images/plains/roof-tile.png") as ImageSourcePropType,
  "petal-blade": require("../../../assets/images/plains/petal-blade.png") as ImageSourcePropType,
};

export const SUGAR_CUBE = require("../../../assets/images/plains/cellar-sugar.png") as ImageSourcePropType;
export const LIT_LAMP = require("../../../assets/images/plains/quarry-lamp.png") as ImageSourcePropType;

export const FOOT_SHADE = require("../../../assets/images/plains/foot-shade.png") as ImageSourcePropType;
export const SUN_SHADE = require("../../../assets/images/plains/sun-shade.png") as ImageSourcePropType;

export const FIELD_ART: Record<PlainsMap, ImageSourcePropType> = {
  plains1: require("../../../assets/images/plains/lit/field-plains-1.jpg") as ImageSourcePropType,
  plains2: require("../../../assets/images/plains/lit/field-plains-2.jpg") as ImageSourcePropType,
  plains3: require("../../../assets/images/plains/lit/field-plains-3.jpg") as ImageSourcePropType,
  forest1: require("../../../assets/images/plains/lit/field-forest-1.jpg") as ImageSourcePropType,
  forest2: require("../../../assets/images/plains/lit/field-forest-2.jpg") as ImageSourcePropType,
  forest3: require("../../../assets/images/plains/lit/field-forest-3.jpg") as ImageSourcePropType,
  beach1: require("../../../assets/images/plains/lit/field-beach-1.jpg") as ImageSourcePropType,
  beach2: require("../../../assets/images/plains/lit/field-beach-2.jpg") as ImageSourcePropType,
  highlands1: require("../../../assets/images/plains/lit/field-highlands-1.jpg") as ImageSourcePropType,
  highlands2: require("../../../assets/images/plains/lit/field-highlands-2.jpg") as ImageSourcePropType,
  highlands3: require("../../../assets/images/plains/lit/field-highlands-3.jpg") as ImageSourcePropType,
  ruins1: require("../../../assets/images/plains/lit/field-ruins-1.jpg") as ImageSourcePropType,
  ruins2: require("../../../assets/images/plains/lit/field-ruins-2.jpg") as ImageSourcePropType,
  ruins3: require("../../../assets/images/plains/lit/field-ruins-3.jpg") as ImageSourcePropType,
  mountains1: require("../../../assets/images/plains/lit/field-mountains-1.jpg") as ImageSourcePropType,
  mountains2: require("../../../assets/images/plains/lit/field-mountains-2.jpg") as ImageSourcePropType,
  mountains3: require("../../../assets/images/plains/lit/field-mountains-3.jpg") as ImageSourcePropType,
  desert1: require("../../../assets/images/plains/lit/field-desert-1.jpg") as ImageSourcePropType,
  desert2: require("../../../assets/images/plains/lit/field-desert-2.jpg") as ImageSourcePropType,
  desert3: require("../../../assets/images/plains/lit/field-desert-3.jpg") as ImageSourcePropType,
  outpost: require("../../../assets/images/plains/lit/field-outpost.jpg") as ImageSourcePropType,
  caverns1: require("../../../assets/images/plains/lit/field-caverns-1.jpg") as ImageSourcePropType,
  caverns2: require("../../../assets/images/plains/lit/field-caverns-2.jpg") as ImageSourcePropType,
  caverns3: require("../../../assets/images/plains/lit/field-caverns-3.jpg") as ImageSourcePropType,
  caverns4: require("../../../assets/images/plains/lit/field-caverns-4.jpg") as ImageSourcePropType,
  cavecamp: require("../../../assets/images/plains/lit/field-cave-camp.jpg") as ImageSourcePropType,
  metro1: require("../../../assets/images/plains/lit/field-metro-1.jpg") as ImageSourcePropType,
  metro2: require("../../../assets/images/plains/lit/field-metro-2.jpg") as ImageSourcePropType,
  metro3: require("../../../assets/images/plains/lit/field-metro-3.jpg") as ImageSourcePropType,
  metro4: require("../../../assets/images/plains/lit/field-metro-4.jpg") as ImageSourcePropType,
  cloudtop: require("../../../assets/images/plains/lit/field-cloudtop.jpg") as ImageSourcePropType,
  temple: require("../../../assets/images/plains/lit/field-temple.webp") as ImageSourcePropType,
  cellar: require("../../../assets/images/plains/lit/field-cellar.webp") as ImageSourcePropType,
  quarry: require("../../../assets/images/plains/lit/field-quarry.webp") as ImageSourcePropType,
  terraces1: require("../../../assets/images/plains/lit/field-terraces-1.jpg") as ImageSourcePropType,
  terraces2: require("../../../assets/images/plains/lit/field-terraces-2.jpg") as ImageSourcePropType,
  terraces3: require("../../../assets/images/plains/lit/field-terraces-3.jpg") as ImageSourcePropType,
  terraces4: require("../../../assets/images/plains/lit/field-terraces-4.jpg") as ImageSourcePropType,
  cloudtop2: require("../../../assets/images/plains/lit/field-cloudtop-2.jpg") as ImageSourcePropType,
  cloudtop3: require("../../../assets/images/plains/lit/field-cloudtop-3.jpg") as ImageSourcePropType,
};

const CACTUS_ASPECT = 384 / 560;

type TreeArt = { source: ImageSourcePropType; half: number; aspect: number };

export const TREE_ART: Record<TreeKind, TreeArt> = {
  round: { source: require("../../../assets/images/plains/lit/tree-round.png") as ImageSourcePropType, half: TREE_HALF.round, aspect: 384 / 507 },
  autumn: { source: require("../../../assets/images/plains/lit/tree-autumn.png") as ImageSourcePropType, half: TREE_HALF.autumn, aspect: 384 / 537 },
  pine: { source: require("../../../assets/images/plains/lit/tree-pine.png") as ImageSourcePropType, half: TREE_HALF.pine, aspect: 384 / 993 },
  palm: { source: require("../../../assets/images/plains/lit/tree-palm.png") as ImageSourcePropType, half: TREE_HALF.palm, aspect: 384 / 680 },
  cactus: { source: require("../../../assets/images/plains/lit/tree-cactus.png") as ImageSourcePropType, half: TREE_HALF.cactus, aspect: CACTUS_ASPECT },
  stalagmite: { source: require("../../../assets/images/plains/dark-stalagmite.png") as ImageSourcePropType, half: TREE_HALF.stalagmite, aspect: 300 / 384 },
  // A stand-in: the round tree recoloured, its lit copy the same file. The painted one, with its own light, replaces both.
  blossom: { source: require("../../../assets/images/plains/lit/tree-blossom.png") as ImageSourcePropType, half: TREE_HALF.blossom, aspect: 384 / 507 },
  lantern: { source: require("../../../assets/images/plains/stone-lantern.png") as ImageSourcePropType, half: TREE_HALF.lantern, aspect: 192 / 384 },
};
