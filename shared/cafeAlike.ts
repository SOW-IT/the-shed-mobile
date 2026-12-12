// Quarti (its id in code and data is `alike`) on the café tables: a four by four board and sixteen pieces, one for
// each mix of four two-way traits. The other player picks the piece you must
// place; you place it on any empty square, then pick the one they place
// next. Whoever completes a row, column or diagonal of four that share a
// trait wins, whoever placed the rest. Pure functions, shared by the server
// and the offline game.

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

// A move is one number: a square to place the piece in hand on, or, with no
// piece in hand, a piece to hand over. The two never overlap, so a late tap
// can't be read as the other.
export const alikePick = (piece: number) => ALIKE_SQUARES + piece - 1;
const pieceOf = (move: number) => move - ALIKE_SQUARES + 1;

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

/** The pieces neither on the board nor in hand. */
export const alikeLeft = (cells: readonly number[], hand: number | undefined) =>
  Array.from({ length: ALIKE_PIECES }, (_, i) => i + 1).filter((piece) => piece !== hand && !cells.includes(piece));

export const alikeOpen = (cells: readonly number[]) => cells.flatMap((piece, square) => (piece === 0 ? [square] : []));

type AlikePlay = {
  cells: number[];
  /** The piece in hand for whoever goes next; none while the same player has yet to pick one. */
  hand?: number;
  /** The same player goes on: the piece is down, and the next has to be picked. */
  again: boolean;
  /** The winning line, a square at a time (two lines end to end when one piece completes both). */
  line?: number[];
  draw?: boolean;
};

/** Every move the player to go has. */
export const alikeMoves = (cells: readonly number[], hand: number | undefined) =>
  hand === undefined ? alikeLeft(cells, hand).map(alikePick) : alikeOpen(cells);

/** Places the piece in hand, or hands one over; null when the move isn't legal. */
export const playAlike = (cells: readonly number[], hand: number | undefined, move: number): AlikePlay | null => {
  if (cells.length !== ALIKE_SQUARES || !alikeMoves(cells, hand).includes(move)) return null;
  if (hand === undefined) return { cells: [...cells], hand: pieceOf(move), again: false };
  const next = [...cells];
  next[move] = hand;
  const lines = alikeLines(next, move);
  if (lines.length > 0) return { cells: next, again: false, line: lines.flat() };
  if (alikeOpen(next).length === 0) return { cells: next, again: false, draw: true };
  return { cells: next, again: true };
};

/** The square where `hand` would win at once, or null: the gap of a line of three it shares a trait with. */
const winsAt = (cells: readonly number[], hand: number) => {
  for (const line of LINES) {
    const gaps = line.filter((square) => cells[square] === 0);
    if (gaps.length === 1 && sharedTraits(line.map((square) => cells[square] || hand)).length > 0) return gaps[0];
  }
  return null;
};

/** The pieces that can be handed over without giving the other player a win at once. */
export const safePieces = (cells: readonly number[], pieces: readonly number[] = alikeLeft(cells, undefined)) => pieces.filter((piece) => winsAt(cells, piece) === null);

/** How often the bot doesn't look: it hands over, or leaves behind, whatever comes first. */
const ALIKE_BOT_SLIP = 0.15;

const pickOf = <T>(list: readonly T[], random: () => number) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * Bot's move. Placing: a win if there is one, else the square that leaves
 * the most pieces it can safely hand over. Picking: a piece that doesn't
 * win at once, if there's one left. Now and then it doesn't look (never when
 * it could win), so it can be beaten. Null when it has no move.
 */
export const alikeBotMove = (cells: readonly number[], hand: number | undefined, random: () => number = Math.random): number | null => {
  const moves = alikeMoves(cells, hand);
  if (moves.length === 0) return null;
  if (hand === undefined) {
    const safe = safePieces(cells);
    if (safe.length === 0 || random() < ALIKE_BOT_SLIP) return pickOf(moves, random);
    return alikePick(pickOf(safe, random));
  }
  const win = winsAt(cells, hand);
  if (win !== null) return win;
  if (random() < ALIKE_BOT_SLIP) return pickOf(moves, random);
  const left = alikeLeft(cells, hand);
  const scored = moves.map((square) => {
    const next = [...cells];
    next[square] = hand;
    return { square, score: safePieces(next, left).length + random() * 0.9 };
  });
  return scored.reduce((best, next) => (next.score > best.score ? next : best)).square;
};
