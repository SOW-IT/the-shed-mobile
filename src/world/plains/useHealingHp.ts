import { useEffect, useState } from "react";
import { hpNow, nextHealAt, type Rest } from "@shared/plainsFountain";

export const useHealingHp = (rest: Rest, most: number) => {
  const [now, setNow] = useState(Date.now);
  const next = nextHealAt(rest, most, now);
  useEffect(() => {
    if (next === null) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(50, next - Date.now()));
    return () => clearTimeout(timer);
  }, [next]);
  return hpNow(rest, most, now);
};
