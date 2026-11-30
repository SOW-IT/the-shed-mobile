import type { CafeBoard, Side } from "../cafeGames";

/**
 * A game's bot: its move for `side` on `board`, or null when it has none.
 * `seen` is what it has seen of the cards in Memory Match (rememberFlip);
 * the other games ignore it.
 */
export type CafeBot = (board: CafeBoard, side: Side, random: () => number, seen?: readonly number[]) => number | null;

export type Mark = 1 | 2;
export const markOf = (side: Side): Mark => (side === "a" ? 1 : 2);
export const otherMark = (mark: Mark): Mark => (mark === 1 ? 2 : 1);

export const pickOf = <T>(list: readonly T[], random: () => number) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * The best of the scored moves, or now and then (`slip` of the time) the
 * second best, so the bot can be beaten. A move scored at or below `floor`
 * (one that loses at once) is never slipped into. Null when there are none.
 */
export const bestOrSlip = (scored: readonly { move: number; score: number }[], slip: number, random: () => number, floor = -Infinity) => {
  const ranked = [...scored].sort((p, q) => q.score - p.score);
  if (ranked.length === 0) return null;
  const second = ranked[1];
  return second !== undefined && second.score > floor && random() < slip ? second.move : ranked[0].move;
};
