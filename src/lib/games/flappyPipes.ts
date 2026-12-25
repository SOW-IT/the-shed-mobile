import { fixedColours } from "../../theme";
import type { flappyColours } from "./flappy";
import { blend } from "./glider";

/** How strongly the painted coast shows: full at night, faint by day. */
export const coastOpacity = (day: number) => 1 - 0.82 * day;

/**
 * A pipe's shine and rim: a soft light on its own colour by day. They go pale
 * as the sun sets, because around nightfall the pipe and its dark edge are
 * both close to the sky, and the shine is what shows where the pipe is.
 */
export const pipeShine = ({ pipe, day }: Pick<ReturnType<typeof flappyColours>, "pipe" | "day">) =>
  blend(pipe, fixedColours.games.flappy.cloud, 0.35 + 0.35 * Math.min(1, Math.max(0, (day - 0.55) * 6)));
