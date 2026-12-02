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
import { chase as cc, garden, mix, shade } from "./palette";
import {
  drawAheadAt,
  huggingOf,
  outsOf,
  pitFallenIn,
  headingDir,
  headingRight,
  pathHalf,
  segmentEnd,
  skyAt,
  speedAt,
  type ChaseState,
  type Exit,
  type Row,
  type Segment,
  worldAt,
  type ChaseWorld,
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

/** How high the thing you slide under stands: far above any jump (CHASE.jumpSpeed), so the only way is under. */
const OVERHEAD_REACH = 3.1;

/** A see-through sheet across the path, facing you: what you see the path through, above a slide's bar. */
const banner = (b: Builder, cam: ChaseCamera, frame: Frame, s: number, lat0: number, lat1: number, y0: number, y1: number) =>
  patch(b, cam, [at(frame, s, lat0, y1), at(frame, s, lat1, y1), at(frame, s, lat1, y0), at(frame, s, lat0, y0)], cc.slideBanner);

/** Ink round a box's near face, so it stands off what's behind it. */
const outline = (b: Builder, cam: ChaseCamera, frame: Frame, s: number, lat0: number, lat1: number, y0: number, y1: number) => {
  const corners = [at(frame, s, lat0, y1), at(frame, s, lat1, y1), at(frame, s, lat1, y0), at(frame, s, lat0, y0)];
  for (let i = 0; i < 4; i++) stroke(b, cam, corners[i], corners[(i + 1) % 4], 0.035, garden.ink);
};

/** A disc lying flat, as the ellipse the camera sees, whichever way the camera faces. */
const disc = (b: Builder, cam: ChaseCamera, centre: Vec3, r: number, fill: string, name: string) => {
  const c = cam.project(centre);
  if (c.depth < NEAR + r) return;
  const tilt = Math.abs(cam.forward[1]) + (cam.eye[1] - centre[1]) / Math.max(1, c.depth) / 2;
  // Keyed by what it's the shadow of, so the same view follows it from frame to frame.
  b.prims.push({ kind: "ellipse", key: `shadow-${name}`, cx: c.x, cy: c.y, rx: r * c.scale, ry: r * c.scale * Math.min(1, tilt), fill });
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

/** Which world a stretch is in: where it starts. */
export const worldOf = (seg: Pick<Segment, "from">): ChaseWorld => worldAt(seg.from);

/**
 * Each world's look: its paving and the tiles laid over it, the ground
 * beyond, what stands at the path's sides (and how tall), the low pieces
 * between the tall ones, and how many of those there are.
 */
const LOOK: Record<ChaseWorld, { pave: string; tile: string; ground: string; side: string; height: number; low: string; lowShare: number }> = {
  garden: { pave: garden.pave, tile: garden.stone, ground: garden.lawn, side: garden.hedge, height: 1.9, low: cc.boxHedge, lowShare: 0.45 },
  forest: { pave: cc.forestPath, tile: cc.forestTile, ground: cc.forestFloor, side: cc.undergrowth, height: 2.2, low: cc.fern, lowShare: 0.3 },
  // The farm's sides are post-and-rail fences you see the paddocks through.
  farm: { pave: cc.farmPath, tile: cc.farmTile, ground: cc.paddock, side: cc.rail, height: 1.0, low: cc.rail, lowShare: 1 },
};

/** The zone's paving as it comes up to a corner: warmer and warmer, then green (and darker) for the perfect stretch. */
/** How wide a stream's banks are, either side of its water. */
const STREAM_BANK = 0.3;

/** Clumps of woods (and barns) along the horizon. */
const SKYLINE = 14;

/** The ground beyond the path at a distance run: each world's, blending into the next's over the last stretch before it. */
const groundAt = (distance: number) => {
  const { span } = CHASE.worlds;
  const into = (distance % span) / span;
  const blend = clamp01((into - 0.9) / 0.1);
  return mix(LOOK[worldAt(distance)].ground, LOOK[worldAt(distance + span)].ground, blend);
};

/** How many bands the zone warms through before the perfect stretch. */
const ZONE_BANDS = 3;
const zoneTone = (world: ChaseWorld, band: number) => mix(LOOK[world].pave, cc.zoneWarm, 0.3 + band * 0.25);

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
type JunctionView = Frame & { id: number; depth: number; from: number; exits: readonly Exit[]; ahead: boolean };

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
    junctions.push({ id: passed.id, depth: passed.depth, from: passed.from, x: passed.x, z: passed.z, heading: passed.heading, exits: passed.exits, ahead: false });
    for (const other of passed.others) stretches.push({ seg: other, lo: PATH_HALF, hi: Math.min(STUB, other.length - PATH_HALF), current: false });
  }
  const walk = (seg: Segment, from: number, budget: number, current: boolean) => {
    const start = seg.id === 0 ? -START_BACK : PATH_HALF;
    const lo = current ? Math.max(start, state.s - BEHIND) : start;
    const reach = from + budget;
    stretches.push({ seg, lo, hi: Math.min(seg.length - PATH_HALF, reach), current });
    if (reach < seg.length - PATH_HALF) return;
    const end = segmentEnd(seg);
    junctions.push({ id: seg.id, depth: seg.depth, from: seg.from, x: end.x, z: end.z, heading: seg.heading, exits: seg.exits, ahead: true });
    const left = budget - (seg.length - from);
    if (left <= PATH_HALF) return;
    for (const out of outsOf(seg)) walk(out, 0, left, false);
  };
  walk(seg0, state.s, drawAheadAt(speedAt(state.distance)), true);
  return { stretches, junctions, seg0 };
};

/** The ids of every segment in view ahead, and the segments: for the tests, which check the world ahead never changes. */
export const segmentsInView = (state: ChaseState): Segment[] => layout(state).stretches.filter((st) => st.lo < st.hi).map((st) => st.seg);

/** Trees, flower beds and the Cafe's tables behind the hedges, clear of the junctions at each end. */
type SceneryKind = "tree" | "pine" | "cow" | "chicken" | "bale";

type SceneryItem = { s: number; lat: number; kind: SceneryKind; n: number };
const sceneries = new WeakMap<Segment, readonly SceneryItem[]>();
const archSpots = new WeakMap<Segment, readonly number[]>();

/** A stretch's scenery, worked out once: it's a pure function of the stretch. */
const sceneryOf = (seg: Segment): readonly SceneryItem[] => {
  let out = sceneries.get(seg);
  if (!out) {
    out = layScenery(seg);
    sceneries.set(seg, out);
  }
  return out;
};

const layScenery = (seg: Segment) => {
  const out: SceneryItem[] = [];
  const world = worldOf(seg);
  const from = seg.id === 0 ? -START_BACK + 2 : SWING_CLEAR;
  // The forest is thick with trees; the farm's paddocks have cows, chickens and hay, a tree here and there.
  const every = world === "forest" ? TREE_EVERY * 0.6 : TREE_EVERY;
  for (const side of [-1, 1] as const) {
    for (let i = 0; ; i++) {
      const s = from + i * every + hash(seg.id, i * 2 + side) * 4;
      if (s > seg.length - SWING_CLEAR) break;
      const r = hash(seg.id + 17, i * 2 + side);
      const kind: SceneryKind =
        world === "forest" ? (r < 0.55 ? "pine" : "tree") : world === "farm" ? (r < 0.4 ? "cow" : r < 0.75 ? "chicken" : r < 0.88 ? "bale" : "tree") : "tree";
      const near = kind === "chicken" ? 0.9 : kind === "cow" ? 2.2 : 1.3;
      out.push({ s, lat: side * (PATH_HALF + HEDGE_WIDTH + near + r * 1.6), kind, n: i * 2 + (side > 0 ? 1 : 0) });
      // Chickens keep together.
      if (kind === "chicken") out.push({ s: s + 0.9, lat: side * (PATH_HALF + HEDGE_WIDTH + near + 0.6 + r * 1.6), kind, n: i * 2 + 100 + (side > 0 ? 1 : 0) });
    }
  }
  return out;
};

/** Where a segment's rose arches stand over the path, worked out once per stretch. */
const archesOf = (seg: Segment): readonly number[] => {
  let out = archSpots.get(seg);
  if (!out) {
    out = layArches(seg);
    archSpots.set(seg, out);
  }
  return out;
};

/** One every so often, never in a turn zone or near a junction. */
const layArches = (seg: Segment) => {
  const out: number[] = [];
  // Rose arches are the Garden's.
  if (worldOf(seg) !== "garden") return out;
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
const rowGround = (b: Builder, cam: ChaseCamera, seg: Segment, row: Row, time: number, calm: boolean) => {
  const s0 = row.s;
  const s1 = row.s + row.length;
  if (row.kind === "gap") {
    // A stream, in every world: deep blue between dark earth banks with pale
    // lips, white water along both edges and highlights running across it.
    // Blue and white, where a pit is dark brown, so the two never look alike.
    const wide = PATH_HALF + HEDGE_WIDTH + 0.8;
    const bank = STREAM_BANK;
    strip(b, cam, seg, s0 - bank - 0.12, s1 + bank + 0.12, -wide, wide, cc.bankLip, 0.009);
    strip(b, cam, seg, s0 - bank, s1 + bank, -wide, wide, cc.bank, 0.01);
    strip(b, cam, seg, s0, s1, -wide, wide, cc.streamDeep, 0.012);
    strip(b, cam, seg, s0 + row.length * 0.25, s0 + row.length * 0.75, -wide, wide, cc.stream, 0.013);
    for (const edge of [s0, s1 - 0.16]) strip(b, cam, seg, edge, edge + 0.16, -wide, wide, cc.streamFoam, 0.014);
    // Highlights across the water: still with the motion saver on.
    const flow = calm ? 0.35 : (time * 0.9) % 1;
    for (let k = 0; k < 3; k++) {
      const t = (flow + k / 3) % 1;
      const lat = -wide + t * wide * 2;
      const along = s0 + row.length * (0.3 + 0.2 * k);
      strip(b, cam, seg, along, along + 0.12, lat, Math.min(wide, lat + 1.1), cc.streamFoam, 0.015);
    }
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

/** A wall row by world: a hedge block in the garden, a pile of logs in the forest, a stack of hay bales on the farm. */
const wallPrims = (b: Builder, cam: ChaseCamera, seg: Segment, s0: number, s1: number, mid: number) => {
  const { height } = CHASE.obstacles.wall;
  const left = mid - LANE / 2 + 0.04;
  const right = mid + LANE / 2 - 0.04;
  const world = worldOf(seg);
  if (world === "forest") {
    // Logs stacked three, two, one, their cut ends toward you.
    const r = height / 6;
    [[-2, 0], [0, 0], [2, 0], [-1, 1], [1, 1], [0, 2]].forEach(([k, level]) => {
      const lat = mid + (k * (right - left)) / 6;
      const y = r + level * r * 1.8;
      prism(b, cam, seg, s0, s1, lat - r, lat + r, y - r, y + r, cc.log, 0.03);
      const end = cam.project(at(seg, s0 - 0.01, lat, y));
      if (end.depth > NEAR + r) b.prims.push({ kind: "ellipse", key: `${b.prims.length}-l`, cx: end.x, cy: end.y, rx: r * 0.9 * end.scale, ry: r * 0.9 * end.scale, fill: cc.logEnd, ink: Math.max(1, 0.03 * end.scale), inkColour: garden.ink });
    });
  } else if (world === "farm") {
    // Two bales and one on top.
    prism(b, cam, seg, s0, s1, left, mid, 0, height * 0.5, cc.hay, 0.03);
    prism(b, cam, seg, s0, s1, mid, right, 0, height * 0.5, cc.hay, 0.03);
    prism(b, cam, seg, s0 + 0.05, s1 - 0.05, left + 0.2, right - 0.2, height * 0.5, height, cc.hayLight, 0.03);
  } else {
    prism(b, cam, seg, s0, s1, left, right, 0, height, garden.hedge, 0.045);
  }
};

const rowPrims = (b: Builder, cam: ChaseCamera, seg: Segment, row: Row) => {
  const s0 = row.s;
  const s1 = row.s + row.length;
  if (row.kind === "wall") {
    row.lanes.forEach((filled, i) => {
      if (filled) wallPrims(b, cam, seg, s0, s1, (i - 1) * LANE);
    });
  } else if (row.kind === "fence") {
    // Something to jump: it stands off the path by its cast shadow, inked
    // edges, and a bold top in a colour the scenery around it doesn't use.
    const { height } = CHASE.obstacles.fence;
    const world = worldOf(seg);
    row.lanes.forEach((filled, i) => {
      if (!filled) return;
      const mid = (i - 1) * LANE;
      const left = mid - LANE / 2 + 0.06;
      const right = mid + LANE / 2 - 0.06;
      patch(b, cam, [at(seg, s0 - 0.1, left, 0.012), at(seg, s0 - 0.1, right, 0.012), at(seg, s1 + 0.45, right, 0.012), at(seg, s1 + 0.45, left, 0.012)], cc.obstacleShadow);
      if (world === "forest") {
        // A fallen log across the lane, its cut end pale.
        prism(b, cam, seg, s0, s1, left - 0.06, right + 0.06, 0, height * 0.85, cc.jumpLog, 0.05);
        outline(b, cam, seg, s0, left - 0.06, right + 0.06, 0, height * 0.85);
        return;
      }
      if (world === "farm") {
        // A water trough with a red rim.
        prism(b, cam, seg, s0, s1, left, right, 0, height - 0.1, cc.trough, 0.04);
        prism(b, cam, seg, s0 - 0.03, s1 + 0.03, left - 0.03, right + 0.03, height - 0.1, height, cc.jumpRail, 0.05);
        prism(b, cam, seg, s0 + 0.04, s1 - 0.04, left + 0.06, right - 0.06, height - 0.02, height, cc.stream);
        outline(b, cam, seg, s0 - 0.03, left, right, 0, height);
        return;
      }
      // The garden: white pickets under a red-and-white pole, as a show jump.
      for (let k = 0; k < 4; k++) {
        const x = left + ((right - left) * (k + 0.5)) / 4;
        prism(b, cam, seg, s0, s1, x - 0.06, x + 0.06, 0, height - 0.1, cc.picket, 0.04);
        outline(b, cam, seg, s0, x - 0.06, x + 0.06, 0, height - 0.1);
      }
      const bands = 4;
      for (let k = 0; k < bands; k++) {
        const a = left + ((right - left) * k) / bands;
        const z = left + ((right - left) * (k + 1)) / bands;
        prism(b, cam, seg, s0 - 0.03, s1 + 0.03, a, z, height - 0.12, height, k % 2 ? cc.picket : cc.jumpRail, 0.05, [true, true]);
      }
      outline(b, cam, seg, s0 - 0.03, left, right, height - 0.12, height);
    });
  } else if (row.kind === "branch") {
    // Something to slide under, never to jump: it stands far above the
    // runner, from the bar at head height up, and the gap under it is lit.
    const { bottom, top } = CHASE.obstacles.branch;
    const world = worldOf(seg);
    patch(b, cam, [at(seg, s0 - 0.5, -PATH_HALF, 0.012), at(seg, s0 - 0.5, PATH_HALF, 0.012), at(seg, s1 + 0.5, PATH_HALF, 0.012), at(seg, s1 + 0.5, -PATH_HALF, 0.012)], cc.slideGap);
    const post = (side: -1 | 1, fill: string) => {
      const x = side * (PATH_HALF + 0.08);
      prism(b, cam, seg, s0, s1, x - 0.12, x + 0.12, 0, OVERHEAD_REACH, fill, 0.05);
      outline(b, cam, seg, s0, x - 0.12, x + 0.12, 0, OVERHEAD_REACH);
    };
    if (world === "forest") {
      // A fallen tree lodged high between two trunks, its leaves hanging down to the bar.
      post(-1, garden.trunk);
      post(1, garden.trunk);
      prism(b, cam, seg, s0, s1, -PATH_HALF - 0.4, PATH_HALF + 0.4, bottom, top, cc.jumpLog, 0.05);
      outline(b, cam, seg, s0, -PATH_HALF - 0.4, PATH_HALF + 0.4, bottom, top);
      banner(b, cam, seg, (s0 + s1) / 2, -PATH_HALF - 0.2, PATH_HALF + 0.2, top, OVERHEAD_REACH - 0.4);
      for (let k = 0; k < 6; k++) {
        const leaf = at(seg, (s0 + s1) / 2, -PATH_HALF + (k * PATH_HALF * 2) / 5, OVERHEAD_REACH - 0.25);
        if (inFront(cam, [leaf], 0.3)) b.ball(leaf, 0.42, k % 2 ? garden.canopyLight : garden.leaves, { ink: 0.03, squashY: 0.7 });
      }
      return;
    }
    // The garden's rose arch and the farm's gate, both raised high: tall
    // posts, a crossbar at the top, a banner between, the bar at head height.
    const farm = world === "farm";
    const fill = farm ? cc.rail : cc.arch;
    post(-1, fill);
    post(1, fill);
    prism(b, cam, seg, s0, s1, -PATH_HALF - 0.3, PATH_HALF + 0.3, OVERHEAD_REACH - 0.3, OVERHEAD_REACH, fill, 0.05);
    banner(b, cam, seg, (s0 + s1) / 2, -PATH_HALF, PATH_HALF, top, OVERHEAD_REACH - 0.3);
    prism(b, cam, seg, s0, s1, -PATH_HALF - 0.3, PATH_HALF + 0.3, bottom, top, cc.jumpRail, 0.05);
    outline(b, cam, seg, s0, -PATH_HALF - 0.3, PATH_HALF + 0.3, bottom, top);
    outline(b, cam, seg, s0, -PATH_HALF - 0.3, PATH_HALF + 0.3, OVERHEAD_REACH - 0.3, OVERHEAD_REACH);
    if (!farm) {
      for (let k = 0; k <= 4; k++) {
        const c = cam.project(at(seg, (s0 + s1) / 2, -PATH_HALF + (k * PATH_HALF) / 2, OVERHEAD_REACH + 0.08));
        if (c.depth > NEAR + 0.4) b.prims.push({ kind: "ellipse", key: `${b.prims.length}-r`, cx: c.x, cy: c.y, rx: 0.34 * c.scale, ry: 0.24 * c.scale, fill: k % 2 ? cc.archRose : cc.archLeaf });
      }
    }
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

/** Below this many pixels across, a trunk (or a bale) is one flat shape: its rims, lit side and ink can't be seen. */
const TRUNK_DETAIL = 7;

/** A trunk: the Builder's lit, inked cylinder up close, one quad far off. */
const trunk = (b: Builder, cam: ChaseCamera, x: number, z: number, y0: number, y1: number, rBottom: number, rTop: number, fill: string, ink = true) => {
  const foot = cam.project([x, y0, z]);
  if (rBottom * 2 * foot.scale >= TRUNK_DETAIL) {
    b.cylinder(x, z, y0, y1, rBottom, rTop, fill, { ink });
    return;
  }
  const top = cam.project([x, y1, z]);
  b.prims.push({
    kind: "quad",
    key: `${b.prims.length}-k`,
    pts: [
      { x: top.x - rTop * top.scale, y: top.y },
      { x: top.x + rTop * top.scale, y: top.y },
      { x: foot.x + rBottom * foot.scale, y: foot.y },
      { x: foot.x - rBottom * foot.scale, y: foot.y },
    ],
    fill: shade(fill, -0.04),
  });
};

const sceneryPrims = (b: Builder, cam: ChaseCamera, seg: Segment, item: SceneryItem, time: number, calm: boolean) => {
  const [x, , z] = at(seg, item.s, item.lat, 0);
  // All of it, crown too: the camera tips down, so a crown is nearer it than the foot of its trunk.
  if (!inFront(cam, [[x, 0, z], [x, 4.4, z]], 1.6)) return;
  const blob = (p: Vec3, rx: number, ry: number, fill: string) => {
    const c = cam.project(p);
    if (c.depth > NEAR + rx) b.prims.push({ kind: "ellipse", key: `${b.prims.length}-n`, cx: c.x, cy: c.y, rx: rx * c.scale, ry: ry * c.scale, fill });
  };
  // A little life, unless the World's motion saver (or the phone's Reduce Motion) is on: heads bob, beaks peck.
  const beat = calm ? 0 : Math.sin(time * 2.2 + item.n * 1.7);
  if (item.kind === "cow") {
    const [dx, dz] = headingDir(seg.heading);
    const head: Vec3 = [x + dx * 0.95, 0.95 + Math.max(0, beat) * -0.35, z + dz * 0.95];
    for (const leg of [-0.5, 0.5]) stroke(b, cam, [x + dx * leg, 0, z + dz * leg], [x + dx * leg, 0.6, z + dz * leg], 0.12, garden.ink);
    blob([x, 0.95, z], 0.85, 0.48, cc.cowWhite);
    blob([x - dx * 0.2, 1.05, z - dz * 0.2], 0.3, 0.22, cc.cowPatch);
    blob(head, 0.32, 0.28, cc.cowWhite);
    blob([head[0], head[1] - 0.12, head[2]], 0.18, 0.12, cc.cowNose);
    return;
  }
  if (item.kind === "chicken") {
    const peck = Math.max(0, beat) * 0.12;
    blob([x, 0.28, z], 0.26, 0.2, cc.chicken);
    blob([x + 0.18, 0.42 - peck, z], 0.13, 0.12, cc.chicken);
    blob([x + 0.2, 0.53 - peck, z], 0.05, 0.05, cc.comb);
    return;
  }
  if (item.kind === "bale") {
    trunk(b, cam, x, z, 0, 0.9, 0.6, 0.6, cc.hay);
    return;
  }
  if (item.kind === "pine") {
    const size = 0.9 + hash(seg.id, item.n + 50) * 0.6;
    trunk(b, cam, x, z, 0, 1.0 * size, 0.18 * size, 0.14 * size, garden.trunk, false);
    blob([x, 1.7 * size, z], 1.0 * size, 1.1 * size, cc.pine);
    blob([x, 2.8 * size, z], 0.7 * size, 0.9 * size, cc.pineLight);
    return;
  }
  if (item.kind === "tree") {
    const size = 0.95 + hash(seg.id, item.n + 50) * 0.5;
    trunk(b, cam, x, z, 0, 1.9 * size, 0.2 * size, 0.15 * size, garden.trunk, false);
    b.ball([x, 2.6 * size, z], 1.25 * size, garden.canopy, { ink: 0.06 });
    // Far off, one ball reads as a tree; the second is only worth its cost up close.
    if (cam.project([x, 0, z]).depth < FAR_DETAIL) b.ball([x + 0.5 * size, 3.3 * size, z], 0.75 * size, garden.canopyLight, { ink: 0.05 });
  }
};

/**
 * Whether a piece of a path's side is low: a box hedge, ferns or the farm's
 * fence you see out over, between the tall stretches. Never next to a
 * junction, where the tall sides close in round the corner (except the
 * farm's, which are all low).
 */
const lowPiece = (seg: Segment, side: -1 | 1, piece: number, pieces: number) => {
  const { lowShare } = LOOK[worldOf(seg)];
  return lowShare >= 1 || (piece > 0 && piece < pieces - 1 && hash(seg.id * 3 + side, piece * 7 + 1) < lowShare);
};

/** A piece of what stands at a side of the path: a hedge, the forest's undergrowth, or the farm's fence. */
const sidePrims = (b: Builder, cam: ChaseCamera, seg: Segment, side: -1 | 1, s0: number, s1: number, piece: number, pieces: number) => {
  const inner = side * PATH_HALF;
  const outer = side * (PATH_HALF + HEDGE_WIDTH);
  const world = worldOf(seg);
  const look = LOOK[world];
  if (world === "farm") {
    // Post and rail: posts on the piece's own grid, two rails along, the paddock seen between.
    const lat = side * (PATH_HALF + 0.15);
    for (let s = Math.ceil(s0 / 3) * 3; s < s1; s += 3) {
      // A post a couple of pixels wide is a line: its three faces can't be told apart.
      const foot = at(seg, s, lat, 0);
      if (0.16 * cam.project(foot).scale < 3) stroke(b, cam, foot, at(seg, s, lat, look.height), 0.16, cc.post);
      else prism(b, cam, seg, s - 0.08, s + 0.08, lat - 0.08, lat + 0.08, 0, look.height, cc.post);
    }
    for (const y of [0.45, 0.82]) prism(b, cam, seg, s0, s1, lat - 0.04, lat + 0.04, y, y + 0.1, look.side, 0, false);
    return;
  }
  const low = lowPiece(seg, side, piece, pieces);
  const fill = low ? look.low : look.side;
  const height = low ? LOW_SIDE : look.height;
  // Each piece runs into the next and into the gate posts, so it has no ends of its own to draw,
  // except a tall piece's end where a low one starts.
  const caps = low ? false : ([lowPiece(seg, side, piece - 1, pieces), lowPiece(seg, side, piece + 1, pieces)] as const);
  prism(b, cam, seg, s0, s1, Math.min(inner, outer), Math.max(inner, outer), 0, height, fill, 0, caps);
  // Its top edge inked as a thin band on the face, not a stroke: it narrows with distance the way the
  // hedge does and runs on unbroken from piece to piece, where strokes of different widths would step.
  // Far off it's thinner than a hairline, and the hedge's own edge reads without it.
  if (INK_BAND * cam.project(at(seg, s0, inner, height)).scale >= 0.35) {
    patch(b, cam, [at(seg, s0, inner, height), at(seg, s1, inner, height), at(seg, s1, inner, height - INK_BAND), at(seg, s0, inner, height - INK_BAND)], garden.ink);
  }
  // Along it, on the piece's own grid so nothing slides as you run: flowers in the garden, berries in the forest.
  const base = Math.floor(s0 / 4) * 4;
  const dots = world === "forest" ? cc.berries : garden.blooms;
  for (let s = base + 2; s < s1; s += 4) {
    if (s < s0) continue;
    const n = Math.round(s / 4) + piece;
    const colour = dots[((n % dots.length) + dots.length) % dots.length];
    const p = low ? at(seg, s, (inner + outer) / 2, height + 0.12) : at(seg, s, inner - side * 0.02, 0.55 + hash(seg.id + side, n) * 0.9);
    const c = cam.project(p);
    const r = low ? 0.26 : 0.14;
    if (c.depth > NEAR + 0.3) b.prims.push({ kind: "ellipse", key: `${b.prims.length}-f`, cx: c.x, cy: c.y, rx: r * c.scale, ry: r * 0.7 * c.scale, fill: colour });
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

/** How tall a low side is. */
const LOW_SIDE = 0.65;

/** How deep the ink along a hedge's top edge is, in units. */
const INK_BAND = 0.035;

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
  // A barn on the farm; a shed in the garden. (The forest has only its big trees.)
  const farm = worldOf(j) === "farm";
  if (worldOf(j) === "forest") {
    const [x, , z] = at(j, s0 + 1.6, hash(j.id, 5) * 2 - 1, 0);
    b.cylinder(x, z, 0, 2.8, 0.42, 0.3, garden.trunk);
    b.ball([x, 3.0, z], 2.0, cc.pine, { ink: 0.07 });
    b.ball([x, 4.6, z], 1.4, cc.pineLight, { ink: 0.06 });
    return;
  }
  const half = 3.2;
  const wall = 2.9;
  const front = (lat: number, y: number) => at(j, s0, lat, y);
  b.face([front(-half, wall), front(half, wall), front(half, 0), front(-half, 0)], farm ? cc.barn : cc.shedWall);
  // The roof slopes back from the eaves to its ridge.
  const ridge = (lat: number) => at(j, s0 + 2.2, lat, wall + 1.5);
  b.face([ridge(-half - 0.3), ridge(half + 0.3), front(half + 0.4, wall - 0.1), front(-half - 0.4, wall - 0.1)], farm ? cc.barnRoof : cc.shedRoof);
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

/** Shapes this far off the board's edges are still drawn (an ink line, a lap), so nothing pops at the edge. */
const CULL_MARGIN = 4;
/** A ball smaller than this (its radius, in pixels) is drawn flat, without its lit side; smaller again, without ink. */
const RAMP_FROM = 7;
const INK_FROM = 3;

/**
 * The shapes worth a view on a board `width` wide and `bottom` tall: none
 * wholly off it, none too small to see, and small balls drawn plainer. Every
 * shape is a native view, redrawn every frame, so this is most of what keeps
 * a frame cheap.
 */
const visible = (prims: Prim[], width: number, bottom: number): Prim[] => {
  const out: Prim[] = [];
  for (const prim of prims) {
    let x0: number;
    let x1: number;
    let y0: number;
    let y1: number;
    if (prim.kind === "ellipse") {
      x0 = prim.cx - prim.rx;
      x1 = prim.cx + prim.rx;
      y0 = prim.cy - prim.ry;
      y1 = prim.cy + prim.ry;
    } else if (prim.kind === "line") {
      x0 = Math.min(prim.a.x, prim.b.x) - prim.width;
      x1 = Math.max(prim.a.x, prim.b.x) + prim.width;
      y0 = Math.min(prim.a.y, prim.b.y) - prim.width;
      y1 = Math.max(prim.a.y, prim.b.y) + prim.width;
    } else {
      x0 = x1 = prim.pts[0].x;
      y0 = y1 = prim.pts[0].y;
      for (const p of prim.pts) {
        if (p.x < x0) x0 = p.x;
        else if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y;
        else if (p.y > y1) y1 = p.y;
      }
    }
    if (x1 < -CULL_MARGIN || y1 < -CULL_MARGIN || x0 > width + CULL_MARGIN || y0 > bottom + CULL_MARGIN) continue;
    if (x1 - x0 < 0.6 && y1 - y0 < 0.6) continue;
    // A dot under two pixels across (a far flower, a berry) isn't worth its view.
    if (prim.kind === "ellipse" && prim.rx < 1) continue;
    if (prim.kind === "ellipse" && (prim.ramp || prim.ink) && prim.rx < RAMP_FROM) {
      out.push({ ...prim, ramp: false, ink: prim.rx < INK_FROM ? undefined : prim.ink });
      continue;
    }
    out.push(prim);
  }
  return out;
};

/** Strokes stay hairlines up close: an outline a hand's width wide reads as a stripe, not a line. */
const MAX_INK = 3.5;
/** Shapes that meet are laid to overlap by this much, so no hairline of what's behind shows between them. */
const LAP = 0.08;

/**
 * Everything to draw for this moment of the run, on a board this size.
 * `calm` is the World's motion saver (or the phone's Reduce Motion): the
 * animals stand still.
 */
export const buildChaseScene = (state: ChaseState, width: number, height: number, calm = false, below = 0): ChaseScene => {
  const cam = cameraFor(state, width, height);
  // The picture reaches `below` past the board's foot, to the screen's bottom edge.
  const bottom = height + below;
  const { dusk, night } = skyAt(state.distance);
  const sky = mix(mix(garden.sky, cc.duskSky, dusk * (1 - night)), cc.nightSky, night);
  // The horizon: far away, level with the ground, the way the camera faces.
  const flat = Math.hypot(cam.forward[0], cam.forward[2]);
  const horizon = cam.project([cam.eye[0] + (cam.forward[0] / flat) * 1e5, 0, cam.eye[2] + (cam.forward[2] / flat) * 1e5]).y;
  const ground = new Builder(cam, "ground");
  // Clouds, which stay put in the sky as the camera turns under them.
  // The skyline: woods, and a barn here and there, along the horizon. They
  // stay put as the camera turns under them, like the clouds.
  for (let n = 0; n < SKYLINE; n++) {
    const across = (((n / SKYLINE + 0.03 - state.camHeading * 0.25) % 1) + 1) % 1;
    const cx = (across * 1.6 - 0.3) * width;
    if (cx < -width * 0.2 || cx > width * 1.2) continue;
    if (n % 5 === 2) {
      // A barn.
      const w = width * 0.05;
      const h = w * 0.8;
      ground.prims.push({ kind: "quad", key: `barn-${n}`, pts: [{ x: cx - w, y: horizon - h }, { x: cx + w, y: horizon - h }, { x: cx + w, y: horizon + 1 }, { x: cx - w, y: horizon + 1 }], fill: cc.barn });
      ground.prims.push({ kind: "quad", key: `barn-roof-${n}`, pts: [{ x: cx - w * 1.15, y: horizon - h }, { x: cx, y: horizon - h * 1.7 }, { x: cx + 0.01, y: horizon - h * 1.7 }, { x: cx + w * 1.15, y: horizon - h }], fill: cc.barnRoof });
      continue;
    }
    const r = width * (0.07 + 0.03 * ((n * 7) % 3));
    ground.prims.push({ kind: "ellipse", key: `wood-${n}`, cx, cy: horizon - r * 0.15, rx: r, ry: r * 0.42, fill: n % 2 ? cc.pine : cc.treeline });
  }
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
    const prims = visible(b.take(), width, bottom);
    if (prims.length) items.push({ key, depth, prims });
  };

  // A stone apron under each junction's gate posts and out past them, so the
  // camera, swinging round over a corner, looks down on stone and not lawn.
  const apron = PATH_HALF + HEDGE_WIDTH + CHASE_CAMERA.close.back + 1;
  for (const j of junctions) strip(ground, cam, j, -apron, apron, -apron, apron, garden.stone, 0.003);
  // The ground, far stretches first: paving, the junctions' squares, zones, streams and pits.
  for (const { seg, lo, hi } of [...stretches].reverse()) {
    // Paving: one unbroken strip for the path, then the turn zone in bands
    // that warm as the corner nears and the perfect stretch in green, each
    // lapping the last, then every other tile laid over it a shade darker.
    // No two shapes meet edge to edge, so there are no seams. No arrows, no
    // line: the colour is the cue.
    const look = LOOK[worldOf(seg)];
    const zoneFrom = seg.length - seg.zone;
    const cleanFrom = seg.length - seg.clean;
    const band = (cleanFrom - zoneFrom) / ZONE_BANDS;
    const cuts = [zoneFrom, ...Array.from({ length: ZONE_BANDS - 1 }, (_, k) => zoneFrom + band * (k + 1)), cleanFrom];
    const toneAt = (mid: number) => {
      if (mid >= cleanFrom) return cc.clean;
      if (mid < zoneFrom) return look.pave;
      return zoneTone(worldOf(seg), Math.min(ZONE_BANDS - 1, Math.floor((mid - zoneFrom) / band)));
    };
    strip(ground, cam, seg, lo - LAP, hi + LAP, -PATH_HALF, PATH_HALF, look.pave, 0.004);
    cuts.forEach((cut, k) => {
      if (hi > cut) strip(ground, cam, seg, Math.max(lo - LAP, cut), hi + LAP, -PATH_HALF, PATH_HALF, k === cuts.length - 1 ? cc.clean : zoneTone(worldOf(seg), k), 0.005 + k * 0.0003);
    });
    for (let s = Math.floor(lo / (TILE * 2)) * TILE * 2; s < hi; s += TILE * 2) {
      const from = Math.max(lo, s);
      const to = Math.min(hi, s + TILE);
      if (to <= from) continue;
      // A far tile is a sliver a pixel or two deep: the paving under it reads the same without it.
      if (Math.abs(cam.project(at(seg, from, 0)).y - cam.project(at(seg, to, 0)).y) < 1.5 && cam.project(at(seg, from, 0)).depth > NEAR) continue;
      // A tile a band starts in is cut there, so each colour's edge is where the rule's is.
      const edges = [from, ...cuts.filter((c) => c > from && c < to), to];
      for (let k = 0; k + 1 < edges.length; k++) {
        const mid = (edges[k] + edges[k + 1]) / 2;
        const tone = toneAt(mid);
        strip(ground, cam, seg, edges[k], edges[k + 1], -PATH_HALF, PATH_HALF, tone === look.pave ? look.tile : tone === cc.clean ? cc.cleanAlt : shade(tone, -0.05), 0.007);
      }
    }
    for (const row of seg.rows) {
      if (row.s + row.length < lo || row.s > hi) continue;
      rowGround(ground, cam, seg, row, state.time, calm);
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
  if (!sunk) disc(ground, cam, foot(0.02), 0.45 * (1 - Math.min(0.5, state.y / 3)), garden.shadow, "player");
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
    disc(ground, cam, onPath(s, l, 0.02), 0.42, garden.shadow, id);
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
      sceneryPrims(b, cam, seg, item, state.time, calm);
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
    const { side: fill, height: wallHeight } = LOOK[worldOf(j)];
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
  return { sky, horizon, lawn: groundAt(state.distance), treeline: worldAt(state.distance) === "forest" ? cc.pine : cc.treeline, ground: visible(ground.take(), width, bottom), items, tags, dusk: dusk * (1 - night), night };
};
