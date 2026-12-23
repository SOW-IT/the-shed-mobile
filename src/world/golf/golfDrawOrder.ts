import type { GolfCamera } from "./golfCamera";

type Spot = readonly [x: number, z: number];
export type Standing = { key: string; foot: readonly Spot[]; y0: number; y1: number; ground?: boolean };
type Box = { left: number; right: number; top: number; bottom: number; depth: number };
export type Placed = Standing & Box;

const TOUCH = 0.02;
const REST = 0.05;

const placed = (cam: GolfCamera, item: Standing): Placed => {
  const { foot, y0, y1 } = item;
  const each = foot.length * 2;
  let [left, right, top, bottom, depth] = [Infinity, -Infinity, Infinity, -Infinity, 0];
  for (let i = 0; i < foot.length; i++) {
    const x = foot[i][0];
    const z = foot[i][1];
    for (let level = 0; level < 2; level++) {
      const at = cam.project([x, level === 0 ? y0 : y1, z]);
      if (at.x < left) left = at.x;
      if (at.x > right) right = at.x;
      if (at.y < top) top = at.y;
      if (at.y > bottom) bottom = at.y;
      depth += at.depth / each;
    }
  }
  return { key: item.key, foot, y0, y1, ground: item.ground, left, right, top, bottom, depth };
};

const NONE: readonly number[] = [];

const partingEdges = (a: readonly Spot[], b: readonly Spot[]): readonly number[] => {
  const count = a.length;
  if (count < 3) return NONE;
  let area = 0;
  for (let i = 0; i < count; i++) {
    const p = a[i];
    const q = a[(i + 1) % count];
    area += p[0] * q[1] - q[0] * p[1];
  }
  const side = area > 0 ? 1 : -1;
  let edges: number[] | null = null;
  for (let i = 0; i < count; i++) {
    const p = a[i];
    const q = a[(i + 1) % count];
    const px = p[0];
    const pz = p[1];
    const long = Math.hypot(q[0] - px, q[1] - pz);
    if (long < 1e-6) continue;
    const nx = (side * (q[1] - pz)) / long;
    const nz = (side * (px - q[0])) / long;
    let apart = true;
    for (let n = 0; apart && n < b.length; n++) apart = (b[n][0] - px) * nx + (b[n][1] - pz) * nz >= -TOUCH;
    if (!apart) continue;
    if (edges) edges.push(px, pz, nx, nz);
    else edges = [px, pz, nx, nz];
  }
  return edges ?? NONE;
};

const remembered = new WeakMap<readonly Spot[], WeakMap<readonly Spot[], readonly number[]>>();

const edgesBetween = (a: readonly Spot[], b: readonly Spot[], lasting: boolean): readonly number[] => {
  if (!lasting) return partingEdges(a, b);
  let known = remembered.get(a);
  if (!known) {
    known = new WeakMap();
    remembered.set(a, known);
  }
  let edges = known.get(b);
  if (!edges) {
    edges = partingEdges(a, b);
    known.set(b, edges);
  }
  return edges;
};

const NEARER = 1;
const FURTHER = 2;

const partings = (a: readonly Spot[], b: readonly Spot[], eyeX: number, eyeZ: number, lasting: boolean): number => {
  const edges = edgesBetween(a, b, lasting);
  let found = 0;
  for (let n = 0; n < edges.length; n += 4) found |= (eyeX - edges[n]) * edges[n + 2] + (eyeZ - edges[n + 1]) * edges[n + 3] > 0 ? NEARER : FURTHER;
  return found;
};

export const inFront = (a: Standing, b: Standing, eyeX: number, eyeZ: number, lasting = false): number | null => {
  const beyondA = partings(a.foot, b.foot, eyeX, eyeZ, lasting);
  const beyondB = partings(b.foot, a.foot, eyeX, eyeZ, lasting);
  const bNearer = (beyondA & NEARER) !== 0 || (beyondB & FURTHER) !== 0;
  const aNearer = (beyondA & FURTHER) !== 0 || (beyondB & NEARER) !== 0;
  const bAbove = a.y1 <= b.y0 + REST;
  const aAbove = b.y1 <= a.y0 + REST;
  const mayCoverA = !aNearer && !(aAbove && !bAbove);
  const mayCoverB = !bNearer && !(bAbove && !aAbove);
  if (!mayCoverA && !mayCoverB) return null;
  if (mayCoverA !== mayCoverB) return mayCoverA ? 1 : -1;
  if (a.ground !== b.ground) return a.ground ? 1 : -1;
  return 0;
};

export type Stack = { items: readonly Placed[]; under: readonly (readonly number[])[] };

const relate = (cam: GolfCamera, items: readonly Placed[], from: number, lasting: boolean, cover: (below: number, above: number) => void) => {
  const eyeX = cam.eye[0];
  const eyeZ = cam.eye[2];
  for (let i = from; i < items.length; i++) {
    const a = items[i];
    const left = a.left;
    const top = a.top;
    const pastRight = a.right + 2;
    const pastBottom = a.bottom + 2;
    for (let j = 0; j < i; j++) {
      const b = items[j];
      if (!(left < b.right + 2 && b.left < pastRight && top < b.bottom + 2 && b.top < pastBottom)) continue;
      const known = inFront(a, b, eyeX, eyeZ, lasting);
      if (known === null) continue;
      const front = known || a.depth - b.depth;
      if (front > 0) cover(j, i);
      else cover(i, j);
    }
  }
};

export const stackOf = (cam: GolfCamera, standing: readonly Standing[], seen: (item: Placed) => boolean = () => true): Stack => {
  const items = standing.map((item) => placed(cam, item)).filter(seen).sort((a, b) => b.depth - a.depth);
  const under = items.map((): number[] => []);
  relate(cam, items, 0, true, (below, above) => under[below].push(above));
  return { items, under };
};

export const orderOf = (cam: GolfCamera, stack: Stack, moving: readonly Standing[]): Map<string, number> => {
  const items = [...stack.items, ...moving.map((item) => placed(cam, item))];
  const added = new Map<number, number[]>();
  relate(cam, items, stack.items.length, false, (below, above) => {
    const list = added.get(below);
    if (list) list.push(above);
    else added.set(below, [above]);
  });
  const order = new Map<string, number>();
  const visited = new Uint8Array(items.length);
  const visit = (i: number) => {
    if (visited[i] === 1) return;
    visited[i] = 1;
    if (i < stack.under.length) stack.under[i].forEach(visit);
    added.get(i)?.forEach(visit);
    order.set(items[i].key, order.size + 1);
  };
  for (let i = 0; i < items.length; i++) visit(i);
  return order;
};
