import type { GameId } from "../../../shared/games";

export const GOLF_TITLE = "Mini Golf";

/** Where the leaderboard's menu is: the hub of every game, or one game's board. */
export type LeaderboardView = "hub" | "golf" | GameId;

/**
 * Where the menu's back arrow goes, from the arcade or the Games screen: a
 * board goes back to the hub, and the hub out of the leaderboard (to the
 * games). Over a game there's no hub: back leaves the game.
 */
export const menuBack = (view: LeaderboardView): LeaderboardView | "out" => (view === "hub" ? "out" : "hub");

/**
 * Play on a board shown over a game: the same game starts a new run in place,
 * another game takes this one's place.
 */
export const inGamePlay = (playing: GameId | null, next: GameId): "again" | "switch" => (next === playing ? "again" : "switch");
