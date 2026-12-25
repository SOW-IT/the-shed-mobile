// Snakes' pictures of what's in play. Apart from the board, so the game can
// load them before it. The produce and the rock are Slicer's and Crossing's.

import type { Produce } from "@/lib/games/snakes";
import { ROCK } from "./crossingArt";
import { PICTURES } from "./slicerArt";

export const PRODUCE_ART: Record<Produce, number> = {
  lettuce: PICTURES.lettuce.whole,
  carrot: PICTURES.carrot.whole,
  strawberry: PICTURES.strawberry.whole,
  tomato: PICTURES.tomato.whole,
  pumpkin: PICTURES.pumpkin.whole,
  watermelon: PICTURES.watermelon.whole,
};
export const GOLDEN = PICTURES.golden.whole;
export const ROCK_ART = ROCK;
export const SOIL = require("../../../assets/images/arcade/snakes-soil.png") as number;
export const SNAIL = require("../../../assets/images/arcade/snakes-snail.png") as number;
export const POT = require("../../../assets/images/arcade/snakes-pot.png") as number;
export const SCARECROW = require("../../../assets/images/arcade/snakes-scarecrow.png") as number;
export const HEAD_ART = require("../../../assets/images/arcade/snakes-head.png") as number;
export const HEAD_OVER = require("../../../assets/images/arcade/snakes-head-over.png") as number;
export const GARDEN = require("../../../assets/images/arcade/snakes-garden.png") as number;
/** The picker's "just the snake". */
export const BADGE = require("../../../assets/images/arcade/snakes-badge.png") as number;
/** The flower borders above and below the hedge. */
export const BORDERS = [require("../../../assets/images/arcade/snakes-border0.png") as number, require("../../../assets/images/arcade/snakes-border1.png") as number];

/** Everything in play, the borders and the badge, for the game to load while it gets the garden ready. */
export const SNAKES_PIECES = [BADGE, GARDEN, ...BORDERS, ...Object.values(PRODUCE_ART), GOLDEN, ROCK_ART, SOIL, SNAIL, POT, SCARECROW, HEAD_ART, HEAD_OVER];
