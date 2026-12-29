import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));

const { advance } = await import("./useGameLoop");
const { newRunner, stepRunner } = await import("../../lib/games/runner");
const { flap, newFlappy, stepFlappy } = await import("../../lib/games/flappy");
const { newHop, stepHop } = await import("../../lib/games/hop");
const { newGlider, stepGlider } = await import("../../lib/games/glider");
const { autoStepTo, newChase } = await import("../../lib/games/chase");
const { newCrossing, stepCrossing } = await import("../../lib/games/crossing");
const { newShooter, stepShooter } = await import("../../lib/games/shooter");
const { newSlicer, stepSlicer } = await import("../../lib/games/slicer");
const { newStack, stepStack } = await import("../../lib/games/stack");

const SEED = 1;
const after = <S extends { over: boolean }>(start: () => S, step: (state: S, dt: number) => S, seconds: number, read: (state: S) => number) => (fps: number) => {
  let state = start();
  for (let frame = 0; frame < Math.round(seconds * fps); frame++) state = advance(state, 1 / fps, step);
  return read(state);
};

const games: Record<string, (fps: number) => number> = {
  "Mystic Man's run": after(() => newRunner(800, SEED), stepRunner, 1.5, (run) => run.distance),
  "Flap's rise": after(() => flap(newFlappy(400, 800, SEED)), stepFlappy, 0.4, (run) => 336 - run.y),
  "Hop's climb": after(() => newHop(400, 800, SEED), stepHop, 0.4, (run) => run.score),
  "Swoop's glide": after(() => newGlider(SEED), stepGlider, 5, (run) => run.x),
  "Garden Dash's run": after(() => newChase(SEED), autoStepTo(1_000_000), 20, (run) => run.distance),
  "Crossing's clock": after(() => newCrossing(SEED), stepCrossing, 5, (run) => run.time),
  "Sky Shooter's score": after(() => newShooter(400, 800, SEED), stepShooter, 5, (run) => run.score),
  "Slicer's clock": after(() => newSlicer(800, 400, SEED), stepSlicer, 3, (run) => run.time),
  "Stack's bale": after(() => newStack(400, 800), stepStack, 0.5, (run) => run.moving?.x ?? 0),
};

describe("a game's speed", () => {
  it.each(Object.entries(games))("%s is the same at 60 and at 120 frames a second, within 1%%", (_, reached) => {
    const at60 = reached(60);
    expect(at60).toBeGreaterThan(0);
    expect(Math.abs(reached(120) - at60) / at60).toBeLessThan(0.01);
  });
});
