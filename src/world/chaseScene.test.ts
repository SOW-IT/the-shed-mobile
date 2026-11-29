import { describe, expect, test } from "vitest";
import { autoStep, CHASE_PREVIEWS, newChase, previewChase, type ChaseState } from "../lib/games/chase";
import { areaOf, buildChaseScene, lookAt, PATH_HALF, type ChaseScene } from "./chaseScene";
import { CHASE } from "../lib/games/chaseTuning";

const W = 390;
const H = 640;

const points = (scene: ChaseScene) =>
  [...scene.ground, ...scene.items.flatMap((item) => ("prims" in item ? item.prims : []))].flatMap((prim) =>
    prim.kind === "quad" ? prim.pts : prim.kind === "line" ? [prim.a, prim.b] : [{ x: prim.cx, y: prim.cy }]
  );

const sane = (scene: ChaseScene) => {
  for (const p of points(scene)) {
    expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    // Nothing behind the camera comes back as a shape flung across the
    // screen: a wide lawn beside the camera can reach well off the board's
    // side, but nowhere near what a point behind it would.
    expect(Math.abs(p.x)).toBeLessThan(W * 80);
    expect(Math.abs(p.y)).toBeLessThan(H * 80);
  }
  for (let i = 1; i < scene.items.length; i++) expect(scene.items[i - 1].depth).toBeGreaterThanOrEqual(scene.items[i].depth);
};

describe("the scene", () => {
  test("the camera looks where it's told: the target is in the middle, things further are smaller", () => {
    const cam = lookAt(W, H, [0, 3, 6], [0, 0, -6], 300);
    const mid = cam.project([0, 0, -6]);
    expect(mid.x).toBeCloseTo(W / 2);
    expect(mid.y).toBeCloseTo(H / 2);
    expect(cam.project([0, 0, -20]).scale).toBeLessThan(cam.project([0, 0, -2]).scale);
    // Right is right.
    expect(cam.project([1, 0, -6]).x).toBeGreaterThan(mid.x);
  });

  test("every moment of a run draws sanely: the runner always, and the chasers once they're close", () => {
    for (const kind of CHASE_PREVIEWS) {
      const state = previewChase(kind);
      const scene = buildChaseScene(state, W, H);
      sane(scene);
      expect(scene.items.some((item) => "figure" in item && item.figure === "player")).toBe(true);
      // The runner stands on the path, in the lower half of the board.
      const player = scene.items.find((item) => "figure" in item && item.figure === "player");
      if (player && "spot" in player) {
        expect(player.spot.y).toBeGreaterThan(H * 0.5);
        expect(player.spot.x).toBeGreaterThan(0);
        expect(player.spot.x).toBeLessThan(W);
      }
    }
    expect(buildChaseScene(previewChase("start"), W, H).tags.length).toBe(3);
    expect(buildChaseScene(previewChase("caught"), W, H).tags.length).toBe(0);
  });

  test("a whole run draws sanely, round corners and into the night", () => {
    let state: ChaseState = newChase(8);
    for (let i = 0; state.distance < CHASE.sky.nightAt + 200 && state.end === null; i++) {
      state = autoStep(state, 1 / 60);
      if (i % 45 === 0) sane(buildChaseScene(state, W, H));
    }
    expect(state.end).toBeNull();
    const night = buildChaseScene(state, W, H);
    expect(night.night).toBe(1);
    expect(night.sky).not.toBe(buildChaseScene(newChase(8), W, H).sky);
  });

  test("the path goes through the Garden, and every third stretch past the Cafe", () => {
    const segs = newChase(2).segments;
    expect(segs.map(areaOf)).toEqual(["garden", "garden", "cafe"]);
    expect(PATH_HALF).toBeGreaterThan(1.5 * CHASE.laneWidth);
  });
});
