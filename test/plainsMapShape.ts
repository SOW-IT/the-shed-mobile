import type { Block, MapLayout, Spot } from "../shared/plainsLayout";
import { isBlocked } from "../shared/plainsGround";

const EVERY = 0.1;
const HAIR = 0.02;
const ACROSS = 0.985;
const EXACT = 0.05;
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
type WallPoint = Spot & { out: Spot };

const along = (points: readonly Spot[], side: 1 | -1): WallPoint[] =>
  points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length];
    const long = apart(a, b);
    const count = Math.ceil(long / EVERY);
    const out = { x: (side * (b.z - a.z)) / long, z: (-side * (b.x - a.x)) / long };
    return Array.from({ length: count }, (_, k) => ({ x: a.x + ((k + 0.5) / count) * (b.x - a.x), z: a.z + ((k + 0.5) / count) * (b.z - a.z), out }));
  });
const cornersOf = ({ minX, maxX, minZ, maxZ }: MapLayout["edges"]) => [{ x: minX, z: minZ }, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, { x: minX, z: maxZ }];
const rimOf = (block: Block): WallPoint[] => {
  if (block.shape === "box") return along(cornersOf(block), 1);
  if (block.shape === "oval") return along(Array.from({ length: 90 }, (_, i) => ({ x: block.x + block.rx * Math.cos((i * Math.PI) / 45), z: block.z + block.rz * Math.sin((i * Math.PI) / 45) })), 1);
  return along(block.points, block.shape === "curve" ? 1 : -1);
};

const middleOf = (a: Spot, b: Spot) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });

export const narrowWays = (layout: MapLayout, least: number): Spot[] => {
  const { minX, maxX, minZ, maxZ } = layout.edges;
  const open = (p: Spot) => p.x >= minX && p.x <= maxX && p.z >= minZ && p.z <= maxZ && !isBlocked(layout, p);
  const off = (from: WallPoint, far: number) => ({ x: from.x + from.out.x * far, z: from.z + from.out.z * far });
  const openBetween = (a: Spot, b: Spot) => {
    const steps = Math.ceil(apart(a, b) / 0.1);
    return Array.from({ length: steps - 1 }, (_, i) => (i + 1) / steps).every((t) => open({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) }));
  };
  const rims = [along(cornersOf(layout.edges), -1), ...layout.blocks.map(rimOf)].map((rim) => rim.filter((point) => open(off(point, HAIR))));
  const walls = rims.flat();
  const found: Spot[] = [];
  const add = (spot: Spot) => {
    if (found.every((other) => apart(other, spot) > 2)) found.push(spot);
  };

  for (const [i, rim] of rims.entries()) {
    for (const other of rims.slice(i + 1)) {
      let nearest = least - EXACT;
      let middle: Spot | null = null;
      for (const a of rim) {
        for (const b of other) {
          const gap = apart(a, b);
          if (gap >= nearest || (gap > 2 * EVERY && !openBetween(a, b))) continue;
          nearest = gap;
          middle = middleOf(a, b);
        }
      }
      if (middle && nearest > 2 * EVERY) add(middle);
    }
  }

  for (const point of walls) {
    let wide = HAIR;
    while (wide < least && open(off(point, wide))) wide += HAIR;
    if (wide >= least - EXACT || wide < 2 * EVERY) continue;
    let [clear, stopped] = [wide - HAIR, wide];
    for (let i = 0; i < 12; i++) [clear, stopped] = open(off(point, (clear + stopped) / 2)) ? [(clear + stopped) / 2, stopped] : [clear, (clear + stopped) / 2];
    const middle = off(point, clear / 2);
    if (!walls.some((wall) => apart(wall, middle) < (clear / 2) * ACROSS)) add(middle);
  }
  return found;
};

const curved = (block: Block) => (block.shape === "curve" || block.shape === "outline" ? block : null);
export const crossesItself = (block: Block): Spot | null => {
  const points = curved(block)?.points ?? [];
  const side = (a: Spot, b: Spot, p: Spot) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length];
    for (let j = i + 2; j < points.length; j++) {
      const [c, d] = [points[j], points[(j + 1) % points.length]];
      if (d !== a && side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return a;
    }
  }
  return null;
};

export const thinnestWall = (layout: MapLayout, block: Block): number => {
  const shape = curved(block);
  if (!shape) return Infinity;
  const alone = { ...layout, blocks: [block] };
  const { minX, maxX, minZ, maxZ } = layout.edges;
  let least = Infinity;
  for (const [i, a] of shape.points.entries()) {
    const b = shape.points[(i + 1) % shape.points.length];
    const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const side = shape.shape === "curve" ? 1 : -1;
    const inward = { x: (-side * (b.z - a.z)) / apart(a, b), z: (side * (b.x - a.x)) / apart(a, b) };
    for (let deep = 0.05; deep < 2; deep += 0.05) {
      const p = { x: middle.x + inward.x * deep, z: middle.z + inward.z * deep };
      if (p.x < minX || p.x > maxX || p.z < minZ || p.z > maxZ) break;
      if (isBlocked(alone, p)) continue;
      least = Math.min(least, deep);
      break;
    }
  }
  return least;
};
