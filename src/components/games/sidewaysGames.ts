import type { GameId } from "../../../shared/games";

/**
 * The games played sideways: on an iPhone the app turns to landscape while
 * one is in front (`useSideways`), and back upright when it goes.
 *
 * Their screen opens and closes without the stack's slide (the root layout).
 * The turn is the transition: a slide running at the same time as the turn
 * could stick halfway on iOS, leaving the game's last frame squashed on the
 * screen after Go back, the Games list behind it unreachable (the Slicer,
 * Mystic Man and Swoop iOS checks, 11 Dec 2026).
 */
export const SIDEWAYS_GAMES: readonly GameId[] = ["runner", "glider", "slicer"];

export const isSidewaysGame = (game: unknown): boolean => typeof game === "string" && (SIDEWAYS_GAMES as readonly string[]).includes(game);
