/** Round trees behind the hedges: x, z, size. */
export const TREES: [number, number, number][] = [
  [-4.2, -14, 1.5],
  [4.6, -14.5, 1.6],
  [-7, -9, 1.3],
  [7.2, -8.6, 1.4],
  [-1.4, -16, 1.3],
  [7, -2, 1.2],
  [-7.2, -1, 1.2],
];

export const HEDGES: [x: number, z: number, wide: number, deep: number, tall: number][] = [
  [-3.2, -12, 3.6, 1.1, 1.1],
  [3.2, -12, 3.6, 1.1, 1.1],
  [-4.6, -6, 1.1, 8, 1.1],
  [4.6, -6, 1.1, 8, 1.1],
  [-5.4, 4.5, 1.1, 5, 0.9],
  [5.4, 4.5, 1.1, 5, 0.9],
];

export const LILY_PADS: [number, number][] = [[-3.4, 1.8], [-2.3, 2.7], [-3.1, 2.9]];

export const STEPS: [number, number][] = [
  ...Array.from({ length: 8 }, (_, n): [number, number] => [-0.2 + Math.sin(1 + 1.15 * n) * 0.4, 1 + 1.15 * n]),
  ...Array.from({ length: 5 }, (_, n): [number, number] => [Math.sin(-5.8 - 1.15 * n) * 0.3, -5.8 - 1.15 * n]),
];

export const COURT = { x: 0, z: -2.4, r: 2.72 };

export const YARD_TREES: [number, number, number][] = [
  [-6.4, -12.5, 1.3],
  [6.6, -11.5, 1.4],
  [-7.2, -2, 1.1],
  [7.4, 1, 1.2],
];

export const YARD_FENCE = { z: -11.6, half: 5.4, step: 1.2, rails: [0.35, 0.85], tall: 1.1 };

export const YARD_BARREL = { x: 0, z: -10.6 };
