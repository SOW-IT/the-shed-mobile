import { useEffect, useState } from "react";
import { hpNow, nextHealAt, type Rest } from "@shared/plainsFountain";

export const useHealingHp = (rest: Rest, most: number, clock: () => number = Date.now) => {
  const [now, setNow] = useState(clock);
  const next = nextHealAt(rest, most, now);
  useEffect(() => {
    if (next === null) return;
    // Never short of the tick it waited for: the server clock's offset can step back a few ms meanwhile, and a
    // `now` just before `next` left `next` unchanged, so no new timer came and the HP stood still.
    const timer = setTimeout(() => setNow(Math.max(next, clock())), Math.max(50, next - clock()));
    return () => clearTimeout(timer);
  }, [next, clock]);
  return hpNow(rest, most, now);
};
