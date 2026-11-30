// Mancala on the cafe tables, by Kalah rules: two rows of six pits with four
// stones each and a store per player. The first player (a, mark 1) owns pits
// 0-5 and the store at 6; the second (b, mark 2) owns pits 7-12 and the store
// at 13. Sowing runs up the indexes (counter-clockwise round the board),
// skipping the other player's store. Pure functions, shared by the server and
// the offline game.

export const MANCALA_PITS = 6;
export const MANCALA_STONES = 4;
export const MANCALA_CELLS = (MANCALA_PITS + 1) * 2;

type Mark = 1 | 2;
const other = (mark: Mark): Mark => (mark === 1 ? 2 : 1);

/** The first pit a player owns (0 or 7); their store is six on from it. */
export const firstPit = (mark: Mark) => (mark === 1 ? 0 : MANCALA_PITS + 1);
export const storeOf = (mark: Mark) => firstPit(mark) + MANCALA_PITS;
export const pitsOf = (mark: Mark) => Array.from({ length: MANCALA_PITS }, (_, i) => firstPit(mark) + i);
/** The pit across the board: 0 faces 12, 5 faces 7. */
export const opposite = (pit: number) => MANCALA_CELLS - 2 - pit;
export const ownsPit = (mark: Mark, pit: number) => Number.isInteger(pit) && pit >= firstPit(mark) && pit < storeOf(mark);

export const mancalaStart = () => Array.from({ length: MANCALA_CELLS }, (_, i) => (i === storeOf(1) || i === storeOf(2) ? 0 : MANCALA_STONES));

export const legalPits = (cells: readonly number[], mark: Mark) => pitsOf(mark).filter((pit) => cells[pit] > 0);

const sideEmpty = (cells: readonly number[], mark: Mark) => pitsOf(mark).every((pit) => cells[pit] === 0);

export type MancalaPlay = {
  cells: number[];
  /** Where each stone fell, in order (stores included). */
  path: number[];
  /** Stones taken into the store by a capture (the last stone and the pit across), or 0. */
  captured: number;
  /** The last stone fell in the mover's own store, so they go again. */
  again: boolean;
  /** One side ran out, and each player took the stones left on their side. */
  swept: boolean;
  /** Who moves next. */
  next: Mark;
  /** Set when the game is over: the player with more in their store, or 0 for a draw. */
  winner?: Mark | 0;
  /** The board after each stone, then after the capture and the sweep, for the sowing to be shown a stone at a time. */
  frames: number[][];
};

/** Sows `pit` for `mark`, or null when it isn't one of theirs or is empty. */
export const playMancala = (cells: readonly number[], pit: number, mark: Mark): MancalaPlay | null => {
  if (!ownsPit(mark, pit) || cells.length !== MANCALA_CELLS || cells[pit] === 0) return null;
  const board = [...cells];
  const skip = storeOf(other(mark));
  let hand = board[pit];
  board[pit] = 0;
  const frames: number[][] = [];
  const path: number[] = [];
  let at = pit;
  while (hand > 0) {
    at = (at + 1) % MANCALA_CELLS;
    if (at === skip) continue;
    board[at]++;
    hand--;
    path.push(at);
    frames.push([...board]);
  }
  const store = storeOf(mark);
  let captured = 0;
  if (ownsPit(mark, at) && board[at] === 1 && board[opposite(at)] > 0) {
    captured = board[opposite(at)] + 1;
    board[store] += captured;
    board[at] = 0;
    board[opposite(at)] = 0;
    frames.push([...board]);
  }
  const again = at === store;
  const swept = sideEmpty(board, 1) || sideEmpty(board, 2);
  if (!swept) return { cells: board, path, captured, again, swept, next: again ? mark : other(mark), frames };
  for (const side of [1, 2] as const) {
    for (const own of pitsOf(side)) {
      board[storeOf(side)] += board[own];
      board[own] = 0;
    }
  }
  frames.push([...board]);
  const mine = board[store];
  const theirs = board[storeOf(other(mark))];
  return { cells: board, path, captured, again, swept, next: other(mark), winner: mine === theirs ? 0 : mine > theirs ? mark : other(mark), frames };
};

/** The stones in a player's store: the score beside their name. */
export const storeCount = (cells: readonly number[], mark: Mark) => cells[storeOf(mark)] ?? 0;

/** How often the bot takes its second-best pit instead, so it can be beaten. */
export const MANCALA_BOT_SLIP = 0.2;

/**
 * Cinna's pit: greedy, one move deep. An extra turn counts most, then a
 * capture by its size, then stones into its own store; a pit that leaves the
 * other player a big capture next is marked down. It never plans its extra
 * turns, and now and then takes its second choice. Null when it has no move.
 */
export const mancalaBotMove = (cells: readonly number[], mark: Mark, random: () => number = Math.random): number | null => {
  const ranked = legalPits(cells, mark)
    .map((pit) => {
      const play = playMancala(cells, pit, mark)!;
      const gained = play.cells[storeOf(mark)] - cells[storeOf(mark)];
      const threat = play.again || play.winner !== undefined ? 0 : biggestCapture(play.cells, other(mark));
      return { pit, score: (play.again ? 6 : 0) + play.captured * 1.5 + gained - threat * 0.5 + random() };
    })
    .sort((p, q) => q.score - p.score);
  if (ranked.length === 0) return null;
  const slip = ranked.length > 1 && random() < MANCALA_BOT_SLIP;
  return ranked[slip ? 1 : 0].pit;
};

const biggestCapture = (cells: readonly number[], mark: Mark) =>
  legalPits(cells, mark).reduce((best, pit) => Math.max(best, playMancala(cells, pit, mark)?.captured ?? 0), 0);

/**
 * The last sowing again, from the board before it and the pit played, for a
 * client to show it stone by stone and say what it did. Null when the board
 * doesn't carry one, or it doesn't lead to the board shown.
 */
export const lastSowing = (board: { cells: readonly number[]; before?: readonly number[]; last?: number }): (MancalaPlay & { mover: Mark }) | null => {
  const { before, last } = board;
  if (before === undefined || last === undefined) return null;
  const mover: Mark = ownsPit(1, last) ? 1 : 2;
  const play = playMancala(before, last, mover);
  if (!play || play.cells.some((count, i) => count !== board.cells[i])) return null;
  return { ...play, mover };
};
