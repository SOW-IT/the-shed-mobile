import { useEffect, useState } from "react";
import { preloadGameArt } from "./gameArt";
import type { GAME_SCREENS as GameScreens } from "./gameScreens";
import { preloadGolf } from "./LazyGolf";

type CafeModule = typeof import("./CafeTableGames");
type GuessModule = typeof import("./GuessGame");
type SpotOnModule = typeof import("./SpotOnGame");

/**
 * The arcade's games, the café's table games and the party games, loaded on their own
 * on the web. Each is wanted from two places, a route (games/[game], games/cafe) and
 * the offline games, and the web export puts any module two lazily loaded
 * parts share into the one shared file every page loads first: about 900 KB
 * of games on every page. Loaded here, each is one file of its own, fetched
 * when a game opens or the offline games preload. On iOS and Android
 * (gameLoads.native.tsx) they're in the app and there from the first frame.
 */
type Loader<T> = { load: () => Promise<T>; value?: T; pending?: Promise<T> };

const preload = <T,>(loader: Loader<T>) =>
  (loader.pending ??= loader.load().then(
    (loaded) => (loader.value = loaded),
    (error: unknown) => {
      loader.pending = undefined;
      throw error;
    }
  ));

/**
 * The module once it's loaded, undefined until then. A failed load goes to
 * the error boundary. (A plain hook over a loader object: the React Compiler
 * lost a closure's variable when this was a hook made inside a function.)
 */
const useLoaded = <T,>(loader: Loader<T>) => {
  const [loaded, setLoaded] = useState(() => loader.value);
  const [failed, setFailed] = useState<{ error: unknown } | null>(null);
  useEffect(() => {
    if (loaded !== undefined) return;
    let live = true;
    preload(loader).then(
      (next) => live && setLoaded(() => next),
      (error: unknown) => live && setFailed({ error })
    );
    return () => {
      live = false;
    };
  }, [loaded, loader]);
  if (failed) throw failed.error;
  return loaded;
};

const gameScreens: Loader<typeof GameScreens> = { load: () => import("./gameScreens").then((m) => m.GAME_SCREENS) };
const cafeTableGames: Loader<CafeModule> = { load: () => import("./CafeTableGames") };
const guessGame: Loader<GuessModule> = { load: () => import("./GuessGame") };
const spotOnGame: Loader<SpotOnModule> = { load: () => import("./SpotOnGame") };

export const useGameScreens = () => useLoaded(gameScreens);
/** The café module (render `cafe.CafeTableGames`), undefined until it has loaded. */
export const useCafeTableGames = () => useLoaded(cafeTableGames);
/** The Guess! module (render `guess.GuessGame`), undefined until it has loaded. */
export const useGuessGame = () => useLoaded(guessGame);
/** The Spot On module (render `spotOn.SpotOnGame`), undefined until it has loaded. */
export const useSpotOnGame = () => useLoaded(spotOnGame);
/** All of them, for playing offline: a web page can't fetch them once the connection has gone. */
export const preloadGames = () => {
  const games = Promise.all([preload(gameScreens), preload(cafeTableGames), preload(guessGame), preload(spotOnGame), preloadGolf()]);
  preloadGameArt();
  return games;
};
