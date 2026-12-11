import { useEffect, useState } from "react";
import type { CafeTableGames as CafeTableGamesScreen } from "./CafeTableGames";
import type { GAME_SCREENS as GameScreens } from "./gameScreens";

/**
 * The arcade's games and the café's table games, loaded on their own on the
 * web. Each is wanted from two places, a route (games/[game], games/cafe) and
 * the offline games, and the web export puts any module two lazily loaded
 * parts share into the one shared file every page loads first: about 900 KB
 * of games on every page. Loaded here, each is one file of its own, fetched
 * when a game opens or the offline games preload. On iOS and Android
 * (gameLoads.native.tsx) they're in the app and there from the first frame.
 */
const lazy = <T,>(load: () => Promise<T>) => {
  let value: T | undefined;
  let pending: Promise<T> | null = null;
  const preload = () =>
    (pending ??= load().then(
      (loaded) => (value = loaded),
      (error: unknown) => {
        pending = null;
        throw error;
      }
    ));
  /** The module once it's loaded, undefined until then. A failed load goes to the error boundary. */
  const useLoaded = () => {
    const [loaded, setLoaded] = useState(() => value);
    const [failed, setFailed] = useState<{ error: unknown } | null>(null);
    useEffect(() => {
      if (loaded !== undefined) return;
      let live = true;
      preload().then(
        (next) => live && setLoaded(() => next),
        (error: unknown) => live && setFailed({ error })
      );
      return () => {
        live = false;
      };
    }, [loaded]);
    if (failed) throw failed.error;
    return loaded;
  };
  return { preload, useLoaded };
};

const gameScreens = lazy<typeof GameScreens>(() => import("./gameScreens").then((m) => m.GAME_SCREENS));
const cafeTableGames = lazy<typeof CafeTableGamesScreen>(() => import("./CafeTableGames").then((m) => m.CafeTableGames));

export const useGameScreens = gameScreens.useLoaded;
export const useCafeTableGames = cafeTableGames.useLoaded;
/** Both, for playing offline: a web page can't fetch them once the connection has gone. */
export const preloadGames = () => Promise.all([gameScreens.preload(), cafeTableGames.preload()]);
