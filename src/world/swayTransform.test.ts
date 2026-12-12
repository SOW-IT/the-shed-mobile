import { describe, expect, test } from "vitest";
import { idleSway, limbsFor } from "./limbs";
import { sameSwayFrame, swayTransform, type SwayFrame } from "./swayTransform";

const FRAME: SwayFrame = { width: 400, height: 800, footX: 150, footY: 600, s: 80, up: 120, bodyHeight: 1.1 };

/** Where the transform puts a point on the stage. */
const apply = (transform: ReturnType<typeof swayTransform>, x: number, y: number, frame = FRAME) => {
  // Relative to the view's middle, applied last to first (as CSS and React Native do).
  let px = x - frame.width / 2;
  let py = y - frame.height / 2;
  for (const step of [...transform].reverse()) {
    if ("translateX" in step) px += step.translateX;
    else if ("translateY" in step) py += step.translateY;
    else if ("scaleY" in step) py *= step.scaleY;
    else if ("skewX" in step) px += Math.tan(Number.parseFloat(step.skewX)) * py;
  }
  return { x: px + frame.width / 2, y: py + frame.height / 2 };
};

describe("idleSway", () => {
  test("is the breath and sway limbsFor draws standing still", () => {
    for (const t of [0, 0.7, 2.3, 41.9]) {
      for (const seed of [0, 3, 6]) {
        const limbs = limbsFor(undefined, { t, seed });
        const idle = idleSway(t, seed);
        expect(idle.breath).toBeCloseTo(limbs.breath);
        expect(idle.sway).toBeCloseTo(limbs.sway);
      }
    }
  });
});

describe("swayTransform", () => {
  test("does nothing with no weight", () => {
    expect(swayTransform(1.3, 2, 0, FRAME)).toEqual([]);
  });

  test("keeps the feet where they are", () => {
    for (const t of [0.4, 1.9, 3.3]) {
      const feet = apply(swayTransform(t, 2, 1, FRAME), FRAME.footX, FRAME.footY);
      expect(feet.x).toBeCloseTo(FRAME.footX);
      expect(feet.y).toBeCloseTo(FRAME.footY);
    }
  });

  test("moves the head as far as the body drawn in React would", () => {
    for (const t of [0.4, 1.9, 3.3, 12.8]) {
      const seed = 4;
      const { breath, sway } = idleSway(t, seed);
      const headX = FRAME.footX;
      const headY = FRAME.footY - FRAME.bodyHeight * FRAME.up;
      const head = apply(swayTransform(t, seed, 1, FRAME), headX, headY);
      // In Person, the head (y = 1) moves sway × s across and rises breath × up.
      expect(head.x - headX).toBeCloseTo(sway * FRAME.s, 1);
      expect(headY - head.y).toBeCloseTo(breath * FRAME.up, 1);
    }
  });

  test("fades with the weight, as a stride stops", () => {
    const t = 2.1;
    const headY = FRAME.footY - FRAME.bodyHeight * FRAME.up;
    const full = apply(swayTransform(t, 1, 1, FRAME), FRAME.footX, headY).x - FRAME.footX;
    const half = apply(swayTransform(t, 1, 0.5, FRAME), FRAME.footX, headY).x - FRAME.footX;
    expect(half).toBeCloseTo(full / 2, 2);
  });
});

describe("sameSwayFrame", () => {
  test("a frame worked out again with the same numbers is the same", () => {
    expect(sameSwayFrame(FRAME, { ...FRAME })).toBe(true);
  });

  test("any one number changing is a different frame", () => {
    for (const key of Object.keys(FRAME) as (keyof SwayFrame)[]) {
      expect(sameSwayFrame(FRAME, { ...FRAME, [key]: FRAME[key] + 1 }), key).toBe(false);
    }
  });
});
