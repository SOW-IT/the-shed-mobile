// Garden Dash's scene: the run's path through the garden, drawn in the
// World's style C with the World's Builder (warped quads, toon balls and
// cylinders, ink lines), from a chase camera close behind the runner. The
// path winds between hedges and walls, with stone gate posts at each
// junction, a turn zone painted on the paving before it, and a shed or a big
// tree where a corner's far wall faces you. Rebuilt every frame from the
// run's state; anything nearer the camera than NEAR is cut off rather than
// drawn inside out.

import type { Camera, Vec3 } from "./camera";
import { Builder, type Prim } from "./gardenScene";
import { chase as cc, garden, mix, places, shade } from "./palette";
import {
  huggingOf,
  outsOf,
  pitFallenIn,
  headingDir,
  headingRight,
  pathHalf,
  segmentEnd,
  skyAt,
  type ChaseState,
  type Exit,
  type Row,
  type Segment,
  type Way,
} from "../lib/games/chase";
import { CHASE } from "../lib/games/chaseTuning";

const LANE = CHASE.laneWidth;
/** Half the path's width: three lanes and a verge. */
export const PATH_HALF = pathHalf();
const HEDGE_WIDTH = 0.9;
const HEDGE_PIECE = 12;
const TILE = 3;
/**
 * The chase camera. Tight: close behind and a little above the runner, who
 * is big on the board. When the chasers are on your heels it eases back and
 * up, so they're in the picture, between you and the camera. It stays above
 * every hedge, wall and gate post, so swinging round a corner never puts it
 * inside one.
 */
export const CHASE_CAMERA = {
  tight: { back: 3.3, up: 2.75 },
  close: { back: 6.0, up: 4.3 },
  /** The chasers are in the picture when they're nearer than this. */
  closeWithin: 7.5,
  /** It looks at the paving this far ahead of the runner, which tips it down enough to keep the sky to the top third. */
  lookAhead: 4.2,
  lookY: 0,
} as const;
const HALF_FOV = (30.5 * Math.PI) / 180;
/** Nothing nearer the camera than this is drawn. */
const NEAR = 1.0;
const BEHIND = CHASE_CAMERA.close.back + 2;
const TREE_EVERY = 11;
/** Nothing taller than the camera stands this near a junction, where the camera swings. */
const SWING_CLEAR = 8;
/** The first segment's path reaches back behind the start, under the camera. */
const START_BACK = 12;
/** How much of the ways not taken, and of the path you came by, is still drawn behind a junction. */
const STUB = 16;
const POST_HEIGHT = 2.3;

type ChaseCamera = Camera & { forward: Vec3; right: Vec3 };
/** Where a stretch of path lies: a segment, or a junction's own frame. */
type Frame = Pick<Segment, "x" | "z" | "heading">;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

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
  return { width, height, eye, forward, right, project, ground: () => null };
};

/** A point on a frame: `s` along it, `lat` to its right, `y` up. */
const at = (frame: Frame, s: number, lat: number, y = 0): Vec3 => {
  const [dx, dz] = headingDir(frame.heading);
  const [rx, rz] = headingRight(frame.heading);
  return [frame.x + dx * s + rx * lat, y, frame.z + dz * s + rz * lat];
};

type Pt2 = { x: number; y: number };
const mid2 = (a: Pt2, c: Pt2): Pt2 => ({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 });
/** Pushes `a` (and `c`) 1px further from `from`'s side of the line a–c, so a quad laid over its neighbour hides their seam. */
const lapOver = (a: Pt2, c: Pt2, away: Pt2): [Pt2, Pt2] => {
  const nx = c.y - a.y;
  const ny = a.x - c.x;
  const l = Math.hypot(nx, ny) || 1;
  // Away from `away`: across the line into the neighbour's side.
  const side = -(Math.sign((away.x - a.x) * nx + (away.y - a.y) * ny) || 1);
  const dx = (nx / l) * side;
  const dy = (ny / l) * side;
  return [{ x: a.x + dx, y: a.y + dy }, { x: c.x + dx, y: c.y + dy }];
};

/**
 * A flat four-cornered face, cut by the camera's near plane: whatever part
 * of it is in front of the camera is drawn, whichever way the camera faces.
 * What's left after the cut is a triangle, a four-sided or a five-sided
 * shape; it goes on the board as quads (the only flat shape there is), the
 * later one lapping a pixel over the first so no seam shows between them.
 */
const clippedFace = (b: Builder, cam: ChaseCamera, points: readonly Vec3[], fill: string) => {
  const depth = (p: Vec3) => dot(sub(p, cam.eye), cam.forward);
  const kept: Vec3[] = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const dp = depth(p) - NEAR;
    const dq = depth(q) - NEAR;
    if (dp >= 0) kept.push(p);
    if (dp >= 0 !== dq >= 0) {
      const t = dp / (dp - dq);
      kept.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
    }
  });
  if (kept.length < 3) return;
  if (kept.length === 4 && kept.every((p, i) => p === points[i])) {
    b.face([...points], fill);
    return;
  }
  const v = kept.map((p) => cam.project(p));
  const quad = (pts: Pt2[]) => b.prims.push({ kind: "quad", key: `${b.prims.length}-q`, pts, fill });
  if (v.length === 4) quad(v);
  else if (v.length === 5) {
    const m = mid2(v[2], v[3]);
    quad([v[0], m, v[3], v[4]]);
    const [a, c] = lapOver(v[0], m, v[1]);
    quad([v[0], v[1], v[2], m].map((p) => (p === v[0] ? a : p === m ? c : p)));
  } else if (v.length === 3) {
    // A triangle: three quads meeting at its middle.
    const c = { x: (v[0].x + v[1].x + v[2].x) / 3, y: (v[0].y + v[1].y + v[2].y) / 3 };
    const [m01, m12, m20] = [mid2(v[0], v[1]), mid2(v[1], v[2]), mid2(v[2], v[0])];
    quad([v[0], m01, c, m20]);
    quad([m01, v[1], m12, c]);
    quad([c, m12, v[2], m20]);
  }
};

/** A flat strip on the ground (or at height y) along a frame, cut to what's in front of the camera. */
const strip = (b: Builder, cam: ChaseCamera, frame: Frame, s0: number, s1: number, lat0: number, lat1: number, fill: string, y = 0) =>
  clippedFace(b, cam, [at(frame, s0, lat0, y), at(frame, s1, lat0, y), at(frame, s1, lat1, y), at(frame, s0, lat1, y)], fill);

const inFront = (cam: ChaseCamera, points: readonly Vec3[], margin = 0) => points.every((p) => cam.project(p).depth > NEAR + margin);

/** A flat shape of any four corners: what's in front of the camera. */
const patch = (b: Builder, cam: ChaseCamera, points: Vec3[], fill: string) => clippedFace(b, cam, points, fill);

/** A line between two points, drawn only when both are in front of the camera. */
const stroke = (b: Builder, cam: ChaseCamera, a: Vec3, c: Vec3, units: number, colour: string) => {
  if (!inFront(cam, [a, c])) return;
  b.line(a, c, Math.min(MAX_INK + 1, Math.max(1, units * cam.project(a).scale)), colour);
};

/** A disc lying flat, as the ellipse the camera sees, whichever way the camera faces. */
const disc = (b: Builder, cam: ChaseCamera, centre: Vec3, r: number, fill: string) => {
  const c = cam.project(centre);
  if (c.depth < NEAR + r) return;
  const tilt = Math.abs(cam.forward[1]) + (cam.eye[1] - centre[1]) / Math.max(1, c.depth) / 2;
  b.prims.push({ kind: "ellipse", key: `${b.prims.length}-d-${Math.round(centre[0] * 10)}-${Math.round(centre[2] * 10)}`, cx: c.x, cy: c.y, rx: r * c.scale, ry: r * c.scale * Math.min(1, tilt), fill });
};

/**
 * A box lined up with its frame, from s0 to s1 along it, lat0 to lat1
 * across and y0 to y1 up: the faces turned to the camera, lit like the
 * Builder's boxes, with ink round the top when asked.
 */
const prism = (
  b: Builder,
  cam: ChaseCamera,
  frame: Frame,
  s0: number,
  s1: number,
  lat0: number,
  lat1: number,
  y0: number,
  y1: number,
  fill: string,
  ink = 0,
  /** Its ends (near, far): off where it runs on into the next piece, so no end face's edge shows as a line across it. */
  caps: boolean | readonly [boolean, boolean] = true
) => {
  const [capLo, capHi] = typeof caps === "boolean" ? [caps, caps] : caps;
  const lo = s0;
  const hi = s1;
  const p = (s: number, lat: number, y: number) => at(frame, s, lat, y);
  // Wholly behind the camera: nothing to draw.
  if ([lo, hi].every((s) => [lat0, lat1].every((lat) => [y0, y1].every((y) => cam.project(p(s, lat, y)).depth < NEAR)))) return;
  const [dx, dz] = headingDir(frame.heading);
  const [rx, rz] = headingRight(frame.heading);
  const faces: { n: Vec3; c: Vec3; pts: Vec3[]; tone: number }[] = [
    { n: [-dx, 0, -dz], c: p(lo, (lat0 + lat1) / 2, (y0 + y1) / 2), pts: [p(lo, lat0, y1), p(lo, lat1, y1), p(lo, lat1, y0), p(lo, lat0, y0)], tone: 0 },
    { n: [dx, 0, dz], c: p(hi, (lat0 + lat1) / 2, (y0 + y1) / 2), pts: [p(hi, lat1, y1), p(hi, lat0, y1), p(hi, lat0, y0), p(hi, lat1, y0)], tone: -0.22 },
    { n: [rx, 0, rz], c: p((lo + hi) / 2, lat1, (y0 + y1) / 2), pts: [p(lo, lat1, y1), p(hi, lat1, y1), p(hi, lat1, y0), p(lo, lat1, y0)], tone: -0.08 },
    { n: [-rx, 0, -rz], c: p((lo + hi) / 2, lat0, (y0 + y1) / 2), pts: [p(hi, lat0, y1), p(lo, lat0, y1), p(lo, lat0, y0), p(hi, lat0, y0)], tone: -0.14 },
  ];
  faces.forEach((face, i) => {
    if ((i === 0 && !capLo) || (i === 1 && !capHi)) return;
    if (dot(face.n, sub(cam.eye, face.c)) <= 0) return;
    clippedFace(b, cam, face.pts, shade(fill, face.tone));
  });
  if (cam.eye[1] > y1) {
    const top = [p(lo, lat0, y1), p(hi, lat0, y1), p(hi, lat1, y1), p(lo, lat1, y1)];
    clippedFace(b, cam, top, shade(fill, 0.18));
    if (ink > 0 && inFront(cam, top)) {
      const width = Math.min(MAX_INK, Math.max(1, ink * cam.project(p((lo + hi) / 2, (lat0 + lat1) / 2, y1)).scale));
      for (let i = 0; i < 4; i++) b.line(top[i], top[(i + 1) % 4], width, garden.ink);
    }
  }
};

/** A number in [0, 1) that's always the same for the same segment and slot. */
const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

type ChaseArea = "garden" | "wall" | "cafe";

/** The run goes between the Garden's tall hedges, along a stone garden wall, and past the Cafe's terrace. */
export const areaOf = (seg: Pick<Segment, "depth">): ChaseArea => (["garden", "wall", "cafe", "garden"] as const)[seg.depth % 4];

/** What stands at the path's sides in each area, and how tall. All lower than the camera. */
const SIDES: Record<ChaseArea, { fill: string; height: number }> = {
  garden: { fill: garden.hedge, height: 1.9 },
  wall: { fill: cc.stoneWall, height: 1.5 },
  cafe: { fill: cc.terraceFence, height: 1.3 },
};

export type FigureId = "player" | "joshk" | "wilfred" | "joshq";

export type FigureSpot = { x: number; y: number; scale: number; depth: number };

type ChaseItem =
  | { key: string; depth: number; prims: Prim[] }
  | { key: string; depth: number; figure: FigureId; spot: FigureSpot };

export type ChaseScene = {
  sky: string;
  horizon: number;
  lawn: string;
  treeline: string;
  ground: Prim[];
  items: ChaseItem[];
  /** Chasers close enough to name, where their names go. */
  tags: { figure: Exclude<FigureId, "player">; x: number; y: number }[];
  dusk: number;
  night: number;
};

/** Where each chaser runs, behind you: across the path and how much further back. */
const CHASER_SPOTS: Record<Exclude<FigureId, "player">, { lat: number; back: number }> = {
  joshq: { lat: 0.15, back: 1.5 },
  joshk: { lat: -1.35, back: 0 },
  wilfred: { lat: 1.35, back: 0.3 },
};

/** Down a pit: along its edge, across from where you went in. */
const PIT_EDGE: Record<Exclude<FigureId, "player">, number> = { joshk: -0.9, joshq: 0, wilfred: 0.9 };

/** In the hug: round you, close, one either side and one just past you. */
const HUG_SPOTS: Record<Exclude<FigureId, "player">, { lat: number; back: number }> = {
  joshq: { lat: 0, back: -0.55 },
  joshk: { lat: -0.6, back: -0.1 },
  wilfred: { lat: 0.6, back: -0.1 },
};

/** How far the camera has eased back for the chasers: 0 tight, 1 with them in the picture. */
export const chasersInView = (chaserGap: number) =>
  smooth(clamp01((CHASE_CAMERA.closeWithin - chaserGap) / (CHASE_CAMERA.closeWithin - CHASE.chasers.close)));

const cameraFor = (state: ChaseState, width: number, height: number): ChaseCamera => {
  const seg = state.segments[0];
  const lat = state.laneX * LANE;
  const foot = at(seg, state.s, lat, 0);
  const fx = foot[0] + state.slip[0];
  const fz = foot[2] + state.slip[1];
  const [cx, cz] = headingDir(state.camHeading);
  const [crx, crz] = headingRight(state.camHeading);
  const k = chasersInView(state.chaserGap);
  const { tight, close, lookAhead, lookY } = CHASE_CAMERA;
  // Swinging round a corner it tucks in, so it stays over the paving and not out over the hedge.
  const swing = Math.min(1, Math.abs(state.camHeading - seg.heading));
  const back = (tight.back + (close.back - tight.back) * k) * (1 - 0.24 * Math.sin(Math.PI * swing));
  const up = tight.up + (close.up - tight.up) * k;
  // It follows most of a lane change, so the runner stays near the middle but
  // is seen to move across. Through a corner that's eased out and back in:
  // "across" turns a quarter there, and the picture mustn't jump with it.
  const turning = seg.exits.some((exit) => exit.way !== 0);
  const into = turning ? smooth(clamp01((seg.length - state.s) / seg.clean)) : 1;
  const outOf = state.turnedAt === null ? 1 : smooth(clamp01((state.time - state.turnedAt) / 0.5));
  const off = lat * Math.min(into, outOf);
  const eye: Vec3 = [fx - cx * back - crx * off * 0.3, up + Math.max(0, state.y) * 0.3, fz - cz * back - crz * off * 0.3];
  const target: Vec3 = [fx + cx * lookAhead - crx * off * 0.4, lookY + Math.max(0, state.y) * 0.2, fz + cz * lookAhead - crz * off * 0.4];
  return lookAt(width, height, eye, target, width / 2 / Math.tan(HALF_FOV));
};

type Stretch = { seg: Segment; lo: number; hi: number; current: boolean };
/** A junction to draw: its middle, the way the path comes into it, its ways out, and the segment that ends there. */
type JunctionView = Frame & { id: number; depth: number; exits: readonly Exit[]; ahead: boolean };

/**
 * What to draw: the stretch you're on and, to the draw distance, every way
 * the path goes from there: round each corner, and down every way out of a
 * split, however far. Each stretch is laid from the way to it alone
 * (`outsOf`), so what you see down a way before you turn is what's there
 * after. And what's just behind: the junction passed and the ways not taken.
 */
const layout = (state: ChaseState) => {
  const stretches: Stretch[] = [];
  const junctions: JunctionView[] = [];
  const seg0 = state.segments[0];
  const passed = state.passed;
  if (passed && state.s < STUB) {
    junctions.push({ id: passed.id, depth: passed.depth, x: passed.x, z: passed.z, heading: passed.heading, exits: passed.exits, ahead: false });
    for (const other of passed.others) stretches.push({ seg: other, lo: PATH_HALF, hi: Math.min(STUB, other.length - PATH_HALF), current: false });
  }
  const walk = (seg: Segment, from: number, budget: number, current: boolean) => {
    const start = seg.id === 0 ? -START_BACK : PATH_HALF;
    const lo = current ? Math.max(start, state.s - BEHIND) : start;
    const reach = from + budget;
    stretches.push({ seg, lo, hi: Math.min(seg.length - PATH_HALF, reach), current });
    if (reach < seg.length - PATH_HALF) return;
    const end = segmentEnd(seg);
    junctions.push({ id: seg.id, depth: seg.depth, x: end.x, z: end.z, heading: seg.heading, exits: seg.exits, ahead: true });
    const left = budget - (seg.length - from);
    if (left <= PATH_HALF) return;
    for (const out of outsOf(seg)) walk(out, 0, left, false);
  };
  walk(seg0, state.s, CHASE.drawAhead, true);
  return { stretches, junctions, seg0 };
};

/** The ids of every segment in view ahead, and the segments: for the tests, which check the world ahead never changes. */
export const segmentsInView = (state: ChaseState): Segment[] => layout(state).stretches.filter((st) => st.lo < st.hi).map((st) => st.seg);

/** Trees, flower beds and the Cafe's tables behind the hedges, clear of the junctions at each end. */
const sceneryOf = (seg: Segment) => {
  const out: { s: number; lat: number; kind: "tree" | "table"; n: number }[] = [];
  const area = areaOf(seg);
  const from = seg.id === 0 ? -START_BACK + 2 : SWING_CLEAR;
  for (const side of [-1, 1] as const) {
    for (let i = 0; ; i++) {
      const s = from + i * TREE_EVERY + hash(seg.id, i * 2 + side) * 4;
      if (s > seg.length - SWING_CLEAR) break;
      const r = hash(seg.id + 17, i * 2 + side);
      const kind = area === "cafe" && r < 0.6 ? "table" : "tree";
      out.push({ s, lat: side * (PATH_HALF + HEDGE_WIDTH + 1.3 + r * 1.6), kind, n: i * 2 + (side > 0 ? 1 : 0) });
    }
  }
  return out;
};

/** Where a segment's rose arches stand over the path: one every so often, never in a turn zone or near a junction. */
const archesOf = (seg: Segment) => {
  const out: number[] = [];
  const from = seg.id === 0 ? 16 : SWING_CLEAR + 4;
  for (let i = 0; ; i++) {
    const s = from + i * ARCH_EVERY + hash(seg.id + 5, i) * 10;
    if (s > seg.length - seg.zone - 3) break;
    if (hash(seg.id + 9, i) < 0.7) out.push(s);
  }
  return out;
};

/** A white wooden arch over the path, leafy along its top with roses in it. */
const archPrims = (b: Builder, cam: ChaseCamera, seg: Segment, s: number) => {
  const half = PATH_HALF + 0.1;
  for (const side of [-1, 1] as const) {
    prism(b, cam, seg, s - 0.11, s + 0.11, side * half - 0.11, side * half + 0.11, 0, ARCH_HEIGHT, cc.arch);
  }
  prism(b, cam, seg, s - 0.14, s + 0.14, -half - 0.3, half + 0.3, ARCH_HEIGHT, ARCH_HEIGHT + 0.16, cc.arch);
  // Leaves over the beam and down the posts, and a rose here and there: flat shapes, cheap to draw.
  const blob = (lat: number, y: number, r: number, fill: string) => {
    const c = cam.project(at(seg, s, lat, y));
    // Passing overhead, leaves would be great flat blobs across the top of the picture: the beam goes over alone.
    if (c.depth > ARCH_LEAVES_NEAR) b.prims.push({ kind: "ellipse", key: `${b.prims.length}-a`, cx: c.x, cy: c.y, rx: r * c.scale, ry: r * 0.8 * c.scale, fill });
  };
  for (let k = 0; k <= 4; k++) blob(-half + (k * 2 * half) / 4, ARCH_HEIGHT + 0.2, 0.42, cc.archLeaf);
  for (const side of [-1, 1] as const) for (const y of [1.3, 2.5, 3.2]) blob(side * (half + 0.05), y, 0.3, cc.archLeaf);
  for (const [lat, y] of [[-1.2, ARCH_HEIGHT + 0.3], [0.6, ARCH_HEIGHT + 0.3], [-half - 0.05, 2.2], [half + 0.05, 1.5]] as const) blob(lat, y, 0.15, cc.archRose);
};

const coinPrims = (b: Builder, cam: ChaseCamera, centre: Vec3, phase: number, r = 0.28) => {
  const c = cam.project(centre);
  if (c.depth < NEAR) return;
  const spin = Math.abs(Math.cos(phase));
  const radius = r * c.scale;
  const rx = Math.max(radius * 0.18, radius * spin);
  b.prims.push({ kind: "ellipse", key: `${b.prims.length}-c`, cx: c.x, cy: c.y, rx, ry: radius, fill: cc.coin, ink: Math.max(1, 0.03 * c.scale), inkColour: garden.ink });
  b.prims.push({ kind: "ellipse", key: `${b.prims.length}-s`, cx: c.x - rx * 0.2, cy: c.y - radius * 0.2, rx: rx * 0.45, ry: radius * 0.45, fill: cc.coinShine });
};

/** The lanes a row fills, as runs of lanes side by side: [left edge, right edge] across the path. */
const laneRuns = (row: Row): [number, number][] => {
  const runs: [number, number][] = [];
  row.lanes.forEach((filled, i) => {
    if (!filled) return;
    const left = (i - 1.5) * LANE;
    const last = runs[runs.length - 1];
    if (last && Math.abs(last[1] - left) < 1e-6) last[1] = left + LANE;
    else runs.push([left, left + LANE]);
  });
  // A row across the whole path reaches its verges too.
  return row.lanes.every(Boolean) ? [[-PATH_HALF, PATH_HALF]] : runs;
};

/** A row's part on the ground: a stream's water, or a pit's dark and its far wall of earth. */
const rowGround = (b: Builder, cam: ChaseCamera, seg: Segment, row: Row, time: number) => {
  const s0 = row.s;
  const s1 = row.s + row.length;
  if (row.kind === "gap") {
    const wide = PATH_HALF + HEDGE_WIDTH + 0.8;
    strip(b, cam, seg, s0 - 0.12, s1 + 0.12, -wide, wide, garden.pondRim, 0.01);
    strip(b, cam, seg, s0, s1, -wide, wide, cc.stream, 0.012);
    strip(b, cam, seg, s0 + row.length * 0.4, s0 + row.length * 0.75, -wide, wide, cc.streamDeep, 0.014);
    const wave = (time * 0.8) % 1;
    strip(b, cam, seg, s0 + row.length * (0.15 + wave * 0.6), s0 + row.length * (0.2 + wave * 0.6), -wide * 0.6, wide * 0.3, cc.streamFoam, 0.016);
  } else if (row.kind === "pit") {
    for (const [left, right] of laneRuns(row)) {
      strip(b, cam, seg, s0 - 0.1, s1 + 0.1, left - 0.1, right + 0.1, garden.pondRim, 0.01);
      strip(b, cam, seg, s0, s1, left, right, cc.pit, 0.012);
      // The far wall, down from the paving: what makes it a hole and not a mat.
      const depth = Math.min(0.9, row.length * 0.4);
      patch(b, cam, [at(seg, s1, left, 0.013), at(seg, s1, right, 0.013), at(seg, s1 - depth * 0.55, right, 0.013), at(seg, s1 - depth * 0.55, left, 0.013)], cc.pitWall);
    }
  }
};

/** A wall row by area: a hedge block, a stone planter in bloom, or the Cafe's counter. */
const wallPrims = (b: Builder, cam: ChaseCamera, seg: Segment, s0: number, s1: number, mid: number, n: number) => {
  const { height } = CHASE.obstacles.wall;
  const left = mid - LANE / 2 + 0.04;
  const right = mid + LANE / 2 - 0.04;
  const area = areaOf(seg);
  if (area === "cafe") {
    prism(b, cam, seg, s0, s1, left, right, 0, height * 0.75, places.cafe.counter, 0.035);
    prism(b, cam, seg, s0 - 0.05, s1 + 0.05, mid - LANE / 2, mid + LANE / 2, height * 0.75, height * 0.82, places.cafe.counterTop, 0.03);
  } else if (area === "wall") {
    prism(b, cam, seg, s0, s1, left, right, 0, height * 0.6, garden.bathStone, 0.035);
    for (let k = 0; k < 3; k++) {
      const p = at(seg, (s0 + s1) / 2, left + ((right - left) * (k + 0.5)) / 3, height * 0.6 + 0.3);
      if (inFront(cam, [p], 0.4)) b.ball(p, 0.36, k === 1 ? garden.blooms[(((n + k) % 4) + 4) % 4] : garden.leaves, { ink: 0.035 });
    }
  } else {
    prism(b, cam, seg, s0, s1, left, right, 0, height, garden.hedge, 0.045);
  }
};

const rowPrims = (b: Builder, cam: ChaseCamera, seg: Segment, row: Row) => {
  const s0 = row.s;
  const s1 = row.s + row.length;
  if (row.kind === "wall") {
    row.lanes.forEach((filled, i) => {
      if (filled) wallPrims(b, cam, seg, s0, s1, (i - 1) * LANE, row.id);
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
    prism(b, cam, seg, s0, s1, -PATH_HALF - 0.4, PATH_HALF + 0.4, bottom, top, garden.trunk, 0.035);
    for (let k = 0; k < 5; k++) {
      const leaf = at(seg, (s0 + s1) / 2, -PATH_HALF + (k * PATH_HALF * 2) / 4, top + 0.1);
      if (inFront(cam, [leaf], 0.3)) b.ball(leaf, 0.32, k % 2 ? garden.canopyLight : garden.leaves, { ink: 0.03, squashY: 0.7 });
    }
    // Its tree stands behind the hedge, a crown over the path.
    const side = row.id % 2 === 0 ? -1 : 1;
    const crown = at(seg, (s0 + s1) / 2, side * (PATH_HALF + HEDGE_WIDTH + 0.5), 2.5);
    if (inFront(cam, [crown], 1.2)) b.ball(crown, 1.0, garden.canopy, { ink: 0.05 });
  } else if (row.kind === "pit") {
    // Roped off at its sides: stakes at each end, a rope between.
    for (const [left, right] of laneRuns(row)) {
      for (const lat of [left - 0.02, right + 0.02]) {
        const near = at(seg, s0, lat, 0);
        const far = at(seg, s1, lat, 0);
        const lift = (p: Vec3, y: number): Vec3 => [p[0], y, p[2]];
        stroke(b, cam, lift(near, 0.42), lift(far, 0.42), 0.05, cc.rope);
        for (const post of [near, far]) {
          stroke(b, cam, post, lift(post, 0.5), 0.09, cc.picket);
          if (inFront(cam, [post], 0.2)) b.ball(lift(post, 0.56), 0.1, cc.rope, { ink: 0.02 });
        }
      }
    }
  }
};

const sceneryPrims = (b: Builder, cam: ChaseCamera, seg: Segment, item: ReturnType<typeof sceneryOf>[number]) => {
  const [x, , z] = at(seg, item.s, item.lat, 0);
  // All of it, crown too: the camera tips down, so a crown is nearer it than the foot of its trunk.
  if (!inFront(cam, [[x, 0, z], [x, 4.4, z]], 1.6)) return;
  if (item.kind === "tree") {
    const size = 0.95 + hash(seg.id, item.n + 50) * 0.5;
    b.cylinder(x, z, 0, 1.9 * size, 0.2 * size, 0.15 * size, garden.trunk, { ink: false });
    b.ball([x, 2.6 * size, z], 1.25 * size, garden.canopy, { ink: 0.06 });
    // Far off, one ball reads as a tree; the second is only worth its cost up close.
    if (cam.project([x, 0, z]).depth < FAR_DETAIL) b.ball([x + 0.5 * size, 3.3 * size, z], 0.75 * size, garden.canopyLight, { ink: 0.05 });
  } else {
    // The Cafe's terrace: a table under an umbrella.
    const cafe = places.cafe;
    b.cylinder(x, z, 0.72, 2.0, 0.04, 0.04, cafe.leg, { ink: false });
    b.cylinder(x, z, 1.85, 2.4, 1.15, 0.05, item.n % 2 ? cafe.stool : cafe.tile);
  }
};

/** A piece of what stands at a side of the path: hedge, stone wall or the Cafe's wall, with its flowers, pots or bunting. */
/**
 * Whether a piece of a path's side is low: a box hedge or a low wall you see
 * the garden over, between the tall stretches. Never next to a junction,
 * where the tall sides close in round the corner.
 */
const lowPiece = (seg: Segment, side: -1 | 1, piece: number, pieces: number) =>
  areaOf(seg) !== "cafe" && piece > 0 && piece < pieces - 1 && hash(seg.id * 3 + side, piece * 7 + 1) < LOW_SHARE;

const sidePrims = (b: Builder, cam: ChaseCamera, seg: Segment, side: -1 | 1, s0: number, s1: number, piece: number, pieces: number) => {
  const inner = side * PATH_HALF;
  const outer = side * (PATH_HALF + HEDGE_WIDTH);
  const area = areaOf(seg);
  const low = lowPiece(seg, side, piece, pieces);
  const fill = low && area === "garden" ? cc.boxHedge : SIDES[area].fill;
  const height = low ? LOW_SIDE : SIDES[area].height;
  // Each piece runs into the next and into the gate posts, so it has no ends of its own to draw,
  // except a tall piece's end where a low one starts.
  const caps = low ? false : ([lowPiece(seg, side, piece - 1, pieces), lowPiece(seg, side, piece + 1, pieces)] as const);
  prism(b, cam, seg, s0, s1, Math.min(inner, outer), Math.max(inner, outer), 0, height, fill, 0, caps);
  // Its top edge inked as a thin band on the face, not a stroke: it narrows with distance the way the
  // hedge does and runs on unbroken from piece to piece, where strokes of different widths would step.
  patch(b, cam, [at(seg, s0, inner, height), at(seg, s1, inner, height), at(seg, s1, inner, height - INK_BAND), at(seg, s0, inner, height - INK_BAND)], garden.ink);
  // Along it, on the piece's own grid so nothing slides as you run.
  const base = Math.floor(s0 / 4) * 4;
  for (let s = base + 2; s < s1; s += 4) {
    if (s < s0) continue;
    const n = Math.round(s / 4) + piece;
    if (low) {
      // Along a low side's top, a row of flowers.
      const p = at(seg, s, (inner + outer) / 2, height + 0.12);
      const c = cam.project(p);
      if (c.depth > NEAR + 0.3) b.prims.push({ kind: "ellipse", key: `${b.prims.length}-f`, cx: c.x, cy: c.y, rx: 0.26 * c.scale, ry: 0.17 * c.scale, fill: garden.blooms[((n % 4) + 4) % 4] });
    } else if (area === "garden") {
      // Flowers in the hedge: flat dots, no ink, so a long hedge costs little to draw.
      const p = at(seg, s, inner - side * 0.02, 0.55 + hash(seg.id + side, n) * 0.9);
      const c = cam.project(p);
      if (c.depth > NEAR + 0.3) b.prims.push({ kind: "ellipse", key: `${b.prims.length}-f`, cx: c.x, cy: c.y, rx: 0.14 * c.scale, ry: 0.12 * c.scale, fill: garden.blooms[((n % 4) + 4) % 4] });
    } else if (area === "wall") {
      if (n % 2) continue;
      const p = at(seg, s, (inner + outer) / 2, height);
      if (!inFront(cam, [p], 0.5)) continue;
      b.ball([p[0], height + 0.16, p[2]], 0.24, places.cafe.pot, { ink: 0.03, squashY: 0.8 });
      b.ball([p[0], height + 0.5, p[2]], 0.3, n % 3 === 0 ? garden.blooms[((n % 4) + 4) % 4] : garden.leaves, { ink: 0.03 });
    } else {
      // The terrace's bunting, flag by flag along the wall's top.
      const p = at(seg, s, inner, height + 0.02);
      const q = at(seg, s + 0.9, inner, height + 0.02);
      const tip = at(seg, s + 0.45, inner, height - 0.55);
      patch(b, cam, [p, q, at(seg, s + 0.5, inner, height - 0.55), tip], n % 2 ? places.cafe.stool : places.cafe.rugInner);
    }
  }
};

/** A rose arch's height under its beam (above the camera's, so it passes over), and the usual distance between arches. */
const ARCH_HEIGHT = 3.5;
const ARCH_EVERY = 22;
/** An arch's leaves and roses aren't drawn nearer the camera than this. */
const ARCH_LEAVES_NEAR = 5;
/** Chasers nearer the camera than this aren't drawn. */
const CHASER_NEAR = 3.2;
/** Beyond this far from the camera, trees are drawn plainer. */
const FAR_DETAIL = 26;

/** How tall a low side is, and how many of a stretch's middle pieces are low. */
const LOW_SIDE = 0.65;
const LOW_SHARE = 0.45;

/** How deep the ink along a hedge's top edge is, in units. */
const INK_BAND = 0.035;

/** Ground arrows nearer the camera than this aren't drawn. */
const ARROW_NEAR = 6;

/** An arrow painted on the paving, from a tail to a tip, as a shaft and a head. */
const groundArrow = (b: Builder, cam: ChaseCamera, frame: Frame, tail: [number, number], tip: [number, number], width: number, fill: string) => {
  const y = 0.02;
  const [s0, l0] = tail;
  const [s1, l1] = tip;
  const length = Math.hypot(s1 - s0, l1 - l0);
  const ds = (s1 - s0) / length;
  const dl = (l1 - l0) / length;
  // Along it, and across it.
  const p = (along: number, across: number) => at(frame, s0 + ds * along - dl * across, l0 + dl * along + ds * across, y);
  const head = Math.min(length * 0.5, width * 1.5);
  const w = width / 2;
  // Read from afar, as you run up: one right under the camera would be a dark slab across the picture.
  if (!inFront(cam, [p(0, 0), p(length, 0)], ARROW_NEAR)) return;
  patch(b, cam, [p(0, -w * 0.5), p(length - head, -w * 0.5), p(length - head, w * 0.5), p(0, w * 0.5)], fill);
  patch(b, cam, [p(length - head, -w), p(length, -w * 0.08), p(length, w * 0.08), p(length - head, w)], fill);
};

/**
 * The turn zone on the paving before a junction: tinted from where a
 * sideways swipe becomes the turn, brighter along the clean stretch, with an
 * arrow each way the path goes.
 */
const zonePrims = (b: Builder, cam: ChaseCamera, seg: Segment, lo: number, hi: number) => {
  const start = seg.length - seg.zone;
  const end = seg.length - PATH_HALF;
  if (hi <= start || lo >= end) return;
  const clean = seg.length - seg.clean;
  if (Math.max(lo, start) < Math.min(hi, start + 0.45)) strip(b, cam, seg, Math.max(lo, start), Math.min(hi, start + 0.45), -PATH_HALF, PATH_HALF, cc.zoneLine, 0.012);
  if (Math.max(lo, clean) < Math.min(hi, clean + 0.3)) strip(b, cam, seg, Math.max(lo, clean), Math.min(hi, clean + 0.3), -PATH_HALF, PATH_HALF, cc.zoneLine, 0.012);
  const ways = seg.exits.map((exit) => exit.way);
  const straight = ways.includes(0);
  const turns = ways.filter((way) => way !== 0);
  // Arrows down the zone, long along the path so they read from a low camera.
  const every = Math.max(5, seg.zone / 3.2);
  for (let s = start + 1.6; s + 2 < end + 0.6; s += every) {
    if (s + 3 < lo || s > hi) continue;
    for (const way of turns) {
      // Across the path to the side it turns: from the far side, or from the middle where it goes more than one way.
      const from = turns.length > 1 || straight ? way * 0.35 : -way * 1.5;
      groundArrow(b, cam, seg, [s + 1, from], [s + 1, way * (PATH_HALF - 0.3)], 0.8, cc.arrow);
    }
    if (straight) {
      const lat = turns.length === 1 ? -turns[0] * 1.1 : 0;
      groundArrow(b, cam, seg, [s - 0.6, lat], [s + 2.6, lat], 0.5, cc.arrow);
    }
  }
};

/** A shed, a big tree or the Cafe's front, facing you past a corner's far wall. */
const landmarkPrims = (b: Builder, cam: ChaseCamera, j: JunctionView) => {
  const pick = hash(j.id, 91);
  const s0 = PATH_HALF + HEDGE_WIDTH + 1.2;
  if (!inFront(cam, [at(j, s0, -3.4, 0), at(j, s0, 3.4, 0)], 2)) return;
  if (pick < 0.3) {
    const [x, , z] = at(j, s0 + 1.6, hash(j.id, 5) * 2 - 1, 0);
    b.cylinder(x, z, 0, 2.6, 0.38, 0.28, garden.trunk);
    b.ball([x, 4.0, z], 2.3, garden.canopy, { ink: 0.07 });
    b.ball([x - 1.5, 3.2, z], 1.4, garden.leaves, { ink: 0.06 });
    b.ball([x + 1.3, 4.6, z], 1.3, garden.canopyLight, { ink: 0.06 });
    return;
  }
  const cafe = areaOf(j) === "cafe";
  const half = 3.2;
  const wall = 2.9;
  const front = (lat: number, y: number) => at(j, s0, lat, y);
  b.face([front(-half, wall), front(half, wall), front(half, 0), front(-half, 0)], cafe ? places.cafe.wall : cc.shedWall);
  // The roof slopes back from the eaves to its ridge.
  const ridge = (lat: number) => at(j, s0 + 2.2, lat, wall + 1.5);
  b.face([ridge(-half - 0.3), ridge(half + 0.3), front(half + 0.4, wall - 0.1), front(-half - 0.4, wall - 0.1)], cafe ? places.cafe.board : cc.shedRoof);
  const door = (lat0: number, lat1: number, y0: number, y1: number, fill: string) =>
    b.face([at(j, s0 - 0.02, lat0, y1), at(j, s0 - 0.02, lat1, y1), at(j, s0 - 0.02, lat1, y0), at(j, s0 - 0.02, lat0, y0)], fill);
  door(-0.55, 0.55, 0, 2.0, cc.shedDoor);
  door(-2.5, -1.3, 1.1, 2.1, cc.shedWindow);
  door(1.3, 2.5, 1.1, 2.1, cc.shedWindow);
  const ink = Math.max(1, 0.045 * cam.project(front(0, wall)).scale);
  b.line(front(-half - 0.4, wall - 0.1), front(half + 0.4, wall - 0.1), ink, garden.ink);
  b.line(ridge(-half - 0.3), ridge(half + 0.3), ink, garden.ink);
  b.line(front(-half, 0), front(-half, wall), ink, garden.ink);
  b.line(front(half, 0), front(half, wall), ink, garden.ink);
};

/** The arrow board on a corner's far wall: the way, or ways, the path turns. */
const signPrims = (b: Builder, cam: ChaseCamera, j: JunctionView, turns: readonly Way[]) => {
  const s = PATH_HALF - 0.08;
  const half = 1.55;
  const y0 = 1.0;
  const y1 = 2.2;
  const p = (lat: number, y: number) => at(j, s, lat, y);
  if (!inFront(cam, [p(-half, y0), p(half, y0)], 0.5)) return;
  b.face([p(-half, y1), p(half, y1), p(half, y0), p(-half, y0)], garden.sign);
  const mid = (y0 + y1) / 2;
  const ink = Math.max(1, 0.04 * cam.project(p(0, mid)).scale);
  const corners = [p(-half, y1), p(half, y1), p(half, y0), p(-half, y0)];
  for (let i = 0; i < 4; i++) b.line(corners[i], corners[(i + 1) % 4], ink, garden.ink);
  for (const way of turns) {
    const from = turns.length > 1 ? way * 0.1 : -way * 1.1;
    const neck = way * 0.75;
    const tip = way * 1.35;
    b.face([p(from, mid + 0.14), p(neck, mid + 0.14), p(neck, mid - 0.14), p(from, mid - 0.14)], garden.signText);
    b.face([p(neck, mid + 0.42), p(tip, mid + 0.03), p(tip, mid - 0.03), p(neck, mid - 0.42)], garden.signText);
  }
};

/**
 * How far a thing is from the camera over the ground, the way the camera
 * faces: what the scene is ordered by, far to near. Height plays no part, so
 * a jump doesn't move the runner in the order, and a coin in the air sorts
 * with the paving under it. Of two things at the same distance, the lower is
 * drawn first.
 */
const orderOf = (cam: ChaseCamera, p: Vec3, height = p[1]) => {
  const flat = Math.hypot(cam.forward[0], cam.forward[2]);
  return ((p[0] - cam.eye[0]) * cam.forward[0] + (p[2] - cam.eye[2]) * cam.forward[2]) / flat - height * 1e-3;
};

/** Strokes stay hairlines up close: an outline a hand's width wide reads as a stripe, not a line. */
const MAX_INK = 3.5;
/** Shapes that meet are laid to overlap by this much, so no hairline of what's behind shows between them. */
const LAP = 0.08;

/** Everything to draw for this moment of the run, on a board this size. */
export const buildChaseScene = (state: ChaseState, width: number, height: number): ChaseScene => {
  const cam = cameraFor(state, width, height);
  const { dusk, night } = skyAt(state.distance);
  const sky = mix(mix(garden.sky, cc.duskSky, dusk * (1 - night)), cc.nightSky, night);
  // The horizon: far away, level with the ground, the way the camera faces.
  const flat = Math.hypot(cam.forward[0], cam.forward[2]);
  const horizon = cam.project([cam.eye[0] + (cam.forward[0] / flat) * 1e5, 0, cam.eye[2] + (cam.forward[2] / flat) * 1e5]).y;
  const ground = new Builder(cam, "ground");
  // Clouds, which stay put in the sky as the camera turns under them.
  for (let n = 0; n < 4; n++) {
    const across = (((n * 0.29 + 0.1 - state.camHeading * 0.35) % 1) + 1) % 1;
    const cx = (across * 1.5 - 0.25) * width;
    const cy = horizon * (0.22 + 0.17 * ((n * 7) % 4));
    const r = width * (0.07 + 0.02 * (n % 3));
    if (cy < 8) continue;
    ground.prims.push({ kind: "ellipse", key: `cloud-${n}-a`, cx, cy, rx: r * 1.5, ry: r * 0.42, fill: cc.cloud });
    ground.prims.push({ kind: "ellipse", key: `cloud-${n}-b`, cx: cx + r * 0.5, cy: cy - r * 0.3, rx: r * 0.8, ry: r * 0.4, fill: cc.cloud });
  }
  const items: ChaseItem[] = [];
  const { stretches, junctions, seg0 } = layout(state);
  const push = (key: string, at3: Vec3, b: Builder, depth = orderOf(cam, at3)) => {
    const prims = b.take();
    if (prims.length) items.push({ key, depth, prims });
  };

  // A stone apron under each junction's gate posts and out past them, so the
  // camera, swinging round over a corner, looks down on stone and not lawn.
  const apron = PATH_HALF + HEDGE_WIDTH + CHASE_CAMERA.close.back + 1;
  for (const j of junctions) strip(ground, cam, j, -apron, apron, -apron, apron, garden.stone, 0.003);
  // The ground, far stretches first: paving, the junctions' squares, zones, streams and pits.
  for (const { seg, lo, hi } of [...stretches].reverse()) {
    // Paving: one unbroken strip for the path, the turn zone and its clean
    // stretch, each lapping the last, then every other tile laid over it in
    // a second tone. No two shapes meet edge to edge, so there are no seams.
    const zoneFrom = seg.length - seg.zone;
    const cleanFrom = seg.length - seg.clean;
    strip(ground, cam, seg, lo - LAP, hi + LAP, -PATH_HALF, PATH_HALF, garden.pave, 0.004);
    if (hi > zoneFrom) strip(ground, cam, seg, Math.max(lo - LAP, zoneFrom), hi + LAP, -PATH_HALF, PATH_HALF, cc.zone, 0.005);
    if (hi > cleanFrom) strip(ground, cam, seg, Math.max(lo - LAP, cleanFrom), hi + LAP, -PATH_HALF, PATH_HALF, cc.clean, 0.006);
    for (let s = Math.floor(lo / (TILE * 2)) * TILE * 2; s < hi; s += TILE * 2) {
      const from = Math.max(lo, s);
      const to = Math.min(hi, s + TILE);
      if (to <= from) continue;
      // A tile the zone starts in is cut there, so the zone's edge is where the rule's is.
      const edges = [from, ...[zoneFrom, cleanFrom].filter((cut) => cut > from && cut < to), to];
      for (let k = 0; k + 1 < edges.length; k++) {
        const mid = (edges[k] + edges[k + 1]) / 2;
        strip(ground, cam, seg, edges[k], edges[k + 1], -PATH_HALF, PATH_HALF, mid >= cleanFrom ? cc.cleanAlt : mid >= zoneFrom ? cc.zoneAlt : garden.stone, 0.007);
      }
    }
    zonePrims(ground, cam, seg, lo, hi);
    for (const row of seg.rows) {
      if (row.s + row.length < lo || row.s > hi) continue;
      rowGround(ground, cam, seg, row, state.time);
    }
  }
  for (const j of junctions) {
    strip(ground, cam, j, -PATH_HALF - LAP, PATH_HALF + LAP, -PATH_HALF - LAP, PATH_HALF + LAP, j.ahead ? cc.clean : garden.pave, 0.0045);
    // Behind you, the last of the path you came by.
    if (!j.ahead) strip(ground, cam, j, -STUB, -PATH_HALF, -PATH_HALF, PATH_HALF, garden.pave, 0.004);
  }

  // Shadows under the runner and the chasers.
  const lat = state.laneX * LANE;
  const behind: Frame = state.passed ? { x: state.passed.x, z: state.passed.z, heading: state.passed.heading } : seg0;
  /** A spot on the path you've run: behind this segment's start it's back along the way you came. */
  const onPath = (s: number, l: number, y = 0): Vec3 => (s >= 0 || !state.passed ? at(seg0, s, l, y) : at(behind, s, l, y));
  const foot = (y = 0): Vec3 => {
    const p = at(seg0, state.s, lat, y);
    return [p[0] + state.slip[0], y, p[2] + state.slip[1]];
  };
  const sunk = state.y < 0;
  if (!sunk) disc(ground, cam, foot(0.02), 0.45 * (1 - Math.min(0.5, state.y / 3)), garden.shadow);
  const hugging = huggingOf(state);
  const pit = pitFallenIn(state);
  const spots = hugging ? HUG_SPOTS : CHASER_SPOTS;
  const chaserAt = (id: Exclude<FigureId, "player">) => {
    const spot = spots[id];
    if (pit) {
      // Down a pit: they stop at its edge in a row, looking in.
      const across = Math.max(-PATH_HALF + 0.4, Math.min(PATH_HALF - 0.4, lat + PIT_EDGE[id]));
      return { s: Math.min(state.s - Math.max(0.6, state.chaserGap), pit.s - 0.35), lat: across };
    }
    const across = Math.max(-PATH_HALF + 0.4, Math.min(PATH_HALF - 0.4, lat + spot.lat));
    return { s: state.s - Math.max(hugging ? 0 : 0.6, state.chaserGap) - spot.back, lat: across };
  };
  for (const id of ["joshk", "wilfred", "joshq"] as const) {
    const { s, lat: l } = chaserAt(id);
    disc(ground, cam, onPath(s, l, 0.02), 0.42, garden.shadow);
  }

  // Upright things, sorted by depth with the figures.
  for (const { seg, lo, hi, current } of stretches) {
    const tag = `${seg.id}`;
    const first = seg.id === 0 ? -START_BACK : PATH_HALF;
    const last = seg.length - PATH_HALF;
    for (const side of [-1, 1] as const) {
      // In pieces on a fixed grid, so each piece keeps its views from frame to frame.
      for (let k = Math.max(0, Math.floor((lo - first) / HEDGE_PIECE)); first + k * HEDGE_PIECE < Math.min(last, hi); k++) {
        const s = Math.max(lo, first + k * HEDGE_PIECE);
        const end = Math.min(last, hi, first + (k + 1) * HEDGE_PIECE);
        if (end <= s) continue;
        const b = new Builder(cam, `h${tag}.${side}.${k}`);
        // Each piece laps the next, and the gate posts at the ends.
        sidePrims(b, cam, seg, side, s, end + LAP, k, Math.ceil((last - first) / HEDGE_PIECE));
        // Ordered by its far end: from inside the path a hedge's inner face never hides anything on the
        // path beside it, so it goes before all of that. Across a junction, where a hedge runs across
        // your way, both ends are about as far, and it hides what's past it as it should.
        const edge = side * PATH_HALF;
        push(`side-${tag}-${side}-${k}`, at(seg, s, edge, 0), b, Math.max(orderOf(cam, at(seg, s, edge, 0)), orderOf(cam, at(seg, end, edge, 0))));
      }
    }
    for (const s of archesOf(seg)) {
      if (s < lo - 1 || s > hi) continue;
      const b = new Builder(cam, `a${tag}.${Math.round(s)}`);
      archPrims(b, cam, seg, s);
      push(`arch-${tag}-${Math.round(s)}`, at(seg, s, 0, 0), b);
    }
    for (const item of sceneryOf(seg)) {
      if (item.s < lo - 4 || item.s > hi + 4) continue;
      const b = new Builder(cam, `t${tag}.${item.n}`);
      sceneryPrims(b, cam, seg, item);
      // Behind the hedge beside it, which hides the foot of its trunk.
      push(`scenery-${tag}-${item.n}`, at(seg, item.s, item.lat, 0), b, orderOf(cam, at(seg, item.s, item.lat, 0)) + HEDGE_PIECE);
    }
    for (const row of seg.rows) {
      if (row.kind === "gap" || row.s + row.length < lo || row.s > hi) continue;
      const b = new Builder(cam, `r${row.id}`);
      rowPrims(b, cam, seg, row);
      push(`row-${row.id}`, at(seg, row.kind === "pit" ? row.s + row.length : row.s, 0, 0), b);
    }
    for (const coin of seg.coins) {
      if (coin.s < lo || coin.s > hi || (current && state.taken.includes(coin.id))) continue;
      const centre = at(seg, coin.s, coin.lane * LANE, coin.y);
      const b = new Builder(cam, `c${coin.id}`);
      coinPrims(b, cam, centre, state.time * 5 + coin.id);
      push(`coin-${coin.id}`, centre, b);
    }
  }

  // Junctions: stone gate posts at the four corners, a wall across each way the path doesn't go.
  for (const j of junctions) {
    const { fill, height: wallHeight } = SIDES[areaOf(j)];
    const ways = j.exits.map((exit) => exit.way);
    const rich = j.exits.find((exit) => exit.flavour === "coins")?.way;
    const edge = PATH_HALF + HEDGE_WIDTH;
    for (const far of [-1, 1] as const) {
      for (const side of [-1, 1] as const) {
        const b = new Builder(cam, `p${j.id}.${far}.${side}`);
        prism(b, cam, j, Math.min(far * PATH_HALF, far * edge), Math.max(far * PATH_HALF, far * edge), Math.min(side * PATH_HALF, side * edge), Math.max(side * PATH_HALF, side * edge), 0, POST_HEIGHT, cc.post, 0.04);
        const top = at(j, far * (PATH_HALF + HEDGE_WIDTH / 2), side * (PATH_HALF + HEDGE_WIDTH / 2), POST_HEIGHT + 0.3);
        // A coin over the posts either side of the way with more coins on it. A stone ball on the rest.
        const marks = rich !== undefined && j.ahead && (rich === 0 ? far > 0 : side === rich);
        if (inFront(cam, [top], 0.5)) {
          if (marks) coinPrims(b, cam, [top[0], top[1] + 0.25, top[2]], state.time * 4 + far, 0.5);
          else b.ball(top, 0.34, cc.post, { ink: 0.035 });
        }
        push(`post-${j.id}-${far}-${side}`, at(j, far * PATH_HALF, side * PATH_HALF, 0), b);
      }
    }
    const closed: [Way, number, number, number, number][] = [
      [0, PATH_HALF, edge, -PATH_HALF, PATH_HALF],
      [-1, -PATH_HALF, PATH_HALF, -edge, -PATH_HALF],
      [1, -PATH_HALF, PATH_HALF, PATH_HALF, edge],
    ];
    for (const [way, s0, s1, lat0, lat1] of closed) {
      if (ways.includes(way)) continue;
      const b = new Builder(cam, `w${j.id}.${way}`);
      prism(b, cam, j, s0, s1, lat0, lat1, 0, wallHeight, fill, 0.04);
      push(`wall-${j.id}-${way}`, at(j, (s0 + s1) / 2, (lat0 + lat1) / 2, 0), b);
    }
    if (!j.ahead) {
      // Behind you, the sides of the path you came by.
      for (const side of [-1, 1] as const) {
        const b = new Builder(cam, `b${j.id}.${side}`);
        prism(b, cam, j, -STUB, -PATH_HALF, Math.min(side * PATH_HALF, side * edge), Math.max(side * PATH_HALF, side * edge), 0, wallHeight, fill);
        push(`back-${j.id}-${side}`, at(j, -STUB / 2, side * edge, 0), b);
      }
    } else if (!ways.includes(0)) {
      const turns = ways.filter((way) => way !== 0);
      const sign = new Builder(cam, `s${j.id}`);
      signPrims(sign, cam, j, turns);
      push(`sign-${j.id}`, at(j, PATH_HALF - 0.3, 0, 0), sign);
      const mark = new Builder(cam, `l${j.id}`);
      landmarkPrims(mark, cam, j);
      push(`landmark-${j.id}`, at(j, edge + 2.5, 0, 0), mark);
    }
  }

  /** Puts a figure in the picture; false when it's too near the camera to draw. */
  const figure = (id: FigureId, p: Vec3): boolean => {
    const spot = cam.project(p);
    // A chaser the camera is passing over as it closes in on you isn't drawn: up that close they'd fill the board.
    if (spot.depth < (id === "player" ? NEAR + 0.4 : CHASER_NEAR)) return false;
    items.push({ key: `figure-${id}`, depth: orderOf(cam, p, 0), figure: id, spot: { x: spot.x, y: spot.y, scale: spot.scale, depth: spot.depth } });
    return true;
  };
  // In a pit you sink where you stand: the board shrinks you into it.
  figure("player", foot(Math.max(0, state.y)));
  const tags: ChaseScene["tags"] = [];
  for (const id of ["joshq", "joshk", "wilfred"] as const) {
    const { s, lat: l } = chaserAt(id);
    // A name only over a chaser who's drawn.
    if (figure(id, onPath(s, l)) && state.chaserGap < 6 && !hugging) {
      const head = cam.project(onPath(s, l, 2.0));
      if (head.depth > NEAR + 0.4 && head.y > 0) tags.push({ figure: id, x: head.x, y: head.y });
    }
  }
  items.sort((a, b) => b.depth - a.depth);
  return { sky, horizon, lawn: garden.lawn, treeline: cc.treeline, ground: ground.take(), items, tags, dusk: dusk * (1 - night), night };
};
