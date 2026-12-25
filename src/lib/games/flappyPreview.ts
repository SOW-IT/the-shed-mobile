// Flap for test builds: still moments for screenshots (?preview=orange), one for each colour the pipes go through.
import { FLAPPY, flap, flappyAt, stepFlappy, type FlappyState } from "./flappy";
import type { FlappyPreview } from "./previewNames";

const STEP = 1 / 60;
/** How long is played on, so pipes have come onto the board. */
const STEPS = 170;
const GAPS: Record<FlappyPreview, number> = { green: 0, orange: 100, purple: 180 };

/** Flaps when the bird has dropped below the middle of the next gap. */
const steer = (state: FlappyState) => {
  const next = state.pipes.find((pipe) => pipe.x + FLAPPY.pipeWidth > state.width * 0.2);
  const target = next ? next.gapTop + next.gapHeight / 2 : state.height * 0.42;
  return state.y > target + 34 && state.vy > -120 ? flap(state) : state;
};

export const previewFlappy = (preview: FlappyPreview, width: number, height: number) => {
  let state = flap(flappyAt(width, height, 1, GAPS[preview]));
  for (let i = 0; i < STEPS; i++) state = stepFlappy(steer(state), STEP);
  return state;
};
