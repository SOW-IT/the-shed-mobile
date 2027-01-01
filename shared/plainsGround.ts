import { crossingsOf, entersCurveAt, grownCurve, isInsideCurve, nearestOnCurve, turnsOnCurve, waysOutAlongAxes } from "./plainsCurve";
import { FIRST_LAYOUT, type Block, type MapBox, type MapLayout, type Spot } from "./plainsLayout";

/**
 * Walking a map that has blocks (docs/plains/plans/map-layouts.md, "The shape tools"): staying out of them, stopping
 * at them, and finding the way round. The room and the phone run this same code, so both walk the same way. On a map
 * with no blocks every function here hands back what it was given.
 */

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const isInBox = (box: MapBox, p: Spot) => p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ;
export const clampToBox = (box: MapBox, p: Spot): Spot => ({ x: Math.max(box.minX, Math.min(box.maxX, p.x)), z: Math.max(box.minZ, Math.min(box.maxZ, p.z)) });

const ROUNDING = 1e-9;
type Curved = Extract<Block, { shape: "curve" | "outline" }>;
const isCurved = (block: Block): block is Curved => block.shape === "curve" || block.shape === "outline";
const hasCurves = (layout: MapLayout) => layout.blocks.some(isCurved);
/** A spot on a block's border is open ground. */
const isInside = (block: Block, p: Spot) => {
  if (block.shape === "box") return p.x > block.minX && p.x < block.maxX && p.z > block.minZ && p.z < block.maxZ;
  if (isCurved(block)) return isInsideCurve(block, p);
  return ((p.x - block.x) / block.rx) ** 2 + ((p.z - block.z) / block.rz) ** 2 < 1 - ROUNDING;
};

export const isBlocked = (layout: MapLayout, p: Spot) => layout.blocks.some((block) => isInside(block, p));

/**
 * The ways straight out of one block onto its border, those on the map. Out of an oval is away from its middle; where
 * that is off the map (The Beach 1's rock pool runs past the bottom edge), it is out sideways at the same depth
 * instead, or you would come out under the pool, past the edge, and walk on behind it (CodeRabbit on #945).
 */
const exitsOf = (block: Block, p: Spot, edges: MapBox): Spot[] => {
  if (block.shape === "oval") {
    const dx = (p.x - block.x) / block.rx;
    const dz = (p.z - block.z) / block.rz;
    const far = Math.hypot(dx, dz);
    const away = far < ROUNDING ? { x: block.x, z: block.z + block.rz } : { x: block.x + (dx / far) * block.rx, z: block.z + (dz / far) * block.rz };
    if (isInBox(edges, away)) return [away];
    const side = block.rx * Math.sqrt(Math.max(0, 1 - dz ** 2));
    return [{ x: block.x - side, z: p.z }, { x: block.x + side, z: p.z }].filter((border) => isInBox(edges, border));
  }
  if (isCurved(block)) {
    const { x, z } = nearestOnCurve(block, p);
    return isInBox(edges, { x, z }) ? [{ x, z }] : waysOutAlongAxes(block, p).filter((border) => isInBox(edges, border));
  }
  return [
    { x: block.minX, z: p.z },
    { x: block.maxX, z: p.z },
    { x: p.x, z: block.minZ },
    { x: p.x, z: block.maxZ },
  ].filter((border) => isInBox(edges, border));
};

const CORNER_PASSES = 3;
/**
 * Out of every block, to the nearest open ground. Where two meet, out of one can be into the other, and out of that
 * back into the first: so every way out of every block it is in is tried, and out again from each, and the nearest
 * that is open wins (CodeRabbit on #932). Null when there is none (a map that is all block).
 */
const outOfAll = (layout: MapLayout, p: Spot): Spot | null => {
  let tries = [p];
  let best: Spot | null = null;
  for (let pass = 0; pass < CORNER_PASSES && tries.length > 0; pass++) {
    const next: Spot[] = [];
    for (const at of tries) {
      const inside = layout.blocks.filter((b) => isInside(b, at));
      if (inside.length === 0) {
        if (!best || distance(at, p) < distance(best, p)) best = at;
        continue;
      }
      for (const block of inside) next.push(...exitsOf(block, at, layout.edges));
    }
    tries = next;
  }
  return best;
};

/** The nearest open ground to a spot picked out of nowhere (a tap, a spawn). */
export const outOfBlocks = (layout: MapLayout, p: Spot): Spot => outOfAll(layout, p) ?? (hasCurves(layout) ? nearestOpen(layout, p) : p);

const OPEN_EVERY = 0.5;
const nearestOpen = (layout: MapLayout, p: Spot): Spot => {
  const { minX, maxX, minZ, maxZ } = layout.edges;
  let best = p;
  let least = Infinity;
  for (let x = minX + OPEN_EVERY / 2; x < maxX; x += OPEN_EVERY) {
    for (let z = minZ + OPEN_EVERY / 2; z < maxZ; z += OPEN_EVERY) {
      const gap = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (gap >= least || isBlocked(layout, { x, z })) continue;
      least = gap;
      best = { x, z };
    }
  }
  return best;
};

/** A step this short can't come out of the far side of the thinnest wall (1.5 units). */
const GLIDE_STEP = 0.25;

/**
 * Moves from `from` (open ground) toward `to`, sliding along any block in the way, as you slide along a map's edge. A
 * teleport or a hard push goes there in short steps, so it never comes out beyond a wall.
 */
export const glide = (layout: MapLayout, from: Spot, to: Spot): Spot => {
  if (layout.blocks.length === 0) return to;
  const steps = Math.max(1, Math.ceil(distance(from, to) / GLIDE_STEP));
  const step = { x: (to.x - from.x) / steps, z: (to.z - from.z) / steps };
  let at = from;
  const curved = hasCurves(layout);
  for (let i = 0; i < steps; i++) {
    const next = outOfAll(layout, clampToBox(layout.edges, { x: at.x + step.x, z: at.z + step.z })) ?? at;
    const pushedBack = curved && (next.x - at.x) * step.x + (next.z - at.z) * step.z <= 0 && !isBlocked(layout, at);
    if (pushedBack) return at;
    at = next;
  }
  return at;
};

/** How far along a straight line (`dx`, `dz`, a unit vector) it enters a block, or Infinity if it never does. */
const entersAt = (block: Block, from: Spot, dx: number, dz: number, reach: number) => {
  if (isCurved(block)) return entersCurveAt(block, from, dx, dz, reach);
  if (block.shape === "oval") {
    const x = (from.x - block.x) / block.rx;
    const z = (from.z - block.z) / block.rz;
    const ux = dx / block.rx;
    const uz = dz / block.rz;
    const a = ux * ux + uz * uz;
    const b = x * ux + z * uz;
    const inside = b * b - a * (x * x + z * z - 1);
    if (inside <= 0) return Infinity;
    const leaves = (-b + Math.sqrt(inside)) / a;
    return leaves <= ROUNDING ? Infinity : Math.max(0, (-b - Math.sqrt(inside)) / a);
  }
  let enters = 0;
  let leaves = Infinity;
  for (const [at, step, low, high] of [[from.x, dx, block.minX, block.maxX], [from.z, dz, block.minZ, block.maxZ]] as const) {
    if (Math.abs(step) < ROUNDING) {
      if (at <= low || at >= high) return Infinity;
      continue;
    }
    const first = ((step > 0 ? low : high) - at) / step;
    const last = ((step > 0 ? high : low) - at) / step;
    enters = Math.max(enters, first);
    leaves = Math.min(leaves, last);
  }
  return leaves - enters <= ROUNDING ? Infinity : enters;
};

/** How far along a straight line you get before a block stops you, up to `reach`: what a lunge or a charge runs. */
export const reachPastBlocks = (layout: MapLayout, from: Spot, dx: number, dz: number, reach: number) =>
  layout.blocks.reduce((clear, block) => Math.min(clear, entersAt(block, from, dx, dz, reach)), reach);

/** How far inside its border a block starts to hide what is behind it: someone sliding along a wall still sees along it. */
const SIGHT_SLACK = 0.01;
const grown = (block: Block, by: number): Block => {
  if (isCurved(block)) return grownCurve(block, by);
  if (block.shape === "oval") return { ...block, rx: block.rx + by, rz: block.rz + by };
  return { shape: "box", minX: block.minX - by, maxX: block.maxX + by, minZ: block.minZ - by, maxZ: block.maxZ + by };
};

/** Whether a spot is at least `by` from every block. */
export const isClearBy = (layout: MapLayout, p: Spot, by: number) => !layout.blocks.some((block) => (isCurved(block) ? isInsideCurve(block, p) || nearestOnCurve(block, p).away < by : isInside(grown(block, by), p)));

/** How far off a block's corner the way round it turns. */
const TURN_CLEAR = 0.5;
const OVAL_TURNS = 8;
const turnsOf = (block: Block): Spot[] => {
  if (isCurved(block)) return turnsOnCurve(block, TURN_CLEAR);
  if (block.shape === "box") {
    const xs = [block.minX - TURN_CLEAR, block.maxX + TURN_CLEAR];
    const zs = [block.minZ - TURN_CLEAR, block.maxZ + TURN_CLEAR];
    return xs.flatMap((x) => zs.map((z) => ({ x, z })));
  }
  // The corners of an eight-sided ring whose sides, not only its corners, clear the oval.
  const out = 1 / Math.cos(Math.PI / OVAL_TURNS);
  return Array.from({ length: OVAL_TURNS }, (_, i) => {
    const angle = (i * 2 * Math.PI) / OVAL_TURNS;
    return { x: block.x + Math.sin(angle) * (block.rx + TURN_CLEAR) * out, z: block.z + Math.cos(angle) * (block.rz + TURN_CLEAR) * out };
  });
};

/** A layout's turning points, and from each to each how far it is and which one comes next. */
type Routes = { hides: readonly Block[]; turns: readonly Spot[]; far: number[][]; next: number[][] };

const sees = (hides: readonly Block[], from: Spot, to: Spot) => {
  const length = distance(from, to);
  if (length < ROUNDING) return true;
  const dx = (to.x - from.x) / length;
  const dz = (to.z - from.z) / length;
  return hides.every((block) => entersAt(block, from, dx, dz, length) >= length);
};

const findRoutes = (layout: MapLayout): Routes => {
  const hides = layout.blocks.map((block) => grown(block, -SIGHT_SLACK));
  const turns = layout.blocks.flatMap(turnsOf).filter((turn) => isInBox(layout.edges, turn) && !isBlocked(layout, turn));
  const far: number[][] = [];
  const bothWays = hasCurves(layout);
  for (const [i, a] of turns.entries()) far.push(turns.map((b, j) => (bothWays && j < i ? far[j][i] : sees(hides, a, b) ? distance(a, b) : Infinity)));
  const next = far.map((row) => row.map((_, to) => to));
  for (let by = 0; by < turns.length; by++) {
    for (let a = 0; a < turns.length; a++) {
      for (let b = 0; b < turns.length; b++) {
        if (far[a][by] + far[by][b] >= far[a][b]) continue;
        far[a][b] = far[a][by] + far[by][b];
        next[a][b] = next[a][by];
      }
    }
  }
  return { hides, turns, far, next };
};

/** Worked out once a layout, the first time anything there needs a way round. */
const ROUTES = new WeakMap<MapLayout, Routes>();
const routesOf = (layout: MapLayout): Routes => {
  const known = ROUTES.get(layout);
  if (known) return known;
  const routes = findRoutes(layout);
  ROUTES.set(layout, routes);
  return routes;
};

/** Whether a straight walk from one spot to another meets no block. */
export const clearWay = (layout: MapLayout, from: Spot, to: Spot) => layout.blocks.length === 0 || sees(routesOf(layout).hides, from, to);

/** Whether you can walk from one spot to another at all, straight or round the blocks: false into a pocket sealed off by them. */
export const canWalk = (layout: MapLayout, from: Spot, to: Spot) => {
  if (clearWay(layout, from, to)) return true;
  const { hides, turns, far } = routesOf(layout);
  const last = turns.flatMap((turn, i) => (sees(hides, turn, to) ? [i] : []));
  return turns.some((turn, i) => last.some((end) => far[i][end] < Infinity) && sees(hides, from, turn));
};

/** This near a turning point, it has been reached. */
const AT_TURN = 0.05;

/**
 * Where to walk next to get from one spot of open ground to another: straight there when nothing is in the way, else
 * the next corner of the shortest way round. Asked again every step, so it needs no memory of the way.
 */
export const wayRound = <To extends Spot>(layout: MapLayout, from: Spot, to: To): To | Spot => {
  if (clearWay(layout, from, to)) return to;
  const { hides, turns, far, next } = routesOf(layout);
  const last = turns.flatMap((turn, i) => (sees(hides, turn, to) ? [{ i, left: distance(turn, to) }] : []));
  let best: Spot | null = null;
  let shortest = Infinity;
  for (const [first, turn] of turns.entries()) {
    const off = distance(from, turn);
    let whole = shortest;
    let end = -1;
    for (const { i, left } of last) {
      if (off + far[first][i] + left >= whole) continue;
      whole = off + far[first][i] + left;
      end = i;
    }
    if (end < 0) continue;
    // Standing on a turn: the walk is to the one after it.
    const there = off < AT_TURN;
    if (!there && !sees(hides, from, turn)) continue;
    shortest = whole;
    best = there ? (first === end ? to : turns[next[first][end]]) : turn;
  }
  return best ?? to;
};

const overlap = (a: MapBox, b: MapBox) => Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) * Math.max(0, Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ));
const boxArea = (box: MapBox) => overlap(box, box);

/** Square units you can walk on. Walls may cross each other, two at a time; an oval stands on its own. */
const walkableGround = (layout: MapLayout) => {
  const { edges, blocks } = layout;
  if (hasCurves(layout)) return openByRows(layout);
  const boxes = blocks.flatMap((block) => (block.shape === "box" ? [cutTo(edges, block)] : []));
  const ovals = blocks.reduce((sum, block) => (block.shape === "oval" ? sum + Math.PI * block.rx * block.rz : sum), 0);
  const crossed = boxes.reduce((sum, a, i) => sum + boxes.slice(i + 1).reduce((more, b) => more + overlap(a, b), 0), 0);
  return boxArea(edges) - ovals - boxes.reduce((sum, box) => sum + boxArea(box), 0) + crossed;
};
const ROW = 0.05;
const openByRows = ({ edges, blocks }: MapLayout) => {
  const rows = Math.round((edges.maxZ - edges.minZ) / ROW);
  const deep = (edges.maxZ - edges.minZ) / rows;
  let open = 0;
  for (let row = 0; row < rows; row++) {
    const z = edges.minZ + (row + 0.5) * deep;
    const solid = blocks.flatMap((block) => solidAlong(block, z, edges)).sort((a, b) => a[0] - b[0]);
    let at = edges.minX;
    for (const [from, to] of solid) {
      open += Math.max(0, Math.min(from, edges.maxX) - at) * deep;
      at = Math.max(at, Math.min(to, edges.maxX));
    }
    open += (edges.maxX - at) * deep;
  }
  return open;
};
const solidAlong = (block: Block, z: number, edges: MapBox): [number, number][] => {
  if (block.shape === "box") return z > block.minZ && z < block.maxZ ? [[block.minX, block.maxX]] : [];
  if (block.shape === "oval") {
    const half = block.rx * Math.sqrt(Math.max(0, 1 - ((z - block.z) / block.rz) ** 2));
    return half > 0 ? [[block.x - half, block.x + half]] : [];
  }
  const left = Math.min(block.minX, edges.minX) - 1;
  const crossings = crossingsOf(block, { x: left, z }, 1, 0).map((off) => left + off);
  const ends = block.shape === "outline" ? [left, ...crossings, block.maxX] : crossings;
  return Array.from({ length: ends.length / 2 }, (_, i) => [ends[2 * i], ends[2 * i + 1]]);
};
const cutTo = (edges: MapBox, box: MapBox): MapBox => ({ minX: Math.max(edges.minX, box.minX), maxX: Math.min(edges.maxX, box.maxX), minZ: Math.max(edges.minZ, box.minZ), maxZ: Math.min(edges.maxZ, box.maxZ) });

const FIRST_GROUND = walkableGround(FIRST_LAYOUT);
const GROUND = new WeakMap<MapLayout, number>();
/** A map's walkable ground against the first layout's: 1 for a map of that shape, 1.5 for the biggest. */
export const groundShare = (layout: MapLayout) => {
  const known = GROUND.get(layout);
  if (known !== undefined) return known;
  const share = walkableGround(layout) / FIRST_GROUND;
  GROUND.set(layout, share);
  return share;
};
