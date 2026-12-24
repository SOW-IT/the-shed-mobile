import type { Block, Patch, Post, Rail, Rect, Slab } from "./physics";

export const RAIL_TOP = 0.36;

export const rect = (x0: number, z0: number, x1: number, z1: number): Rect => ({
  x0: Math.min(x0, x1),
  z0: Math.min(z0, z1),
  x1: Math.max(x0, x1),
  z1: Math.max(z0, z1),
});
export const flat = (area: Rect, y = 0): Slab => ({ ...area, low: y, high: y, axis: "z" });
export const slope = (area: Rect, far: number, near: number): Slab => ({ ...area, low: far, high: near, axis: "z" });
export const block = (area: Rect, base = 0, tall = 0.5): Block => ({ ...area, base, top: base + tall });
export const post = (x: number, z: number, r = 0.34, base = 0): Post => ({ x, z, r, base });
export const pool = (area: Rect, round = false): Patch => ({ ...area, round });
export const oval = (x: number, z: number, rx: number, rz: number) => pool(rect(x - rx, z - rz, x + rx, z + rz), true);

export const fence = (corners: readonly (readonly [x: number, z: number, ground?: number])[]): Rail[] =>
  corners.map(([ax, az, a = 0], i) => {
    const [bx, bz, b = 0] = corners[(i + 1) % corners.length];
    return { ax, az, bx, bz, top: Math.max(a, b) + RAIL_TOP };
  });

export const leaning = (area: Rect, left: number, right: number): Slab => ({ ...area, low: left, high: right, axis: "x" });
export const seconds = (n: number) => Math.round(n * 120);

const sorted = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);

export const outline = (floors: readonly Rect[]): Rail[] => {
  const xs = sorted(floors.flatMap(({ x0, x1 }) => [x0, x1]));
  const zs = sorted(floors.flatMap(({ z0, z1 }) => [z0, z1]));
  const inside = (i: number, j: number) => {
    const [x, z] = [(xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2];
    return floors.some((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1);
  };
  const runs = (lines: number[], along: number[], edge: (line: number, step: number) => boolean, rail: (line: number, from: number, to: number) => Rail) =>
    lines.flatMap((line, n) => {
      const found: Rail[] = [];
      let from: number | null = null;
      for (let step = 0; step < along.length; step++) {
        const on = step < along.length - 1 && edge(n, step);
        if (on && from === null) from = along[step];
        if (!on && from !== null) {
          found.push(rail(line, from, along[step]));
          from = null;
        }
      }
      return found;
    });
  return [
    ...runs(xs, zs, (i, j) => inside(i - 1, j) !== inside(i, j), (x, from, to) => ({ ax: x, az: from, bx: x, bz: to, top: RAIL_TOP })),
    ...runs(zs, xs, (j, i) => inside(i, j - 1) !== inside(i, j), (z, from, to) => ({ ax: from, az: z, bx: to, bz: z, top: RAIL_TOP })),
  ];
};
