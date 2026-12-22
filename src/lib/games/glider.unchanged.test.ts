// Swoop's terrain and flight, pinned by a hash. #1043 made glider.ts faster (each day's rules worked out once, the
// camera's ground search once a frame) and was meant to change nothing: this hash was taken on main before that change
// and holds after it. A change to Swoop's terrain, flight or camera changes it too: when that is meant, pin the new
// hash and say why here. Numbers are hashed to 8 significant figures: the last bits of a float differ between macOS and
// CI's Linux runner (an exact hash taken on a Mac failed there), and no real change hides under 8 figures.
// The flights are pinned on macOS only. Each frame starts from the last, so those last bits grow past 8 figures over a
// flight, and on Linux it hashed differently even rounded; main's code was only ever hashed on a Mac, so a Linux hash of
// this branch's code would prove nothing. Run it on a Mac when you change glider.ts (verify.mjs's unit tests do).
import { createHash } from "node:crypto";
import { platform } from "node:os";
import { expect, test } from "vitest";
import { autoHold, cameraTarget, dayProgress, hold, newGlider, stepGlider, worldHills, worldRules, worldShapes, type GliderState } from "./glider";
import { FRAME } from "./gliderTestPilots";

/** Taken on main at cbe365b71, before #1043, on macOS (arm64, Node 22). */
const PINNED = { terrain: "62f816c405f1576c265c35444344f88307ab036263c5142f7f8455bf08806fe7", flight: "4994381177c6b2fc943b26711d95a9f2341a34b18b2ebe1a081188c23dd37479" };

/** JSON with every number to 8 significant figures. */
const json = (value: unknown) => JSON.stringify(value, (_, v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toPrecision(8)) : v));

const flight = (state: GliderState) =>
  json([state.x, state.y, state.vx, state.vy, state.speed, state.grounded, state.daylight, state.peakRef, state.tilt, state.score, state.world, state.camera, state.terrainLevel]);

test("the same terrain for every seed and day from 1 to 100", () => {
  const terrain = createHash("sha256");
  for (let world = 1; world <= 100; world++) {
    terrain.update(json(worldRules(world)));
    for (const seed of [1, 2, 3]) terrain.update(json([worldHills(seed, world, 0), worldShapes(seed, world, 0)]));
  }
  expect(terrain.digest("hex")).toBe(PINNED.terrain);
});

test.runIf(platform() === "darwin")("the same flight and camera, frame by frame, on days 1 to 100 (macOS)", () => {
  const flown = createHash("sha256");
  for (const world of [1, 4, 9, 16, 32, 64, 100]) {
    for (const seed of [1, 2]) {
      let state = newGlider(seed, 2, world);
      // Held on the downslopes and let go on the rises, with a long heavy dive now and then: flights, landings and,
      // on the early days, the next day's ground.
      for (let frame = 0; frame < 900 && !state.over; frame++) {
        state = stepGlider(hold(state, frame % 300 < 60 || autoHold(state)), FRAME);
        flown.update(flight(state));
        flown.update(json([cameraTarget(state), dayProgress(state)]));
      }
    }
  }
  expect(flown.digest("hex")).toBe(PINNED.flight);
});
