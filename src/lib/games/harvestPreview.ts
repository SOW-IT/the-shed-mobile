import { newHarvest, radiusOf, settleStep, type HarvestState, type Piece } from "./harvest";
import { autoStep } from "./harvestBot";
import { GOLDEN, HARVEST } from "./harvestTuning";
import type { HarvestDrill, HarvestPreview } from "./previewNames";
import { random } from "./random";

const W = HARVEST.crate.width;
const KINDS = 5;

const touchingKinds = (pieces: readonly Piece[], index: number) => {
  const p = pieces[index];
  const near = new Set<number>();
  pieces.forEach((q, j) => {
    if (j === index) return;
    const reach = p.r + q.r + 3;
    if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 <= reach * reach) near.add(q.kind);
  });
  return near;
};

const settle = (pieces: Piece[], seconds: number) => {
  let moved = pieces;
  for (let i = 0; i < seconds / HARVEST.tick; i++) moved = settleStep(moved);
  return moved;
};

const fullCrate = (count: number, seed: number, top = HARVEST.crate.line - 30): Piece[] => {
  const rng = { seed };
  let pieces: Piece[] = Array.from({ length: count }, (_, i) => {
    const kind = Math.floor(random(rng) * 4);
    return { id: i + 1, kind, x: radiusOf(kind) + random(rng) * (W - 2 * radiusOf(kind)), y: 30 + i * 10, vx: 0, vy: 0, r: radiusOf(kind), angle: random(rng) * 6, spin: 0, landed: true };
  });
  for (let round = 0; round < 6; round++) {
    pieces = settle(pieces, 1.5);
    const order = pieces.map((_, i) => i).sort((a, b) => pieces[a].y - pieces[b].y);
    let changed = false;
    for (const i of order) {
      const taken = touchingKinds(pieces, i);
      if (!taken.has(pieces[i].kind)) continue;
      const free = Array.from({ length: KINDS }, (_, k) => k).find((k) => !taken.has(k));
      if (free === undefined) continue;
      pieces[i] = { ...pieces[i], kind: free, r: radiusOf(free) };
      changed = true;
    }
    if (!changed) break;
  }
  return settle(pieces, 1).filter((p) => p.y + p.r <= top);
};

const COLUMN = [7, 6, 5, 4];

const column = (): Piece[] => {
  let floor = 0;
  const pieces = COLUMN.map((kind, i) => {
    const r = radiusOf(kind);
    floor += r;
    const piece = { id: i + 1, kind, x: W / 2, y: floor, vx: 0, vy: 0, r, angle: 0, spin: 0, landed: true };
    floor += r;
    return piece;
  });
  const berry = (id: number, y: number): Piece => ({ id, kind: 0, x: W / 2, y, vx: 0, vy: 0, r: radiusOf(0), angle: 0, spin: 0, landed: false });
  return [...pieces, berry(pieces.length + 1, floor + radiusOf(0) + 2), berry(pieces.length + 2, floor + radiusOf(0) * 3 + 4)];
};

const playedFor = (seed: number, seconds: number) => {
  const step = autoStep(1e9);
  let state = newHarvest(seed);
  for (let t = 0; t < seconds && !state.over; t += 1 / 60) state = step(state, 1 / 60);
  return state;
};

const withPile = (pieces: Piece[], extra: Partial<HarvestState> = {}): HarvestState => ({
  ...newHarvest(31),
  pieces,
  nextId: pieces.reduce((most, p) => Math.max(most, p.id), 0) + 1,
  ...extra,
});

export const previewHarvest = (name: HarvestPreview): HarvestState => {
  if (name === "start") return newHarvest(12);
  if (name === "pile") return playedFor(5, 45);
  if (name === "full") return withPile(fullCrate(72, 9), { hold: 2, next: 0 });
  if (name === "warning") {
    const pile = fullCrate(80, 4, HARVEST.crate.line + 40);
    return { ...withPile(pile, { hold: 1, next: 3 }), danger: HARVEST.danger.hold * 0.6 };
  }
  const base = playedFor(8, 30);
  if (name === "chain") {
    const p = base.pieces[base.pieces.length - 1];
    return { ...base, chain: 3, chainAt: base.time, pops: [{ id: 9001, kind: 4, x: p?.x ?? W / 2, y: (p?.y ?? 100) + 30, at: base.time - 0.2, points: 20, chain: 3 }] };
  }
  return { ...base, pops: [{ id: 9002, kind: GOLDEN, x: W / 2, y: 260, at: base.time - 0.3, points: HARVEST.points[GOLDEN], chain: 1 }] };
};

export const drillHarvest = (name: HarvestDrill): HarvestState => {
  if (name === "merge") return { ...newHarvest(21), hold: 2, next: 2 };
  if (name === "full") return withPile(fullCrate(72, 9), { hold: 2, next: 0 });
  return withPile(column(), { hold: 0, next: 0 });
};
