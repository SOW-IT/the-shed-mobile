import type { Vec3 } from "../camera";

export type Spot = readonly [x: number, z: number];
export type Caster = readonly Vec3[];

const DRIFT_X = -0.6;
const DRIFT_Z = -0.42;
const LEAST = 0.03;

const turnsOut = (a: Spot, b: Spot, x: number, z: number) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) > 1e-9;

const around = (points: Spot[]): Spot[] => {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kept: Spot[] = [];
  for (let n = 0; n < points.length; n++) {
    const point = points[n];
    while (kept.length > 1 && !turnsOut(kept[kept.length - 2], kept[kept.length - 1], point[0], point[1])) kept.pop();
    kept.push(point);
  }
  kept.pop();
  const from = kept.length;
  for (let n = points.length - 1; n >= 0; n--) {
    const point = points[n];
    while (kept.length - from > 1 && !turnsOut(kept[kept.length - 2], kept[kept.length - 1], point[0], point[1])) kept.pop();
    kept.push(point);
  }
  kept.pop();
  return kept;
};

type Reach = { x0: number; x1: number; z0: number; z1: number };

export const shadowOn = (caster: Caster, ground: (x: number, z: number) => number, reach?: Reach): Spot[] | null => {
  let most = 0;
  let [left, right, back, front] = [Infinity, -Infinity, Infinity, -Infinity];
  const fallen: Spot[] = [];
  for (let n = 0; n < caster.length; n++) {
    const at = caster[n];
    const lift = Math.max(0, at[1] - ground(at[0], at[2]));
    most = Math.max(most, lift);
    const x = at[0] + DRIFT_X * lift;
    const z = at[2] + DRIFT_Z * lift;
    if (x < left) left = x;
    if (x > right) right = x;
    if (z < back) back = z;
    if (z > front) front = z;
    fallen.push([x, z]);
  }
  if (most < LEAST) return null;
  if (reach && !(right > reach.x0 && left < reach.x1 && front > reach.z0 && back < reach.z1)) return null;
  const shape = around(fallen);
  return shape.length > 2 ? shape : null;
};

export const ringAt = (x: number, y: number, z: number, r: number, corners = 14): Vec3[] =>
  Array.from({ length: corners }, (_, n) => {
    const turn = (n / corners) * Math.PI * 2;
    return [x + Math.cos(turn) * r, y, z + Math.sin(turn) * r];
  });

export const between = (foot: readonly Spot[], low: number, high: number): Vec3[] => foot.flatMap(([x, z]): Vec3[] => [[x, low, z], [x, high, z]]);
