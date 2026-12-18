import { CAFE_BOT_NAME, cafeBotMove } from "../../../shared/cafeBots";
import { applyMove, isCafeGameKind, newBoard, otherSide, type CafeBoard, type CafeGameKind, type Side, type Winner } from "../../../shared/cafeGames";
import { lastSowing } from "../../../shared/cafeMancala";
import { dealMemory, rememberFlip } from "../../../shared/cafeMemory";
import { MEMORY_PEEK_MS, mismatchShown, sowingMs } from "./cafePick";
import { fitsShape } from "./keptGame";

/**
 * An offline game: two people passing the phone, or one against the bot
 * (`bot` is the side it plays). Memory Match also keeps its deal (`layout`,
 * never drawn face up) and what has been shown so far (`seen`, the bot's memory).
 */
export type LocalCafeGame = { kind: CafeGameKind; board: CafeBoard; starter: Side; winner: Winner | null; bot?: Side; layout?: number[]; seen?: number[] };
export type LocalNames = { a: string; b: string };

export const DEFAULT_NAMES: LocalNames = { a: "Player 1", b: "Player 2" };
export const NAME_MAX = 20;

export const startLocal = (kind: CafeGameKind, starter: Side = "a", bot?: Side, layout: number[] = dealMemory()): LocalCafeGame => ({
  kind,
  board: { ...newBoard(kind), turn: starter },
  starter,
  winner: null,
  ...(bot ? { bot } : {}),
  ...(kind === "memoryMatch" ? { layout, seen: newBoard(kind).cells } : {}),
});

const isSide = (value: unknown): value is Side => value === "a" || value === "b";

/**
 * A game kept on the phone (keptGame.ts), when it's one still being played
 * that this version of the app can carry on: null otherwise.
 */
export const restoreLocal = (kept: unknown): LocalCafeGame | null => {
  if (typeof kept !== "object" || kept === null) return null;
  const { kind, starter, bot, winner } = kept as Record<string, unknown>;
  if (typeof kind !== "string" || !isCafeGameKind(kind) || !isSide(starter) || winner !== null) return null;
  if (bot !== undefined && !isSide(bot)) return null;
  return fitsShape(kept, startLocal(kind, starter, bot), { strict: true }) ? (kept as LocalCafeGame) : null;
};

export const playLocal = (game: LocalCafeGame, move: number): LocalCafeGame => {
  if (game.winner !== null) return game;
  const result = applyMove(game.kind, game.board, game.board.turn, move, game.layout);
  if (!result.ok) return game;
  return { ...game, board: result.board, winner: result.winner ?? null, ...(game.seen ? { seen: rememberFlip(game.seen, result.board) } : {}) };
};

export const rematchLocal = (game: LocalCafeGame): LocalCafeGame => startLocal(game.kind, otherSide(game.starter), game.bot);

/** Whether it's the bot's go. */
export const botsTurn = (game: LocalCafeGame) => game.bot !== undefined && game.winner === null && game.board.turn === game.bot;

/** How long the bot seems to think before it moves. */
export const BOT_THINK_MS = 700;

/**
 * How long to wait before the bot's go: a moment to think, and in Mancala
 * the last sowing's time too, so its move doesn't cut into the stones still
 * being shown (none under less motion, where they aren't).
 */
export const botWaitMs = (game: LocalCafeGame, calm: boolean) => {
  if (game.kind === "memoryMatch") return BOT_THINK_MS + (mismatchShown(game.board) ? MEMORY_PEEK_MS : 0);
  const play = game.kind === "mancala" && !calm ? lastSowing(game.board) : null;
  return BOT_THINK_MS + (play ? sowingMs(play.frames.length) : 0);
};

/** Plays the bot's move, when it's the bot's go. */
export const playBot = (game: LocalCafeGame, random: () => number = Math.random): LocalCafeGame => {
  if (!botsTurn(game)) return game;
  const move = cafeBotMove(game.kind, game.board, game.board.turn, random, game.seen);
  return move === null ? game : playLocal(game, move);
};


/** The names shown for a game: the bot's side is always the bot. */
export const shownNames = (game: Pick<LocalCafeGame, "bot"> & { kind?: CafeGameKind } | null, names: LocalNames): LocalNames =>
  game?.bot ? { ...names, [game.bot]: CAFE_BOT_NAME } : names;

export const cleanName = (raw: string, fallback: string) => Array.from(raw.trim().replace(/\s+/g, " ")).slice(0, NAME_MAX).join("") || fallback;

export const restoreNames = (saved: string): LocalNames | null => {
  try {
    const parsed: unknown = JSON.parse(saved);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { a, b } = parsed as Record<string, unknown>;
    return { a: cleanName(typeof a === "string" ? a : "", DEFAULT_NAMES.a), b: cleanName(typeof b === "string" ? b : "", DEFAULT_NAMES.b) };
  } catch {
    return null;
  }
};

export const localTurnWords = (game: LocalCafeGame, names: LocalNames) => (game.bot !== undefined && game.board.turn !== game.bot ? "Your turn" : `${names[game.board.turn]}'s turn`);

/** The note when the last move left the other player without one, so the same player goes again. */
export const localPassWords = (game: LocalCafeGame, names: LocalNames) => {
  const passed = game.board.passed;
  if (passed === undefined || game.winner !== null) return null;
  if (game.bot === undefined) return `${names[passed]} has no move, so ${names[game.board.turn]} goes again.`;
  return passed === game.bot ? `${names[passed]} has no move, so you go again.` : `You have no move, so ${names[game.board.turn]} goes again.`;
};

/** Mancala's note on the last sowing: an extra turn, or a capture; null otherwise, or once the game's over. */
export const localSowWords = (game: LocalCafeGame, names: LocalNames) => {
  if (game.kind !== "mancala" || game.winner !== null) return null;
  const play = lastSowing(game.board);
  if (!play) return null;
  const mover: Side = play.mover === 1 ? "a" : "b";
  const you = game.bot !== undefined && mover !== game.bot;
  if (play.again) return you ? "Last stone in your store: you go again." : `Last stone in ${names[mover]}'s store: ${names[mover]} goes again.`;
  if (play.captured > 0) return `${you ? "You" : names[mover]} captured ${play.captured} stones.`;
  return null;
};

/** Memory Match's note on a pair just found; null otherwise (two that didn't match just turn back), or once the game's over. */
export const localMemoryWords = (game: LocalCafeGame, names: LocalNames) => {
  const { flipped, faces, turn } = game.board;
  if (game.kind !== "memoryMatch" || game.winner !== null || !flipped || !faces || mismatchShown(game.board)) return null;
  const you = game.bot !== undefined && turn !== game.bot;
  return you ? "You found a pair: go again." : `${names[turn]} found a pair and goes again.`;
};

// Seeded games for the screenshots (`/games/cafe?preview=…`): real moves,
// replayed, so each shows a board the rules could reach.
const REVERSI_GAME = [19, 18, 17, 11, 3, 20, 21, 12, 5, 16, 44, 4, 2, 52, 13, 22, 60, 10, 23, 31, 24, 32, 39, 29, 26, 25, 37, 43, 34, 61, 33, 59, 30, 38, 47, 45, 40, 42, 51, 46, 41, 58, 53, 50, 8, 6, 7, 9, 0, 1, 15, 14, 48, 55, 63, 62, 54, 49, 56, 57];
const REVERSI_PASS = [26, 18, 44, 25, 24, 45, 46, 32, 9, 16];

// A whole Mancala game (Bot against itself, so real moves), won 29–19 by the first player.
const MANCALA_GAME = [3, 10, 5, 8, 7, 10, 12, 0, 5, 1, 11, 5, 9, 2, 11, 12, 5, 0, 8, 1, 9, 3, 10, 4, 11, 5, 10, 2, 12, 3, 8, 4, 1, 9, 5, 0, 10];

// Bot against itself in the other four games, stopped on your go: what a
// game against Bot looks like part way through.
const BOT_GAMES = {
  fourInARow: [3, 3, 2, 1, 4, 5, 4, 3, 3, 2],
  ticTacToe: [4, 2, 1, 7],
  dotsAndBoxes: [0, 21, 30, 11, 15, 8, 39, 18, 22, 10, 6, 35, 36, 17, 9, 7, 14, 24],
  fiveInARow: [84, 70, 83, 82, 94, 69, 95, 71, 72, 93, 81, 68, 67, 109],
} as const;

// A fixed Memory Match deal for the previews, and a whole game on it: each
// player finds some pairs and misses, and the second wins 7–5.
const MEMORY_DEAL = [3, 7, 1, 12, 5, 9, 2, 11, 4, 8, 6, 10, 9, 1, 12, 3, 7, 5, 11, 2, 10, 4, 8, 6];
const MEMORY_GAME = [2, 13, 0, 15, 1, 4, 4, 17, 5, 6, 6, 19, 3, 7, 7, 18, 8, 21, 9, 10, 9, 22, 10, 23, 3, 5, 3, 14, 5, 12, 11, 20, 1, 16];

// Quarti: won by the first player on the diagonal with a tall hollow piece,
// and one that fills the board.
const ALIKE_GAME = [46, 83, 234, 20, 76, 151, 107, 176, 13, 255, 165];
const ALIKE_DRAW = [73, 53, 135, 223, 12, 88, 98, 186, 160, 123, 228, 145, 45, 30, 195, 246];

// Tac: Bot against itself, won by the first player moving a stack of three
// along the middle row, and one settled by the flat stones on top. Each opens
// by placing the other player's stone (cafeStones.ts).
const STONES_GAME = [20, 0, 1, 2, 201, 1, 12, 201, 11, 1427, 211, 23, 1387, 72, 71, 41, 13, 14, 19, 264, 8, 288, 13, 433, 8, 488, 13, 633, 8, 9, 18, 198, 269, 17, 293, 222, 14, 234, 413, 1, 4463];
const STONES_COUNT = [24, 20, 10, 15, 12, 14, 9, 58, 234, 190, 17, 11, 7, 22, 23, 211, 864, 274, 1412, 233, 58, 313, 233, 18, 9, 389, 338, 19, 4, 12, 232, 8, 418, 18, 569, 19, 3, 2, 618, 18, 217, 11, 228, 13, 312, 798, 393, 12, 1038, 264, 333, 8, 388, 559, 14, 608, 388, 634, 13, 212, 393, 43, 269, 664, 318, 12, 18, 34, 15, 17];

const replay = (game: LocalCafeGame, moves: readonly number[]) => moves.reduce(playLocal, game);

const PREVIEWS: Record<string, () => LocalCafeGame> = {
  reversi: () => replay(startLocal("reversi"), REVERSI_GAME.slice(0, 15)),
  "reversi-bot": () => replay(startLocal("reversi", "a", "b"), REVERSI_GAME.slice(0, 16)),
  "reversi-pass": () => replay(startLocal("reversi"), REVERSI_PASS),
  "reversi-end": () => replay(startLocal("reversi", "a", "b"), REVERSI_GAME),
  mancala: () => replay(startLocal("mancala"), MANCALA_GAME.slice(0, 16)),
  "mancala-again": () => replay(startLocal("mancala"), MANCALA_GAME.slice(0, 9)),
  "mancala-capture": () => replay(startLocal("mancala"), MANCALA_GAME.slice(0, 20)),
  "mancala-end": () => replay(startLocal("mancala", "a", "b"), MANCALA_GAME),
  "fourInARow-bot": () => replay(startLocal("fourInARow", "a", "b"), BOT_GAMES.fourInARow),
  "ticTacToe-bot": () => replay(startLocal("ticTacToe", "a", "b"), BOT_GAMES.ticTacToe),
  "dotsAndBoxes-bot": () => replay(startLocal("dotsAndBoxes", "a", "b"), BOT_GAMES.dotsAndBoxes),
  "fiveInARow-bot": () => replay(startLocal("fiveInARow", "a", "b"), BOT_GAMES.fiveInARow),
  memory: () => replay(startLocal("memoryMatch", "a", undefined, MEMORY_DEAL), MEMORY_GAME.slice(0, 25)),
  "memory-pair": () => replay(startLocal("memoryMatch", "a", "b", MEMORY_DEAL), MEMORY_GAME.slice(0, 4)),
  "memory-miss": () => replay(startLocal("memoryMatch", "a", undefined, MEMORY_DEAL), MEMORY_GAME.slice(0, 6)),
  "memory-end": () => replay(startLocal("memoryMatch", "a", "b", MEMORY_DEAL), MEMORY_GAME),
  alike: () => replay(startLocal("alike", "a", "b"), ALIKE_GAME.slice(0, 6)),
  "alike-last": () => replay(startLocal("alike", "a", "b"), ALIKE_GAME.slice(0, 10)),
  "alike-end": () => replay(startLocal("alike", "a", "b"), ALIKE_GAME),
  "alike-draw": () => replay(startLocal("alike"), ALIKE_DRAW),
  "stones-opening": () => startLocal("stones", "a", "b"),
  stones: () => replay(startLocal("stones", "a", "b"), STONES_GAME.slice(0, 10)),
  "stones-stacks": () => replay(startLocal("stones", "a", "b"), STONES_GAME.slice(0, 38)),
  "stones-last": () => replay(startLocal("stones", "a", "b"), STONES_GAME.slice(0, 40)),
  "stones-end": () => replay(startLocal("stones", "a", "b"), STONES_GAME),
  "stones-count": () => replay(startLocal("stones", "a", "b"), STONES_COUNT),
};

export const CAFE_PREVIEWS = Object.keys(PREVIEWS);

/** A seeded game to open on, or null when `name` isn't one. */
export const previewGame = (name: string | undefined) => (name !== undefined && Object.hasOwn(PREVIEWS, name) ? PREVIEWS[name]() : null);

export const localResultWords = (winner: Winner, names: LocalNames) => (winner === "draw" ? "Draw" : `${names[winner]} wins`);
