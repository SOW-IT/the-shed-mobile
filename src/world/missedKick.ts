import { ballAt, KICK_TOUCH, type Ball } from "../../shared/ball";
import { posAt, type Walk } from "../../shared/world";

/** How finely the stretch is replayed: 11 cm at walking speed, well inside the ball's reach. */
const STEP_MS = 50;

/**
 * Where my walk first reached the ball between `from` and `to`, or null. The
 * stage stands still while something covers it (the World map, the editor), so
 * the kick that fires on contact never sees a walk that reaches the ball
 * meanwhile: once the stage moves again, this replays the stretch it skipped.
 * Already touching at `from` doesn't count (that touch was kicked when it
 * began), nor does reaching the ball after the walk has ended.
 */
export const missedTouch = (walk: Walk, ball: Ball, from: number, to: number) => {
  const start = Math.max(from, walk.startedAt);
  let apart = false;
  for (let t = start; t <= to; t += STEP_MS) {
    const me = posAt(walk, t);
    if (!me.walking) return null;
    const there = ballAt(ball, t);
    const touching = Math.hypot(me.x - there.x, me.z - there.z) < KICK_TOUCH;
    if (touching && apart) return { me, ball: there };
    if (!touching) apart = true;
  }
  return null;
};
