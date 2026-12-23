import type { Hole, Rail } from "../../../shared/golf/physics";

const TOP = 0.36;
const rail = (ax: number, az: number, bx: number, bz: number): Rail => ({ ax, az, bx, bz, top: TOP });
const loop = (points: readonly (readonly [number, number])[]): Rail[] =>
  points.map(([x, z], i) => {
    const [bx, bz] = points[(i + 1) % points.length];
    return rail(x, z, bx, bz);
  });

const EMPTY = { par: 3, blocks: [], posts: [], ponds: [], sands: [], gates: [], sliders: [], spinners: [], tunnels: [] };

const movers: Hole = {
  ...EMPTY,
  kind: "test-movers",
  name: "Movers",
  tee: { x: 0, z: 5.5 },
  cup: { x: 0, z: -5.5 },
  slabs: [{ x0: -2.2, x1: 2.2, z0: -6.5, z1: 6.5, low: 0, high: 0, axis: "z" }],
  rails: loop([[-2.2, -6.5], [2.2, -6.5], [2.2, 6.5], [-2.2, 6.5]]),
  spinners: [{ x: 0, z: -1.5, reach: 1.5, thick: 0.28, base: 0, top: 0.42, period: 240 }],
  sliders: [
    { x0: -1.5, x1: -1, z0: 1, z1: 2.2, base: 0, top: 0.42, axis: "z", travel: 0.9, period: 300 },
    { x0: 0.4, x1: 1.6, z0: 3, z1: 3.4, base: 0, top: 0.42, axis: "x", travel: 0.5, period: 260 },
  ],
};

const tunnels: Hole = {
  ...EMPTY,
  kind: "test-tunnels",
  name: "Tunnels",
  tee: { x: -2, z: 4 },
  cup: { x: 2.2, z: -4 },
  slabs: [
    { x0: -3.5, x1: -0.5, z0: -4, z1: 5, low: 0, high: 0, axis: "z" },
    { x0: 0.8, x1: 3.6, z0: -5, z1: 3.5, low: 0, high: 0, axis: "z" },
  ],
  rails: [...loop([[-3.5, -4], [-0.5, -4], [-0.5, 5], [-3.5, 5]]), ...loop([[0.8, -5], [3.6, -5], [3.6, 3.5], [0.8, 3.5]])],
  posts: [{ x: -2, z: 1, r: 0.26, base: 0 }],
  tunnels: [
    { from: { x: -2.7, z: -2.8 }, to: { x: 2.2, z: 2.4 }, r: 0.32, dx: 0, dz: -1 },
    { from: { x: -1.2, z: -2.8 }, to: { x: 1.6, z: 0 }, r: 0.32, dx: 1, dz: 0 },
  ],
};

const jump: Hole = {
  ...EMPTY,
  kind: "test-jump",
  name: "Jump",
  tee: { x: 0, z: 6 },
  cup: { x: 0, z: -5 },
  slabs: [
    { x0: -1.6, x1: 1.6, z0: 3, z1: 7, low: 0, high: 0, axis: "z" },
    { x0: -1.6, x1: 1.6, z0: 1, z1: 3, low: 0.8, high: 0, axis: "z" },
    { x0: -1.6, x1: 1.6, z0: -6, z1: -0.4, low: 0.3, high: 0.3, axis: "z" },
  ],
  rails: [
    rail(-1.6, 7, 1.6, 7),
    rail(-1.6, 7, -1.6, 3),
    rail(-1.6, 3, -1.6, 1),
    rail(1.6, 7, 1.6, 3),
    rail(1.6, 3, 1.6, 1),
    rail(-1.6, -0.4, -1.6, -6),
    rail(1.6, -0.4, 1.6, -6),
    rail(-1.6, -6, 1.6, -6),
  ],
};

const BEND = 14;
const arc = (r: number, from: number, to: number) =>
  Array.from({ length: BEND + 1 }, (_, i) => {
    const turn = from + ((to - from) * i) / BEND;
    return [Math.cos(turn) * r, 1 + Math.sin(turn) * r] as const;
  });

const bend: Hole = {
  ...EMPTY,
  kind: "test-bend",
  name: "Bend",
  tee: { x: -2.6, z: 4 },
  cup: { x: 2.6, z: 4 },
  slabs: [{ x0: -3.7, x1: 3.7, z0: -2.7, z1: 5, low: 0, high: 0, axis: "z" }],
  rails: loop([...arc(3.7, Math.PI, Math.PI * 2), [3.7, 5], [1.5, 5], ...arc(1.5, Math.PI * 2, Math.PI), [-1.5, 5], [-3.7, 5]]),
};

const mixed: Hole = {
  ...movers,
  kind: "test-mixed",
  name: "Mixed",
  spinners: [{ x: 0, z: 2.6, reach: 1.3, thick: 0.13, base: 0, top: 0.45, period: 360 }],
  sliders: [{ x0: -0.5, x1: 0.5, z0: -3.2, z1: -2.8, base: 0, top: 0.55, axis: "x", travel: -0.9, period: 360 }],
  blocks: [
    { x0: -2.2, x1: -1.5, z0: -3.3, z1: -2.7, base: 0, top: 0.5 },
    { x0: 1.5, x1: 2.2, z0: -3.3, z1: -2.7, base: 0, top: 0.5 },
  ],
  ponds: [
    { x0: -2.2, x1: -0.5, z0: -1.4, z1: 0.6, round: false },
    { x0: 0.8, x1: 2.2, z0: -1.4, z1: 0.6, round: false },
  ],
  posts: [{ x: -1.2, z: -4.3, r: 0.32, base: 0 }],
  sands: [{ x0: 0.4, x1: 1.8, z0: -5.2, z1: -3.9, round: true }],
};

export const VIEW_HOLES: readonly Hole[] = [movers, tunnels, jump, bend, mixed];
