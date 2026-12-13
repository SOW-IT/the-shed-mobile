import { DOTS_BOXES, DOTS_LINES, dotLine, dropRow, gridOf, type CafeBoard, type CafeGameKind, type Side } from "../../../shared/cafeGames";
import { firstPit, MANCALA_PITS, ownsPit, storeOf } from "../../../shared/cafeMancala";
import { MEMORY_COLS, MEMORY_ROWS } from "../../../shared/cafeMemory";
import { flipsFor, REVERSI_SIZE } from "../../../shared/cafeReversi";

export const TRAY_BORDER = 2.5;

export type FourLayout = { pad: number; cell: number; disc: number; width: number; height: number };
export type TicTacToeLayout = { pad: number; gap: number; cell: number; pitch: number };
export type DotsLayout = { pad: number; step: number; span: number };
export type FiveLayout = { pad: number; cell: number; n: number; span: number; stone: number };
export type ReversiLayout = { pad: number; cell: number; n: number; span: number; disc: number };
/** Mancala stands on end: `near`'s pits run down the left and into their store at the bottom, the other's up the right into theirs at the top. */
export type MancalaLayout = { pad: number; gap: number; colW: number; pitH: number; storeH: number; width: number; height: number; near: Side };

/** Memory Match's cards: four across, six down. */
export type MemoryLayout = { pad: number; gap: number; cardW: number; cardH: number; width: number; height: number };

export const fourLayout = (size: number): FourLayout => {
  const { width, height } = gridOf("fourInARow");
  const pad = 12;
  const cell = Math.min(46, Math.floor((size - pad * 2 - 2) / width));
  return { pad, cell, disc: Math.round(cell * 0.79), width, height };
};

export const ticTacToeLayout = (size: number): TicTacToeLayout => {
  const pad = 12;
  const gap = 10;
  const cell = Math.min(84, Math.floor((size - pad * 2 - gap * 2 - 5) / 3));
  return { pad, gap, cell, pitch: cell + gap };
};

export const dotsLayout = (size: number): DotsLayout => {
  const pad = 26;
  const step = Math.min(62, Math.floor((size - pad * 2 - 2) / DOTS_BOXES));
  return { pad, step, span: step * DOTS_BOXES + pad * 2 };
};

export const fiveLayout = (size: number): FiveLayout => {
  const { width: n } = gridOf("fiveInARow");
  const pad = 14;
  const cell = Math.floor((size - pad * 2 - 2) / n);
  return { pad, cell, n, span: cell * n, stone: Math.round(cell * 0.84) };
};

export const reversiLayout = (size: number): ReversiLayout => {
  const n = REVERSI_SIZE;
  const pad = 10;
  const cell = Math.min(52, Math.floor((size - pad * 2 - TRAY_BORDER * 2) / n));
  return { pad, cell, n, span: cell * n, disc: Math.round(cell * 0.8) };
};

/**
 * The cards take the width; they're a little wider than tall, and shorter
 * still when the screen has only `room` for the board's height, but never
 * under 44pt either way.
 */
export const memoryLayout = (size: number, room = Infinity): MemoryLayout => {
  const pad = 8;
  const gap = 6;
  const cardW = Math.max(44, Math.min(84, Math.floor((size - pad * 2 - TRAY_BORDER * 2 - gap * (MEMORY_COLS - 1)) / MEMORY_COLS)));
  const fits = Math.floor((room - pad * 2 - TRAY_BORDER * 2 - gap * (MEMORY_ROWS - 1)) / MEMORY_ROWS);
  const cardH = Math.max(44, Math.min(Math.round(cardW * 0.9), fits));
  return { pad, gap, cardW, cardH, width: cardW * MEMORY_COLS + gap * (MEMORY_COLS - 1), height: cardH * MEMORY_ROWS + gap * (MEMORY_ROWS - 1) };
};

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

const within = (x: number, y: number, outerWidth: number, outerHeight: number) => x >= 0 && y >= 0 && x <= outerWidth && y <= outerHeight;

export const mancalaLayout = (size: number, near: Side = "a"): MancalaLayout => {
  const pad = 9;
  const gap = 4;
  const width = Math.floor(size - pad * 2 - TRAY_BORDER * 2);
  const colW = Math.floor((width - gap) / 2);
  const pitH = clamp(Math.round(size * 0.17), 44, 58);
  const storeH = Math.round(pitH * 0.82);
  return { pad, gap, colW, pitH, storeH, width: colW * 2 + gap, height: storeH * 2 + pitH * MANCALA_PITS + gap * (MANCALA_PITS + 1), near };
};

const markOfSide = (side: Side) => (side === "a" ? 1 : 2);
const farOf = (side: Side): Side => (side === "a" ? "b" : "a");

/** How long each stone of a sowing shows for: slower for a short one, quicker for a long one, about two seconds at most. */
export const sowStepMs = (frames: number) => Math.floor(clamp(2000 / Math.max(frames, 1), 70, 170));
/** How long a sowing of `frames` takes to show. */
export const sowingMs = (frames: number) => frames * sowStepMs(frames);

/** Where a pit or store sits inside the board's padding. */
export const mancalaSpot = (layout: MancalaLayout, index: number) => {
  const { gap, colW, pitH, storeH, width, near } = layout;
  const nearMark = markOfSide(near);
  const farMark = markOfSide(farOf(near));
  if (index === storeOf(farMark)) return { x: 0, y: 0, w: width, h: storeH };
  if (index === storeOf(nearMark)) return { x: 0, y: storeH + gap + MANCALA_PITS * (pitH + gap), w: width, h: storeH };
  const mine = ownsPit(nearMark, index);
  const row = mine ? index - firstPit(nearMark) : MANCALA_PITS - 1 - (index - firstPit(farMark));
  return { x: mine ? 0 : colW + gap, y: storeH + gap + row * (pitH + gap), w: colW, h: pitH };
};

/** The pit under a finger (relative to the board's outer edge), or null over a store or off the board. */
export const mancalaPitAt = (layout: MancalaLayout, x: number, y: number) => {
  const inner = TRAY_BORDER + layout.pad;
  if (!within(x, y, inner * 2 + layout.width, inner * 2 + layout.height)) return null;
  const top = inner + layout.storeH + layout.gap / 2;
  const row = Math.floor((y - top) / (layout.pitH + layout.gap));
  if (row < 0 || row >= MANCALA_PITS) return null;
  const left = x - inner < layout.colW + layout.gap / 2;
  const nearMark = markOfSide(layout.near);
  return left ? firstPit(nearMark) + row : firstPit(markOfSide(farOf(layout.near))) + MANCALA_PITS - 1 - row;
};


const slotAt = (offset: number, pitch: number, count: number) => clamp(Math.floor(offset / pitch), 0, count - 1);

export const columnAt = (layout: FourLayout, x: number, y: number) => {
  const inner = TRAY_BORDER + layout.pad;
  const outerWidth = inner * 2 + layout.width * layout.cell;
  const outerHeight = inner * 2 + layout.height * layout.cell;
  return within(x, y, outerWidth, outerHeight) ? slotAt(x - inner, layout.cell, layout.width) : null;
};

export const ticTacToeCellAt = (layout: TicTacToeLayout, x: number, y: number) => {
  const inner = TRAY_BORDER + layout.pad;
  const outer = inner * 2 + layout.cell * 3 + layout.gap * 2;
  if (!within(x, y, outer, outer)) return null;
  const half = layout.gap / 2;
  return slotAt(y - inner + half, layout.pitch, 3) * 3 + slotAt(x - inner + half, layout.pitch, 3);
};

export const fivePointAt = (layout: FiveLayout, x: number, y: number) => {
  const inner = TRAY_BORDER + layout.pad;
  const outer = inner * 2 + layout.span;
  if (!within(x, y, outer, outer)) return null;
  return slotAt(y - inner, layout.cell, layout.n) * layout.n + slotAt(x - inner, layout.cell, layout.n);
};

export const reversiSquareAt = (layout: ReversiLayout, x: number, y: number) => {
  const inner = TRAY_BORDER + layout.pad;
  const outer = inner * 2 + layout.span;
  if (!within(x, y, outer, outer)) return null;
  return slotAt(y - inner, layout.cell, layout.n) * layout.n + slotAt(x - inner, layout.cell, layout.n);
};

/** Memory Match: how long two cards that don't match stay face up before they turn back (under less motion too). */
export const MEMORY_PEEK_MS = 1_300;

/** Memory Match: the last turn's two cards didn't match, and are face down again. */
export const mismatchShown = (board: { cells: readonly number[]; flipped?: readonly number[]; faces?: readonly number[] }) =>
  board.flipped !== undefined && board.faces !== undefined && board.faces.length === 2 && board.faces[0] !== board.faces[1] && board.flipped.every((card) => board.cells[card] === 0);

/** The card under a finger (relative to the board's outer edge); a finger in a gap takes the nearer card. */
export const memoryCardAt = (layout: MemoryLayout, x: number, y: number) => {
  const inner = TRAY_BORDER + layout.pad;
  if (!within(x, y, inner * 2 + layout.width, inner * 2 + layout.height)) return null;
  const half = layout.gap / 2;
  return slotAt(y - inner + half, layout.cardH + layout.gap, MEMORY_ROWS) * MEMORY_COLS + slotAt(x - inner + half, layout.cardW + layout.gap, MEMORY_COLS);
};

export const lineEnds = (layout: DotsLayout, index: number) => {
  const { dir, row, col } = dotLine(index);
  const from = { x: layout.pad + col * layout.step, y: layout.pad + row * layout.step };
  return dir === "h" ? { from, to: { x: from.x + layout.step, y: from.y } } : { from, to: { x: from.x, y: from.y + layout.step } };
};

const distanceToLine = (layout: DotsLayout, index: number, x: number, y: number) => {
  const { from, to } = lineEnds(layout, index);
  const nearX = clamp(x, from.x, to.x);
  const nearY = clamp(y, from.y, to.y);
  return Math.hypot(x - nearX, y - nearY);
};

export const nearestLine = (layout: DotsLayout, x: number, y: number) => {
  const outer = layout.span + TRAY_BORDER * 2;
  if (!within(x, y, outer, outer)) return null;
  const localX = x - TRAY_BORDER;
  const localY = y - TRAY_BORDER;
  let best = 0;
  let bestDistance = Infinity;
  for (let index = 0; index < DOTS_LINES; index++) {
    const distance = distanceToLine(layout, index, localX, localY);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  }
  return best;
};

export type CafeLayout =
  | { kind: "fourInARow"; layout: FourLayout }
  | { kind: "ticTacToe"; layout: TicTacToeLayout }
  | { kind: "dotsAndBoxes"; layout: DotsLayout }
  | { kind: "fiveInARow"; layout: FiveLayout }
  | { kind: "reversi"; layout: ReversiLayout }
  | { kind: "mancala"; layout: MancalaLayout }
  | { kind: "memoryMatch"; layout: MemoryLayout };

/** `room` is the height the screen has for the board (Memory Match's cards shorten to fit it). Quarti's and Tac's boards are the 3D table (table3d.ts). */
export const layoutFor = (kind: Exclude<CafeGameKind, "alike" | "stones">, size: number, near: Side = "a", room = Infinity): CafeLayout => {
  if (kind === "mancala") return { kind, layout: mancalaLayout(size, near) };
  if (kind === "memoryMatch") return { kind, layout: memoryLayout(size, room) };
  if (kind === "fourInARow") return { kind, layout: fourLayout(size) };
  if (kind === "ticTacToe") return { kind, layout: ticTacToeLayout(size) };
  if (kind === "dotsAndBoxes") return { kind, layout: dotsLayout(size) };
  if (kind === "reversi") return { kind, layout: reversiLayout(size) };
  return { kind, layout: fiveLayout(size) };
};

const spotAt = (shape: CafeLayout, x: number, y: number) => {
  if (shape.kind === "fourInARow") return columnAt(shape.layout, x, y);
  if (shape.kind === "ticTacToe") return ticTacToeCellAt(shape.layout, x, y);
  if (shape.kind === "dotsAndBoxes") return nearestLine(shape.layout, x, y);
  if (shape.kind === "reversi") return reversiSquareAt(shape.layout, x, y);
  if (shape.kind === "mancala") return mancalaPitAt(shape.layout, x, y);
  if (shape.kind === "memoryMatch") return memoryCardAt(shape.layout, x, y);
  return fivePointAt(shape.layout, x, y);
};

export const moveAt = (shape: CafeLayout, board: Pick<CafeBoard, "cells"> & Partial<Pick<CafeBoard, "turn">>, x: number, y: number) => {
  const spot = spotAt(shape, x, y);
  if (spot === null) return null;
  if (shape.kind === "fourInARow") return dropRow(board.cells, spot) === null ? null : spot;
  if (shape.kind === "reversi") return flipsFor(board.cells, spot, board.turn === "b" ? 2 : 1).length > 0 ? spot : null;
  if (shape.kind === "mancala") return ownsPit(board.turn === "b" ? 2 : 1, spot) && board.cells[spot] > 0 ? spot : null;
  return board.cells[spot] === 0 ? spot : null;
};

export const crossOf = (index: number, n: number) => ({ row: Math.floor(index / n), col: index % n });
