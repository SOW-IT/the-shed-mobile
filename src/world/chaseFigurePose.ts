// How each of Garden Dash's figures stands in a frame of the run: which way
// it faces, which running frame shows, how it's squashed and tipped. Both of
// the game's renderers (React Native views, and Skia on a build that has it)
// place the figures from here, so they draw the same run the same way.

import { FARMER, JOSH_QUEK, WILFRED, type Look } from "@shared/world";
import { huggingOf, type ChaseState } from "@/lib/games/chase";
import { CHASE } from "@/lib/games/chaseTuning";
import type { FigureId } from "./chaseScene";

/** Who chases you. */
export const CHASER_LOOKS: Record<Exclude<FigureId, "player">, Look> = {
  joshk: FARMER.look,
  wilfred: WILFRED.look,
  joshq: JOSH_QUEK.look,
};

/** A person is drawn about this many units tall. */
export const PERSON_UNITS = 1.6;

/** Headings in the hug: you turn round to face the camera, and they lean in from the sides. */
export const HUG_HEADINGS: Record<FigureId, number> = { player: 0, joshk: 1.2, wilfred: -1.2, joshq: 0 };
/** Seen from behind, running away from the camera. */
export const BEHIND = Math.PI;
/** A stumble's wobble lasts this long. */
const WOBBLE_SECONDS = 0.45;
/** Each chaser's stride runs this far out of step with yours. */
const STRIDE_OFFSET: Record<FigureId, number> = { player: 0, joshk: 0.33, wilfred: 0.66, joshq: 0.5 };

/** The three drawings a figure is ever shown in: two running frames a half stride apart, and the hug. */
export type FigureFrame = 0 | 1 | 2;

export type FigurePose = {
  heading: number;
  stride: number;
  hugging: boolean;
  airborne: boolean;
  /** Squashed upright: a slide, or sinking into a pit. */
  squash: number;
  /** Tipped, in degrees: a stumble's wobble. */
  tilt: number;
  frame: FigureFrame;
};

/** Which of a figure's drawings shows. */
const frameOf = (hugging: boolean, airborne: boolean, stride: number): FigureFrame => (hugging ? 2 : airborne ? 0 : stride % 1 < 0.5 ? 0 : 1);

/** How `figure` stands at this moment of the run. */
export const figurePose = (state: ChaseState, figure: FigureId): FigurePose => {
  const hugging = huggingOf(state);
  const player = figure === "player";
  // Into a pit: you sink where you stand, down to your head.
  const sink = state.y < 0 ? 1 + (state.y / CHASE.obstacles.pit.depth) * 0.72 : 1;
  const wobble = state.stumbledAt !== null && state.time - state.stumbledAt < WOBBLE_SECONDS ? Math.sin((state.time - state.stumbledAt) * 40) * 9 : 0;
  const stride = state.stride + STRIDE_OFFSET[figure];
  const airborne = player && state.y > 0;
  return {
    heading: hugging ? HUG_HEADINGS[figure] : BEHIND,
    stride,
    hugging,
    airborne,
    squash: !player ? 1 : state.slideFor > 0 && !state.end ? 0.55 : sink,
    tilt: player ? wobble : 0,
    frame: frameOf(hugging, airborne, stride),
  };
};
