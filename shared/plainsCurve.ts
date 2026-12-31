import type { Curve, Spot } from "./plainsLayout";

type Rim = {
  solidInside: boolean;
  count: number;
  xs: Float64Array;
  zs: Float64Array;
  outX: Float64Array;
  outZ: Float64Array;
  cornerX: Float64Array;
  cornerZ: Float64Array;
  chunks: readonly Chunk[];
};
type Chunk = { first: number; last: number; midX: number; midZ: number; halfX: number; halfZ: number };
type Smoothed = Curve & { shape: "curve" | "outline" };

const CLOSE_TO_CURVE = 0.06;
const EDGES_IN_CHUNK = 8;
const SKIN = 1e-6;

const long = (x: number, z: number) => Math.sqrt(x * x + z * z);

const signedArea = (points: readonly Spot[]) =>
  points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length];
    return sum + a.x * b.z - b.x * a.z;
  }, 0) / 2;

export const smoothLoop = (through: readonly Spot[]): Spot[] => {
  if (through.length < 3) throw new Error("a curved shape needs three points or more");
  const count = through.length;
  const roots = through.map((a, i) => {
    const b = through[(i + 1) % count];
    return Math.sqrt(long(b.x - a.x, b.z - a.z));
  });
  if (roots.some((root) => root < 1e-3)) throw new Error("a curved shape has the same point twice in a row");
  const loop: Spot[] = [];
  for (let i = 0; i < count; i++) {
    const [before, from, to, after] = [through[(i + count - 1) % count], through[i], through[(i + 1) % count], through[(i + 2) % count]];
    const [d1, d2, d3] = [roots[(i + count - 1) % count], roots[i], roots[(i + 1) % count]];
    const lead = (a: number, b: number, c: number) => (d1 * d1 * c - d2 * d2 * a + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * b) / (3 * d1 * (d1 + d2));
    const trail = (b: number, c: number, d: number) => (d3 * d3 * b - d2 * d2 * d + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * c) / (3 * d3 * (d3 + d2));
    const one = { x: lead(before.x, from.x, to.x), z: lead(before.z, from.z, to.z) };
    const two = { x: trail(from.x, to.x, after.x), z: trail(from.z, to.z, after.z) };
    const bend = Math.max(long(from.x - 2 * one.x + two.x, from.z - 2 * one.z + two.z), long(one.x - 2 * two.x + to.x, one.z - 2 * two.z + to.z));
    const pieces = Math.max(1, Math.ceil(Math.sqrt((0.75 * bend) / CLOSE_TO_CURVE)));
    for (let piece = 0; piece < pieces; piece++) {
      const t = piece / pieces;
      const u = 1 - t;
      const on = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
      loop.push({ x: on(from.x, one.x, two.x, to.x), z: on(from.z, one.z, two.z, to.z) });
    }
  }
  return signedArea(loop) < 0 ? loop.reverse() : loop;
};

const makeRim = (points: readonly Spot[], solidInside: boolean): Rim => {
  const count = points.length;
  const xs = Float64Array.from({ length: count + 1 }, (_, i) => points[i % count].x);
  const zs = Float64Array.from({ length: count + 1 }, (_, i) => points[i % count].z);
  const outX = new Float64Array(count);
  const outZ = new Float64Array(count);
  const side = solidInside ? 1 : -1;
  for (let i = 0; i < count; i++) {
    const dx = xs[i + 1] - xs[i];
    const dz = zs[i + 1] - zs[i];
    const length = long(dx, dz);
    outX[i] = (side * dz) / length;
    outZ[i] = (-side * dx) / length;
  }
  const cornerX = new Float64Array(count);
  const cornerZ = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const before = (i + count - 1) % count;
    const x = outX[before] + outX[i];
    const z = outZ[before] + outZ[i];
    const square = x * x + z * z || 1;
    cornerX[i] = (2 * x) / square;
    cornerZ[i] = (2 * z) / square;
  }
  const chunks: Chunk[] = [];
  for (let first = 0; first < count; first += EDGES_IN_CHUNK) {
    const last = Math.min(count, first + EDGES_IN_CHUNK);
    let [minX, maxX, minZ, maxZ] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = first; i <= last; i++) {
      minX = Math.min(minX, xs[i]);
      maxX = Math.max(maxX, xs[i]);
      minZ = Math.min(minZ, zs[i]);
      maxZ = Math.max(maxZ, zs[i]);
    }
    chunks.push({ first, last, midX: (minX + maxX) / 2, midZ: (minZ + maxZ) / 2, halfX: (maxX - minX) / 2, halfZ: (maxZ - minZ) / 2 });
  }
  return { solidInside, count, xs, zs, outX, outZ, cornerX, cornerZ, chunks };
};

const RIMS = new WeakMap<Smoothed, Rim>();
const rimOf = (curve: Smoothed): Rim => {
  const known = RIMS.get(curve);
  if (known) return known;
  const rim = makeRim(curve.points, curve.shape === "curve");
  RIMS.set(curve, rim);
  return rim;
};

export const isInsideCurve = (curve: Smoothed, p: Spot) => {
  const solidInside = curve.shape === "curve";
  if (p.x <= curve.minX || p.x >= curve.maxX || p.z <= curve.minZ || p.z >= curve.maxZ) return !solidInside;
  const { xs, zs, chunks } = rimOf(curve);
  let within = false;
  for (const { first, last, midX, midZ, halfX, halfZ } of chunks) {
    if (p.x > midX + halfX || p.z < midZ - halfZ || p.z > midZ + halfZ) continue;
    for (let i = first; i < last; i++) {
      if (zs[i] > p.z === zs[i + 1] > p.z) continue;
      if (p.x < xs[i] + ((p.z - zs[i]) / (zs[i + 1] - zs[i])) * (xs[i + 1] - xs[i])) within = !within;
    }
  }
  return within === solidInside;
};

export const nearestOnCurve = (curve: Smoothed, p: Spot): Spot & { away: number } => {
  const { count, xs, zs, outX, outZ, cornerX, cornerZ, chunks } = rimOf(curve);
  let least = Infinity;
  let edge = 0;
  let along = 0;
  for (const { first, last, midX, midZ, halfX, halfZ } of chunks) {
    const offX = Math.max(0, Math.abs(p.x - midX) - halfX);
    const offZ = Math.max(0, Math.abs(p.z - midZ) - halfZ);
    if (offX * offX + offZ * offZ >= least) continue;
    for (let i = first; i < last; i++) {
      const dx = xs[i + 1] - xs[i];
      const dz = zs[i + 1] - zs[i];
      const t = Math.max(0, Math.min(1, ((p.x - xs[i]) * dx + (p.z - zs[i]) * dz) / (dx * dx + dz * dz)));
      const gapX = xs[i] + t * dx - p.x;
      const gapZ = zs[i] + t * dz - p.z;
      const gap = gapX * gapX + gapZ * gapZ;
      if (gap >= least) continue;
      least = gap;
      edge = i;
      along = t;
    }
  }
  const away = Math.sqrt(least);
  if (along === 0 || along === 1) {
    const corner = (edge + along) % count;
    return { x: xs[corner] + cornerX[corner] * SKIN, z: zs[corner] + cornerZ[corner] * SKIN, away };
  }
  return { x: xs[edge] + along * (xs[edge + 1] - xs[edge]) + outX[edge] * SKIN, z: zs[edge] + along * (zs[edge + 1] - zs[edge]) + outZ[edge] * SKIN, away };
};

export const crossingsOf = (curve: Smoothed, from: Spot, dx: number, dz: number): number[] => {
  const { xs, zs, chunks } = rimOf(curve);
  const found: number[] = [];
  for (const { first, last, midX, midZ, halfX, halfZ } of chunks) {
    const toX = midX - from.x;
    const toZ = midZ - from.z;
    if (Math.abs(dx * toZ - dz * toX) > Math.abs(dx) * halfZ + Math.abs(dz) * halfX + SKIN) continue;
    if (dx * toX + dz * toZ + Math.abs(dx) * halfX + Math.abs(dz) * halfZ < 0) continue;
    let side = dx * (zs[first] - from.z) - dz * (xs[first] - from.x);
    for (let i = first; i < last; i++) {
      const next = dx * (zs[i + 1] - from.z) - dz * (xs[i + 1] - from.x);
      if (side > 0 !== next > 0) {
        const share = side / (side - next);
        const at = dx * (xs[i] + share * (xs[i + 1] - xs[i]) - from.x) + dz * (zs[i] + share * (zs[i + 1] - zs[i]) - from.z);
        if (at > 0) found.push(at);
      }
      side = next;
    }
  }
  return found.length > 1 ? found.sort((a, b) => a - b) : found;
};

export const entersCurveAt = (curve: Smoothed, from: Spot, dx: number, dz: number, reach: number) => {
  const solidInside = curve.shape === "curve";
  if (solidInside) {
    const endX = reach === Infinity ? dx * Infinity || 0 : dx * reach;
    const endZ = reach === Infinity ? dz * Infinity || 0 : dz * reach;
    if (Math.max(from.x, from.x + endX) < curve.minX || Math.min(from.x, from.x + endX) > curve.maxX) return Infinity;
    if (Math.max(from.z, from.z + endZ) < curve.minZ || Math.min(from.z, from.z + endZ) > curve.maxZ) return Infinity;
  }
  const crossings = crossingsOf(curve, from, dx, dz);
  let solid = (crossings.length % 2 === 1) === solidInside;
  let since = 0;
  for (const at of crossings) {
    if (solid && at - since > SKIN) return since;
    solid = !solid;
    since = at;
  }
  return solid ? since : Infinity;
};

export const waysOutAlongAxes = (curve: Smoothed, p: Spot): Spot[] =>
  [[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([dx, dz]) => {
    const at = crossingsOf(curve, p, dx, dz)[0];
    return at === undefined ? [] : [{ x: p.x + dx * (at + SKIN), z: p.z + dz * (at + SKIN) }];
  });

export const grownCurve = <Shape extends Smoothed>(curve: Shape, by: number): Shape => {
  const { cornerX, cornerZ } = rimOf(curve);
  const swell = curve.shape === "curve" ? by : 0;
  return {
    ...curve,
    minX: curve.minX - swell,
    maxX: curve.maxX + swell,
    minZ: curve.minZ - swell,
    maxZ: curve.maxZ + swell,
    points: curve.points.map((p, i) => ({ x: p.x + cornerX[i] * by, z: p.z + cornerZ[i] * by })),
  };
};

const TURN_WIDEST = 0.5;
const TURN_FURTHEST = 0.75;

export const turnsOnCurve = (curve: Smoothed, clear: number): Spot[] => {
  const { count, xs, zs, outX, outZ, solidInside } = rimOf(curve);
  const at = (i: number) => ((i % count) + count) % count;
  const bulges = (vertex: number) => {
    const [a, b] = [at(vertex - 1), at(vertex)];
    return (outX[a] * outZ[b] - outZ[a] * outX[b]) * (solidInside ? 1 : -1) > 1e-4;
  };
  const meet = (first: number, last: number): Spot => {
    const [a, b] = [at(first), at(last)];
    const reachA = outX[a] * xs[a] + outZ[a] * zs[a] + clear;
    const reachB = outX[b] * xs[b] + outZ[b] * zs[b] + clear;
    const cross = outX[a] * outZ[b] - outZ[a] * outX[b];
    return { x: (reachA * outZ[b] - reachB * outZ[a]) / cross, z: (reachB * outX[a] - reachA * outX[b]) / cross };
  };
  const together = (first: number, last: number) => {
    const [a, b] = [at(first), at(last)];
    if (outX[a] * outX[b] + outZ[a] * outZ[b] < TURN_WIDEST) return false;
    const corner = meet(first, last);
    for (let i = first + 1; i <= last; i++) if (long(corner.x - xs[at(i)], corner.z - zs[at(i)]) <= clear + TURN_FURTHEST) return true;
    return false;
  };
  const turns: Spot[] = [];
  let start = 0;
  while (start < count && bulges(start)) start++;
  const round = start === count;
  if (round) start = 0;
  let first = start;
  for (let edge = start + 1; edge <= start + count; edge++) {
    if (!bulges(edge)) {
      if (edge - 1 > first) turns.push(meet(first, edge - 1));
      first = edge;
      continue;
    }
    if (edge - 1 > first && !together(first, edge)) {
      turns.push(meet(first, edge - 1));
      first = edge - 1;
    }
  }
  if (first < start + count && bulges(start + count)) turns.push(meet(first, start + count));
  return turns;
};
