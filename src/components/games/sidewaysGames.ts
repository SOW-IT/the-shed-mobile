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

type StackRoute = { key?: string; name: string; params?: object; state?: StackState };
type StackState = { routes: readonly StackRoute[] };

const turnsSideways = (route: StackRoute | undefined) =>
  route?.name === "games/[game]" && isSidewaysGame((route.params as { game?: unknown } | undefined)?.game);

const routesAround = (key: string, state: StackState | undefined): readonly StackRoute[] | null => {
  if (!state) return null;
  if (state.routes.some((each) => each.key === key)) return state.routes;
  for (const each of state.routes) {
    const found = routesAround(key, each.state);
    if (found) return found;
  }
  return null;
};

export const turnsWithoutSlide = (route: StackRoute, root: StackState | undefined): boolean => {
  if (turnsSideways(route)) return true;
  const stack = route.key === undefined ? null : routesAround(route.key, root);
  const at = stack ? stack.findIndex((each) => each.key === route.key) : -1;
  return stack !== null && at > 0 && turnsSideways(stack[at - 1]);
};
