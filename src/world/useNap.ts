import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { lastActiveAt, napState, stampCheckAt, stampDue, type NapSigns } from "@shared/nap";
import { isAppActive, subscribeForeground } from "./useForeground";
import type { WorldMember } from "./useWorld";

/** How long after a failed busy stamp the phone tries again. */
const STAMP_RETRY_MS = 3000;

type NapPerson = Pick<WorldMember, "memberId" | "isMe" | "walk" | "act" | "say" | "ask" | "reply" | "typing" | "activeAt" | "away" | "reading">;

/** What every phone knows of someone, for shared/nap.ts. */
const napSigns = (p: NapPerson, playing: boolean): NapSigns & { id: string } => ({
  id: p.memberId,
  walk: p.walk,
  act: p.act,
  say: p.say,
  ask: p.ask,
  reply: p.reply,
  typing: p.typing,
  activeAt: p.activeAt,
  busy: p.away !== undefined || p.reading === true || playing,
});

/**
 * Who's napping in the room, and `wake`, for this phone's own person to call
 * on any input. It renders only when someone falls asleep or wakes: it waits
 * for the next person due to nap rather than ticking.
 *
 * `engaged`: this phone's person is busy with something nobody else sees (a
 * menu, decorating, watching a game). They don't nap on their own screen, and
 * while the app is open their phone stamps `activeAt` every ACTIVE_STAMP_MS
 * so they don't nap on anyone else's. Still, or with the app in the
 * background, it writes nothing.
 */
export const useNap = ({
  people,
  playing,
  engaged,
  serverNow,
  enabled,
}: {
  people: readonly NapPerson[];
  /** Who's in a Café game or at a mahjong table: never napping. */
  playing: (memberId: string) => boolean;
  engaged: boolean;
  serverNow: () => number;
  enabled: boolean;
}) => {
  const activeM = useMutation(api.world.active);
  const me = people.find((p) => p.isMe);
  // Your input since the last time others can see; a wake from a nap is kept
  // in state too, so you wake on your own screen at once.
  const inputAt = useRef<number | null>(null);
  const [wokeAt, setWokeAt] = useState<number | null>(null);
  const sentAt = useRef<number | null>(null);
  const myShownAt = me ? lastActiveAt(napSigns(me, false)) : null;

  const [tick, setTick] = useState(0);
  const signs = useMemo(
    () =>
      people.map((p) => {
        const s = napSigns(p, playing(p.memberId));
        if (!p.isMe) return s;
        const woke = wokeAt !== null && (s.activeAt === undefined || wokeAt > s.activeAt) ? wokeAt : s.activeAt;
        return { ...s, activeAt: woke, busy: s.busy || engaged };
      }),
    [people, playing, engaged, wokeAt]
  );
  const { napping, nextAt } = useMemo(() => {
    void tick; // worked out again when the timer below fires
    return napState(signs, serverNow());
  }, [signs, serverNow, tick]);
  useEffect(() => {
    if (nextAt === null) return;
    const id = setTimeout(() => setTick((n) => n + 1), Math.max(0, nextAt - serverNow()) + 50);
    return () => clearTimeout(id);
  }, [nextAt, serverNow]);

  const live = useRef({ napping, me: me?.memberId });
  useEffect(() => {
    live.current = { napping, me: me?.memberId };
  });

  // Looks whether a stamp is due, sends it or waits for when it will be.
  // Set up again whenever what others see of you, or being busy, changes.
  const poke = useRef<() => void>(() => undefined);
  useEffect(() => {
    let id: ReturnType<typeof setTimeout> | null = null;
    // False once this effect is replaced or the World closes: a stamp that
    // fails after that schedules nothing (the new effect has checked already).
    let current = true;
    const check = () => {
      if (id !== null) clearTimeout(id);
      id = null;
      if (!enabled || !isAppActive()) return;
      const now = serverNow();
      const input = engaged ? now : inputAt.current;
      // A stamp on its way counts as shown, so it isn't sent twice.
      const sent = sentAt.current;
      const shown = sent === null ? myShownAt : myShownAt === null ? sent : Math.max(myShownAt, sent);
      const at = stampDue({ inputAt: input, shownAt: shown, now });
      if (at !== null) {
        sentAt.current = at;
        activeM({ at }).catch(() => {
          if (sentAt.current === at) sentAt.current = null;
          if (!current) return;
          // Try again a little later, not at once, while it keeps failing.
          if (id !== null) clearTimeout(id);
          id = setTimeout(check, STAMP_RETRY_MS);
        });
        return;
      }
      const later = stampCheckAt({ inputAt: input, shownAt: shown, busy: engaged });
      if (later !== null) id = setTimeout(check, Math.max(0, later - now) + 50);
    };
    poke.current = check;
    check();
    return () => {
      current = false;
      if (id !== null) clearTimeout(id);
      poke.current = () => undefined;
    };
  }, [activeM, serverNow, engaged, enabled, myShownAt]);

  const wake = useCallback(() => {
    const now = serverNow();
    inputAt.current = now;
    const mine = live.current.me;
    if (mine !== undefined && live.current.napping.has(mine)) setWokeAt(now);
    poke.current();
  }, [serverNow, setWokeAt]);
  // Coming back to the app is input: you've picked the phone up.
  useEffect(() => subscribeForeground((active) => active && wake()), [wake]);

  return { napping, wake };
};
