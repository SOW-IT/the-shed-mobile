/** The table can't be narrower than this unless the screen is; on a wide screen it grows with the window's height. */
const TABLE_MIN_WIDTH = 560;
export const TABLE_MAX_WIDTH = 1440;
/** How wide the table may be for its height, on a wide window: room for a big one-row hand. */
const TABLE_ASPECT = 1.4;
/** The two-row hand's tile on a phone, about: once a whole hand fits in one row at this size, one row it is. */
export const BIG_TILE = 52;
export const PAD = 8;
export const HAND_GAP = 1;
export const DRAWN_GAP = 6;
export const RIVER_GAP = 2;
export const SIDE_COLUMN = 58;
export const CENTRE = 44;
export const TABLE_GAP = 4;
export const TILE_TALL = 1.36;
export const ACROSS_SEAT_HEIGHT = 58;
/** A side seat's avatar, name and badges, above its melds. */
const SIDE_PLATE = 80;
/** The across seat's avatar, name and badges, before its melds. */
export const ACROSS_PLATE = 120;
export const MELD_GAP = 4;
/** The compass between A's and C's discards needs this much height. */
export const MIDDLE_MIN = 84;
const PILE_MIN = 10;
/** The smallest a discard gets on a table too short for PILE_MIN. */
const COMPACT_MIN = 5;
const MELD_MAX = 40;
const MELD_MIN = 8;

/** Taller than this, a window wider than tall (a tablet, a desktop) keeps the upright table, which already has room for a one-row hand. */
const SIDEWAYS_MAX_HEIGHT = 560;
/** Sideways, A's and C's columns are this wide: room for their melds in two columns. */
export const SIDE_COLUMN_WIDE = 76;
/** Sideways, your plate at the start of your row: face, wind and score, stacked. */
export const ROW_PLATE = 44;
/** Sideways, between your plate, your melds and your hand. */
export const ROW_GAP = 6;
/** Sideways, the smallest your hand's tiles get before your melds move up, above the row. */
export const ROW_TILE_MIN = 34;
/** Sideways, your melds are this share of a hand tile. */
const ROW_MELD = 0.75;
/** Sideways, B's melds sit in the top bar, so they're never taller than this. */
const BAR_MELD_HEIGHT = 38;

/** A phone on its side: wider than tall, and too short for the upright table. */
export const isSideways = (width: number, height: number) => width > height && height < SIDEWAYS_MAX_HEIGHT;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** The biggest hand tile that fits `perRow` tiles (the drawn one set apart) across `inner`. */
const handFit = (inner: number, perRow: number) => Math.floor((inner - DRAWN_GAP - (perRow - 1) * HAND_GAP) / perRow);

/** Sideways, the biggest your hand's tiles get: a little under an eighth of the screen's height. */
const rowMost = (screenHeight: number) => clamp(Math.floor(screenHeight * 0.125), 40, 64);

/**
 * The table's sizes. Your hand is as big as the width allows, up to a
 * limit that grows with the window's height (so a tablet or a desktop
 * window gets much bigger tiles than a phone). When the whole hand fits in
 * one row at BIG_TILE or more (`oneRow`), it's one row; otherwise two rows
 * of seven (`handTwo`) are bigger.
 */
export const tableLayout = (screenWidth: number, screenHeight: number, sideways = false) => {
  // Sideways (see isSideways) the table takes the whole width inside the safe area (`screenWidth`), your hand is one row along the bottom, and A's and C's columns are wider.
  const width = sideways ? screenWidth : Math.min(screenWidth, clamp(Math.round(screenHeight * TABLE_ASPECT), TABLE_MIN_WIDTH, TABLE_MAX_WIDTH));
  const inner = width - PAD * 2;
  const most = clamp(Math.round(screenHeight * 0.1), BIG_TILE, 96);
  const oneRow = sideways || handFit(inner, 14) >= BIG_TILE;
  const hand = sideways ? rowTile(inner, screenHeight) : clamp(handFit(inner, 14), 18, most);
  const handTwo = sideways ? hand : clamp(handFit(inner, 7), 18, most);
  const zoom = clamp(Math.floor((Math.min(inner, 400) - 32 - 7 * RIVER_GAP) / 7), 30, 48);
  // A's and C's seat columns run the table's full height; B's and your discards sit between them.
  const side = sideways ? SIDE_COLUMN_WIDE : SIDE_COLUMN;
  const centre = inner - 2 * (side + TABLE_GAP);
  const wall = wallSize(inner, sideways);
  const sideWidth = Math.floor((centre - wall - 2 * TABLE_GAP) / 2);
  return { width, inner, hand, handTwo, oneRow, zoom, side, centre, wall, sideWidth, sideways, myMeld: sideways ? rowMeld(hand) : clamp(Math.round(hand * 0.7), 14, 36) };
};

/**
 * The wall in the middle: CENTRE across on a phone, bigger on a tablet or a desktop window (up to 120). Sideways it's
 * bigger again (Daniel, 3 Dec 2026: "centre area can be a bit bigger"), in the height B's and your one-row piles give up;
 * the table still never draws it taller than its middle.
 */
const wallSize = (inner: number, sideways: boolean) => clamp(Math.round(inner * (sideways ? 0.16 : 0.11)), CENTRE, 120);

/** Sideways, a meld of yours beside a hand of `size` tiles. */
const rowMeld = (size: number) => Math.max(14, Math.round(size * ROW_MELD));

/** How long your hand is in a row: `held` tiles a point apart, with room for the drawn one set apart. */
const handLength = (held: number, size: number) => held * size + Math.max(0, held - 1) * HAND_GAP + DRAWN_GAP;

/** How long a run of melds is at `size`, each sideways tile a tile and a third long (see runFit). */
export const meldLength = (run: MeldRun, size: number) => (run.tiles === 0 ? 0 : Math.ceil(size * (run.tiles + run.sideways * (TILE_TALL - 1))) + run.tiles + (run.melds - 1) * MELD_GAP);

/** Sideways, the biggest hand tile that fits a full hand of 14 after your plate, up to rowMost. */
const rowTile = (inner: number, screenHeight: number) => Math.max(ROW_TILE_MIN, Math.min(rowMost(screenHeight), handFit(inner - ROW_PLATE - ROW_GAP, 14)));

/**
 * Sideways, your row: your plate, your melds, then your hand, in one line
 * along the bottom. The tiles are as big as a full hand (14) fits
 * (`layout.hand`), and stay that size as you claim, since a meld takes less
 * room than the three tiles it came from; only kongs make the row longer.
 * Then the tiles shrink, down to ROW_TILE_MIN, and if the row still doesn't
 * fit, the melds go up above it (`above`) and the hand keeps its size. The
 * hand is never two rows.
 */
export const rowFit = (layout: TableLayout, run: MeldRun) => {
  // What you hold, the drawn tile included, is 14 less 3 for each meld (a kong's fourth tile is made up by its replacement).
  const held = 14 - 3 * run.melds;
  const length = (size: number) => ROW_PLATE + ROW_GAP + handLength(held, size) + (run.tiles === 0 ? 0 : meldLength(run, rowMeld(size)) + ROW_GAP);
  for (let size = layout.hand; size >= ROW_TILE_MIN; size--) {
    if (length(size) <= layout.inner) return { size, meld: rowMeld(size), above: false, length: length(size) };
  }
  return { size: layout.hand, meld: rowMeld(layout.hand), above: true, length: ROW_PLATE + ROW_GAP + handLength(held, layout.hand) };
};

type TableLayout = ReturnType<typeof tableLayout>;

/**
 * How many rows B's pile and yours each have: two upright, one sideways (Daniel, 3 Dec 2026: "make your discard and
 * B's discard just one row"), where the table is short and wide, so the middle (the wall, and A's and C's piles) gets
 * the height instead. A long pile's tiles get smaller to stay in its one row.
 */
export type AcrossRows = 1 | 2;
export const acrossRowsOf = (sideways: boolean): AcrossRows => (sideways ? 1 : 2);

/** The biggest tile that fits `count` discards in `rows` rows (B's and yours) in a box. */
export const acrossFit = (count: number, width: number, height: number, rows: AcrossRows = 2) => {
  if (count === 0) return Infinity;
  const perRow = Math.ceil(count / rows);
  return Math.floor(Math.min((width - (perRow - 1) * RIVER_GAP) / perRow, (height - (rows - 1) * RIVER_GAP) / rows / TILE_TALL));
};

/** How tall B's pile and yours are, `rows` rows of `size` tiles. */
export const acrossHeightOf = (size: number, rows: AcrossRows = 2) => rows * (Math.round(size * TILE_TALL) + RIVER_GAP) - RIVER_GAP;

/** The biggest tile whose rows fit in `height`, however few discards there are. */
const acrossFitIn = (height: number, rows: AcrossRows) => {
  let size = Math.floor((height - (rows - 1) * RIVER_GAP) / rows / TILE_TALL);
  while (size > 0 && acrossHeightOf(size, rows) > height) size--;
  return size;
};

/** A side pile's columns hold at least this many (or the whole pile), so it always reads as running down (A) or up (C). */
const SIDE_RUN = 3;

/** The footprint of A's or C's discard of `tile`: turned to their seat it lies across (a tile and a third wide), facing you it stands. */
const sideFoot = (tile: number, facing: SideFacing) => (facing === "owner" ? { wide: Math.round(tile * TILE_TALL), tall: tile } : { wide: tile, tall: Math.round(tile * TILE_TALL) });

/** Which way A's and C's discards face: you, upright (the default), or their owner, turned to their seat. */
export type SideFacing = "me" | "owner";

/** The biggest tile that fits `count` side discards in columns (A's and C's) in a box. */
export const sideFit = (count: number, width: number, height: number, facing: SideFacing = "owner") => {
  const [across, down] = facing === "owner" ? [TILE_TALL, 1] : [1, TILE_TALL];
  if (count === 0) return Infinity;
  let best = 0;
  for (let columns = 1; columns <= count; columns++) {
    const perColumn = Math.ceil(count / columns);
    if (perColumn < Math.min(count, SIDE_RUN)) break;
    let tile = Math.floor(Math.min((height - (perColumn - 1) * RIVER_GAP) / perColumn / down, (width - (columns - 1) * RIVER_GAP) / columns / across));
    // sideSpot places them by sideFoot's rounded footprint: the size has to fit that, not the exact one.
    const fits = (size: number) => {
      const { wide, tall } = sideFoot(size, facing);
      return perColumn * tall + (perColumn - 1) * RIVER_GAP <= height && columns * wide + (columns - 1) * RIVER_GAP <= width;
    };
    while (tile > 0 && !fits(tile)) tile--;
    best = Math.max(best, tile);
  }
  return best;
};

/** A discard pile's rows: two of them, the first on top, each half the pile (the first gets the odd one); or the one row, sideways. */
export const acrossRows = (count: number, most: AcrossRows = 2) => {
  const perRow = Math.max(1, Math.ceil(count / most));
  return { perRow, rows: count > perRow ? 2 : 1 };
};

/** Where a side discard goes, from the top-left of its box: A fills each column down from the top, C up from the bottom; both start at their own seat's edge. */
export const sideSpot = (i: number, tile: number, box: { width: number; height: number }, side: "left" | "right", facing: SideFacing = "owner") => {
  const { wide, tall } = sideFoot(tile, facing);
  const perColumn = Math.max(1, Math.floor((box.height + RIVER_GAP) / (tall + RIVER_GAP)));
  const column = Math.floor(i / perColumn);
  const row = i % perColumn;
  return side === "left"
    ? { x: column * (wide + RIVER_GAP), y: row * (tall + RIVER_GAP) }
    : { x: box.width - wide - column * (wide + RIVER_GAP), y: box.height - tall - row * (tall + RIVER_GAP) };
};

export type PileCounts = { mine: number; across: number; left: number; right: number };

/**
 * How big the discards are: as big as every pile still fits, so they start
 * big and shrink as the piles grow. `height` is the table below the across
 * seat. The split between the two across piles and the middle is the one
 * that keeps the smaller of the two sizes biggest (then the closest pair);
 * the side piles then take whatever height the middle has.
 */
export const pileSizes = ({ layout, height, counts, cap, facing = "owner" }: { layout: TableLayout; height: number; counts: PileCounts; cap: number; facing?: SideFacing }) => {
  const avail = height - 2 * TABLE_GAP;
  const rows = acrossRowsOf(layout.sideways);
  let across = PILE_MIN;
  let best = -Infinity;
  for (let band = 16; avail - 2 * band >= MIDDLE_MIN; band++) {
    const middle = avail - 2 * band;
    // An empty pile still takes the rows its size needs, so it can't claim more height than this split gives it.
    const a = Math.min(cap, acrossFitIn(band, rows), acrossFit(counts.across, layout.centre, band, rows), acrossFit(counts.mine, layout.centre, band, rows));
    const b = Math.min(cap, sideFit(counts.left, layout.sideWidth, middle, facing), sideFit(counts.right, layout.sideWidth, middle, facing));
    const score = Math.min(a, b) * 1000 - Math.abs(a - b);
    if (score > best) {
      best = score;
      across = a;
    }
  }
  // On a table too short for the usual minimums, everything goes compact rather than being sized for room it doesn't have.
  const roomy = avail - 2 * acrossHeightOf(PILE_MIN, rows) >= MIDDLE_MIN;
  across = Math.max(roomy ? PILE_MIN : COMPACT_MIN, across);
  const acrossHeight = acrossHeightOf(across, rows);
  // The middle the table renders: what's left between B's pile and yours.
  const middle = Math.max(0, avail - 2 * acrossHeight);
  const side = Math.max(roomy ? PILE_MIN : COMPACT_MIN, Math.min(cap, sideFit(counts.left, layout.sideWidth, middle, facing), sideFit(counts.right, layout.sideWidth, middle, facing)));
  return { across, side, acrossHeight, middle };
};

/** Discards are never bigger than your own hand's tiles. */
export const pileCap = (layout: TableLayout, handSize: number) => Math.min(handSize, clamp(Math.floor(layout.inner / 7), 40, 64));

/** A seat's melds end to end: how many tiles, in how many melds, and how many of those tiles lie sideways (each a tile and a third long). */
type MeldRun = { tiles: number; melds: number; sideways: number };
type MeldLike = { tiles: readonly number[]; from: number | null; claimed: number | null; concealed: boolean };
const runFit = (run: MeldRun, length: number) =>
  run.tiles === 0 ? Infinity : Math.floor((length - (run.melds - 1) * MELD_GAP - run.tiles) / (run.tiles + run.sideways * (TILE_TALL - 1)));

/**
 * One size for A's, B's and C's melds (their concealed tiles aren't drawn,
 * just counted): as big as B's run fits beside B's plate, and A's and C's
 * fit down their seat columns.
 */
export const meldSize = ({ layout, height, across, left, right }: { layout: TableLayout; height: number; across: MeldRun; left: MeldRun; right: MeldRun }) => {
  const acrossLength = layout.inner - ACROSS_PLATE - 8;
  const sideLength = height - SIDE_PLATE;
  const fit = Math.min(MELD_MAX, Math.floor(SIDE_COLUMN / TILE_TALL), runFit(across, acrossLength), runFit(left, sideLength), runFit(right, sideLength));
  return Math.max(MELD_MIN, fit);
};

/** A side seat's melds split in two, the first half the bigger: sideways they may run down two columns. */
export const meldHalves = (melds: readonly MeldLike[], owner: number, viewer: number) => {
  const first = Math.ceil(melds.length / 2);
  return [meldRun(melds.slice(0, first), owner, viewer), meldRun(melds.slice(first), owner, viewer)] as const;
};

const joined = ([a, b]: readonly [MeldRun, MeldRun]): MeldRun => ({ tiles: a.tiles + b.tiles, melds: a.melds + b.melds, sideways: a.sideways + b.sideways });

/** The biggest meld tile for a side seat's melds down a column `length` long and `width` wide: in one column, or two (each half its own). */
const downFit = (halves: readonly [MeldRun, MeldRun], length: number, width: number) => {
  const one = Math.min(runFit(joined(halves), length), Math.floor(width / TILE_TALL));
  const two = halves[1].tiles === 0 ? 0 : Math.min(runFit(halves[0], length), runFit(halves[1], length), Math.floor((width - MELD_GAP) / 2 / TILE_TALL));
  return Math.max(one, two);
};

/**
 * Sideways, one size for A's, B's and C's melds: B's along the top bar
 * beside B's plate (`acrossLength`) and no taller than the bar, A's and C's
 * down their wider columns, in two columns when that's bigger.
 */
export const meldSizeSideways = ({ layout, height, acrossLength, across, left, right }: { layout: TableLayout; height: number; acrossLength: number; across: MeldRun; left: readonly [MeldRun, MeldRun]; right: readonly [MeldRun, MeldRun] }) => {
  const sideLength = height - SIDE_PLATE;
  const fit = Math.min(MELD_MAX, Math.floor(BAR_MELD_HEIGHT / TILE_TALL), runFit(across, acrossLength), downFit(left, sideLength, layout.side), downFit(right, sideLength, layout.side));
  return Math.max(MELD_MIN, fit);
};

/** Where a seat is, seen from yours: 0 you, 1 on your right (C), 2 across (B), 3 on your left (A). */
const placeOf = (seat: number, viewer: number) => (seat - viewer + 4) % 4;

/**
 * A claimed meld's tiles in the order they're drawn, with the claimed tile
 * laid sideways on the side of the seat it came from, as at a real table:
 * from the owner's left, it's their leftmost tile; from across, the middle;
 * from their right, the rightmost. On screen that's always the side the
 * giver sits on (B's row and C's column run against their owner's own left
 * to right). A concealed meld, or one nobody gave, has nothing sideways.
 */
export const meldOrder = (meld: { tiles: readonly number[]; from: number | null; claimed: number | null; concealed: boolean }, owner: number, viewer: number) => {
  const at = meld.claimed === null || meld.concealed || meld.from === null ? -1 : meld.tiles.indexOf(meld.claimed);
  if (at < 0 || meld.from === null) return { tiles: [...meld.tiles], sideways: null };
  const n = meld.tiles.length;
  const giver = placeOf(meld.from, owner);
  const ownersOrder = giver === 3 ? 0 : giver === 2 ? 1 : n - 1;
  const where = placeOf(owner, viewer);
  const sideways = where === 1 || where === 2 ? n - 1 - ownersOrder : ownersOrder;
  const rest = meld.tiles.filter((_, i) => i !== at);
  return { tiles: [...rest.slice(0, sideways), meld.claimed as number, ...rest.slice(sideways)], sideways };
};

/** The run for a seat's melds (see meldSize). */
export const meldRun = (melds: readonly MeldLike[], owner: number, viewer: number): MeldRun => ({
  tiles: melds.reduce((n, meld) => n + meld.tiles.length, 0),
  melds: melds.length,
  sideways: melds.filter((meld) => meldOrder(meld, owner, viewer).sideways !== null).length,
});
