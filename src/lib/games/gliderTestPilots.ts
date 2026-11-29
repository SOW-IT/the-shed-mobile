// The pilots and run helpers Swoop's tests fly with, shared by the
// glider*.test.ts files. The slowest tests live in files of their own so CI's
// test shards can run them side by side.
import { random } from "./random";
import { autoHold, groundAt, hold, newGlider, stepGlider, worldRules, type GliderState } from "./glider";

export const FRAME = 1 / 60;

export type Pilot = (state: GliderState) => boolean;

/** Plays a run with a pilot deciding, every frame, whether to hold. */
export const fly = (pilot: Pilot, seed = 1, until: (state: GliderState) => boolean = () => false, limit = 600) => {
  let state = newGlider(seed, 2);
  const frames: GliderState[] = [];
  while (!state.over && state.time < limit) {
    state = stepGlider(hold(state, pilot(state)), FRAME);
    frames.push(state);
    if (until(state)) break;
  }
  return { state, frames };
};

export const never: Pilot = () => false;

export const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

/** A pilot that looks ahead and holds when that lands it better: what a practised player does. */
const landingOf = (state: GliderState, heavy: boolean) => {
  let next = hold(state, heavy);
  for (let i = 0; i < 240 && !next.grounded; i++) next = stepGlider(next, FRAME);
  return { slope: groundAt(next.hills, next.x).slope, speed: next.speed, perfect: next.perfects > state.perfects };
};
export const practised: Pilot = (state) => {
  if (state.grounded) return groundAt(state.hills, state.x).slope < -0.02;
  const light = landingOf(state, false);
  if (light.perfect) return false;
  const heavy = landingOf(state, true);
  if (heavy.perfect) return true;
  if (light.slope < -0.05) return false;
  return heavy.speed > light.speed;
};

const PERFECT_WORTH = 480;
const gained = (from: GliderState, to: GliderState) => to.x + PERFECT_WORTH * (to.perfects - from.perfects);
const following = (state: GliderState, frames: number) => {
  let next = state;
  for (let i = 0; i < frames; i++) next = stepGlider(hold(next, autoHold(next)), FRAME);
  return next;
};
const planned = (state: GliderState, plan: readonly boolean[], step: number) => {
  let next = state;
  for (let i = 0; i < step * plan.length; i++) next = stepGlider(hold(next, plan[Math.floor(i / step)]), FRAME);
  return following(next, 40);
};
const bestMove = (state: GliderState, plans: readonly (readonly boolean[])[], step: number) => {
  const start = { ...state, popups: [] };
  let furthest = gained(start, following(start, step * plans[0].length + 40));
  let choice = autoHold(state);
  for (const plan of plans) {
    const reached = gained(start, planned(start, plan, step));
    if (reached > furthest) {
      furthest = reached;
      choice = plan[0];
    }
  }
  return choice;
};
const PAIRS = [true, false].flatMap((a) => [true, false].map((b) => [a, b]));
const TRIPLES = PAIRS.flatMap((pair) => [true, false].map((c) => [...pair, c]));

const lookahead = (plans: readonly (readonly boolean[])[], step: number, every: number, late = 0, lateFrames = 0, seed = 1): Pilot => {
  const rng = { seed: seed * 7919 };
  let choice = false;
  let frame = 0;
  let stuck = 0;
  return (state) => {
    frame++;
    if (stuck > 0) {
      stuck--;
      return choice;
    }
    if (frame % every !== 0) return choice;
    const wanted = bestMove(state, plans, step);
    if (wanted !== choice && late > 0 && random(rng) < late) {
      stuck = lateFrames;
      return choice;
    }
    choice = wanted;
    return choice;
  };
};

export const reading = () => lookahead(PAIRS, 15, 4);
export const careful = () => lookahead(TRIPLES, 15, 3);
const farSighted = () => lookahead(PAIRS, 30, 4);
const steady = () => lookahead(PAIRS, 45, 4);
export const good = (seed: number) => lookahead(PAIRS, 15, 5, 0.08, 10, seed);
export const withMistakes = (pilot: Pilot, seed: number): Pilot => {
  const rng = { seed: seed * 104729 };
  const at = [0, 1, 2].map((i) => 2 + i * 5 + random(rng) * 3);
  return (state) => {
    const choice = pilot(state);
    return at.some((t) => state.time >= t && state.time < t + 0.6) ? !choice : choice;
  };
};

export const finishWorld = (world: number, seed: number, pilot: Pilot) => {
  let state = newGlider(seed, 2, world);
  while (!state.over) {
    const before = state;
    state = stepGlider(hold(state, pilot(state)), FRAME);
    if (state.world > world) return 1 - before.daylight / worldRules(world).day;
  }
  return null;
};

export const perfectRun = (world: number, seed: number) =>
  finishWorld(world, seed, reading()) ??
  finishWorld(world, seed, careful()) ??
  finishWorld(world, seed, farSighted()) ??
  finishWorld(world, seed, steady());
