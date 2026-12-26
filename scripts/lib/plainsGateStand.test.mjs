import { describe, expect, test } from "vitest";
import { addFighter, advance, arrivalSpot, newField, newFighter, PLAINS, portalAt, STEP_MS, steer } from "../../shared/plains";
import { doorsOpen, mapOf, standThroughGate, strayedFromLine } from "./plainsGateStand.mjs";

const T0 = 1_000_000;
const LOOK_MS = 150;
const [MAP, NEXT] = ["metro2", "metro1"];

/**
 * The real room (`advance`, whose gate rule is standOnPortal in shared/plains.ts) with one fighter by its gate and no
 * monsters. `bumps`: at a time from the start, a monster's hit and its push to so far from the gate, as `hurtWith`
 * leaves it; with `slid`, only the push of the hit before, carrying it on. `broken`: runs after each of the room's steps, to break its gate. `takes: false`: the page never leaves.
 * `leaves`: once the room takes the fighter, how long the page goes on drawing the old map, and how far from the gate.
 */
const room = ({ bumps = [], deadAt = Infinity, withinMs = 20_000, broken = () => {}, takes = true, leaves = { afterMs: 0, off: 0 } } = {}) => {
  const field = newField(MAP, T0, 7);
  addFighter(field, newFighter("me", { level: 68, exp: 0 }, arrivalSpot(MAP, NEXT), T0));
  field.monsters = [];
  field.respawns = Array.from({ length: 40 }, () => Infinity);
  const me = field.fighters.me;
  const gate = PLAINS[MAP].portals.find((p) => p.to === NEXT);
  const inward = -Math.sign(gate.x);
  const left = [...bumps];
  const lines = [];
  const walkedOnFrom = [];
  const walkedAt = [];
  let hits = 0;
  let through = false;
  let takenAt = null;
  const run = (ms) => {
    for (let ran = 0; ran < ms && !through; ran += STEP_MS) {
      if (left.length > 0 && field.now - T0 >= left[0].at) {
        const { off, slid } = left.shift();
        Object.assign(me, { x: gate.x + inward * off, z: gate.z, shoved: true });
        if (!slid) {
          if (me.portalSince !== null) me.portalSince = field.now;
          hits++;
        }
      }
      if (takenAt !== null) field.now += STEP_MS;
      else if (advance(field, field.now + STEP_MS).some((e) => e.kind === "portal" && e.to === NEXT) && takes) {
        takenAt = field.now;
        if (leaves.afterMs > 0) Object.assign(me, { x: gate.x + inward * leaves.off, z: gate.z });
      }
      through = takenAt !== null && field.now - takenAt >= leaves.afterMs;
      broken(me, field.now);
    }
  };
  /** The checks' own step: the keys held for LOOK_MS of the room's clock. */
  const step = (stick) => {
    steer(field, "me", { stick });
    run(LOOK_MS);
    steer(field, "me", { stick: null });
  };
  const off = () => Math.hypot(gate.x - me.x, gate.z - me.z);
  const drive = {
    name: "The Metro 1",
    look: async () => ({ me: { x: me.x, z: me.z, dead: field.now - T0 >= deadAt }, gate: through ? undefined : gate, since: me.portalSince, now: field.now, hits }),
    arrived: async () => through,
    walkOn: async () => {
      walkedAt.push(field.now - T0);
      walkedOnFrom.push(portalAt(MAP, me) === null ? "off the pad" : "on the pad");
      for (let steps = 0; steps < 60 && off() > 0.45 && !through; steps++) step({ x: (gate.x - me.x) / off(), z: (gate.z - me.z) / off() });
      return off() <= 0.45;
    },
    stepOff: async () => step({ x: inward, z: 0 }),
    pause: async () => run(LOOK_MS),
    clock: () => field.now,
    log: (line) => lines.push(line),
    withinMs,
  };
  return { drive, lines, me, run, walkedOnFrom, walkedAt, hits: () => hits };
};
const says = (...parts) => parts.map((part) => expect.stringContaining(part));

describe("standThroughGate, in the real room", () => {
  test("walks on, shows the wait once, and is taken on the first try", async () => {
    const { drive, lines } = room();
    let shown = 0;
    expect(await standThroughGate({ ...drive, onWait: async () => ++shown > 0 })).toBe(true);
    expect(shown).toBe(1);
    expect(lines).toEqual([expect.stringMatching(/^gate to The Metro 1: taken on try 1, \d+\.\d s in$/)]);
  });

  test("knocked off mid-wait, it walks back on and says so", async () => {
    const { drive, lines, hits } = room({ bumps: [{ at: 1200, off: 2 }] });
    expect(await standThroughGate(drive)).toBe(true);
    expect(hits()).toBe(1);
    expect(lines).toEqual(says("try 2, knocked off the pad", "taken on try 2"));
  });

  // plains-metro-2 on #1147, 26 Dec 2026: a rat hit the Warrior on its way to the gate (900 HP to 779), and the page drew
  // it by the pad's rim, its wait over, for a moment after the room took it. That read as a knock.
  test.each([
    ["by the pad's rim, hit on the way there", 0.6, [{ at: 150, off: 3 }]],
    ["just off the pad", 0.9, []],
    ["on the pad", 0.2, []],
  ])("taken, and still drawn %s while the page is slow to leave, it waits for the next map", async (_, off, bumps) => {
    const { drive, lines, walkedOnFrom } = room({ bumps, leaves: { afterMs: 2_000, off } });
    expect(await standThroughGate({ ...drive, onWait: async () => true })).toBe(true);
    expect(walkedOnFrom).toHaveLength(1);
    expect(lines).toEqual(says("taken on try 1"));
  });

  test("hit on the pad and taken by the new wait, with the page slow to leave, it still waits for the next map", async () => {
    const { drive, lines, walkedAt } = room({ bumps: [{ at: 1400, off: 0.3 }], leaves: { afterMs: 2_000, off: 0.9 } });
    expect(await standThroughGate(drive)).toBe(true);
    expect(walkedAt).toHaveLength(1);
    expect(lines).toEqual(says("taken on try 1"));
  });

  // Fable on #1175: its own step off the pad ended the wait, which read as the gate taking it: 5 s beside the rat.
  test("hit during its wait, it steps off and walks back on at once", async () => {
    const { drive, walkedAt } = room({ bumps: [{ at: 1400, off: 0.3 }] });
    expect(await standThroughGate({ ...drive, onWait: async () => true })).toBe(true);
    expect(walkedAt).toHaveLength(2);
    expect(walkedAt[1]).toBeLessThan(1400 + 1_000);
  });

  // The room's own order: the hit and the wait's new start in one message, then the push off the pad, which ends it.
  test("a knock whose hit shows before it is off the pad is a knock, and it walks back on at once", async () => {
    const { drive, lines, walkedAt } = room({ bumps: [{ at: 1200, off: 0.3 }, { at: 1500, off: 2, slid: true }] });
    expect(await standThroughGate(drive)).toBe(true);
    expect(lines).toEqual(says("try 2, knocked off the pad, ", "taken on try 2"));
    expect(walkedAt[1]).toBeLessThan(1500 + 1_000);
  });

  test("the walk is told which map its gate was seen on", async () => {
    const { drive } = room();
    const maps = [];
    const look = async () => ({ ...(await drive.look()), map: MAP });
    expect(await standThroughGate({ ...drive, look, walkOn: async (gate, map) => maps.push(map) > 0 && drive.walkOn(gate) })).toBe(true);
    expect(maps).toEqual([MAP]);
  });

  test("a wait that ends unhit with no next map gets another try, which says how far off it was", async () => {
    let moved = false;
    const { drive, lines, me } = room({
      broken: (f, now) => {
        if (!moved && f.portalSince !== null && now - f.portalSince > 700) [moved, f.portalSince, f.x] = [true, null, f.x + 2 * -Math.sign(f.x)];
      },
    });
    expect(await standThroughGate(drive)).toBe(true);
    expect(me.shoved).toBe(false);
    expect(lines).toEqual([expect.stringMatching(/try 2, off the pad with no hit, [12]\.\d\d from the gate, /), expect.stringContaining("taken on try 2")]);
  });

  test("knocked off and back on, where the room begins no wait, it steps right off and on again and says so", async () => {
    let bumped = false;
    const { drive, lines, me, walkedOnFrom } = room({
      // Standing there, its wait half run: a hit off the pad and one back onto it.
      broken: (f, now) => {
        if (!bumped && f.portalSince !== null && now - f.portalSince > 700) [bumped, f.portalSince, f.shoved] = [true, null, true];
      },
    });
    const look = async () => ({ ...(await drive.look()), hits: bumped ? 2 : 0 });
    expect(await standThroughGate({ ...drive, look })).toBe(true);
    expect(me.shoved).toBe(false);
    expect(lines).toEqual(says("stepping off the pad, hit, and on it with no wait begun", "try 2, hit, and on it with no wait begun", "taken on try 2 (stepped off 1)"));
    expect(walkedOnFrom).toEqual(["off the pad", "off the pad"]);
  });

  test("on the pad from the start with no wait begun, it steps off first", async () => {
    const { drive, lines, me, run } = room({ bumps: [{ at: 0, off: 0.2 }] });
    run(4 * STEP_MS);
    expect([me.shoved, me.portalSince]).toEqual([true, null]);
    expect(await standThroughGate(drive)).toBe(true);
    expect(lines).toEqual(says("stepping off the pad, on it from the start", "try 2, on it from the start", "taken on try 2 (stepped off 1)"));
  });

  test("a gate that begins no wait for a fighter that walked on, unhit, fails with no second go", async () => {
    const { drive, lines } = room({ broken: (f) => void (f.portalSince = null) });
    expect(await standThroughGate(drive)).toBe(false);
    expect(lines).toEqual(says("walked onto the pad, wasn't hit, and the room began no wait on try 1"));
  });

  test.each([true, false])("a wait stood out that takes no one fails with no second go (doors pictured: %s)", async (pictured) => {
    const { drive, lines } = room({ takes: false });
    const onWait = async () => {
      await drive.pause();
      return pictured;
    };
    expect(await standThroughGate({ ...drive, onWait })).toBe(false);
    expect(lines).toEqual(says("stood a whole wait out and wasn't taken on try 1"));
  });

  test("hit on the pad before the doors are pictured, it steps right off for a fresh wait", async () => {
    const { drive, lines, walkedOnFrom, hits } = room({ bumps: [{ at: 1400, off: 0.3 }] });
    const onWait = async () => {
      const { since } = await drive.look();
      for (let i = 0; i < 8 && (await drive.look()).since === since; i++) await drive.pause();
      return hits() > 0 && (await drive.look()).since === since;
    };
    expect(await standThroughGate({ ...drive, onWait })).toBe(true);
    expect(lines).toEqual(says("stepping off the pad, hit during its wait", "try 2, hit during its wait", "taken on try 2 (stepped off 1)"));
    expect(walkedOnFrom).toEqual(["off the pad", "off the pad"]);
  });

  test.each([
    ["hit on the pad", 0.3, ["stepping off the pad, hit during its wait", "try 2, hit during its wait", "taken on try 2 (stepped off 1)"]],
    ["knocked off it", 2, ["try 2, knocked off the pad", "taken on try 2"]],
  ])("%s once the doors are pictured, it pictures them again for the wait that takes it", async (_, off, said) => {
    const { drive, lines, hits } = room({ bumps: [{ at: 1400, off }] });
    const picturedAfter = [];
    expect(await standThroughGate({ ...drive, onWait: async () => picturedAfter.push(hits()) > 0 })).toBe(true);
    expect(picturedAfter).toEqual([0, 1]);
    expect(lines).toEqual(says(...said));
  });

  test("hit on the pad with nothing to picture, it stands the new wait out", async () => {
    const { drive, lines } = room({ bumps: [{ at: 1400, off: 0.3 }] });
    expect(await standThroughGate(drive)).toBe(true);
    expect(lines).toEqual(says("taken on try 1"));
  });

  test("taken with the doors never pictured is a no", async () => {
    const { drive, lines } = room();
    const onWait = async () => {
      await drive.pause();
      return false;
    };
    expect(await standThroughGate({ ...drive, onWait })).toBe(false);
    expect(lines).toEqual(says("taken on a wait `onWait` wasn't true of, on try 1"));
  });

  test("arriving only after the time is up is a no", async () => {
    const { drive, lines } = room();
    let late = 0;
    const arrived = async () => (await drive.arrived()) && (late = 60_000) > 0;
    expect(await standThroughGate({ ...drive, arrived, clock: () => drive.clock() + late })).toBe(false);
    expect(lines.at(-1)).toContain("out of time");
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

test("mapOf tells the two ends of a gate apart, and nothing drawn yet from both", () => {
  const seen = (map) => ({ ground: { gates: PLAINS[map].portals } });
  expect(mapOf(seen(MAP))).toBe(mapOf(seen(MAP)));
  expect(new Set([mapOf(seen(MAP)), mapOf(seen(NEXT)), mapOf(seen("desert3")), mapOf({ ground: null })]).size).toBe(4);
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
