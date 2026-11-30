import { v } from "convex/values";

export const gameIdValidator = v.union(
  v.literal("shooter"),
  v.literal("runner"),
  v.literal("flappy"),
  v.literal("glider"),
  v.literal("hop"),
  v.literal("chase"),
  v.literal("crossing"),
  v.literal("slicer"),
  // Snakes' backend ships ahead of the game (shared/games.ts, SCORE_GAME_IDS).
  v.literal("snakes")
);

/**
 * The game ids a stored row may hold: the games above, and any whose backend
 * ships ahead of the game. A game's branch on the staging app writes its
 * rows to the dev backend, and main's next dev deploy must still accept
 * them. Functions take and return only gameIdValidator's ids, so main reads
 * these rows by a known game or drops them (`gameOf`). With no game ahead
 * of the functions (Snakes' are here), it is the same union.
 */
export const storedGameIdValidator = gameIdValidator;
