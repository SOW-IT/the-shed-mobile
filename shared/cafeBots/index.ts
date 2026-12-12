// Bot, the Café's own player, for offline games against the phone. Each
// game's move-picking lives in its own file; this is the one list of them.
import type { CafeBoard, CafeGameKind, Side } from "../cafeGames";
import { alikeBotMove } from "../cafeAlike";
import { mancalaBotMove } from "../cafeMancala";
import { memoryBotMove } from "../cafeMemory";
import { reversiBotMove } from "../cafeReversi";
import { stonesBotMove } from "../cafeStones";
import { markOf, type CafeBot } from "./common";
import { dotsAndBoxesBot } from "./dotsAndBoxes";
import { fiveInARowBot } from "./fiveInARow";
import { fourInARowBot } from "./fourInARow";
import { ticTacToeBot } from "./ticTacToe";

export const CAFE_BOT_NAME = "Bot";

/** The games Bot plays, and its move in each. */
const BOTS: Partial<Record<CafeGameKind, CafeBot>> = {
  fourInARow: fourInARowBot,
  ticTacToe: ticTacToeBot,
  dotsAndBoxes: dotsAndBoxesBot,
  fiveInARow: fiveInARowBot,
  reversi: (board, side, random) => reversiBotMove(board.cells, markOf(side), random),
  mancala: (board, side, random) => mancalaBotMove(board.cells, markOf(side), random),
  alike: (board, _side, random) => alikeBotMove(board.cells, board.hand, random),
  stones: (board, side, random) => stonesBotMove(board.cells, markOf(side), random),
  memoryMatch: (board, _side, random, seen) => memoryBotMove(board.cells, board.boxes, seen, random),
};

export const hasCafeBot = (kind: CafeGameKind) => BOTS[kind] !== undefined;

/** Bot's move for `side`, or null when it has none (or doesn't play `kind`). `seen` is Memory Match's (see CafeBot). */
export const cafeBotMove = (kind: CafeGameKind, board: CafeBoard, side: Side, random: () => number = Math.random, seen?: readonly number[]) =>
  BOTS[kind]?.(board, side, random, seen) ?? null;
