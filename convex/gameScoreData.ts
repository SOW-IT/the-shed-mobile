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
  v.literal("snakes"),
  v.literal("doubles"),
  v.literal("stack"),
  v.literal("beat"),
  v.literal("harvest"),
  v.literal("gnome")
);

export const scoreGameIdValidator = v.union(
  v.literal("shooter"),
  v.literal("runner"),
  v.literal("flappy"),
  v.literal("glider"),
  v.literal("hop"),
  v.literal("chase"),
  v.literal("crossing"),
  v.literal("slicer"),
  v.literal("snakes"),
  v.literal("doubles"),
  v.literal("stack"),
  v.literal("beat-garden"),
  v.literal("beat-metro"),
  v.literal("beat-beach"),
  v.literal("harvest"),
  v.literal("gnome")
);

/**
 * The game ids a stored row may hold: the games above, and any whose backend
 * ships ahead of the game. A game's branch on the staging app writes its
 * rows to the dev backend, and main's next dev deploy must still accept
 * them. Functions take and return only gameIdValidator's ids, so main reads
 * these rows by a known game or drops them (`gameOf`). With no game ahead
 * (Snakes has arrived), it is the same union.
 */
export const storedGameIdValidator = gameIdValidator;
