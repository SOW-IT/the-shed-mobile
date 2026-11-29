// Garden Dash: an endless run down the World's garden paths with Josh Kim,
// Wilfred Teh and Josh Quek on your heels. The path is a chain of straight
// segments joined by corners; each segment has rows of obstacles across its
// three lanes and lines of coins. Everything here is pure: a step takes a
// state and returns the next, so the tests can replay a run.

import { LOOK_VERSION, type Look } from "../../../shared/world";
import { between, random } from "./random";
import { CHASE, type ChaseLane } from "./chaseTuning";

/**
 * Who you run as when you pick Original: a Shed runner in the Garden's
 * terracotta and forest, in a cap.
 */
export const ORIGINAL_RUNNER: Look = {
  v: LOOK_VERSION,
  skin: 1,
  hair: 0,
  hairColour: 3,
  shirt: 0,
  hat: 1,
  face: 0,
  eyes: 1,
  brows: 1,
  nose: 1,
  mouth: 1,
  blush: 1,
  height: 2,
  build: 2,
  outfit: 0,
  pants: 2,
  pantsColour: 1,
  favourite: 6,
};

export type RowKind = "gap" | "branch" | "wall" | "fence";
export type Turn = -1 | 1;
export type Swipe = "left" | "right" | "up" | "down";

/** A row of obstacles across the path, from `s` to `s + length` along its segment. */
export type Row = {
  id: number;
  s: number;
  length: number;
  kind: RowKind;
  /** Which lanes (left, middle, right) it fills. A gap and a branch fill all three. */
  lanes: readonly [boolean, boolean, boolean];
};

export type Coin = { id: number; s: number; lane: ChaseLane; /** Height of its middle. */ y: number };

/**
 * A straight stretch of path. It starts at (x, z) facing `heading` quarter
 * turns (0 is away from the camera, toward -z; 1 is a right turn from there)
 * and ends in a corner that turns `turn`.
 */
export type Segment = {
  id: number;
  x: number;
  z: number;
  heading: number;
  length: number;
  turn: Turn;
  /** The way the corner into it turned: the side the path came in from. None for the first. */
  entry: Turn | 0;
  /** Total distance run where it starts, so speed along it is known in advance. */
  from: number;
  rows: readonly Row[];
  coins: readonly Coin[];
};

export type CrashKind = "gap" | "branch" | "wall" | "corner";

/** How a run ended: a crash, or a second stumble while they were on your heels. */
export type ChaseEnd = { kind: CrashKind | "stumble"; at: number; /** How far back the chasers were. */ from: number };

export type ChaseState = {
  seed: number;
  /** The segment you're on, then the ones ahead. */
  segments: readonly Segment[];
  /** Distance along the first segment. */
  s: number;
  /** Total distance run. */
  distance: number;
  /** The lane you're heading for, and where you are across the path, in lanes. */
  lane: ChaseLane;
  laneX: number;
  y: number;
  vy: number;
  slideFor: number;
  speed: number;
  coins: number;
  score: number;
  time: number;
  over: boolean;
  /** Set when you crash or are caught; the chasers close in, then the run is over. */
  end: ChaseEnd | null;
  /** A turn swiped in the window before a corner, made when you reach it. */
  turnQueued: Turn | 0;
  /** Until this time, a stumble means they catch you. */
  warnedUntil: number;
  /** When you last stumbled, for the drawing. */
  stumbledAt: number | null;
  /** How far behind you the chasers are. */
  chaserGap: number;
  /** Rows already tripped on, and coins already picked up. */
  hit: readonly number[];
  taken: readonly number[];
  /** The camera's heading, in quarter turns: it eases round a corner after you. */
  camHeading: number;
  /** Running frames: goes up by one a stride. */
  stride: number;
};

const SEGMENTS_AHEAD = 3;
const LANES = CHASE.lanes;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Speed at a distance run: from the start speed, rising toward the top and never past it. */
export const speedAt = (distance: number): number => {
  const { start, top, rise } = CHASE.speed;
  return start + (top - start) * (1 - Math.exp(-Math.max(0, distance) / rise));
};

export const airTime = () => (2 * CHASE.jumpSpeed) / CHASE.gravity;

/** How far before a corner it can be turned, at a speed. */
export const turnWindow = (speed: number) => speed * CHASE.turnSeconds + CHASE.turnExtra;

const cornerClear = (speed: number) => speed * CHASE.cornerClearSeconds + CHASE.cornerClearExtra;

/** The least distance between one row's start and the next, at a speed. */
export const rowSpacing = (speed: number) => speed * CHASE.rowSeconds + CHASE.rowExtra;

/** How hard the mix of obstacles is, from 0 at the start to 1. */
const hardness = (distance: number) => clamp(distance / 1200, 0, 1);

const KIND_WEIGHTS = (distance: number): [RowKind, number][] => {
  const h = hardness(distance);
  return [
    ["fence", 0.45 - 0.25 * h],
    ["wall", 0.45 - 0.15 * h],
    ["gap", 0.1 + 0.15 * h],
    ["branch", 0.25 * h],
  ];
};

const pickKind = (rng: { seed: number }, distance: number): RowKind => {
  const weights = KIND_WEIGHTS(distance);
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  let roll = random(rng) * total;
  for (const [kind, w] of weights) {
    roll -= w;
    if (roll < 0) return kind;
  }
  return weights[0][0];
};

const ALL: [boolean, boolean, boolean] = [true, true, true];

/** Lanes a wall fills: one or two, never all three. A fence fills one to three. */
const pickLanes = (rng: { seed: number }, kind: RowKind, distance: number): [boolean, boolean, boolean] => {
  if (kind === "gap" || kind === "branch") return ALL;
  const most = kind === "wall" ? 2 : 3;
  const count = random(rng) < 0.35 + 0.35 * hardness(distance) ? Math.min(most, 2 + (random(rng) < 0.4 ? 1 : 0)) : 1;
  const lanes: [boolean, boolean, boolean] = [false, false, false];
  const order = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random(rng) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < count; i++) lanes[order[i]] = true;
  return lanes;
};

/** Where a segment ends, which is where the next one starts. */
export const segmentEnd = (seg: Pick<Segment, "x" | "z" | "heading" | "length">) => {
  const [dx, dz] = headingDir(seg.heading);
  return { x: seg.x + dx * seg.length, z: seg.z + dz * seg.length };
};

/** The way a heading faces on the ground, and its right hand. */
export const headingDir = (heading: number): [number, number] => {
  const a = (heading * Math.PI) / 2;
  return [Math.sin(a), -Math.cos(a)];
};
export const headingRight = (heading: number): [number, number] => {
  const a = (heading * Math.PI) / 2;
  return [Math.cos(a), Math.sin(a)];
};

/** Lays out one segment: its length, corner, rows and coins. */
export const makeSegment = (rng: { seed: number }, id: number, prev: Segment | null): Segment => {
  const start = prev ? segmentEnd(prev) : { x: 0, z: 0 };
  const heading = prev ? prev.heading + prev.turn : 0;
  const from = prev ? prev.from + prev.length : 0;
  const { first, min, max } = CHASE.segment;
  const length = prev ? Math.round(between(rng, min, max) / 2) * 2 : first;
  const turn: Turn = random(rng) < 0.5 ? -1 : 1;
  const rows: Row[] = [];
  const coins: Coin[] = [];
  const endClear = length - cornerClear(speedAt(from + length));
  let cursor: number = prev ? CHASE.afterCorner : CHASE.runUp;
  let n = 0;
  while (true) {
    const kind = pickKind(rng, from + cursor);
    const rowLength = CHASE.obstacles[kind].length;
    if (cursor + rowLength > endClear) break;
    const row: Row = { id: id * 1000 + n++, s: cursor, length: rowLength, kind, lanes: pickLanes(rng, kind, from + cursor) };
    rows.push(row);
    const speed = speedAt(from + cursor);
    const next = cursor + rowSpacing(speed) + random(rng) * speed * CHASE.rowSpread;
    // Coins: a line in one lane between this row and the next, or an arc over a gap.
    const coinRoll = random(rng);
    if (kind === "gap" && coinRoll < 0.5) {
      for (let i = 0; i < 3; i++) {
        coins.push({ id: id * 1000 + n++, s: row.s + rowLength * (0.2 + 0.3 * i), lane: 0, y: 1.0 + (i === 1 ? 0.15 : 0) });
      }
    } else if (coinRoll < 0.6) {
      const lane = LANES[Math.floor(random(rng) * 3)];
      const count = Math.floor(between(rng, CHASE.coins.min, CHASE.coins.max + 1));
      const first = row.s + rowLength + 3;
      const last = Math.min(next - speedAt(from + next) * 0.7, endClear);
      for (let i = 0; i < count; i++) {
        const s = first + i * CHASE.coins.spacing;
        if (s > last) break;
        coins.push({ id: id * 1000 + n++, s, lane, y: CHASE.coins.lift });
      }
    }
    cursor = next;
  }
  return { id, x: start.x, z: start.z, heading, length, turn, entry: prev?.turn ?? 0, from, rows, coins };
};

const withSegmentsAhead = (state: ChaseState): ChaseState => {
  if (state.segments.length >= SEGMENTS_AHEAD) return state;
  const rng = { seed: state.seed };
  const segments = [...state.segments];
  while (segments.length < SEGMENTS_AHEAD) {
    const prev = segments[segments.length - 1] ?? null;
    segments.push(makeSegment(rng, prev ? prev.id + 1 : 0, prev));
  }
  return { ...state, seed: rng.seed, segments };
};

export const newChase = (seed: number): ChaseState =>
  withSegmentsAhead({
    seed,
    segments: [],
    s: 0,
    distance: 0,
    lane: 0,
    laneX: 0,
    y: 0,
    vy: 0,
    slideFor: 0,
    speed: speedAt(0),
    coins: 0,
    score: 0,
    time: 0,
    over: false,
    end: null,
    turnQueued: 0,
    warnedUntil: 0,
    stumbledAt: null,
    chaserGap: CHASE.chasers.close,
    hit: [],
    taken: [],
    camHeading: 0,
    stride: 0,
  });

const onGround = (state: ChaseState) => state.y <= 0 && state.vy <= 0;
const sliding = (state: ChaseState) => state.slideFor > 0;
const bodyHeight = (state: ChaseState) => (sliding(state) ? CHASE.slideHeight : CHASE.standHeight);

/** Lanes you're in: the one you're in, or both while changing between them. */
export const occupiedLanes = (laneX: number): boolean[] => LANES.map((lane) => Math.abs(laneX - lane) < CHASE.occupy);

export const inTurnWindow = (state: ChaseState) => {
  const seg = state.segments[0];
  return state.s >= seg.length - turnWindow(state.speed);
};

/** The chasers are close behind: a stumble now gets you caught. */
export const warned = (state: ChaseState) => state.time < state.warnedUntil;

/** A swipe, or its key. Ignored once you've crashed. */
export const swipe = (state: ChaseState, way: Swipe): ChaseState => {
  if (state.over || state.end) return state;
  if (way === "left" || way === "right") {
    const d: Turn = way === "left" ? -1 : 1;
    const seg = state.segments[0];
    if (inTurnWindow(state) && d === seg.turn && state.turnQueued === 0) return { ...state, turnQueued: d };
    const lane = clamp(state.lane + d, -1, 1) as ChaseLane;
    return lane === state.lane ? state : { ...state, lane };
  }
  if (way === "up") {
    if (!onGround(state)) return state;
    return { ...state, vy: CHASE.jumpSpeed, slideFor: 0 };
  }
  // Down: slide, or drop out of a jump into a slide.
  if (!onGround(state)) return { ...state, vy: Math.min(state.vy, -CHASE.fastFall), slideFor: CHASE.slideSeconds };
  return { ...state, slideFor: CHASE.slideSeconds };
};

/** Points for a run so far: one a unit, and each coin's points. */
const scoreOf = (distance: number, coins: number) => Math.floor(distance * CHASE.pointsPerUnit) + coins * CHASE.coins.points;

const crash = (state: ChaseState, kind: CrashKind | "stumble"): ChaseState => ({
  ...state,
  end: { kind, at: state.time, from: state.chaserGap },
  vy: 0,
  y: state.y,
  speed: 0,
  // The score for where you stopped, which may be part of a step past the last scored one.
  score: scoreOf(state.distance, state.coins),
});

/**
 * What the runner hits between two distances along the segment. A fence
 * trips you (a stumble); anything else is a crash.
 */
export const hitAt = (
  state: Pick<ChaseState, "laneX" | "y" | "slideFor" | "hit">,
  rows: readonly Row[],
  from: number,
  to: number
): { row: Row; kind: "crash" | "stumble" } | null => {
  const lanes = occupiedLanes(state.laneX);
  const top = state.y + (state.slideFor > 0 ? CHASE.slideHeight : CHASE.standHeight);
  for (const row of rows) {
    const end = row.s + row.length;
    if (row.kind === "gap") {
      const { forgive } = CHASE.obstacles.gap;
      if (state.y <= 0 && to > row.s + forgive && to < end - forgive) return { row, kind: "crash" };
      continue;
    }
    // Swept: anything between where you were and where you are.
    if (to + CHASE.half <= row.s || from - CHASE.half >= end) continue;
    const inLane = row.lanes.some((filled, i) => filled && lanes[i]);
    if (row.kind === "branch") {
      const { bottom, top: branchTop } = CHASE.obstacles.branch;
      if (top > bottom && state.y < branchTop) return { row, kind: "crash" };
    } else if (row.kind === "wall") {
      if (inLane && state.y < CHASE.obstacles.wall.height) return { row, kind: "crash" };
    } else if (inLane && state.y < CHASE.obstacles.fence.height && !state.hit.includes(row.id)) {
      return { row, kind: "stumble" };
    }
  }
  return null;
};

const approach = (value: number, target: number, rate: number, dt: number) =>
  value < target ? Math.min(target, value + rate * dt) : Math.max(target, value - rate * dt);

/** One step of the run. */
export const stepChase = (state: ChaseState, dt: number): ChaseState => {
  if (state.over) return state;
  const time = state.time + dt;
  const { chasers } = CHASE;
  if (state.end) {
    // They close in for the hug; the run is over when they reach you.
    // At a pace that reaches you a little before the end, so the hug shows.
    const chaserGap = approach(state.chaserGap, 0, Math.max(chasers.closeIn, state.end.from / (chasers.catchSeconds * 0.75)), dt);
    const slideFor = Math.max(0, state.slideFor - dt);
    const y = Math.max(0, state.y - CHASE.fastFall * dt);
    return { ...state, time, chaserGap, slideFor, y, over: time - state.end.at >= chasers.catchSeconds };
  }
  const speed = speedAt(state.distance);
  const ds = speed * dt;
  const seg = state.segments[0];
  const from = state.s;
  let s = state.s + ds;
  const laneX = approach(state.laneX, state.lane, CHASE.laneSpeed, dt);
  let y = state.y;
  let vy = state.vy;
  if (y > 0 || vy > 0) {
    vy -= CHASE.gravity * dt;
    y += vy * dt;
    if (y <= 0) {
      y = 0;
      vy = 0;
    }
  }
  const slideFor = Math.max(0, state.slideFor - dt);
  let next: ChaseState = {
    ...state,
    time,
    speed,
    s,
    distance: state.distance + ds,
    laneX,
    y,
    vy,
    slideFor,
    stride: state.stride + ds / CHASE.stride,
  };
  const hit = hitAt(next, seg.rows, from, s);
  if (hit?.kind === "crash" && hit.row.kind !== "fence") return crash(next, hit.row.kind);
  if (hit?.kind === "stumble") {
    if (warned(next)) return crash({ ...next, stumbledAt: time }, "stumble");
    next = { ...next, warnedUntil: time + chasers.recover, stumbledAt: time, hit: [...next.hit, hit.row.id] };
  }
  // Coins.
  const lanes = occupiedLanes(laneX);
  const reach = CHASE.coins.reach;
  const got = seg.coins.filter(
    (coin) =>
      !next.taken.includes(coin.id) &&
      lanes[coin.lane + 1] &&
      coin.s > from - reach &&
      coin.s < s + reach &&
      coin.y > y - reach &&
      coin.y < y + bodyHeight(next) + reach
  );
  if (got.length > 0) next = { ...next, coins: next.coins + got.length, taken: [...next.taken, ...got.map((coin) => coin.id)] };
  // The corner.
  if (s >= seg.length) {
    if (next.turnQueued !== seg.turn) return crash({ ...next, s: seg.length, distance: next.distance - (s - seg.length) }, "corner");
    s -= seg.length;
    const keepIds = (ids: readonly number[]) => ids.filter((id) => Math.floor(id / 1000) !== seg.id);
    next = withSegmentsAhead({
      ...next,
      s,
      segments: next.segments.slice(1),
      turnQueued: 0,
      hit: keepIds(next.hit),
      taken: keepIds(next.taken),
    });
  }
  const target = time < chasers.intro || warned(next) ? chasers.close : chasers.far;
  const chaserGap = approach(next.chaserGap, target, target < next.chaserGap ? chasers.closeIn : chasers.dropBack, dt);
  const camHeading = approach(next.camHeading, next.segments[0].heading, 4, dt);
  return { ...next, chaserGap, camHeading, score: scoreOf(next.distance, next.coins) };
};

// The autopilot: plays like a careful player. The tests run it over many
// tracks to show every one can be passed, and test builds' ?autoplay= runs
// use it to reach a score and then stop dodging.

/** Rows ahead you haven't got past yet, nearest first. */
const rowsAhead = (state: ChaseState) =>
  state.segments[0].rows.filter((row) => row.s + row.length + CHASE.half > state.s).sort((a, b) => a.s - b.s);

const laneFor = (row: Row, current: ChaseLane): ChaseLane => {
  const free = LANES.filter((lane) => !(row.kind === "wall" && row.lanes[lane + 1]));
  const clear = free.filter((lane) => !(row.kind === "fence" && row.lanes[lane + 1]));
  const pool = clear.length > 0 ? clear : free;
  return pool.reduce((best, lane) => (Math.abs(lane - current) < Math.abs(best - current) ? lane : best), pool[0]);
};

/** Where to take off: early enough to be up over a fence, in time, at any speed. */
export const jumpLead = (speed: number) => speed * 0.12 + CHASE.half;
export const slideLead = (speed: number) => speed * 0.15 + 0.5;

/** The swipe a careful player makes now, if any. */
export const autopilot = (state: ChaseState): Swipe | null => {
  if (state.over || state.end) return null;
  const seg = state.segments[0];
  if (state.turnQueued === 0 && state.s >= seg.length - turnWindow(state.speed) + 0.5) return seg.turn < 0 ? "left" : "right";
  const row = rowsAhead(state)[0];
  if (!row) return state.lane === 0 ? null : state.lane < 0 ? "right" : "left";
  const dist = row.s - state.s;
  if (row.kind === "wall" || row.kind === "fence") {
    const lane = laneFor(row, state.lane);
    if (lane !== state.lane) return lane < state.lane ? "left" : "right";
  }
  const lanes = occupiedLanes(state.laneX);
  const mustJump = row.kind === "gap" || (row.kind === "fence" && row.lanes.some((filled, i) => filled && lanes[i]));
  if (mustJump && onGround(state) && dist <= jumpLead(state.speed) && dist > -CHASE.half) return "up";
  if (row.kind === "branch" && state.slideFor <= 0.05 && dist <= slideLead(state.speed)) return "down";
  return null;
};

/** One autopilot step: its swipe, then the step. */
export const autoStep = (state: ChaseState, dt: number): ChaseState => {
  const way = autopilot(state);
  return stepChase(way ? swipe(state, way) : state, dt);
};

/** A test build's run that plays itself to `target` points, then stops turning, so the next corner ends it. */
export const autoStepTo = (target: number) => (state: ChaseState, dt: number): ChaseState => {
  if (state.score < target) return autoStep(state, dt);
  const way = autopilot(state);
  const keep = way === "left" || way === "right" ? (inTurnWindow(state) ? null : way) : way;
  return stepChase(keep ? swipe(state, keep) : state, dt);
};

// The sky: day, then the sunset, then night, as you run further.

/** How far into the sunset (0 day, 1 the sunset's height) and into night (0 to 1). */
export const skyAt = (distance: number) => {
  const { dayUntil, duskAt, nightAt } = CHASE.sky;
  const dusk = clamp((distance - dayUntil) / (duskAt - dayUntil), 0, 1);
  const night = clamp((distance - duskAt) / (nightAt - duskAt), 0, 1);
  return { dusk, night };
};

// Still moments, for screenshots in test builds (?preview=).

export const CHASE_PREVIEWS = ["start", "stumble", "jump", "slide", "corner", "dusk", "night", "caught"] as const;
export type ChasePreview = (typeof CHASE_PREVIEWS)[number];
export const isChasePreview = (value: string): value is ChasePreview => (CHASE_PREVIEWS as readonly string[]).includes(value);

const PREVIEW_SEED = 2026;
const PREVIEW_DT = 1 / 60;
const PREVIEW_LIMIT = 60 * 60 * 10;

const runUntil = (state: ChaseState, done: (s: ChaseState) => boolean, step: (s: ChaseState, dt: number) => ChaseState = autoStep) => {
  let current = state;
  for (let i = 0; i < PREVIEW_LIMIT && !done(current) && !current.over; i++) current = step(current, PREVIEW_DT);
  return current;
};

/** A run that doesn't dodge fences: it trips. */
const trippingStep = (state: ChaseState, dt: number) => {
  const way = autopilot(state);
  const row = rowsAhead(state)[0];
  const skip = row?.kind === "fence" && (way === "up" || way === "left" || way === "right") && !inTurnWindow(state);
  return stepChase(way && !skip ? swipe(state, way) : state, dt);
};

export const previewChase = (kind: ChasePreview): ChaseState => {
  const start = newChase(PREVIEW_SEED);
  switch (kind) {
    case "start":
      return runUntil(start, (s) => s.time >= 0.6);
    case "stumble":
      return runUntil(start, (s) => s.stumbledAt !== null && s.time - s.stumbledAt > 1.6, trippingStep);
    case "jump":
      return runUntil(start, (s) => s.y > 1.0 && rowsAhead(s)[0]?.kind === "gap");
    case "slide":
      return runUntil(start, (s) => sliding(s) && rowsAhead(s)[0]?.kind === "branch" && rowsAhead(s)[0].s - s.s < 1);
    case "corner":
      return runUntil(start, (s) => s.time > 4 && s.s > s.segments[0].length - 9);
    case "dusk":
      return runUntil(start, (s) => s.distance >= CHASE.sky.duskAt);
    case "night":
      return runUntil(start, (s) => s.distance >= CHASE.sky.nightAt + 300);
    case "caught": {
      const crashed = runUntil(start, (s) => s.end !== null, autoStepTo(150));
      return runUntil(crashed, (s) => s.end !== null && s.time - s.end.at >= CHASE.chasers.catchSeconds * 0.85);
    }
  }
};

/** The longest a run can score per second: its top speed, and a coin every spacing. */
export const maxPointsPerSecond = () =>
  CHASE.speed.top * CHASE.pointsPerUnit + (CHASE.speed.top / CHASE.coins.spacing) * CHASE.coins.points;
