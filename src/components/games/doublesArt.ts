// Doubles' pictures: the seed tray and the bench it stands on. The tiles are drawn in DoublesBoard.

export const TRAY = require("../../../assets/images/arcade/doubles-tray.png") as number;
/** The bench, and what lies on it above and below the tray. */
export const BENCH = require("../../../assets/images/arcade/doubles-bench.png") as number;
export const BENCH_TOP = require("../../../assets/images/arcade/doubles-top.png") as number;
export const BENCH_BOTTOM = require("../../../assets/images/arcade/doubles-bottom.png") as number;

/** The bench and the tray, for the game to load as it opens. */
export const DOUBLES_PIECES = [BENCH, BENCH_TOP, BENCH_BOTTOM, TRAY];
