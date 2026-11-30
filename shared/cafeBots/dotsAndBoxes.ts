// Bot's Dots and Boxes: it closes any box it can, otherwise draws a line that
// doesn't hand over a box (a box's third side), picked at random. When every
// line left hands some over, it gives away as few as it can. It never plays
// the long game (leaving the last two boxes of a chain to keep control), so
// a player who counts chains can beat it.
import { boxEdges, DOTS_BOXES } from "../cafeGames";
import { pickOf, type CafeBot } from "./common";

const BOXES = DOTS_BOXES * DOTS_BOXES;

const sidesDrawn = (cells: readonly number[], box: number) => boxEdges(box).filter((edge) => cells[edge] !== 0).length;

/** The boxes a line is a side of. */
const BESIDE: number[][] = [];
for (let box = 0; box < BOXES; box++) for (const edge of boxEdges(box)) (BESIDE[edge] ??= []).push(box);

const free = (cells: readonly number[]) => cells.flatMap((cell, index) => (cell === 0 ? [index] : []));

/** How many boxes drawing `line` closes. */
export const boxesClosedBy = (cells: readonly number[], line: number) => BESIDE[line].filter((box) => sidesDrawn(cells, box) === 3).length;

/** Whether drawing `line` leaves a box with three sides for the other player. */
const handsOver = (cells: readonly number[], line: number) => BESIDE[line].some((box) => sidesDrawn(cells, box) === 2);

/** How many boxes the other player gets by closing every box they can, one after another, once `line` is drawn. */
const givenAway = (cells: readonly number[], line: number) => {
  const board = [...cells];
  board[line] = 1;
  let taken = 0;
  for (;;) {
    const next = free(board).find((edge) => boxesClosedBy(board, edge) > 0);
    if (next === undefined) return taken;
    taken += boxesClosedBy(board, next);
    board[next] = 1;
  }
};

export const dotsAndBoxesBot: CafeBot = (board, _side, random) => {
  const { cells } = board;
  const lines = free(cells);
  if (lines.length === 0) return null;
  const closing = lines.filter((line) => boxesClosedBy(cells, line) > 0);
  if (closing.length > 0) return pickOf(closing, random);
  const safe = lines.filter((line) => !handsOver(cells, line));
  if (safe.length > 0) return pickOf(safe, random);
  const cost = lines.map((line) => ({ line, given: givenAway(cells, line) }));
  const least = Math.min(...cost.map((c) => c.given));
  return pickOf(
    cost.filter((c) => c.given === least).map((c) => c.line),
    random
  );
};
