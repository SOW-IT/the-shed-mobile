import type { ImageSourcePropType } from "react-native";
import { isMiniKind, plainKind, type MonsterKind } from "@shared/plains";
import type { Picture } from "./litSheets";
import { LIT_LAMP, MONSTER_ART, SPOIL_ART, SUGAR_CUBE } from "./plainsArt";

const COCONUT_SIZE = 0.38;
const COCONUT = require("../../../assets/images/plains/coconut.png") as ImageSourcePropType;
export const BOULDER = require("../../../assets/images/plains/boulder.png") as ImageSourcePropType;
const SAND_CLUMP = require("../../../assets/images/plains/sand-clump.png") as ImageSourcePropType;
const RAINDROP = require("../../../assets/images/plains/raindrop.png") as ImageSourcePropType;
const SNOWBALL = require("../../../assets/images/plains/snowball.png") as ImageSourcePropType;
const GUST = require("../../../assets/images/plains/gust.png") as ImageSourcePropType;
const BOLT = require("../../../assets/images/plains/bolt.png") as ImageSourcePropType;

/** What a monster throws: a coconut, or one of SHOT_ART, with dust off its hand instead of a leaf. */
export type ShotArt = { source: Picture; size: number; leaf: boolean };
const COCONUT_SHOT: ShotArt = { source: COCONUT, size: COCONUT_SIZE, leaf: true };
const SHOT_ART: Partial<Record<MonsterKind, ShotArt>> = {
  "golem-king": { source: BOULDER, size: 0.62, leaf: false },
  "sand-wyrm": { source: SAND_CLUMP, size: 0.6, leaf: false },
  spiderling: { source: SPOIL_ART["spider-silk"], size: 0.44, leaf: false },
  "crystal-spider": { source: SPOIL_ART["spider-silk"], size: 0.72, leaf: false },
  "runaway-engine": { source: SPOIL_ART["wisp-ember"], size: 0.6, leaf: false },
  "canopic-jar": { source: SAND_CLUMP, size: 0.4, leaf: false },
  "giant-snail": { source: SPOIL_ART["slime-gel"], size: 0.5, leaf: false },
  "giant-bull": { source: BOULDER, size: 0.5, leaf: false },
  skeleton: { source: SPOIL_ART["old-bone"], size: 0.45, leaf: false },
  "glow-worm": { source: SPOIL_ART["glow-sac"], size: 0.4, leaf: false },
  "tile-gecko": { source: SPOIL_ART["roof-tile"], size: 0.5, leaf: false },
  pangolin: { source: SPOIL_ART["pangolin-scale"], size: 0.42, leaf: false },
  firefly: { source: SPOIL_ART["wisp-ember"], size: 0.36, leaf: false },
  raccoon: { source: SPOIL_ART["bottle-cap"], size: 0.4, leaf: false },
  "sky-snail": { source: RAINDROP, size: 0.42, leaf: false },
  "spanner-crab": { source: SPOIL_ART["rusty-bolt"], size: 0.44, leaf: false },
  "ice-beetle": { source: SPOIL_ART["frost-shell"], size: 0.4, leaf: false },
  squirrel: { source: SPOIL_ART.acorn, size: 0.36, leaf: false },
  ptarmigan: { source: SNOWBALL, size: 0.34, leaf: false },
  "paper-parasol": { source: RAINDROP, size: 0.42, leaf: false },
  "mop-bucket": { source: RAINDROP, size: 0.4, leaf: false },
  snowman: { source: SNOWBALL, size: 0.46, leaf: false },
  thistle: { source: SPOIL_ART["thistle-burr"], size: 0.4, leaf: false },
  glowcap: { source: SPOIL_ART["glow-spores"], size: 0.44, leaf: false },
  "prickly-pear": { source: SPOIL_ART["cactus-fruit"], size: 0.42, leaf: false },
  "quartz-tortoise": { source: SPOIL_ART.amethyst, size: 0.42, leaf: false },
  cairn: { source: SPOIL_ART["mossy-pebble"], size: 0.42, leaf: false },
  "idol-fire": { source: SPOIL_ART["wisp-ember"], size: 0.6, leaf: false },
  "temple-idol": { source: BOULDER, size: 0.62, leaf: false },
  "cellar-kettle": { source: SUGAR_CUBE, size: 0.42, leaf: false },
  "quarry-lantern": { source: LIT_LAMP, size: 0.62, leaf: false },
  "quarry-lantern-blue": { source: LIT_LAMP, size: 0.7, leaf: false },
  "temple-idol-angry": { source: SPOIL_ART["wisp-ember"], size: 0.75, leaf: false },
  "fuse-sprite": { source: SPOIL_ART["wisp-ember"], size: 0.36, leaf: false },
  "suitcase-mimic": { source: SPOIL_ART["odd-boot"], size: 0.6, leaf: false },
  "sky-ray": { source: GUST, size: 0.8, leaf: false },
  thunderhead: { source: BOLT, size: 0.55, leaf: false },
  "paper-dragon": { source: SPOIL_ART["wisp-ember"], size: 0.5, leaf: false },
};
export const shotArtOf = (kind: MonsterKind) => {
  const art = SHOT_ART[plainKind(kind)] ?? COCONUT_SHOT;
  return isMiniKind(kind) ? { ...art, size: (art.size * MONSTER_ART[kind].width) / MONSTER_ART[plainKind(kind)].width } : art;
};
