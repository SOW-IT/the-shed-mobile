import { BUTTERFLY_LAP_MS, butterflyAt } from "./butterflies";
import { loopSteps, type LoopStep } from "./loopSteps";

/** The field's small art as loops: how long each takes to go round, and where it is on the way. artLoops.test.ts holds them to the waves they come from. */

/** Enough steps round a loop that the straight line between two of them is under half a pixel from the curve. */
const FLIGHT_STEPS = 250;
const FLAP_STEPS = 12;

/** How a plant sways: `turn` degrees either way, `speed` radians a second, from where in the sway its own `phase` has it. */
const SWAYS = { tuft: { turn: 7, speed: 1.6 }, flower: { turn: 9, speed: 1.3 } };
type Swaying = keyof typeof SWAYS;
const swayLap = ({ speed }: { speed: number }) => ((2 * Math.PI) / speed) * 1000;
export const SWAY_MS: Record<Swaying, number> = { tuft: swayLap(SWAYS.tuft), flower: swayLap(SWAYS.flower) };
export const swaySteps = (kind: Swaying, phase: number) => loopSteps(24, (share) => ({ turn: Math.sin(share * 2 * Math.PI + phase) * SWAYS[kind].turn }));

/** A cloud `start` units along a way of `span`, going `speed` a second: a lap, and how far into it the cloud is at time nought. */
export const cloudLap = ({ start, speed }: { start: number; speed: number }, span: number) => ({ ms: (span / speed) * 1000, begin: (start / speed) * 1000 });

const SNOW_FALLS = { near: 0.104, far: 0.046 };
/** How far round its sway a layer goes in one fall, in radians: a little more than once, so the two never line up. */
const SNOW_SWAYS = 8;
export const snowLaps = (depth: keyof typeof SNOW_FALLS) => ({ down: 1000 / SNOW_FALLS[depth], across: (2 * Math.PI * 1000) / (SNOW_SWAYS * SNOW_FALLS[depth]) });
export const SNOW_BLOWS = loopSteps(24, (share) => ({ x: Math.sin(share * 2 * Math.PI) * 6 }));

/** Butterfly `i`'s way round its home, each place on it put on screen by `place`. */
export const flightSteps = (home: { x: number; z: number }, i: number, place: (at: { x: number; y: number; z: number }) => LoopStep) => loopSteps(FLIGHT_STEPS, (share) => place(butterflyAt(home.x, home.z, i, (share * BUTTERFLY_LAP_MS) / 1000)));
export const flapSteps = (i: number) => loopSteps(FLAP_STEPS, (share) => ({ wide: 0.25 + 0.75 * Math.abs(Math.sin(share * Math.PI + i)) }));
