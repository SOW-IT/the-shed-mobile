import { useEffect, useState } from "react";

/** How often a ticking mahjong clock moves on: the turn timer's bar, the dice, the deal, the start's countdown. */
const TICK_MS = 250;

/** The earliest of `deadlines` still to come after `now`, or null when none is. */
export const nextDeadline = (deadlines: readonly (number | undefined)[], now: number): number | null => {
  let next: number | null = null;
  for (const at of deadlines) if (at !== undefined && at > now && (next === null || at < next)) next = at;
  return next;
};

/**
 * The server's time for the mahjong table and lobby. While `fast` (the dice
 * and the deal, the start's countdown) it moves on every TICK_MS. Otherwise it
 * moves only when one of `deadlines` passes (a chat bubble or an emote at the
 * table going), so a table nobody's playing on renders only when the game
 * changes. The turn timer keeps a clock of its own (useTicking).
 */
export const useTableClock = (serverNow: () => number, on: boolean, fast: boolean, deadlines: readonly (number | undefined)[]) => {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(serverNow());
    // Catch up as soon as it's on or changes pace.
    const first = setTimeout(tick, 0);
    const id = fast ? setInterval(tick, TICK_MS) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [on, fast, serverNow]);
  const wake = on && !fast ? nextDeadline(deadlines, now) : null;
  useEffect(() => {
    if (wake === null) return;
    let id: ReturnType<typeof setTimeout>;
    // The server's time can move back a little (the offset to it is re-measured), so a timeout can fire
    // before `wake`: it waits again for what's left rather than storing a time that changes nothing.
    const arm = () => {
      id = setTimeout(() => {
        const at = serverNow();
        if (at < wake) arm();
        else setNow(at);
      }, Math.max(0, wake - serverNow()) + 1);
    };
    arm();
    return () => clearTimeout(id);
  }, [wake, serverNow]);
  return now;
};

/** The server's time every TICK_MS while `on`: for the one thing that shows it (the turn timer), so nothing else renders. */
export const useTicking = (serverNow: () => number, on = true) => useTableClock(serverNow, on, true, []);
