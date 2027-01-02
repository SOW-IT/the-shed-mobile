// A way across a Plains map for a web check's fighter, round its walls, water, trees and gates. The field hands each
// frame's ground to window.plainsTrace in a dev build (lagSim.ts, usePlainsRoom.ts): `edges`, `blocks`, `trees` and
// `gates` (and The Caverns' `crystals`, solid as trunks), the same the room walks on. Walking straight at a monster stalled on a tree trunk or a wall between them
// (plains-flyers on #925 and #947, plains-skill-tree on #925), so a check plans its walk with this, a step at a time.
//
// The ground is a grid of CELL squares. A cell is open when it is on the map, out of every block and trunk with PAD to
// spare, and not on the way into a gate: a fighter that stands on a gate for 1.5 s is taken to the next map.

import { curveShape } from "./curveShape.mjs";

const curves = curveShape();
export const CELL = 0.5;
/** Room to spare round a block or a trunk: the fighter is drawn wider than the point the room moves. */
const PAD = 0.35;
/** As in shared/plains.ts. */
const TREE_TRUNK = 0.45;
/** No step goes in toward a gate nearer than this: its pad takes you at 0.8 (PORTAL_REACH in shared/plains.ts). */
export const GATE_CLEAR = 2.2;
/** How far a walk that starts nearer a wall or a trunk than PAD may go before it is clear of it. */
const TIGHT = 1.5;
const STEPS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

const inBlock = (block, x, z, pad) => {
  if (block.shape === "box") return x > block.minX - pad && x < block.maxX + pad && z > block.minZ - pad && z < block.maxZ + pad;
  if (curves.isCurve(block)) return curves.inside(block, x, z, pad);
  return ((x - block.x) / (block.rx + pad)) ** 2 + ((z - block.z) / (block.rz + pad)) ** 2 < 1;
};

/** Whether a fighter can stand at (x, z) with `pad` to spare, gates aside. */
export const standable = (ground, x, z, pad = PAD) => {
  const { edges, blocks = [], trees = [], crystals = [] } = ground;
  if (x < edges.minX + pad || x > edges.maxX - pad || z < edges.minZ + pad || z > edges.maxZ - pad) return false;
  if (blocks.some((block) => inBlock(block, x, z, pad))) return false;
  return [...trees, ...crystals].every((tree) => Math.hypot(x - tree.x, z - tree.z) >= TREE_TRUNK + pad);
};

const LAMP_CLEAR = 4;
const DRAIN_CLEAR = 4;
const TRACK_CLEAR = 1;
const KNOCK_ROOM = 1;

const offTrack = (track, at) => (track.along === "x" ? Math.max(track.minZ - at.z, at.z - track.maxZ) : Math.max(track.minX - at.x, at.x - track.maxX));

export const quietSpot = (ground, from) => {
  const { edges, gates = [], tracks = [], drains = [], lamps = [] } = ground;
  const clear = (spots, at, room) => spots.every((spot) => Math.hypot(spot.x - at.x, spot.z - at.z) >= room);
  const sameSide = (at) => tracks.every((track) => (track.along === "x" ? at.z < track.minZ === from.z < track.minZ : at.x < track.minX === from.x < track.minX));
  let best = null;
  for (let x = edges.minX + CELL / 2; x < edges.maxX; x += CELL)
    for (let z = edges.minZ + CELL / 2; z < edges.maxZ; z += CELL) {
      const at = { x, z };
      if (!standable(ground, x, z, KNOCK_ROOM) || !sameSide(at)) continue;
      if (!clear(lamps, at, LAMP_CLEAR) || !clear(drains, at, DRAIN_CLEAR) || !clear(gates, at, GATE_CLEAR + KNOCK_ROOM) || tracks.some((track) => offTrack(track, at) < TRACK_CLEAR)) continue;
      const off = Math.hypot(x - from.x, z - from.z);
      if (best === null || off < best.off) best = { x, z, off };
    }
  return best && { x: best.x, z: best.z };
};

/** Whether a step from `from` to `to` goes in toward a gate within GATE_CLEAR. Out from one is fine, however near. */
export const towardGate = (ground, from, to) =>
  (ground.gates ?? []).some((gate) => {
    const then = Math.hypot(to.x - gate.x, to.z - gate.z);
    return then < GATE_CLEAR && then < Math.hypot(from.x - gate.x, from.z - gate.z);
  });

/**
 * The cells from `from` to a spot within `near` of `to` (and, with `far`, no nearer than `far`), as spots, the first
 * one being `from` itself; null when there is no way. Breadth first over the 8 neighbours, so the way is one of the
 * shortest in steps; a diagonal step must have both of its sides open, so the way never cuts a corner. A monster can
 * push a fighter flat against a wall, nearer than PAD, where no cell round it is open (plains-beach stood there until its
 * time ran out on #1065): a way from such a spot may cross the ground by the wall, up to TIGHT, until it is clear.
 */
export const pathTo = (ground, from, to, { near, far = 0 }) => {
  const { edges } = ground;
  const cols = Math.ceil((edges.maxX - edges.minX) / CELL);
  const rows = Math.ceil((edges.maxZ - edges.minZ) / CELL);
  const cellOf = (spot) => [Math.min(cols - 1, Math.max(0, Math.floor((spot.x - edges.minX) / CELL))), Math.min(rows - 1, Math.max(0, Math.floor((spot.z - edges.minZ) / CELL)))];
  const middle = (col, row) => ({ x: edges.minX + (col + 0.5) * CELL, z: edges.minZ + (row + 0.5) * CELL });
  const open = new Map();
  const isOpen = (col, row) => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
    const key = row * cols + col;
    if (!open.has(key)) {
      const at = middle(col, row);
      open.set(key, standable(ground, at.x, at.z));
    }
    return open.get(key);
  };
  const tight = !standable(ground, from.x, from.z);
  const hugging = (key) => tight && (key === start || !isOpen(key % cols, Math.floor(key / cols)));
  const byWall = (col, row) => {
    const at = middle(col, row);
    return Math.hypot(at.x - from.x, at.z - from.z) <= TIGHT && standable(ground, at.x, at.z, 0);
  };
  const goal = (spot) => {
    const off = Math.hypot(spot.x - to.x, spot.z - to.z);
    return off <= near && off >= far;
  };
  if (goal(from)) return [from];
  const [startCol, startRow] = cellOf(from);
  const start = startRow * cols + startCol;
  const cameFrom = new Map([[start, -1]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const key = queue[head];
    const col = key % cols;
    const row = (key - col) / cols;
    const here = key === start ? from : middle(col, row);
    const free = hugging(key) ? (col, row) => isOpen(col, row) || byWall(col, row) : isOpen;
    for (const [dc, dr] of STEPS) {
      const next = (row + dr) * cols + (col + dc);
      if (cameFrom.has(next) || !free(col + dc, row + dr)) continue;
      if (dc !== 0 && dr !== 0 && !(free(col + dc, row) && free(col, row + dr))) continue;
      const there = middle(col + dc, row + dr);
      if (towardGate(ground, here, there)) continue;
      cameFrom.set(next, key);
      if (goal(there)) {
        const way = [];
        for (let at = next; at !== start; at = cameFrom.get(at)) way.push(middle(at % cols, (at - (at % cols)) / cols));
        return [from, ...way.reverse()];
      }
      queue.push(next);
    }
  }
  return null;
};

/**
 * Where to head next along `way`: the furthest of its next few spots that a straight line from its start reaches over
 * open ground, so the walk cuts across a run of cells rather than zig-zagging cell by cell.
 */
export const headFor = (ground, way, ahead = 6) => {
  const from = way[0];
  let best = way[Math.min(1, way.length - 1)];
  for (let i = 2; i < Math.min(way.length, ahead + 1); i++) {
    const to = way[i];
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    let clear = true;
    for (let t = CELL / 2; t < length && clear; t += CELL / 2) clear = standable(ground, from.x + ((to.x - from.x) * t) / length, from.z + ((to.z - from.z) * t) / length);
    if (!clear) break;
    best = to;
  }
  return best;
};

/**
 * The arrow keys toward (dx, dz) in the room's units, given which way ArrowUp walks: one key when the way is mostly
 * along one axis (within 22.5 degrees), two for a diagonal, as the eight ways the keys can walk.
 */
export const arrowKeys = (dx, dz, upIsMinusZ) => {
  const length = Math.hypot(dx, dz);
  if (length === 0) return [];
  const keys = [];
  if (Math.abs(dx) / length > Math.sin(Math.PI / 8)) keys.push(dx > 0 ? "ArrowRight" : "ArrowLeft");
  if (Math.abs(dz) / length > Math.sin(Math.PI / 8)) keys.push((dz < 0) === upIsMinusZ ? "ArrowUp" : "ArrowDown");
  return keys;
};
