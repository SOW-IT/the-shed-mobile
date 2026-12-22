// Swoop's terrain and flight, pinned by a hash. #1043 made glider.ts faster (each day's rules worked out once, the
// camera's ground search once a frame) and was meant to change nothing: this hash was taken on main before that change
// and holds after it. A change to Swoop's terrain, flight or camera changes it too: when that is meant, pin the new
// hash and say why here.
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { autoHold, cameraTarget, dayProgress, hold, newGlider, stepGlider, worldHills, worldRules, worldShapes, type GliderState } from "./glider";
import { FRAME } from "./gliderTestPilots";

/** Taken on main at cbe365b71, before #1043. */
const PINNED = "3701f13cd0da08834ded639c999dd2cdd6da3b0342cdf41dd025a0171513087b";

const flight = (state: GliderState) =>
  JSON.stringify([state.x, state.y, state.vx, state.vy, state.speed, state.grounded, state.daylight, state.peakRef, state.tilt, state.score, state.world, state.camera, state.terrainLevel]);

test("the same terrain for every seed and day from 1 to 100, and the same flight and camera frame by frame", () => {
  const hash = createHash("sha256");
  for (let world = 1; world <= 100; world++) {
    hash.update(JSON.stringify(worldRules(world)));
    for (const seed of [1, 2, 3]) hash.update(JSON.stringify([worldHills(seed, world, 0), worldShapes(seed, world, 0)]));
  }
  for (const world of [1, 4, 9, 16, 32, 64, 100]) {
    for (const seed of [1, 2]) {
      let state = newGlider(seed, 2, world);
      // Held on the downslopes and let go on the rises, with a long heavy dive now and then: flights, landings and,
      // on the early days, the next day's ground.
      for (let frame = 0; frame < 900 && !state.over; frame++) {
        state = stepGlider(hold(state, frame % 300 < 60 || autoHold(state)), FRAME);
        hash.update(flight(state));
        hash.update(JSON.stringify(cameraTarget(state)) + dayProgress(state));
      }
    }
  }
  expect(hash.digest("hex")).toBe(PINNED);
});
