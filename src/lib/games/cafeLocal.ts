import { applyMove, CAFE_BOT_NAME, cafeBotMove, newBoard, otherSide, type CafeBoard, type CafeGameKind, type Side, type Winner } from "../../../shared/cafeGames";

/** An offline game: two people passing the phone, or one against the bot (`bot` is the side it plays). */
export type LocalCafeGame = { kind: CafeGameKind; board: CafeBoard; starter: Side; winner: Winner | null; bot?: Side };
export type LocalNames = { a: string; b: string };

export const DEFAULT_NAMES: LocalNames = { a: "Player 1", b: "Player 2" };
export const NAME_MAX = 20;

export const startLocal = (kind: CafeGameKind, starter: Side = "a", bot?: Side): LocalCafeGame => ({
  kind,
  board: { ...newBoard(kind), turn: starter },
  starter,
  winner: null,
  ...(bot ? { bot } : {}),
});

export const playLocal = (game: LocalCafeGame, move: number): LocalCafeGame => {
  if (game.winner !== null) return game;
  const result = applyMove(game.kind, game.board, game.board.turn, move);
  if (!result.ok) return game;
  return { ...game, board: result.board, winner: result.winner ?? null };
};

export const rematchLocal = (game: LocalCafeGame): LocalCafeGame => startLocal(game.kind, otherSide(game.starter), game.bot);

/** Whether it's the bot's go. */
export const botsTurn = (game: LocalCafeGame) => game.bot !== undefined && game.winner === null && game.board.turn === game.bot;

/** How long the bot seems to think before it moves. */
export const BOT_THINK_MS = 700;

/** Plays the bot's move, when it's the bot's go. */
export const playBot = (game: LocalCafeGame, random: () => number = Math.random): LocalCafeGame => {
  if (!botsTurn(game)) return game;
  const move = cafeBotMove(game.kind, game.board, game.board.turn, random);
  return move === null ? game : playLocal(game, move);
};

/** The names shown for a game: the bot's side is always the bot. */
export const shownNames = (game: Pick<LocalCafeGame, "bot"> | null, names: LocalNames): LocalNames => (game?.bot ? { ...names, [game.bot]: CAFE_BOT_NAME } : names);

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

// Seeded games for the screenshots (`/games/cafe?preview=…`): real moves,
// replayed, so each shows a board the rules could reach.
const REVERSI_GAME = [19, 18, 17, 11, 3, 20, 21, 12, 5, 16, 44, 4, 2, 52, 13, 22, 60, 10, 23, 31, 24, 32, 39, 29, 26, 25, 37, 43, 34, 61, 33, 59, 30, 38, 47, 45, 40, 42, 51, 46, 41, 58, 53, 50, 8, 6, 7, 9, 0, 1, 15, 14, 48, 55, 63, 62, 54, 49, 56, 57];
const REVERSI_PASS = [26, 18, 44, 25, 24, 45, 46, 32, 9, 16];

const replay = (game: LocalCafeGame, moves: readonly number[]) => moves.reduce(playLocal, game);

const PREVIEWS: Record<string, () => LocalCafeGame> = {
  reversi: () => replay(startLocal("reversi"), REVERSI_GAME.slice(0, 15)),
  "reversi-bot": () => replay(startLocal("reversi", "a", "b"), REVERSI_GAME.slice(0, 16)),
  "reversi-pass": () => replay(startLocal("reversi"), REVERSI_PASS),
  "reversi-end": () => replay(startLocal("reversi", "a", "b"), REVERSI_GAME),
};

export const CAFE_PREVIEWS = Object.keys(PREVIEWS);

/** A seeded game to open on, or null when `name` isn't one. */
export const previewGame = (name: string | undefined) => (name !== undefined && Object.hasOwn(PREVIEWS, name) ? PREVIEWS[name]() : null);

export const localResultWords = (winner: Winner, names: LocalNames) => (winner === "draw" ? "Draw" : `${names[winner]} wins`);
