import { describe, expect, test } from "vitest";
import { addFighter, advance, arrivalSpot, newField, newFighter, PLAINS, portalAt, STEP_MS, steer } from "../../shared/plains";
import { doorsOpen, standThroughGate, strayedFromLine } from "./plainsGateStand.mjs";

const T0 = 1_000_000;
const LOOK_MS = 150;
const [MAP, NEXT] = ["metro2", "metro1"];

/**
 * The real room (`advance`, whose gate rule is standOnPortal in shared/plains.ts) with one fighter by its gate and no
 * monsters. `bumps`: at a time from the start, a monster's push to so far from the gate, as `hurtWith` leaves it.
 */
const room = ({ bumps = [], deadAt = Infinity, withinMs = 20_000 } = {}) => {
  const field = newField(MAP, T0, 7);
  addFighter(field, newFighter("me", { level: 68, exp: 0 }, arrivalSpot(MAP, NEXT), T0));
  field.monsters = [];
  field.respawns = Array.from({ length: 40 }, () => Infinity);
  const me = field.fighters.me;
  const gate = PLAINS[MAP].portals.find((p) => p.to === NEXT);
  const inward = -Math.sign(gate.x);
  const left = [...bumps];
  const lines = [];
  let through = false;
  const run = (ms) => {
    for (let ran = 0; ran < ms && !through; ran += STEP_MS) {
      if (left.length > 0 && field.now - T0 >= left[0].at) Object.assign(me, { x: gate.x + inward * left.shift().off, z: gate.z, shoved: true });
      through = advance(field, field.now + STEP_MS).some((e) => e.kind === "portal" && e.to === NEXT);
    }
  };
  const walk = (stick, until) => {
    steer(field, "me", { stick });
    for (let steps = 0; steps < 60 && !until() && !through; steps++) run(STEP_MS);
    steer(field, "me", { stick: null });
  };
  const drive = {
    name: "The Metro 1",
    look: async () => ({ me: { x: me.x, z: me.z, dead: field.now - T0 >= deadAt }, gate: through ? undefined : gate, waiting: me.portalSince !== null }),
    arrived: async () => through,
    walkOn: async () => {
      const far = Math.hypot(gate.x - me.x, gate.z - me.z);
      walk({ x: (gate.x - me.x) / far, z: (gate.z - me.z) / far }, () => Math.hypot(gate.x - me.x, gate.z - me.z) < 0.4);
    },
    stepOff: async () => walk({ x: inward, z: 0 }, () => portalAt(MAP, me) === null),
    pause: async () => run(LOOK_MS),
    clock: () => field.now,
    log: (line) => lines.push(line),
    withinMs,
  };
  return { drive, lines, me, ran: () => field.now - T0, run };
};

describe("standThroughGate, in the real room", () => {
  test("walks on, shows the wait once, and is taken on the first try", async () => {
    const { drive, lines } = room();
    let shown = 0;
    expect(await standThroughGate({ ...drive, onWait: async () => ++shown > 0 })).toBe(true);
    expect(shown).toBe(1);
    expect(lines).toEqual([expect.stringMatching(/^gate to The Metro 1: taken on try 1, \d+\.\d s in$/)]);
  });

  test("bumped off mid-wait, it walks back on and says so", async () => {
    const { drive, lines } = room({ bumps: [{ at: 1200, off: 2 }] });
    expect(await standThroughGate(drive)).toBe(true);
    expect(lines).toEqual([expect.stringContaining("try 2, off the pad with its wait begun"), expect.stringContaining("taken on try 2")]);
  });

  test("bumped off and back on, where the room begins no wait, it steps off and on again and says so", async () => {
    const { drive, lines, me, run } = room({ bumps: [{ at: 0, off: 2 }, { at: STEP_MS, off: 0.2 }] });
    run(4 * STEP_MS);
    expect([me.shoved, me.portalSince]).toEqual([true, null]);
    expect(await standThroughGate(drive)).toBe(true);
    expect(lines).toEqual([expect.stringContaining("try 2, on the pad but the room began no wait"), expect.stringContaining("taken on try 2")]);
  });

  test("left on a pad the room counts nothing on, without stepping off it is never taken", async () => {
    const { drive } = room({ bumps: [{ at: 0, off: 0.2 }], withinMs: 6_000 });
    await drive.pause();
    expect(await standThroughGate({ ...drive, stepOff: drive.pause })).toBe(false);
  });

  test("a wait whose doors weren't seen closing is shown again on the next one", async () => {
    const { drive } = room({ bumps: [{ at: 1200, off: 2 }] });
    let calls = 0;
    const onWait = async () => {
      calls++;
      const { waiting } = await drive.look();
      for (let i = 0; i < 6 && (await drive.look()).waiting === waiting; i++) await drive.pause();
      return calls >= 2;
    };
    expect(await standThroughGate({ ...drive, onWait })).toBe(true);
    expect(calls).toBeGreaterThanOrEqual(2);
  });

  test("a wait that started over is left for a fresh one, and says so", async () => {
    const { drive, lines } = room();
    let calls = 0;
    expect(await standThroughGate({ ...drive, onWait: async () => (++calls === 1 ? "again" : true) })).toBe(true);
    expect(lines).toEqual([expect.stringContaining("try 2, its wait started over"), expect.stringContaining("taken on try 2")]);
  });

  test("a felled fighter, or no time left, is a no", async () => {
    const felled = room({ deadAt: 300 });
    expect(await standThroughGate(felled.drive)).toBe(false);
    expect(felled.lines.at(-1)).toContain("felled");
    const late = room({ withinMs: 0 });
    expect(await standThroughGate(late.drive)).toBe(false);
    expect(late.lines.at(-1)).toContain("out of time");
  });
});

test("doorsOpen is the gap between the doors over the doorway's width", () => {
  const doorway = { width: 200 };
  expect(doorsOpen(doorway, [{ right: 0 }, { left: 200 }])).toBe(1);
  expect(doorsOpen(doorway, [{ right: 80 }, { left: 120 }])).toBe(0.2);
  expect(doorsOpen(doorway, [{ right: 100.4 }, { left: 99.6 }])).toBe(0);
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
