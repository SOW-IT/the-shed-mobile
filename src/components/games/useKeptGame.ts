import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { keptAfterFailure, type KeptKind } from "@/lib/games/keptGame";
import { dropKept, keepGame, readKept } from "@/lib/games/keptGameStore";
import { closedByFailure, onBeforeRestart, restartStarted } from "@/lib/restartHold";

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
 * the app or a crash doesn't, so the game opens on it again. A screen that
 * throws (the error screen closes the game) keeps the game as it last drew
 * it, once (keptAfterFailure).
 */
export const useKeepGame = <T>(
  kind: KeptKind,
  state: T | null,
  owner: string | null = null,
  {
    ticking = false,
  }: {
    /**
     * A clock runs in the game without its state changing (a Guess! turn):
     * it's written every KEEP_EVERY_MS all the same, so the time it was kept
     * at (what the clock is held at when it carries on) keeps up.
     */
    ticking?: boolean;
  } = {}
): void => {
  const latest = useRef<{ state: T | null; owner: string | null }>({ state, owner });
  // Whether this screen has kept anything: only then is it its to let go.
  const kept = useRef(false);
  // Counted from opening, so a game carried on that closes the app straight
  // away (a crash) isn't saved again first, and isn't opened again on the
  // next start (gameToReopen).
  const [openedAt] = useState(() => Date.now());
  const writtenAt = useRef(openedAt);

  // Whether the game is kept now: false only when it couldn't be written.
  const write = useCallback((): boolean => {
    const { state: now, owner: by } = latest.current;
    writtenAt.current = Date.now();
    if (now !== null) {
      kept.current = true;
      return keepGame(kind, now, by);
    }
    if (kept.current) {
      kept.current = false;
      dropKept(kind);
    }
    return true;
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
    if (!ticking) return;
    const timer = setInterval(() => {
      if (latest.current.state !== null) write();
    }, KEEP_EVERY_MS);
    return () => clearInterval(timer);
  }, [ticking, write]);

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
      if (closedByFailure()) {
        const { state: last, owner: by } = latest.current;
        if (keptAfterFailure(last !== null, readKept(kind)?.rescued === true)) keepGame(kind, last, by, { rescued: true });
        else dropKept(kind);
        return;
      }
      dropKept(kind);
    },
    [kind]
  );
};
