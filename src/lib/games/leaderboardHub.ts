// The words on the leaderboard hub's rows and the Games list: your place on
// each game's board, and whether the board's coins have started paying.

import { ordinal } from "../../../shared/coins";
import { GAME_IDS, type GameId } from "../../../shared/games";

/** Your best on a game's current board; rank is null past the last place the server counts to. */
type HubPlace = { game: GameId; score: number; rank: number | null };

/** Undefined while they load, null signed out. */
type Places = readonly HubPlace[] | null | undefined;

export const placeFor = (places: Places, game: GameId): HubPlace | null => places?.find((place) => place.game === game) ?? null;

/**
 * A hub row's line about you: "You: 4th", "No score yet", or nothing signed
 * out (there, the hub says once that scores need an account). `limit` is the
 * last place the server counts to.
 */
export const placeLine = (places: Places, game: GameId, limit: number): string | null => {
  if (places === null) return null;
  if (places === undefined) return "…";
  const place = placeFor(places, game);
  if (!place) return "No score yet";
  return place.rank === null ? `You: ${limit}+` : `You: ${ordinal(place.rank)}`;
};

/**
 * A Games list row's figure: "Best 4,210 · 3rd". The place is left off when
 * the best shown isn't the one on the board (a run still waiting to go up).
 */
export const bestLine = (best: number, places: Places, game: GameId): string | undefined => {
  if (best <= 0) return undefined;
  const place = placeFor(places, game);
  const placed = place !== null && place.rank !== null && place.score >= best;
  return `Best ${best.toLocaleString()}${placed ? ` · ${ordinal(place.rank ?? 0)}` : ""}`;
};

/** "7 of 10 players" while a board's coins wait for more people, or null once they pay. */
export const coinsWaiting = (entries: number, needed: number): string | null =>
  needed > 0 && entries < needed ? `${entries} of ${needed} players` : null;

/** The game a step left or right of this one, or null at either end. */
export const gameBeside = (game: GameId, step: -1 | 1): GameId | null => GAME_IDS[GAME_IDS.indexOf(game) + step] ?? null;

/** "3 of 7": where a game's board sits among them all. */
export const positionLabel = (game: GameId): string => `${GAME_IDS.indexOf(game) + 1} of ${GAME_IDS.length}`;
