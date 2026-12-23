import { fixedColours } from "../../theme";
import type { flappyColours, FlappyPalette } from "./flappy";
import { blend } from "./glider";

const c = fixedColours.games.flappy;

/** The harbour posts' timber through the day, over the live sky. */
export const POST_COLOURS: Pick<FlappyPalette, "pipe" | "pipeSunset" | "pipeNight" | "pipeShadow"> = {
  pipe: blend(c.groundNight, c.beak, 0.42),
  pipeSunset: blend(c.groundNight, c.beak, 0.2),
  pipeNight: blend(c.groundNight, c.cloud, 0.32),
  pipeShadow: c.eye,
};

/**
 * The posts' edge: dark by day, then a pale rim. The rim is in place while
 * the timber still stands dark against the evening, so one always shows.
 */
export const postOutline = ({ outline, day }: Pick<ReturnType<typeof flappyColours>, "outline" | "day">) =>
  blend(outline, c.cloud, Math.min(0.72, Math.max(0, day - 0.6) * 4.5));
