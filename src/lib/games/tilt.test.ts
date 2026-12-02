import { describe, expect, it } from "vitest";
import { CHASE_TILT_EDGE, HOP_TILT, positionOf, rollOf, smooth, steerOf, tiltNow, towardGround } from "./tilt";

const at = (degrees: number, pitch = 60) => {
  // Rolled `degrees` to the right, tipped back `pitch` from flat.
  const r = (degrees * Math.PI) / 180;
  const p = (pitch * Math.PI) / 180;
  return { x: Math.sin(r), y: -Math.cos(r) * Math.sin(p), z: -Math.cos(r) * Math.cos(p) };
};

describe("rollOf", () => {
  it("reads the sideways roll, right edge down positive", () => {
    expect(rollOf(at(0))).toBeCloseTo(0);
    expect(rollOf(at(15))).toBeCloseTo(15);
    expect(rollOf(at(-30))).toBeCloseTo(-30);
  });

  it("is the same held up, tipped back or lying flat", () => {
    for (const pitch of [0, 30, 60, 89]) expect(rollOf(at(12, pitch))).toBeCloseTo(12);
  });

  it("is level with no gravity to read (free fall, a bad sample)", () => {
    expect(rollOf({ x: 0.01, y: 0, z: 0.01 })).toBe(0);
  });
});

describe("steerOf", () => {
  it("steers nothing inside the dead zone", () => {
    expect(steerOf(HOP_TILT.dead - 0.1, 0, HOP_TILT)).toBe(0);
    expect(steerOf(-(HOP_TILT.dead - 0.1), 0, HOP_TILT)).toBe(0);
  });

  it("steers in proportion past the dead zone, capped at full", () => {
    const half = HOP_TILT.dead + (HOP_TILT.full - HOP_TILT.dead) / 2;
    expect(steerOf(half, 0, HOP_TILT)).toBeCloseTo(0.5);
    expect(steerOf(-half, 0, HOP_TILT)).toBeCloseTo(-0.5);
    expect(steerOf(HOP_TILT.full, 0, HOP_TILT)).toBe(1);
    expect(steerOf(80, 0, HOP_TILT)).toBe(1);
    expect(steerOf(-80, 0, HOP_TILT)).toBe(-1);
  });

  it("measures from the level taken when the run started", () => {
    // Held rolled 10° to start with: that's level.
    expect(steerOf(10, 10, HOP_TILT)).toBe(0);
    expect(steerOf(10 + HOP_TILT.full, 10, HOP_TILT)).toBe(1);
    expect(steerOf(10 - HOP_TILT.full, 10, HOP_TILT)).toBe(-1);
  });

  it("ignores a 1.8° wobble in Hop", () => {
    expect(steerOf(1.8, 0, HOP_TILT)).toBe(0);
  });

  it("is sensitive: full speed by a small tilt, well short of the phone on its side", () => {
    for (const feel of [HOP_TILT]) {
      expect(feel.full).toBeLessThanOrEqual(12);
      expect(feel.dead).toBeLessThanOrEqual(3);
      expect(steerOf(feel.full, 0, feel)).toBe(1);
      expect(steerOf(-feel.full, 0, feel)).toBe(-1);
    }
    // Hop: a 4° lean barely moves, 6.5° (halfway past its dead zone) is half speed.
    expect(steerOf(4, 0, HOP_TILT)).toBeCloseTo(1 / 7);
    expect(steerOf(6.5, 0, HOP_TILT)).toBeCloseTo(0.5);
  });
});

describe("smooth", () => {
  it("moves most of the way to a held tilt within a few tenths of a second", () => {
    let value = 0;
    for (let i = 0; i < 15; i++) value = smooth(value, 1, 1 / 60);
    expect(value).toBeGreaterThan(0.9);
  });

  it("barely moves for one frame's bump", () => {
    expect(smooth(0, 1, 1 / 60)).toBeLessThan(0.2);
  });

  it("ignores a frame with no time in it", () => {
    expect(smooth(0.3, 1, 0)).toBe(0.3);
  });
});

describe("positionOf (Dash)", () => {
  it("is the middle at level, the far edges at 8°, and a straight line between, with no dead zone", () => {
    expect(CHASE_TILT_EDGE).toBe(8);
    expect(positionOf(0, 0)).toBe(0);
    expect(positionOf(CHASE_TILT_EDGE, 0)).toBe(1);
    expect(positionOf(-CHASE_TILT_EDGE, 0)).toBe(-1);
    expect(positionOf(CHASE_TILT_EDGE / 2, 0)).toBeCloseTo(0.5);
    expect(positionOf(-CHASE_TILT_EDGE / 4, 0)).toBeCloseTo(-0.25);
    // 5° (the edge before) is now most of the way, not all of it.
    expect(positionOf(5, 0)).toBeCloseTo(0.625);
    // The slightest tilt moves you.
    expect(positionOf(0.3, 0)).toBeGreaterThan(0);
  });

  it("stays at the edge past 8°, and counts from the level taken at the start", () => {
    expect(positionOf(40, 0)).toBe(1);
    expect(positionOf(-40, 0)).toBe(-1);
    expect(positionOf(10 + CHASE_TILT_EDGE / 2, 10)).toBeCloseTo(0.5);
  });
});

describe("tiltNow", () => {
  it("steers nothing and keeps no level until the sensor's first reading", () => {
    expect(tiltNow(null, null, HOP_TILT)).toEqual({ steer: 0, level: null });
  });

  it("a run started before the first reading takes that reading as its level, so a still phone stays still", () => {
    const first = tiltNow(12, null, HOP_TILT);
    expect(first).toEqual({ steer: 0, level: 12 });
    expect(tiltNow(12, first.level, HOP_TILT).steer).toBe(0);
    expect(tiltNow(32, first.level, HOP_TILT).steer).toBe(1);
  });

  it("keeps a run's level and steers from it", () => {
    expect(tiltNow(-20, 0, HOP_TILT)).toEqual({ steer: -1, level: 0 });
  });
});

describe("towardGround", () => {
  // A phone held upright and still, rolled 30° with its right edge down.
  const s = Math.sin(Math.PI / 6);
  const c = Math.cos(Math.PI / 6);
  it("iOS (in g, pointing at the ground): right edge down is a positive roll", () => {
    const ios = { x: s, y: -c, z: 0 };
    expect(rollOf(towardGround(ios, "ios"))).toBeCloseTo(30, 5);
  });

  it("Android (in m/s², pointing away from the ground): the same tilt is the same roll", () => {
    const android = { x: -9.81 * s, y: 9.81 * c, z: 0 };
    expect(rollOf(towardGround(android, "android"))).toBeCloseTo(30, 5);
  });

  it("level is level on both", () => {
    expect(rollOf(towardGround({ x: 0, y: -1, z: 0 }, "ios"))).toBeCloseTo(0, 5);
    expect(rollOf(towardGround({ x: 0, y: 9.81, z: 0 }, "android"))).toBeCloseTo(0, 5);
  });
});
