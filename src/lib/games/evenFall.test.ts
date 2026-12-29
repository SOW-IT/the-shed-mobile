import { describe, expect, it } from "vitest";
import { newChase, stepChase, swipe } from "./chase";
import { flap, newFlappy, stepFlappy } from "./flappy";

const path = <S>(start: S, step: (state: S, dt: number) => S, read: (state: S) => number, fps: 60 | 120, frames: number) => {
  let state = start;
  return Array.from({ length: frames }, () => {
    for (let i = 0; i < fps / 60; i++) state = step(state, 1 / fps);
    return read(state);
  });
};

const same = (at60: number[], at120: number[]) => at60.forEach((y, i) => expect(at120[i]).toBeCloseTo(y, 6));

describe("a jump is the same at 60 and at 120 frames a second", () => {
  it("in Flap, all the way up and down", () => {
    const start = flap(newFlappy(400, 800, 1));
    const at60 = path(start, stepFlappy, (state) => state.y, 60, 40);
    expect(Math.min(...at60)).toBeLessThan(start.y - 60);
    same(at60, path(start, stepFlappy, (state) => state.y, 120, 40));
  });

  it("in Garden Dash", () => {
    const start = swipe(newChase(1), "up");
    const at60 = path(start, stepChase, (state) => state.y, 60, 20);
    expect(Math.max(...at60)).toBeGreaterThan(0);
    same(at60, path(start, stepChase, (state) => state.y, 120, 20));
  });
});
