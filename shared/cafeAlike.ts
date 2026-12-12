// Quarti (its id in code and data is `alike`) on the café tables: a four by four board and sixteen pieces, one for
// each mix of four two-way traits. Each player has the eight of one colour. A
// turn is one of your own pieces, placed on any empty square. Whoever completes
// a row, column or diagonal of four that share a trait wins, whoever placed the
// rest. Pure functions, shared by the server and the offline game.

import type { Side } from "./cafeGames";

export const ALIKE_SIZE = 4;
export const ALIKE_SQUARES = ALIKE_SIZE * ALIKE_SIZE;
/** One of each piece. A piece is a number from 1 to this (0 is an empty square). */
export const ALIKE_PIECES = 16;

/** A piece's traits are the bits of its number less one; `words` are for that bit off and on. */
const ALIKE_TRAITS = [
  { trait: "wood", words: ["light", "dark"] },
  { trait: "height", words: ["short", "tall"] },
  { trait: "shape", words: ["round", "square"] },
  { trait: "top", words: ["filled", "hollow"] },
] as const;

const ALL = ALIKE_PIECES - 1;

const isPiece = (piece: number) => Number.isInteger(piece) && piece >= 1 && piece <= ALIKE_PIECES;

/** A piece's four traits, true where the second of its trait's words fits. */
export const alikeTraits = (piece: number) => {
  const bits = piece - 1;
  return { dark: (bits & 1) !== 0, tall: (bits & 2) !== 0, square: (bits & 4) !== 0, hollow: (bits & 8) !== 0 };
};

/** "Tall dark round piece, hollow". */
export const alikeName = (piece: number) => {
  const { dark, tall, square, hollow } = alikeTraits(piece);
  return `${tall ? "Tall" : "Short"} ${dark ? "dark" : "light"} ${square ? "square" : "round"} piece, ${hollow ? "hollow" : "filled"}`;
};

/** Whose a piece is: the first player has the light ones. */
export const alikeOwner = (piece: number): Side => (alikeTraits(piece).dark ? "b" : "a");
/** The colour of a player's pieces, in words. */
export const alikeColour = (side: Side) => (side === "a" ? "light" : "dark");

/** A move is one number: the piece, and the square it goes on. */
export const alikePlace = (piece: number, square: number) => (piece - 1) * ALIKE_SQUARES + square;

const LINES: readonly (readonly number[])[] = [
  ...Array.from({ length: ALIKE_SIZE }, (_, row) => Array.from({ length: ALIKE_SIZE }, (_, i) => row * ALIKE_SIZE + i)),
  ...Array.from({ length: ALIKE_SIZE }, (_, col) => Array.from({ length: ALIKE_SIZE }, (_, i) => i * ALIKE_SIZE + col)),
  Array.from({ length: ALIKE_SIZE }, (_, i) => i * ALIKE_SIZE + i),
  Array.from({ length: ALIKE_SIZE }, (_, i) => i * ALIKE_SIZE + ALIKE_SIZE - 1 - i),
];

/** The traits every piece shares, as words ("tall", "hollow"); none when the line has a gap. */
export const sharedTraits = (pieces: readonly number[]): string[] => {
  if (pieces.length === 0 || !pieces.every(isPiece)) return [];
  const on = pieces.reduce((bits, piece) => bits & (piece - 1), ALL);
  const off = pieces.reduce((bits, piece) => bits & ~(piece - 1), ALL);
  return ALIKE_TRAITS.flatMap(({ words }, i) => (on & (1 << i) ? [words[1]] : off & (1 << i) ? [words[0]] : []));
};

/** The full lines through `square` whose pieces share a trait. */
const alikeLines = (cells: readonly number[], square: number) =>
  LINES.filter((line) => line.includes(square) && sharedTraits(line.map((at) => cells[at])).length > 0);

/** "All four are tall and hollow", for a winning line. */
export const alikeWinWords = (cells: readonly number[], line: readonly number[]) => {
  const traits = sharedTraits(line.slice(0, ALIKE_SIZE).map((at) => cells[at]));
  if (traits.length === 0) return null;
  const said = traits.length === 1 ? traits[0] : `${traits.slice(0, -1).join(", ")} and ${traits[traits.length - 1]}`;
  return `All four are ${said}.`;
};

/** A player's pieces that aren't on the board yet. */
export const alikeLeft = (cells: readonly number[], side: Side) => Array.from({ length: ALIKE_PIECES }, (_, i) => i + 1).filter((piece) => alikeOwner(piece) === side && !cells.includes(piece));

const alikeOpen = (cells: readonly number[]) => cells.flatMap((piece, square) => (piece === 0 ? [square] : []));

/** Every move a player has. */
export const alikeMoves = (cells: readonly number[], side: Side) => alikeLeft(cells, side).flatMap((piece) => alikeOpen(cells).map((square) => alikePlace(piece, square)));

type AlikePlay = {
  cells: number[];
  square: number;
  /** The winning line, a square at a time (two lines end to end when one piece completes both). */
  line?: number[];
  draw?: boolean;
};

/** Places one of `side`'s own pieces; null when the move isn't legal. */
export const playAlike = (cells: readonly number[], side: Side, move: number): AlikePlay | null => {
  if (cells.length !== ALIKE_SQUARES || !alikeMoves(cells, side).includes(move)) return null;
  const square = move % ALIKE_SQUARES;
  const next = [...cells];
  next[square] = Math.floor(move / ALIKE_SQUARES) + 1;
  const lines = alikeLines(next, square);
  if (lines.length > 0) return { cells: next, square, line: lines.flat() };
  return alikeOpen(next).length === 0 ? { cells: next, square, draw: true } : { cells: next, square };
};

/** The moves that win at once: a piece of `side`'s in the gap of a line of three it shares a trait with. */
export const alikeWins = (cells: readonly number[], side: Side) => {
  const left = alikeLeft(cells, side);
  return LINES.flatMap((line) => {
    const gaps = line.filter((square) => cells[square] === 0);
    if (gaps.length !== 1) return [];
    return left.filter((piece) => sharedTraits(line.map((square) => cells[square] || piece)).length > 0).map((piece) => alikePlace(piece, gaps[0]));
  });
};

/** The moves that don't leave the other player a win at once. */
export const alikeSafe = (cells: readonly number[], side: Side) =>
  alikeMoves(cells, side).filter((move) => {
    const played = playAlike(cells, side, move);
    return played !== null && alikeWins(played.cells, side === "a" ? "b" : "a").length === 0;
  });

/** How often the bot doesn't look at what its move leaves the other player. */
const ALIKE_BOT_SLIP = 0.15;

const pickOf = <T>(list: readonly T[], random: () => number) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * Bot's move: a win if there is one, else one that doesn't leave the other
 * player a win, if it can find one. Now and then it doesn't look (never when
 * it could win), so it can be beaten. Null when it has no move.
 */
export const alikeBotMove = (cells: readonly number[], side: Side, random: () => number = Math.random): number | null => {
  const moves = alikeMoves(cells, side);
  if (moves.length === 0) return null;
  const wins = alikeWins(cells, side);
  if (wins.length > 0) return pickOf(wins, random);
  if (random() < ALIKE_BOT_SLIP) return pickOf(moves, random);
  const safe = alikeSafe(cells, side);
  return pickOf(safe.length > 0 ? safe : moves, random);
};
