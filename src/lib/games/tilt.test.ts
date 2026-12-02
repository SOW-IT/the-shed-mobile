import { describe, expect, it } from "vitest";
import { CHASE_TILT_EDGE, HOP_TILT, positionOf, rollOf, smooth, steerOf, towardGround } from "./tilt";

const at = (degrees: number, pitch = 60) => {
  // Rolled `degrees` to the right, tipped back `pitch` from flat.
  const r = (degrees * Math.PI) / 180;
  const p = (pitch * Math.PI) / 180;
  return { x: Math.sin(r), y: -Math.cos(r) * Math.sin(p), z: -Math.cos(r) * Math.cos(p) };
};

// Gravity (iOS's way, toward the ground) for a phone held upright facing
// you, leaning `degrees` right side down, then tipped back `back` degrees.
const upright = (degrees: number, back = 0) => {
  const r = (degrees * Math.PI) / 180;
  const t = (back * Math.PI) / 180;
  return { x: Math.sin(r) * Math.cos(t), y: -Math.cos(r) * Math.cos(t), z: -Math.sin(t) };
};
// The same phone turned sideways: its top to the player's left or right.
const topLeft = ({ x, y, z }: { x: number; y: number; z: number }) => ({ x: y, y: -x, z });
const topRight = ({ x, y, z }: { x: number; y: number; z: number }) => ({ x: -y, y: x, z });

describe("rollOf", () => {
  it("reads the sideways roll, right edge down positive", () => {
    expect(rollOf(at(0))).toBeCloseTo(0);
    expect(rollOf(at(15))).toBeCloseTo(15);
    expect(rollOf(at(-30))).toBeCloseTo(-30);
  });

  it("is the same held up, tipped back or lying flat", () => {
    for (const pitch of [0, 30, 60, 89]) expect(rollOf(at(12, pitch))).toBeCloseTo(12);
  });

  it("is 0 held upright and level, in portrait and in both landscapes", () => {
    expect(rollOf(upright(0))).toBeCloseTo(0);
    expect(rollOf(topLeft(upright(0)), "top-left")).toBeCloseTo(0);
    expect(rollOf(topRight(upright(0)), "top-right")).toBeCloseTo(0);
    // Tipped back toward you with no lean is still level.
    for (const back of [20, 50]) expect(rollOf(upright(0, back))).toBeCloseTo(0);
  });

  it("right side down (as the player sees the screen) is positive, left negative, every way round", () => {
    expect(rollOf(upright(8))).toBeCloseTo(8);
    expect(rollOf(upright(-8))).toBeCloseTo(-8);
    expect(rollOf(topLeft(upright(8)), "top-left")).toBeCloseTo(8);
    expect(rollOf(topLeft(upright(-8)), "top-left")).toBeCloseTo(-8);
    expect(rollOf(topRight(upright(8)), "top-right")).toBeCloseTo(8);
    expect(rollOf(topRight(upright(-8)), "top-right")).toBeCloseTo(-8);
  });

  it("lying flat on a table or held overhead is level, and a shake there never flips it side to side", () => {
    // Face up on a table, and face down overhead, with sensor noise either side.
    for (const z of [-1, 1])
      for (const [x, y] of [[0.01, 0.01], [-0.01, 0.01], [0.01, -0.01], [-0.01, -0.01], [0, 0]]) {
        const lean = rollOf({ x, y, z });
        expect(lean).not.toBeNull();
        expect(Math.abs(lean ?? 99)).toBeLessThan(1);
        expect(positionOf(lean)).toBeLessThan(0.15);
        expect(steerOf(lean, HOP_TILT)).toBe(0);
      }
  });

  it("is null with no gravity to read (free fall, a bad sample), so the last good lean is kept", () => {
    expect(rollOf({ x: 0.01, y: 0, z: 0.01 })).toBeNull();
    expect(rollOf({ x: Number.NaN, y: -1, z: 0 })).toBeNull();
  });
});

describe("steerOf", () => {
  it("steers nothing inside the dead zone", () => {
    expect(steerOf(HOP_TILT.dead - 0.1, HOP_TILT)).toBe(0);
    expect(steerOf(-(HOP_TILT.dead - 0.1), HOP_TILT)).toBe(0);
  });

  it("steers in proportion past the dead zone, capped at full", () => {
    const half = HOP_TILT.dead + (HOP_TILT.full - HOP_TILT.dead) / 2;
    expect(steerOf(half, HOP_TILT)).toBeCloseTo(0.5);
    expect(steerOf(-half, HOP_TILT)).toBeCloseTo(-0.5);
    expect(steerOf(HOP_TILT.full, HOP_TILT)).toBe(1);
    expect(steerOf(80, HOP_TILT)).toBe(1);
    expect(steerOf(-80, HOP_TILT)).toBe(-1);
  });

  it("measures from true level, not the angle the run started at", () => {
    // Started leaning 10°: that's already full speed right, not level.
    expect(steerOf(rollOf(upright(10)), HOP_TILT)).toBe(1);
    expect(steerOf(rollOf(upright(0)), HOP_TILT)).toBe(0);
  });

  it("steers nothing before the first reading", () => {
    expect(steerOf(null, HOP_TILT)).toBe(0);
    expect(steerOf(Number.NaN, HOP_TILT)).toBe(0);
  });

  it("ignores a 1.8° wobble in Hop", () => {
    expect(steerOf(1.8, HOP_TILT)).toBe(0);
  });

  it("is sensitive: full speed by a small tilt, well short of the phone on its side", () => {
    for (const feel of [HOP_TILT]) {
      expect(feel.full).toBeLessThanOrEqual(12);
      expect(feel.dead).toBeLessThanOrEqual(3);
      expect(steerOf(feel.full, feel)).toBe(1);
      expect(steerOf(-feel.full, feel)).toBe(-1);
    }
    // Hop: a 4° lean barely moves, 6.5° (halfway past its dead zone) is half speed.
    expect(steerOf(4, HOP_TILT)).toBeCloseTo(1 / 7);
    expect(steerOf(6.5, HOP_TILT)).toBeCloseTo(0.5);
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
    expect(positionOf(0)).toBe(0);
    expect(positionOf(CHASE_TILT_EDGE)).toBe(1);
    expect(positionOf(-CHASE_TILT_EDGE)).toBe(-1);
    expect(positionOf(CHASE_TILT_EDGE / 2)).toBeCloseTo(0.5);
    expect(positionOf(-CHASE_TILT_EDGE / 4)).toBeCloseTo(-0.25);
    // 5° (the edge before) is now most of the way, not all of it.
    expect(positionOf(5)).toBeCloseTo(0.625);
    // The slightest tilt moves you.
    expect(positionOf(0.3)).toBeGreaterThan(0);
  });

  it("stays at the edge past 8°", () => {
    expect(positionOf(40)).toBe(1);
    expect(positionOf(-40)).toBe(-1);
  });

  it("8° from true level is the edge, whether the run started level or already leaning", () => {
    // The lean the run started at is never kept: only where the phone is now counts.
    for (const startedAt of [0, 5, -6]) {
      expect(positionOf(rollOf(upright(startedAt)))).toBeCloseTo(startedAt / CHASE_TILT_EDGE);
      expect(positionOf(rollOf(upright(8)))).toBeCloseTo(1);
      expect(positionOf(rollOf(upright(-8)))).toBeCloseTo(-1);
    }
    // Held low or tipped back, an 8° roll is still the edge.
    for (const pitch of [0, 30, 60]) expect(positionOf(rollOf(at(8, pitch)))).toBeCloseTo(1);
    // Both landscapes too.
    expect(positionOf(rollOf(topLeft(upright(8)), "top-left"))).toBeCloseTo(1);
    expect(positionOf(rollOf(topRight(upright(-8)), "top-right"))).toBeCloseTo(-1);
  });

  it("holds the middle before the first reading", () => {
    expect(positionOf(null)).toBe(0);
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
