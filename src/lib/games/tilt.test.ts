import { describe, expect, it } from "vitest";
import { CHASE_TILT, HOP_TILT, rollOf, smooth, steerOf, tiltNow } from "./tilt";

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
    expect(steerOf(2.9, 0, HOP_TILT)).toBe(0);
    expect(steerOf(-2.9, 0, HOP_TILT)).toBe(0);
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
    expect(steerOf(10, 10, CHASE_TILT)).toBe(0);
    expect(steerOf(10 + CHASE_TILT.full, 10, CHASE_TILT)).toBe(1);
    expect(steerOf(10 - CHASE_TILT.full, 10, CHASE_TILT)).toBe(-1);
  });

  it("gives Garden Dash a wider dead zone than Hop", () => {
    expect(steerOf(3.5, 0, HOP_TILT)).toBeGreaterThan(0);
    expect(steerOf(3.5, 0, CHASE_TILT)).toBe(0);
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
