// The words on the leaderboard hub's rows and the Games list: your place on
// each game's board, and whether the board's coins have started paying.

import { ordinal } from "../../../shared/coins";
import { boardsOf, GAME_IDS, type GameId, type ScoreGameId } from "../../../shared/games";

/** Your best on a game's current board; rank is null past the last place the server counts to. */
type HubPlace = { game: ScoreGameId; score: number; rank: number | null };

/** Undefined while they load, null signed out. */
type Places = readonly HubPlace[] | null | undefined;

export const placeFor = (places: Places, game: GameId): HubPlace | null => 
  places
    ?.filter((place) => boardsOf(game).includes(place.game))
    .reduce<HubPlace | null>((best, place) => (best && (best.score > place.score || (best.score === place.score && (best.rank ?? Infinity) <= (place.rank ?? Infinity))) ? best : place), null) ?? null;

/**
 * A hub row's line about you: "You: 4th", "No score yet", or nothing signed
 * out (there, the hub says once that scores need an account). `limit` is the
 * last place the server counts to.
 */
export const placeLine = (places: Places, game: GameId, limit: number): string | null => {
  if (places === null) return null;
  if (places === undefined) return "…";
  const mine = places.filter((each) => boardsOf(game).includes(each.game));
  if (mine.length === 0) return "No score yet";
  const place = mine.reduce((best, each) => ((each.rank ?? Infinity) < (best.rank ?? Infinity) ? each : best));
  return place.rank === null ? `You: ${limit}+` : `You: ${ordinal(place.rank)}`;
};

/**
 * A game card's figures, each on its own line at the card's top right: your
 * best ("4,210") and your place under it ("3rd"). The place is null when the
 * best shown isn't the one on the board (a run still waiting to go up) or the
 * board doesn't count you yet; both are null before you've a best.
 */
export const bestFigures = (best: number, places: Places, game: GameId): { best: string; place: string | null } | null => {
  if (best <= 0) return null;
  const place = placeFor(places, game);
  const placed = place !== null && place.rank !== null && place.score >= best;
  return { best: best.toLocaleString(), place: placed ? ordinal(place.rank ?? 0) : null };
};

/** "7 of 10 players" while a board's coins wait for more people, or null once they pay. */
export const coinsWaiting = (entries: number, needed: number): string | null =>
  needed > 0 && entries < needed ? `${entries} of ${needed} players` : null;

/**
 * How far to scroll the leaderboard's row of game logos so this game's sits
 * in the middle of a row `view` wide: 0 at the start, never past the end.
 * Each logo is `size` wide with `gap` between, after `pad` at either end.
 */
export const logoScrollX = (game: GameId, view: number, size: number, gap: number, pad: number): number => {
  const content = pad * 2 + GAME_IDS.length * size + (GAME_IDS.length - 1) * gap;
  const centre = pad + GAME_IDS.indexOf(game) * (size + gap) + size / 2;
  return Math.round(Math.min(Math.max(0, centre - view / 2), Math.max(0, content - view)));
};
