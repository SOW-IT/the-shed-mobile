import { AMBIENT_FRAME_MS } from "./frameClock";

/**
 * One timer for everything paddling: each tick sets every paddler's time in
 * the same callback, so React draws them all in one commit rather than one
 * commit each on timers of their own (two people in the pond were 24 to 30
 * commits a second, standing still). Returns the call that stops this one; the
 * timer stops with the last.
 */
const paddlers = new Set<() => void>();
let paddleTimer: ReturnType<typeof setInterval> | null = null;
export const paddleAlong = (tick: () => void) => {
  paddlers.add(tick);
  paddleTimer ??= setInterval(() => paddlers.forEach((each) => each()), AMBIENT_FRAME_MS);
  return () => {
    paddlers.delete(tick);
    if (paddlers.size === 0 && paddleTimer !== null) {
      clearInterval(paddleTimer);
      paddleTimer = null;
    }
  };
};
