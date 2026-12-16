import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import type { KeptKind } from "@/lib/games/keptGame";
import { dropKept, keepGame } from "@/lib/games/keptGameStore";
import { onBeforeRestart, restartStarted } from "@/lib/restartHold";

/**
 * How often a game in play is written to the phone. It's also written the
 * moment the app leaves the front and just before an update restarts it, so
 * this only matters for a crash.
 */
const KEEP_EVERY_MS = 3000;

/**
 * Keeps a game in progress on the phone (keptGame.ts): `state` while there's
 * something to lose, null when there isn't (not started, or over). Leaving
 * the game (the screen closing) lets it go; an update's restart, iOS closing
 * the app or a crash doesn't, so the game opens on it again.
 */
export const useKeepGame = <T>(kind: KeptKind, state: T | null, owner: string | null = null): void => {
  const latest = useRef<{ state: T | null; owner: string | null }>({ state, owner });
  // Whether this screen has kept anything: only then is it its to let go.
  const kept = useRef(false);
  // Counted from opening, so a game carried on that closes the app straight
  // away (a crash) isn't saved again first, and isn't opened again on the
  // next start (gameToReopen).
  const [openedAt] = useState(() => Date.now());
  const writtenAt = useRef(openedAt);

  const write = useCallback(() => {
    const { state: now, owner: by } = latest.current;
    writtenAt.current = Date.now();
    if (now !== null) {
      kept.current = true;
      keepGame(kind, now, by);
    } else if (kept.current) {
      kept.current = false;
      dropKept(kind);
    }
  }, [kind]);

  useEffect(() => {
    latest.current = { state, owner };
    // A game carried on is this screen's to let go, even before it's written again.
    if (state !== null) kept.current = true;
    if (state === null) {
      write();
      return;
    }
    const wait = KEEP_EVERY_MS - (Date.now() - writtenAt.current);
    if (wait <= 0) {
      write();
      return;
    }
    const timer = setTimeout(write, wait);
    return () => clearTimeout(timer);
  }, [state, owner, write]);

  useEffect(() => {
    // Out of the front, iOS may close the app at any time.
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") write();
    });
    const stop = onBeforeRestart(write);
    // A web page reloaded or closed is written as it goes, too.
    const page = Platform.OS === "web" && typeof window !== "undefined" ? window : null;
    page?.addEventListener("pagehide", write);
    return () => {
      subscription.remove();
      stop();
      page?.removeEventListener("pagehide", write);
    };
  }, [write]);

  useEffect(
    () => () => {
      // Closed by the app restarting for an update, not left: it carries on after.
      if (!kept.current || restartStarted()) return;
      kept.current = false;
      dropKept(kind);
    },
    [kind]
  );
};
