// Slicer's pictures of what's in play. Apart from the board, so the game can
// load them before it.

import type { ItemKind } from "@/lib/games/slicer";

/** Each piece whole, and the face it shows once cut. The can, the hive and the gnome just come apart. */
export const PICTURES: Record<ItemKind, { whole: number; cut: number }> = {
  lettuce: { whole: require("../../../assets/images/arcade/slicer-lettuce.png") as number, cut: require("../../../assets/images/arcade/slicer-lettuce-cut.png") as number },
  tomato: { whole: require("../../../assets/images/arcade/slicer-tomato.png") as number, cut: require("../../../assets/images/arcade/slicer-tomato-cut.png") as number },
  carrot: { whole: require("../../../assets/images/arcade/slicer-carrot.png") as number, cut: require("../../../assets/images/arcade/slicer-carrot-cut.png") as number },
  strawberry: { whole: require("../../../assets/images/arcade/slicer-strawberry.png") as number, cut: require("../../../assets/images/arcade/slicer-strawberry-cut.png") as number },
  pumpkin: { whole: require("../../../assets/images/arcade/slicer-pumpkin.png") as number, cut: require("../../../assets/images/arcade/slicer-pumpkin-cut.png") as number },
  watermelon: { whole: require("../../../assets/images/arcade/slicer-watermelon.png") as number, cut: require("../../../assets/images/arcade/slicer-watermelon-cut.png") as number },
  golden: { whole: require("../../../assets/images/arcade/slicer-golden.png") as number, cut: require("../../../assets/images/arcade/slicer-golden-cut.png") as number },
  can: { whole: require("../../../assets/images/arcade/slicer-can.png") as number, cut: require("../../../assets/images/arcade/slicer-can.png") as number },
  hive: { whole: require("../../../assets/images/arcade/slicer-hive.png") as number, cut: require("../../../assets/images/arcade/slicer-hive.png") as number },
  gnome: { whole: require("../../../assets/images/arcade/slicer-gnome.png") as number, cut: require("../../../assets/images/arcade/slicer-gnome.png") as number },
};

export const SKY = require("../../../assets/images/arcade/slicer-sky.png") as number;
export const CLOUD = require("../../../assets/images/arcade/stack-cloud.png") as number;

/** All of them and the sky behind, for the game to load while it gets the garden ready. */
export const SLICER_PIECES = [SKY, CLOUD, ...Object.values(PICTURES).flatMap(({ whole, cut }) => (whole === cut ? [whole] : [whole, cut]))];
