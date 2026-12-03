import { useEffect, useState } from "react";
import { hpNow, nextHealAt, type Rest } from "@shared/plainsFountain";

export const useHealingHp = (rest: Rest, most: number, clock: () => number = Date.now) => {
  const [now, setNow] = useState(clock);
  const next = nextHealAt(rest, most, now);
  useEffect(() => {
    if (next === null) return;
    const timer = setTimeout(() => setNow(clock()), Math.max(50, next - clock()));
    return () => clearTimeout(timer);
  }, [next, clock]);
  return hpNow(rest, most, now);
};
