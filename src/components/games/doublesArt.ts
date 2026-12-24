// Doubles' pictures: the seed tray, and what grows on each tile.

export const TRAY = require("../../../assets/images/arcade/doubles-tray.png") as number;
export const TILE_ART: Record<number, number> = {
  2: require("../../../assets/images/arcade/doubles-2.png") as number,
  4: require("../../../assets/images/arcade/doubles-4.png") as number,
  8: require("../../../assets/images/arcade/doubles-8.png") as number,
  16: require("../../../assets/images/arcade/doubles-16.png") as number,
  32: require("../../../assets/images/arcade/doubles-32.png") as number,
  64: require("../../../assets/images/arcade/doubles-64.png") as number,
  128: require("../../../assets/images/arcade/doubles-128.png") as number,
  256: require("../../../assets/images/arcade/doubles-256.png") as number,
  512: require("../../../assets/images/arcade/doubles-512.png") as number,
  1024: require("../../../assets/images/arcade/doubles-1024.png") as number,
  2048: require("../../../assets/images/arcade/doubles-2048.png") as number,
};
export const BEYOND = require("../../../assets/images/arcade/doubles-beyond.png") as number;
/** The bench, and what lies on it above and below the tray. */
export const BENCH = require("../../../assets/images/arcade/doubles-bench.png") as number;
export const BENCH_TOP = require("../../../assets/images/arcade/doubles-top.png") as number;
export const BENCH_BOTTOM = require("../../../assets/images/arcade/doubles-bottom.png") as number;

/** The bench, the tray and every tile, for the game to load as it opens. */
export const DOUBLES_PIECES = [BENCH, BENCH_TOP, BENCH_BOTTOM, TRAY, ...Object.values(TILE_ART), BEYOND];
