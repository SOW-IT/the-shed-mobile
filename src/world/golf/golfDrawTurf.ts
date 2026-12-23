import { groundAt, slabHeight, type Hole, type Rail, type Rect, type Slab } from "../../../shared/golf/physics";
import type { Vec3 } from "../camera";

type Pt = readonly [x: number, z: number];
export type Flat =
  | { kind: "rect"; key: string; x0: number; z0: number; x1: number; z1: number; fill: string; round?: number }
  | { kind: "quad"; key: string; pts: readonly [Pt, Pt, Pt, Pt]; fill: string }
  | { kind: "disc"; key: string; x: number; z: number; rx: number; rz: number; fill: string };
export type Plane = Rect & { key: string; origin: Vec3; across: Vec3; down: Vec3; flats: readonly Flat[]; turf: number };
type Flattened = Flat extends infer F ? (F extends { key: string } ? Omit<F, "key"> : never) : never;

export class Sheet {
  flats: Flat[] = [];
  constructor(private prefix: string) {}
  add(flat: Flattened) {
    this.flats.push({ ...flat, key: `${this.prefix}${this.flats.length}` });
  }
}

const cornersFor = (r: number) => (r < 0.05 ? 8 : r < 0.12 ? 12 : r < 0.3 ? 20 : 36);
const around = (x: number, z: number, rx: number, rz: number): Pt[] => {
  const corners = cornersFor(Math.max(rx, rz));
  return Array.from({ length: corners }, (_, n) => {
    const turn = ((n + 0.5) / corners) * Math.PI * 2;
    return [x + Math.cos(turn) * rx, z + Math.sin(turn) * rz];
  });
};

export const outlineOf = (flat: Flat): readonly Pt[] => {
  if (flat.kind === "quad") return flat.pts;
  if (flat.kind === "disc") return around(flat.x, flat.z, flat.rx, flat.rz);
  const { x0, x1, z0, z1 } = flat;
  const r = Math.min(flat.round ?? 0, (x1 - x0) / 2, (z1 - z0) / 2);
  if (r < 0.04) return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const [midX, midZ] = [(x0 + x1) / 2, (z0 + z1) / 2];
  return around(midX, midZ, r, r).map(([x, z]) => [x > midX ? x1 - r + x - midX : x0 + r + x - midX, z > midZ ? z1 - r + z - midZ : z0 + r + z - midZ]);
};

const cut = (pts: readonly Pt[], axis: 0 | 1, edge: number, keep: 1 | -1): Pt[] =>
  pts.flatMap((to, i) => {
    const from = pts.at(i - 1) ?? to;
    const [a, b] = [(from[axis] - edge) * keep, (to[axis] - edge) * keep];
    const share = a / (a - b);
    const cross: Pt[] = a * b < 0 ? [[from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]] : [];
    return b >= 0 ? [...cross, to] : cross;
  });

export const cutTo = ({ x0, x1, z0, z1 }: Rect, pts: readonly Pt[]): readonly Pt[] =>
  pts.every(([x, z]) => x >= x0 && x <= x1 && z >= z0 && z <= z1) ? pts : cut(cut(cut(cut(pts, 0, x0, 1), 0, x1, -1), 1, z0, 1), 1, z1, -1);

const laid = new WeakMap<Flat, Vec3[]>();
export const laidOut = (plane: Plane, flat: Flat): readonly Vec3[] => {
  const known = laid.get(flat);
  if (known) return known;
  const { origin, across, down, x0, z0 } = plane;
  const made = cutTo(plane, outlineOf(flat)).map(([x, z]): Vec3 => [x, origin[1] + across[1] * (x - x0) + down[1] * (z - z0), z]);
  laid.set(flat, made);
  return made;
};

const CELL = 0.25;

const crossesRail = (rail: Rail, ax: number, az: number, bx: number, bz: number): boolean => {
  const side = (px: number, pz: number, qx: number, qz: number, x: number, z: number) => (qx - px) * (z - pz) - (qz - pz) * (x - px);
  return (
    side(rail.ax, rail.az, rail.bx, rail.bz, ax, az) * side(rail.ax, rail.az, rail.bx, rail.bz, bx, bz) < 0 &&
    side(ax, az, bx, bz, rail.ax, rail.az) * side(ax, az, bx, bz, rail.bx, rail.bz) <= 0
  );
};

export type InPlay = (x: number, z: number) => boolean;

export const inPlayOf = (hole: Hole): InPlay => {
  const cell = (x: number, z: number) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;
  const open = (ax: number, az: number, bx: number, bz: number) => !hole.rails.some((rail) => crossesRail(rail, ax, az, bx, bz));
  const starts = [hole.tee, hole.cup, ...hole.tunnels.map((tunnel) => tunnel.to)].map(({ x, z }) => ({ x: Math.round(x / CELL) * CELL + 0.013, z: Math.round(z / CELL) * CELL + 0.017 }));
  const reached = new Map(starts.map((spot) => [cell(spot.x, spot.z), spot]));
  const queue = [...reached.values()];
  for (let at = queue.pop(); at; at = queue.pop()) {
    for (const [dx, dz] of [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]]) {
      const next = { x: at.x + dx, z: at.z + dz };
      const key = cell(next.x, next.z);
      if (reached.has(key) || !groundAt(hole, next.x, next.z) || !open(at.x, at.z, next.x, next.z)) continue;
      reached.set(key, next);
      queue.push(next);
    }
  }
  return (x, z) => {
    if (!groundAt(hole, x, z)) return false;
    for (const dx of [0, -1, 1]) {
      for (const dz of [0, -1, 1]) {
        const near = reached.get(cell(x + dx * CELL, z + dz * CELL));
        if (near && open(x, z, near.x, near.z)) return true;
      }
    }
    return false;
  };
};

export const planeOf = (slab: Slab, key: string, flats: readonly Flat[]): Omit<Plane, "turf"> => {
  const rise = slab.high - slab.low;
  return {
    key,
    x0: slab.x0,
    x1: slab.x1,
    z0: slab.z0,
    z1: slab.z1,
    origin: [slab.x0, slabHeight(slab, slab.x0, slab.z0), slab.z0],
    across: [1, slab.axis === "x" ? rise / (slab.x1 - slab.x0) : 0, 0],
    down: [0, slab.axis === "z" ? rise / (slab.z1 - slab.z0) : 0, 1],
    flats,
  };
};

const SEAM = 0.015;

export const mown = (sheet: Sheet, hole: Hole, slab: Slab, inPlay: InPlay, band: number, colours: readonly [string, string]) => {
  const inside = (rail: Rail) => Math.min(rail.az, rail.bz) < slab.z1 && Math.max(rail.az, rail.bz) > slab.z0;
  const leaning = hole.rails.filter((rail) => inside(rail) && Math.abs(rail.az - rail.bz) > 1e-6);
  const cuts = new Set([slab.z0, slab.z1]);
  for (let z = Math.ceil(slab.z0 / band) * band; z < slab.z1; z += band) if (z > slab.z0) cuts.add(z);
  for (const rail of leaning) if (Math.abs(rail.ax - rail.bx) > 1e-6) for (const z of [rail.az, rail.bz]) if (z > slab.z0 && z < slab.z1) cuts.add(z);
  const levels = [...cuts].sort((a, b) => a - b);
  for (let i = 0; i + 1 < levels.length; i++) {
    const [z0, z1] = [levels[i], levels[i + 1]];
    if (z1 - z0 < 1e-4) continue;
    const mid = (z0 + z1) / 2;
    const fill = colours[Math.abs(Math.floor(mid / band)) % 2];
    const xAt = (rail: Rail, z: number) => Math.min(slab.x1, Math.max(slab.x0, rail.ax + ((rail.bx - rail.ax) * (z - rail.az)) / (rail.bz - rail.az)));
    const edges = leaning
      .filter((rail) => Math.min(rail.az, rail.bz) <= mid && Math.max(rail.az, rail.bz) >= mid)
      .map((rail) => [xAt(rail, z0), xAt(rail, z1)] as const)
      .concat([[slab.x0, slab.x0], [slab.x1, slab.x1]])
      .sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    let from: readonly [number, number] | null = null;
    const lay = (to: readonly [number, number]) => {
      if (!from) return;
      if (from[0] === from[1] && to[0] === to[1]) sheet.add({ kind: "rect", x0: from[0], x1: to[0], z0, z1: z1 + SEAM, fill });
      else sheet.add({ kind: "quad", pts: [[from[0], z0], [to[0], z0], [to[1], z1 + SEAM], [from[1], z1 + SEAM]], fill });
      from = null;
    };
    for (let n = 0; n + 1 < edges.length; n++) {
      const [a, b] = [edges[n], edges[n + 1]];
      const wide = (b[0] + b[1] - a[0] - a[1]) / 2;
      const played = wide > 1e-3 && inPlay((a[0] + a[1] + b[0] + b[1]) / 4, mid);
      if (played) from ??= a;
      else if (wide > 1e-3) lay(a);
    }
    lay(edges[edges.length - 1]);
  }
};
