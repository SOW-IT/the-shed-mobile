import * as cafe from "./CafeTableGames";
import * as guess from "./GuessGame";
import * as spotOn from "./SpotOnGame";
import { GAME_SCREENS } from "./gameScreens";

// On iOS and Android the games are in the app: there from the first frame,
// as before. The web loads them on their own (gameLoads.tsx).
export const useGameScreens = () => GAME_SCREENS;
export const useCafeTableGames = () => cafe;
export const useGuessGame = () => guess;
export const useSpotOnGame = () => spotOn;
export const preloadGames = () => Promise.resolve();
