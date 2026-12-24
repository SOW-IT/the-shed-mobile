import { describe, expect, test } from "vitest";
import { standThroughGate, strayedFromLine } from "./plainsGateStand.mjs";

const PORTAL_STAND_MS = 1500;
const LOOK_MS = 150;
const gate = { x: 10, z: 0 };

/** The room's own rule (standOnPortal in shared/plains.ts) on one gate, with `bumps`: at a time, a push to an x. */
const room = ({ bumps = [], deadAt = Infinity } = {}) => {
  const state = { now: 0, x: 0, shoved: false, since: null, through: false, waits: 0 };
  const left = [...bumps];
  const run = (moveTo) => {
    state.now += LOOK_MS;
    if (moveTo !== undefined) Object.assign(state, { x: moveTo, shoved: false });
    if (left.length > 0 && state.now >= left[0].at) Object.assign(state, { x: left.shift().x, shoved: true });
    if (Math.abs(state.x - gate.x) >= 0.8) state.since = null;
    else if (state.since !== null || !state.shoved) state.since ??= state.now;
    if (state.since !== null && state.now - state.since >= PORTAL_STAND_MS) state.through = true;
  };
  return {
    state,
    drive: {
      look: async () => ({ me: { x: state.x, z: 0, dead: state.now >= deadAt }, gate: state.through ? undefined : gate, waiting: state.since !== null }),
      arrived: async () => state.through,
      walkOn: async () => run(gate.x),
      stepOff: async () => run(gate.x - 1),
      pause: async () => run(),
      clock: () => state.now,
      withinMs: 20_000,
    },
  };
};

describe("standThroughGate", () => {
  test("walks on, shows the wait once, and is taken through", async () => {
    const { state, drive } = room();
    let shown = 0;
    expect(await standThroughGate({ ...drive, onWait: async () => ++shown > 0 })).toBe(true);
    expect(shown).toBe(1);
    expect(state.through).toBe(true);
  });

  test("bumped off mid-wait, it walks back on", async () => {
    expect(await standThroughGate(room({ bumps: [{ at: 900, x: 12 }, { at: 2400, x: 8 }] }).drive)).toBe(true);
  });

  test("bumped off and back on, where the room never starts the wait, it steps off and on again", async () => {
    const { state, drive } = room({ bumps: [{ at: 600, x: 12 }, { at: 600, x: 10 }] });
    expect(await standThroughGate(drive)).toBe(true);
    expect(state.now).toBeLessThan(6_000);
  });

  test("a wait whose doors weren't seen closing is shown again on the next one", async () => {
    const { drive } = room({ bumps: [{ at: 900, x: 12 }] });
    let calls = 0;
    const onWait = async () => {
      await drive.pause();
      return ++calls >= 2;
    };
    expect(await standThroughGate({ ...drive, onWait })).toBe(true);
    expect(calls).toBe(2);
  });

  test("a felled fighter, or no time left, is a no", async () => {
    expect(await standThroughGate(room({ deadAt: 300 }).drive)).toBe(false);
    expect(await standThroughGate({ ...room().drive, walkOn: async () => room, pause: async () => {}, withinMs: 0 })).toBe(false);
  });
});

describe("strayedFromLine", () => {
  const across = { along: "x", minX: -20, maxX: 20, minZ: -1.5, maxZ: 1.5 };

  test("drawn on the lane's edge is strayed, by the middle isn't", () => {
    expect(strayedFromLine(across, { x: 0.1, z: 1.5 })).toBe(true);
    expect(strayedFromLine(across, { x: 0.1, z: -1 })).toBe(true);
    expect(strayedFromLine(across, { x: 9, z: 0.4 })).toBe(false);
  });

  test("a north-south line is judged across x", () => {
    const down = { along: "z", minX: 4, maxX: 7, minZ: -20, maxZ: 20 };
    expect(strayedFromLine(down, { x: 7, z: 0 })).toBe(true);
    expect(strayedFromLine(down, { x: 5.5, z: 12 })).toBe(false);
  });
});
