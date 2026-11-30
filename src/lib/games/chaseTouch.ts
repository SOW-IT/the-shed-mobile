// Garden Dash's touch rule: one touch is at most one action. A finger that
// has swiped (a lane, a turn, a jump or a slide) does nothing more, however
// far it drags or however long it's held, until it lifts and comes down again.

import type { Swipe } from "./chase";

/** A finger moving this far (in points) is a swipe. */
export const SWIPE_MIN = 22;

/** A finger on the board: where it came down, and whether it has made its action. */
export type ChaseTouch = { x: number; y: number; used: boolean };

/** A finger coming down. `used` when the touch itself was the action (it started the run). */
export const touchDown = (x: number, y: number, used = false): ChaseTouch => ({ x, y, used });

/** A finger moving: its swipe, the first time it has gone far enough, and the touch after. */
export const touchMove = (touch: ChaseTouch, x: number, y: number): { touch: ChaseTouch; swipe: Swipe | null } => {
  if (touch.used) return { touch, swipe: null };
  const dx = x - touch.x;
  const dy = y - touch.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return { touch, swipe: null };
  const swipe: Swipe = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
  return { touch: { ...touch, used: true }, swipe };
};
