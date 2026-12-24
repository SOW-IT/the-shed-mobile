// Crossing's pictures of what's in play. Apart from the board, so the game can
// load them before it.

import type { PlankRow, Row } from "@/lib/games/crossing";
import type { VehicleKind } from "@/lib/games/crossingTuning";

export const VEHICLE_ART: Record<VehicleKind, number> = {
  tractor: require("../../../assets/images/arcade/crossing-tractor.png") as number,
  excavator: require("../../../assets/images/arcade/crossing-excavator.png") as number,
  ute: require("../../../assets/images/arcade/crossing-ute.png") as number,
  cart: require("../../../assets/images/arcade/crossing-cart.png") as number,
  mower: require("../../../assets/images/arcade/crossing-mower.png") as number,
};
export const JOSH_MOWER = require("../../../assets/images/arcade/crossing-josh-mower.png") as number;
export const WAGON_ART = [require("../../../assets/images/arcade/crossing-wagon0.png") as number, require("../../../assets/images/arcade/crossing-wagon1.png") as number];
export const ENGINE = require("../../../assets/images/arcade/crossing-engine.png") as number;
export const PLANK_ART: Record<PlankRow["style"], Record<number, number>> = {
  plank: { 2: require("../../../assets/images/arcade/crossing-plank2.png") as number, 3: require("../../../assets/images/arcade/crossing-plank3.png") as number, 4: require("../../../assets/images/arcade/crossing-plank4.png") as number },
  log: { 2: require("../../../assets/images/arcade/crossing-log2.png") as number, 3: require("../../../assets/images/arcade/crossing-log3.png") as number, 4: require("../../../assets/images/arcade/crossing-log4.png") as number },
};
export const TREE = require("../../../assets/images/arcade/crossing-tree.png") as number;
export const ROCK = require("../../../assets/images/arcade/crossing-rock.png") as number;
export const PLANTERS = [require("../../../assets/images/arcade/crossing-planter0.png") as number, require("../../../assets/images/arcade/crossing-planter1.png") as number];
export const COIN = require("../../../assets/images/arcade/crossing-coin.png") as number;
export const LILIES = [require("../../../assets/images/arcade/crossing-lily0.png") as number, require("../../../assets/images/arcade/crossing-lily1.png") as number];

const WATER = [require("../../../assets/images/arcade/crossing-water.png") as number, require("../../../assets/images/arcade/crossing-water2.png") as number];
/** What each kind of row is made of: two takes, in turn up the garden. */
export const TURF: Record<Row["kind"], readonly number[]> = {
  grass: [require("../../../assets/images/arcade/crossing-lawn.png") as number, require("../../../assets/images/arcade/crossing-stripe.png") as number],
  road: [require("../../../assets/images/arcade/crossing-path.png") as number, require("../../../assets/images/arcade/crossing-path2.png") as number],
  planks: WATER,
  lilies: WATER,
  rail: [require("../../../assets/images/arcade/crossing-rail.png") as number],
};

/** Everything in play and the ground under it, for the game to load while it gets the garden ready. */
export const CROSSING_PIECES = [...new Set(Object.values(TURF).flat()), ...Object.values(VEHICLE_ART), JOSH_MOWER, ...WAGON_ART, ENGINE, ...Object.values(PLANK_ART).flatMap((lengths) => Object.values(lengths)), TREE, ROCK, ...PLANTERS, COIN, ...LILIES];
