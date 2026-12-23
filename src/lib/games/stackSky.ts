import { fixedColours } from "../../theme";
import { worldColours } from "../../worldColours";
import { colourAt } from "./glider";
import { STACK } from "./stackTuning";
import type { StackState } from "./stack";

const { glider } = fixedColours.games;

/** Bales the view has risen, and the sky there: afternoon, sunset, then stars. */
const SKY = [
  [0, worldColours.sky],
  [10, worldColours.sky],
  [20, glider.sky[0][1]],
  [32, glider.sky[4][1]],
  [48, glider.sky[5][1]],
] as const;

/** From this many bales up, light text reads better than dark. */
const DARK_FROM = 35;

/**
 * The night's moon, from the board's own top right, its glow included. Its
 * disc is the middle 36, clear of the score above the board.
 */
export const STACK_MOON = { size: 150, top: -39, right: 6 };

/** The sky behind the stack as the view rises with it, and how much of the night shows (0 to 1). */
export const stackSky = ({ camera }: Pick<StackState, "camera">) => {
  const risen = camera / STACK.baleHeight;
  return {
    sky: colourAt(SKY, risen),
    night: Math.min(1, Math.max(0, (risen - 34) / 14)),
    dark: risen >= DARK_FROM,
  };
};
