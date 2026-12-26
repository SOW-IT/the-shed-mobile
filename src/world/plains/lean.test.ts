import { describe, expect, test } from "vitest";
import { bodyScale, lookFor } from "../../../shared/world";
import { bodyLean, headLean, leanShift, leant } from "./lean";

const figure = { foot: { x: 120, y: 300 }, s: 40, up: 52, bob: 0.03 };
const look = { ...lookFor("lean"), height: 3, build: 2 };

const drawn = (x: number, y: number, lean: number) => {
  const body = bodyScale(look);
  return { x: figure.foot.x + (x * body.width + lean * Math.min(1, y)) * figure.s, y: figure.foot.y - (y * body.height + figure.bob) * figure.up };
};

const throughMatrix = (matrix: number[], point: { x: number; y: number }) => ({
  x: matrix[0] * point.x + matrix[4] * point.y + matrix[12],
  y: matrix[1] * point.x + matrix[5] * point.y + matrix[13],
});

describe("lean", () => {
  test("shears an upright body onto the points a leaning one is drawn at", () => {
    for (const lean of [-0.22, 0, 0.1, 0.31]) {
      const shift = leanShift(figure, look, lean);
      for (const [x, y] of [[0, 0], [-0.3, 0.2], [0.25, 0.55], [0.1, 1]]) {
        const moved = leant(shift, drawn(x, y, 0));
        const real = drawn(x, y, lean);
        expect(moved.x).toBeCloseTo(real.x, 6);
        expect(moved.y).toBeCloseTo(real.y, 6);
      }
    }
  });

  test("the style's matrix is the same shear", () => {
    const shift = leanShift(figure, look, 0.27);
    const matrix = bodyLean(shift).transform[0].matrix;
    for (const [x, y] of [[0, 0], [0.2, 0.4], [-0.1, 1]]) {
      const upright = drawn(x, y, 0);
      const moved = throughMatrix(matrix, upright);
      expect(moved.x).toBeCloseTo(leant(shift, upright).x, 6);
      expect(moved.y).toBeCloseTo(upright.y, 6);
    }
  });

  test("the head moves across by the whole lean, as far as the neck does", () => {
    const shift = leanShift(figure, look, 0.27);
    const across = headLean(shift).transform[0].translateX;
    expect(across).toBeCloseTo(drawn(0, 1.4, 0.27).x - drawn(0, 1.4, 0).x, 6);
    expect(across).toBeCloseTo(leant(shift, drawn(0, 1, 0)).x - drawn(0, 1, 0).x, 6);
  });

  test("a level body leant and moved down lands where a bobbing one is drawn", () => {
    const level = { ...figure, bob: 0 };
    const down = -figure.bob * figure.up;
    const matrix = bodyLean(leanShift(level, look, 0.27), down).transform[0].matrix;
    const rise = bodyScale(look).height * figure.up;
    for (const [x, y] of [[0, 0], [0.2, 0.4], [-0.1, 1]]) {
      const real = drawn(x, y, 0.27);
      const moved = throughMatrix(matrix, { x: figure.foot.x + x * bodyScale(look).width * figure.s, y: figure.foot.y - y * rise });
      expect(moved.x).toBeCloseTo(real.x, 6);
      expect(moved.y).toBeCloseTo(real.y, 6);
    }
    expect(headLean(leanShift(level, look, 0.27), down).transform).toEqual([{ translateX: 0.27 * figure.s }, { translateY: down }]);
  });

  test("no lean leaves everything where it was", () => {
    const shift = leanShift(figure, look, 0);
    expect(shift.slope).toBe(0);
    expect(shift.head).toBe(0);
    expect(leant(shift, { x: 7, y: 9 })).toEqual({ x: 7, y: 9 });
  });

  test("a figure with no height does not divide by zero", () => {
    expect(leanShift({ ...figure, up: 0 }, look, 0.3).slope).toBe(0);
  });
});
