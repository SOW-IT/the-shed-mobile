import { mahjongSeatId, type MahjongTableId } from "../../../shared/mahjong/table";
import { posAt, type Walk } from "../../../shared/world";
import type { MahjongMine } from "./useMahjong";
import { useEffect, useState } from "react";

/** How close to a seat a finished walk must end to count as sitting on it (the World draws the sit pose within 0.25). */
const ON_SEAT = 0.25;

type Me = { seat?: string; walk: Walk | null };

/**
 * When you sit on your seat: the moment your walk to it ends there (in the
 * past when you're already on it). Null when you have no seat, or
 * your walk ends somewhere else.
 */
export const sitsAt = (me: Me | undefined, seat: { x: number; z: number } | null): number | null => {
  if (!me?.seat || !me.walk || !seat) return null;
  if (Math.hypot(me.walk.toX - seat.x, me.walk.toZ - seat.z) > ON_SEAT) return null;
  return posAt(me.walk, me.walk.startedAt).arrivesAt;
};

/** Your seat if you're sitting on it at `now`, undefined while you're still walking over (or have no seat). */
export const satIn = (me: Me | undefined, seat: { x: number; z: number } | null, now: number): string | undefined => {
  const at = sitsAt(me, seat);
  return at !== null && now >= at ? me?.seat : undefined;
};

/**
 * The seat you're sitting on: your seat once your walk there has ended,
 * undefined while you're still walking over. A timer on the page's clock
 * marks the arrival, so a menu that waits for the sit opens as the sit pose
 * starts (on the next frame when you're already there). The arrival is kept
 * in state rather than read from the clock while rendering, which the React
 * Compiler would memoize.
 */
export const useSatIn = (me: Me | undefined, seat: { x: number; z: number } | null, serverNow: () => number): string | undefined => {
  const at = sitsAt(me, seat);
  const [reached, setReached] = useState<number | null>(null);
  useEffect(() => {
    if (at === null) return;
    const id = setTimeout(() => setReached(at), Math.max(0, at - serverNow()));
    return () => clearTimeout(id);
  }, [at, serverNow]);
  return at !== null && reached === at ? me?.seat : undefined;
};

/** Whether the lobby is open for you: seated at a table that hasn't started. */
export const inLobbyAt = (mine: MahjongMine | null, mySeat: string | undefined) => mine !== null && mine.phase === "lobby" && mySeat === mahjongSeatId(mine.table as MahjongTableId, mine.mySeat);

export const playingAtTable = (mine: MahjongMine | null, mySeat: string | undefined) => {
  if (mine === null || mine.phase === "lobby" || mine.hand === null) return false;
  return mine.phase === "ended" || mySeat === mahjongSeatId(mine.table as MahjongTableId, mine.mySeat);
};
