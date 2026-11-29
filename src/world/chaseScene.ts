// Garden Dash's scene: the run's path through the garden, drawn in the
// World's style C with the World's Builder (warped quads, toon balls and
// cylinders, ink lines), from a camera behind the runner. Rebuilt every
// frame from the run's state; anything nearer the camera than NEAR is cut
// off rather than drawn inside out.

import type { Camera, Vec3 } from "./camera";
import { Builder, type Prim } from "./gardenScene";
import { chase as cc, garden, mix, places, shade } from "./palette";
import { headingDir, headingRight, skyAt, type ChaseState, type Coin, type Row, type Segment } from "../lib/games/chase";
import { CHASE } from "../lib/games/chaseTuning";

const LANE = CHASE.laneWidth;
/** Half the path's width: three lanes and a verge. */
export const PATH_HALF = 1.5 * LANE + 0.35;
const HEDGE_WIDTH = 0.9;
const HEDGE_HEIGHT = 1.0;
const HEDGE_PIECE = 12;
const TILE = 3;
const STRIPE = 4;
const LAWN_HALF = 14;
/** The camera: behind and above the runner, looking a little ahead. */
const CAM_BACK = 5.6;
const CAM_UP = 5.0;
const LOOK_AHEAD = 3.5;
const LOOK_Y = 0;
const HALF_FOV = (34 * Math.PI) / 180;
/** Nothing nearer the camera than this is drawn. */
const NEAR = 1.2;
const BEHIND = CAM_BACK + 2;
const TREE_EVERY = 14;
/** The first segment's path reaches back behind the start, under the camera. */
const START_BACK = 12;

type ChaseCamera = Camera & { forward: Vec3 };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A perspective camera at `eye` looking at `target`, `focal` pixels to a unit at a unit's depth. */
export const lookAt = (width: number, height: number, eye: Vec3, target: Vec3, focal: number): ChaseCamera => {
  const forward = norm(sub(target, eye));
  const right = norm(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const project = (p: Vec3) => {
    const d = sub(p, eye);
    const depth = dot(d, forward);
    const scale = focal / Math.max(1e-3, depth);
    return { x: width / 2 + dot(d, right) * scale, y: height / 2 - dot(d, up) * scale, depth, scale };
  };
  return { width, height, eye, forward, project, ground: () => null };
};

/** A point on a segment: `s` along it, `lat` to its right, `y` up. */
const at = (seg: Segment, s: number, lat: number, y = 0): Vec3 => {
  const [dx, dz] = headingDir(seg.heading);
  const [rx, rz] = headingRight(seg.heading);
  return [seg.x + dx * s + rx * lat, y, seg.z + dz * s + rz * lat];
};

/**
 * Cuts the stretch [s0, s1] of a segment so every edge in `edges` (a lat and
 * a height, running along it) stays in front of the camera. Depth is linear
 * along a straight segment, so the cut is exact.
 */
const clipAlong = (cam: ChaseCamera, seg: Segment, s0: number, s1: number, edges: readonly [number, number][]) => {
  const [dx, dz] = headingDir(seg.heading);
  const k = dx * cam.forward[0] + dz * cam.forward[2];
  let lo = s0;
  let hi = s1;
  for (const [lat, y] of edges) {
    const a = dot(sub(at(seg, 0, lat, y), cam.eye), cam.forward);
    if (Math.abs(k) < 1e-6) {
      if (a < NEAR) return null;
    } else if (k > 0) lo = Math.max(lo, (NEAR - a) / k);
    else hi = Math.min(hi, (NEAR - a) / k);
  }
  return hi - lo > 1e-3 ? { lo, hi } : null;
};

/** A flat strip on the ground (or at height y) along a segment, cut to what's in front of the camera. */
const strip = (b: Builder, cam: ChaseCamera, seg: Segment, s0: number, s1: number, lat0: number, lat1: number, fill: string, y = 0) => {
  const cut = clipAlong(cam, seg, s0, s1, [[lat0, y], [lat1, y]]);
  if (!cut) return;
  b.face([at(seg, cut.lo, lat0, y), at(seg, cut.hi, lat0, y), at(seg, cut.hi, lat1, y), at(seg, cut.lo, lat1, y)], fill);
};

const line = (b: Builder, cam: ChaseCamera, seg: Segment, s0: number, s1: number, lat: number, y: number, width: number, colour: string) => {
  const cut = clipAlong(cam, seg, s0, s1, [[lat, y]]);
  if (!cut) return;
  b.line(at(seg, cut.lo, lat, y), at(seg, cut.hi, lat, y), width, colour);
};

/**
 * A box lined up with its segment, from s0 to s1 along it, lat0 to lat1
 * across and y0 to y1 up: the faces turned to the camera, lit like the
 * Builder's boxes, with ink round the top when asked.
 */
const prism = (
  b: Builder,
  cam: ChaseCamera,
  seg: Segment,
  s0: number,
  s1: number,
  lat0: number,
  lat1: number,
  y0: number,
  y1: number,
  fill: string,
  ink = 0
) => {
  const cut = clipAlong(cam, seg, s0, s1, [[lat0, y0], [lat1, y0], [lat0, y1], [lat1, y1]]);
  if (!cut) return;
  const { lo, hi } = cut;
  const p = (s: number, lat: number, y: number) => at(seg, s, lat, y);
  const [dx, dz] = headingDir(seg.heading);
  const [rx, rz] = headingRight(seg.heading);
  const faces: { n: Vec3; c: Vec3; pts: Vec3[]; tone: number }[] = [
    { n: [-dx, 0, -dz], c: p(lo, (lat0 + lat1) / 2, (y0 + y1) / 2), pts: [p(lo, lat0, y1), p(lo, lat1, y1), p(lo, lat1, y0), p(lo, lat0, y0)], tone: 0 },
    { n: [dx, 0, dz], c: p(hi, (lat0 + lat1) / 2, (y0 + y1) / 2), pts: [p(hi, lat1, y1), p(hi, lat0, y1), p(hi, lat0, y0), p(hi, lat1, y0)], tone: -0.22 },
    { n: [rx, 0, rz], c: p((lo + hi) / 2, lat1, (y0 + y1) / 2), pts: [p(lo, lat1, y1), p(hi, lat1, y1), p(hi, lat1, y0), p(lo, lat1, y0)], tone: -0.08 },
    { n: [-rx, 0, -rz], c: p((lo + hi) / 2, lat0, (y0 + y1) / 2), pts: [p(hi, lat0, y1), p(lo, lat0, y1), p(lo, lat0, y0), p(hi, lat0, y0)], tone: -0.14 },
  ];
  for (const face of faces) {
    if (dot(face.n, sub(cam.eye, face.c)) <= 0) continue;
    b.face(face.pts, shade(fill, face.tone));
  }
  if (cam.eye[1] > y1) {
    const top = [p(lo, lat0, y1), p(hi, lat0, y1), p(hi, lat1, y1), p(lo, lat1, y1)];
    b.face(top, shade(fill, 0.18));
    if (ink > 0) {
      const width = Math.max(1, ink * cam.project(p((lo + hi) / 2, (lat0 + lat1) / 2, y1)).scale);
      for (let i = 0; i < 4; i++) b.line(top[i], top[(i + 1) % 4], width, garden.ink);
    }
  }
};

/** A number in [0, 1) that's always the same for the same segment and slot. */
const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Every other stretch runs past the Cafe's terrace, the rest through the Garden. */
export const areaOf = (seg: Segment): "garden" | "cafe" => (seg.id % 3 === 2 ? "cafe" : "garden");

export type FigureId = "player" | "joshk" | "wilfred" | "joshq";

export type FigureSpot = { x: number; y: number; scale: number; depth: number };

type ChaseItem =
  | { key: string; depth: number; prims: Prim[] }
  | { key: string; depth: number; figure: FigureId; spot: FigureSpot };

export type ChaseScene = {
  sky: string;
  horizon: number;
  lawn: string;
  ground: Prim[];
  items: ChaseItem[];
  /** Chasers close enough to name, where their names go. */
  tags: { figure: Exclude<FigureId, "player">; x: number; y: number }[];
  dusk: number;
  night: number;
};

/** Where each chaser runs, behind you: across the path and how much further back. */
const CHASER_SPOTS: Record<Exclude<FigureId, "player">, { lat: number; back: number }> = {
  joshq: { lat: 0, back: 1.1 },
  joshk: { lat: -1.0, back: 0.2 },
  wilfred: { lat: 1.0, back: 0.2 },
};

/** In the hug: round you, close, one either side and one just past you. */
const HUG_SPOTS: Record<Exclude<FigureId, "player">, { lat: number; back: number }> = {
  joshq: { lat: 0, back: -0.55 },
  joshk: { lat: -0.6, back: -0.1 },
  wilfred: { lat: 0.6, back: -0.1 },
};

const cameraFor = (state: ChaseState, width: number, height: number): ChaseCamera => {
  const seg = state.segments[0];
  const lat = state.laneX * LANE;
  const foot = at(seg, state.s, lat, 0);
  const [cx, cz] = headingDir(state.camHeading);
  const [crx, crz] = headingRight(state.camHeading);
  const follow = lat * 0.55;
  const eye: Vec3 = [foot[0] - cx * CAM_BACK - crx * (lat - follow), CAM_UP + state.y * 0.3, foot[2] - cz * CAM_BACK - crz * (lat - follow)];
  const target: Vec3 = [foot[0] + cx * LOOK_AHEAD - crx * lat * 0.3, LOOK_Y + state.y * 0.2, foot[2] + cz * LOOK_AHEAD - crz * lat * 0.3];
  return lookAt(width, height, eye, target, width / 2 / Math.tan(HALF_FOV));
};

/** The stretch of each segment ahead to draw: from behind the camera to the draw distance. */
const stretches = (state: ChaseState) => {
  const out: { seg: Segment; lo: number; hi: number; index: number }[] = [];
  let budget = CHASE.drawAhead;
  state.segments.forEach((seg, index) => {
    if (budget <= 0) return;
    const start = index === 0 ? state.s - BEHIND : seg.id === 0 ? -START_BACK : -PATH_HALF;
    const lo = seg.id === 0 ? Math.max(-START_BACK, start) : Math.max(-PATH_HALF, start);
    const from = index === 0 ? state.s : 0;
    const hi = Math.min(seg.length + PATH_HALF, from + budget);
    budget -= seg.length - from;
    out.push({ seg, lo, hi, index });
  });
  return out;
};

/** The hedges' ends: the side you came in on starts past the corner, and the side you turn to stops at it. */
const hedgeRange = (seg: Segment, side: -1 | 1) => {
  const start = seg.id === 0 ? -START_BACK : seg.entry === side ? PATH_HALF : -PATH_HALF;
  const end = seg.turn === side ? seg.length - PATH_HALF : seg.length + PATH_HALF;
  return { start, end };
};

/** Trees, flower beds and the Cafe's tables along a segment, clear of the paths in and out. */
const sceneryOf = (seg: Segment) => {
  const out: { s: number; side: -1 | 1; lat: number; kind: "tree" | "bed" | "table"; n: number }[] = [];
  const cafe = areaOf(seg) === "cafe";
  for (const side of [-1, 1] as const) {
    const { start, end } = hedgeRange(seg, side);
    for (let i = 0; ; i++) {
      const s = Math.max(start, -START_BACK) + 4 + i * TREE_EVERY + hash(seg.id, i * 2 + side) * 5;
      if (s > end - 2.5) break;
      if (seg.entry === side && s < PATH_HALF + 2.5) continue;
      const r = hash(seg.id + 17, i * 2 + side);
      const kind = cafe ? "table" : r < 0.3 ? "bed" : "tree";
      const lat = side * (PATH_HALF + HEDGE_WIDTH + (kind === "bed" ? 1.0 : 2.2) + r * 2.5);
      out.push({ s, side, lat, kind, n: i * 2 + (side > 0 ? 1 : 0) });
    }
  }
  return out;
};

const coinPrims = (b: Builder, cam: ChaseCamera, seg: Segment, coin: Coin, time: number) => {
  const centre = at(seg, coin.s, coin.lane * LANE, coin.y);
  const c = cam.project(centre);
  if (c.depth < NEAR) return;
  const spin = Math.abs(Math.cos(time * 5 + coin.id));
  const r = 0.28 * c.scale;
  const rx = Math.max(r * 0.18, r * spin);
  b.prims.push({ kind: "ellipse", key: `${coin.id}-c`, cx: c.x, cy: c.y, rx, ry: r, fill: cc.coin, ink: Math.max(1, 0.03 * c.scale), inkColour: garden.ink });
  b.prims.push({ kind: "ellipse", key: `${coin.id}-s`, cx: c.x - rx * 0.2, cy: c.y - r * 0.2, rx: rx * 0.45, ry: r * 0.45, fill: cc.coinShine });
};

const rowPrims = (b: Builder, cam: ChaseCamera, seg: Segment, row: Row) => {
  const cafe = areaOf(seg) === "cafe";
  const s0 = row.s;
  const s1 = row.s + row.length;
  if (row.kind === "wall") {
    row.lanes.forEach((filled, i) => {
      if (!filled) return;
      const mid = (i - 1) * LANE;
      const { height } = CHASE.obstacles.wall;
      if (cafe) {
        prism(b, cam, seg, s0, s1, mid - LANE / 2 + 0.04, mid + LANE / 2 - 0.04, 0, height * 0.75, places.cafe.counter, 0.035);
        prism(b, cam, seg, s0 - 0.05, s1 + 0.05, mid - LANE / 2, mid + LANE / 2, height * 0.75, height * 0.82, places.cafe.counterTop, 0.03);
      } else {
        prism(b, cam, seg, s0, s1, mid - LANE / 2 + 0.04, mid + LANE / 2 - 0.04, 0, height, garden.hedge, 0.045);
      }
    });
  } else if (row.kind === "fence") {
    const { height } = CHASE.obstacles.fence;
    row.lanes.forEach((filled, i) => {
      if (!filled) return;
      const mid = (i - 1) * LANE;
      const left = mid - LANE / 2 + 0.06;
      const right = mid + LANE / 2 - 0.06;
      for (const y of [height * 0.35, height * 0.72]) prism(b, cam, seg, s0 + 0.08, s1 - 0.08, left, right, y, y + 0.07, garden.wood);
      for (let k = 0; k < 4; k++) {
        const x = left + ((right - left) * (k + 0.5)) / 4;
        prism(b, cam, seg, s0, s1, x - 0.06, x + 0.06, 0, height, cc.picket);
      }
    });
  } else if (row.kind === "branch") {
    const { bottom, top } = CHASE.obstacles.branch;
    const side = row.id % 2 === 0 ? -1 : 1;
    const trunkLat = side * (PATH_HALF + HEDGE_WIDTH + 0.4);
    const t = at(seg, (s0 + s1) / 2, trunkLat, 0);
    if (cam.project(t).depth > NEAR + 0.5) b.cylinder(t[0], t[2], 0, 2.4, 0.26, 0.2, garden.trunk);
    prism(b, cam, seg, s0, s1, -PATH_HALF - 0.4, PATH_HALF + 0.4, bottom, top, garden.trunk, 0.035);
    for (let k = 0; k < 5; k++) {
      const lat = -PATH_HALF + (k * PATH_HALF * 2) / 4;
      const leaf = at(seg, (s0 + s1) / 2, lat, top + 0.1);
      if (cam.project(leaf).depth > NEAR) b.ball(leaf, 0.32, k % 2 ? garden.canopyLight : garden.leaves, { ink: 0.03, squashY: 0.7 });
    }
    const crown: Vec3 = [t[0], 2.9, t[2]];
    if (cam.project(crown).depth > NEAR) b.ball(crown, 1.1, garden.canopy, { ink: 0.05 });
  }
};

const sceneryPrims = (b: Builder, cam: ChaseCamera, seg: Segment, item: ReturnType<typeof sceneryOf>[number]) => {
  const base = at(seg, item.s, item.lat, 0);
  const [x, , z] = base;
  if (cam.project([x, 0, z]).depth < NEAR + 1) return;
  if (item.kind === "tree") {
    const size = 0.85 + hash(seg.id, item.n + 50) * 0.45;
    b.cylinder(x, z, 0, 1.6 * size, 0.22 * size, 0.16 * size, garden.trunk, { ink: false });
    b.ball([x, 2.2 * size, z], 1.15 * size, garden.canopy, { ink: 0.06 });
    b.ball([x + 0.5 * size, 2.8 * size, z], 0.7 * size, garden.canopyLight, { ink: 0.05 });
  } else if (item.kind === "bed") {
    b.ball([x, 0.1, z], 0.6, garden.leaves, { squashY: 0.55 });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + item.n;
      b.ball([x + Math.cos(a) * 0.3, 0.3, z + Math.sin(a) * 0.2], 0.15, garden.blooms[k % 4], { ink: 0.025 });
    }
  } else {
    // The Cafe's terrace: a table under an umbrella.
    const cafe = places.cafe;
    b.cylinder(x, z, 0, 0.7, 0.06, 0.06, cafe.leg, { ink: false });
    b.groundDisc(x, z, 0.55, 0.55, cafe.table, { y: 0.72, ink: true });
    b.cylinder(x, z, 0.72, 2.0, 0.04, 0.04, cafe.leg, { ink: false });
    b.cylinder(x, z, 1.8, 2.35, 1.1, 0.05, item.n % 2 ? cafe.stool : places.cafe.tile);
  }
};

const hedgePrims = (b: Builder, cam: ChaseCamera, seg: Segment, side: -1 | 1, s0: number, s1: number) => {
  const inner = side * PATH_HALF;
  const outer = side * (PATH_HALF + HEDGE_WIDTH);
  const cafe = areaOf(seg) === "cafe";
  prism(b, cam, seg, s0, s1, Math.min(inner, outer), Math.max(inner, outer), 0, cafe ? HEDGE_HEIGHT * 0.7 : HEDGE_HEIGHT, cafe ? places.cafe.wall : garden.hedge);
  const cut = clipAlong(cam, seg, s0, s1, [[inner, HEDGE_HEIGHT]]);
  if (cut) line(b, cam, seg, cut.lo, cut.hi, inner, cafe ? HEDGE_HEIGHT * 0.7 : HEDGE_HEIGHT, Math.max(1, cam.project(at(seg, cut.lo, inner, 1)).scale * 0.03), garden.ink);
};

const depthAt = (cam: ChaseCamera, p: Vec3) => cam.project(p).depth;

/** Everything to draw for this moment of the run, on a board this size. */
export const buildChaseScene = (state: ChaseState, width: number, height: number): ChaseScene => {
  const cam = cameraFor(state, width, height);
  const { dusk, night } = skyAt(state.distance);
  const sky = mix(mix(garden.sky, cc.duskSky, dusk * (1 - night)), cc.nightSky, night);
  const seg0 = state.segments[0];
  const ahead = at(seg0, state.s + 2000, 0, 0);
  const horizon = cam.project(ahead).y;
  const ground = new Builder(cam, "ground");
  const items: ChaseItem[] = [];
  const list = stretches(state);
  // The ground, far segments first.
  for (const { seg, lo, hi } of [...list].reverse()) {
    const cafe = areaOf(seg) === "cafe";
    // A lawn (or the terrace's boards) under each stretch, then its stripes.
    strip(ground, cam, seg, lo, hi + LAWN_HALF, -LAWN_HALF, LAWN_HALF, cafe ? places.cafe.floor : garden.lawn);
    for (let s = Math.floor(lo / STRIPE) * STRIPE; s < hi; s += STRIPE * 2) {
      strip(ground, cam, seg, s, s + STRIPE, -LAWN_HALF, LAWN_HALF, cafe ? places.cafe.plank : garden.stripe);
    }
    for (let s = Math.floor(lo / TILE) * TILE; s < hi; s += TILE) {
      const tone = Math.floor(s / TILE) % 2 === 0 ? garden.pave : garden.stone;
      strip(ground, cam, seg, Math.max(lo, s), Math.min(hi, s + TILE), -PATH_HALF, PATH_HALF, tone, 0.005);
    }
    for (const row of seg.rows) {
      if (row.kind !== "gap" || row.s + row.length < lo || row.s > hi) continue;
      const wide = PATH_HALF + HEDGE_WIDTH + 0.8;
      strip(ground, cam, seg, row.s - 0.12, row.s + row.length + 0.12, -wide, wide, garden.pondRim, 0.01);
      strip(ground, cam, seg, row.s, row.s + row.length, -wide, wide, cc.stream, 0.012);
      strip(ground, cam, seg, row.s + row.length * 0.4, row.s + row.length * 0.75, -wide, wide, cc.streamDeep, 0.014);
      const wave = (state.time * 0.8) % 1;
      strip(ground, cam, seg, row.s + row.length * (0.15 + wave * 0.6), row.s + row.length * (0.2 + wave * 0.6), -wide * 0.6, wide * 0.3, cc.streamFoam, 0.016);
    }
  }
  // Shadows under the runner and the chasers.
  const lat = state.laneX * LANE;
  const shadowAt = (s: number, l: number, r: number) => {
    const p = at(seg0, s, l, 0);
    if (depthAt(cam, p) > NEAR + 0.5) ground.groundDisc(p[0], p[2], r, r * 0.8, garden.shadow, { y: 0.02 });
  };
  shadowAt(state.s, lat, 0.45 * (1 - Math.min(0.5, state.y / 3)));
  const hugging = state.end !== null && state.chaserGap < 1.2;
  const spots = hugging ? HUG_SPOTS : CHASER_SPOTS;
  const chaserAt = (id: Exclude<FigureId, "player">) => {
    const spot = spots[id];
    const across = Math.max(-PATH_HALF + 0.4, Math.min(PATH_HALF - 0.4, lat + spot.lat));
    return { s: state.s - Math.max(hugging ? 0 : 0.6, state.chaserGap) - spot.back, lat: across };
  };
  for (const id of ["joshk", "wilfred", "joshq"] as const) {
    const { s, lat: l } = chaserAt(id);
    shadowAt(s, l, 0.42);
  }
  // Upright things, sorted by depth with the figures.
  for (const { seg, lo, hi, index } of list) {
    for (const side of [-1, 1] as const) {
      const range = hedgeRange(seg, side);
      // In pieces on a fixed grid, so each piece keeps its views from frame to frame.
      const first = Math.max(0, Math.floor((lo - range.start) / HEDGE_PIECE));
      for (let k = first; range.start + k * HEDGE_PIECE < Math.min(range.end, hi); k++) {
        const s = Math.max(lo, range.start + k * HEDGE_PIECE);
        const end = Math.min(range.end, hi, range.start + (k + 1) * HEDGE_PIECE);
        if (end <= s) continue;
        const b = new Builder(cam, `h${seg.id}${side}${k}`);
        hedgePrims(b, cam, seg, side, s, end);
        const prims = b.take();
        if (prims.length) items.push({ key: `hedge-${seg.id}-${side}-${k}`, depth: depthAt(cam, at(seg, (s + end) / 2, side * (PATH_HALF + HEDGE_WIDTH), 0)), prims });
      }
    }
    for (const item of sceneryOf(seg)) {
      if (item.s < lo - 4 || item.s > hi + 4) continue;
      const b = new Builder(cam, `t${seg.id}-${item.n}`);
      sceneryPrims(b, cam, seg, item);
      const prims = b.take();
      if (prims.length) items.push({ key: `scenery-${seg.id}-${item.n}`, depth: depthAt(cam, at(seg, item.s, item.lat, 0)), prims });
    }
    for (const row of seg.rows) {
      if (row.kind === "gap" || row.s + row.length < lo || row.s > hi) continue;
      if (index === 0 && row.s + row.length < state.s - BEHIND) continue;
      const b = new Builder(cam, `r${row.id}`);
      rowPrims(b, cam, seg, row);
      const prims = b.take();
      if (prims.length) items.push({ key: `row-${row.id}`, depth: depthAt(cam, at(seg, row.s, 0, 0)), prims });
    }
    for (const coin of seg.coins) {
      if (coin.s < lo || coin.s > hi || (index === 0 && state.taken.includes(coin.id))) continue;
      const b = new Builder(cam, `c${coin.id}`);
      coinPrims(b, cam, seg, coin, state.time);
      const prims = b.take();
      if (prims.length) items.push({ key: `coin-${coin.id}`, depth: depthAt(cam, at(seg, coin.s, coin.lane * LANE, coin.y)), prims });
    }
  }
  const figure = (id: FigureId, s: number, l: number, y: number) => {
    const p = cam.project(at(seg0, s, l, y));
    if (p.depth < NEAR + 0.3) return;
    items.push({ key: `figure-${id}`, depth: p.depth, figure: id, spot: { x: p.x, y: p.y, scale: p.scale, depth: p.depth } });
  };
  figure("player", state.s, lat, state.y);
  const tags: ChaseScene["tags"] = [];
  for (const id of ["joshq", "joshk", "wilfred"] as const) {
    const { s, lat: l } = chaserAt(id);
    figure(id, s, l, 0);
    if (state.chaserGap < 6 && !hugging) {
      const head = cam.project(at(seg0, s, l, 2.05));
      if (head.depth > NEAR + 0.3) tags.push({ figure: id, x: head.x, y: head.y });
    }
  }
  items.sort((a, b) => b.depth - a.depth);
  return { sky, horizon, lawn: garden.lawn, ground: ground.take(), items, tags, dusk: dusk * (1 - night), night };
};
