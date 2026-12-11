import { CafeTableGames } from "./CafeTableGames";
import { GAME_SCREENS } from "./gameScreens";

// On iOS and Android the games are in the app: there from the first frame,
// as before. The web loads them on their own (gameLoads.tsx).
export const useGameScreens = () => GAME_SCREENS;
export const useCafeTableGames = () => CafeTableGames;
export const preloadGames = () => Promise.resolve();
