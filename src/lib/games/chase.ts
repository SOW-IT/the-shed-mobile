// Garden Dash: an endless run down the World's garden paths with Josh Kim,
// Wilfred Teh and Josh Quek on your heels. The path winds: short straight
// stretches joined by corners and by junctions where it splits, each stretch
// with rows of obstacles across its three lanes and lines of coins. Before a
// corner the path is marked as a turn zone, where a sideways swipe takes the
// corner instead of changing lanes (chaseCorners.ts has the rule). Everything
// here is pure: a step takes a state and returns the next, so the tests can
// replay a run.

import { LOOK_VERSION, type Look } from "../../../shared/world";
import { between, random } from "./random";
import { CLEAN_TURN, cleanWindow, readSideways, turnQuality } from "./chaseCorners";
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

export type RowKind = "gap" | "pit" | "branch" | "wall" | "fence";
export type Turn = -1 | 1;
/** A way out of a junction: a turn, or straight on. */
export type Way = Turn | 0;
/** What a branch is like: one past a junction has more coins on it, another more in your way. */
export type Flavour = "plain" | "coins" | "rough";
export type Exit = { way: Way; flavour: Flavour };
export type Swipe = "left" | "right" | "up" | "down";

/** A row of obstacles across the path, from `s` to `s + length` along its segment. */
export type Row = {
  id: number;
  s: number;
  length: number;
  kind: RowKind;
  /** Which lanes (left, middle, right) it fills. A stream and a branch fill all three; a pit one, two or all. */
  lanes: readonly [boolean, boolean, boolean];
  /** It follows the row before it hard on its heels, in a chain. */
  chain?: true;
};

export type Coin = { id: number; s: number; lane: ChaseLane; /** Height of its middle. */ y: number };

/**
 * A straight stretch of path. It starts at (x, z) facing `heading` quarter
 * turns (0 is away from the camera, toward -z; 1 is a right turn from there)
 * and ends in a junction: a corner with one way out, or a split with more.
 */
export type Segment = {
  id: number;
  x: number;
  z: number;
  heading: number;
  length: number;
  /** The ways out of its junction, left to right. */
  exits: readonly Exit[];
  /** The way out the path ahead is laid along (the autopilot's way). Every way out is laid the same, by `outsOf`. */
  turn: Way;
  /** Junctions from the start to here: the first segment is 0. */
  depth: number;
  /** What it was laid from: the run's seed and every way taken to reach it. Its ways out are laid from this. */
  seed: number;
  /** The way taken into it at the junction before: a turn (the side the path came in from), or 0 for straight on and for the first. */
  entry: Way;
  flavour: Flavour;
  /** The turn zone's length: the last stretch before the junction, clear of rows and coins. */
  zone: number;
  /** The clean stretch's length, at the end of the zone. */
  clean: number;
  /** Total distance run where it starts, so speed along it is known in advance. */
  from: number;
  /** How long a gap to its corner it was given (the first stretch is its own). */
  gap: Gap | "first";
  /** Short gaps in a row, ending with this one: none if it isn't short. */
  shorts: number;
  rows: readonly Row[];
  coins: readonly Coin[];
};

/** The junction just passed, for the drawing: where it is, the way you came to it, its ways out and the ones not taken. */
export type Junction = {
  /** The segment that ended there, and its depth. */
  id: number;
  depth: number;
  /** Where that segment starts in the run, for its world. */
  from: number;
  x: number;
  z: number;
  heading: number;
  exits: readonly Exit[];
  others: readonly Segment[];
};

export type CrashKind = "gap" | "pit" | "branch" | "wall" | "corner";

/** How a run ended: a crash, or a second stumble while they were on your heels. */
export type ChaseEnd = { kind: CrashKind | "stumble"; at: number; /** How far back the chasers were. */ from: number };

export type ChaseState = {
  seed: number;
  /** The junction behind you. */
  passed: Junction | null;
  /** The segment you're on, then the ones ahead. */
  segments: readonly Segment[];
  /** Distance along the first segment. */
  s: number;
  /** Total distance run. */
  distance: number;
  /** The lane you're heading for, and where you are across the path, in lanes. */
  lane: ChaseLane;
  laneX: number;
  /**
   * Tilting to steer: where the tilt holds you across the path, -1 (the far
   * left edge) to 1 (the far right), instead of changing lanes. Null when
   * steering by swipes. Hits, pits and coins all go by `laneX`, so both work
   * the same way.
   */
  drift: number | null;
  y: number;
  vy: number;
  slideFor: number;
  speed: number;
  coins: number;
  /** Corners turned in their zones, each worth the clean-turn points. */
  cleanTurns: number;
  score: number;
  time: number;
  over: boolean;
  /** Set when you crash or are caught; the chasers close in, then the run is over. */
  end: ChaseEnd | null;
  /** A turn swiped in the zone before a corner, made when you reach it. */
  turnQueued: Turn | 0;
  /** That turn was swiped in the clean stretch. */
  turnClean: boolean;
  /** When you last took a corner, and last took one clean, for the drawing. */
  turnedAt: number | null;
  cleanAt: number | null;
  /** Until this time you run a little faster: a clean turn's burst. */
  boostUntil: number;
  /**
   * You turn about the corner's middle and keep your lane, which steps you
   * sideways on the ground. This is what's left of that step, eased out over
   * the next moments so the runner and the camera don't jump: (x, z).
   */
  slip: readonly [number, number];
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

/**
 * Speed at a distance run: from the start speed, a quick rise over the first
 * minute or so, then a climb that never stops. It has no top: every step of
 * the way it's faster than the one before.
 */
export const speedAt = (distance: number): number => {
  const { start, rise, climb } = CHASE.speed;
  const d = Math.max(0, distance);
  return start + rise.gain * (1 - Math.exp(-d / rise.over)) + climb.gain * Math.log1p(d / climb.over);
};

/** The distance run where the speed (before any burst) reaches `speed`: speedAt's inverse. */
export const distanceAtSpeed = (speed: number): number => {
  if (speed <= CHASE.speed.start) return 0;
  let low = 0;
  let high = 1000;
  while (speedAt(high) < speed) high *= 2;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (speedAt(mid) < speed) low = mid;
    else high = mid;
  }
  return high;
};

/** How far ahead of you the run is drawn at a speed: never less than it was, and a fixed time's run however fast. */
export const drawAheadAt = (speed: number) => Math.max(CHASE.drawAhead.least, speed * CHASE.drawAhead.seconds);

export const airTime = () => (2 * CHASE.jumpSpeed) / CHASE.gravity;

/** The turn zone's length before a corner reached at a speed. */
export const turnWindow = (speed: number) => speed * CHASE.turnSeconds + CHASE.turnExtra;

/** Half the path's width: three lanes and the verge. */
export const pathHalf = () => 1.5 * CHASE.laneWidth + CHASE.verge;

/** How far past a corner's middle a late turn can still be made, at a speed: you're on the corner's paving, short of the hedge. */
export const lateRoom = (speed: number) => Math.min(speed * CHASE.lateSeconds, pathHalf() - CHASE.lateRoom);

/** The clear stretch after a corner taken at a speed. */
export const afterCorner = (speed: number) => speed * CHASE.afterCornerSeconds + CHASE.afterCornerExtra;

const cornerClear = (speed: number) => speed * CHASE.cornerClearSeconds + CHASE.cornerClearExtra;

/**
 * The least room between two corners, reached at a speed: the clear stretch
 * after the first, then the second's whole turn zone, and a little paving.
 * In time that's at least afterCornerSeconds + turnSeconds (1.65 s) however
 * fast you go: the reaction window for corners close together.
 */
export const turnRoom = (speed: number) => afterCorner(speed) + turnWindow(speed) + 2;

export type Gap = keyof typeof CHASE.segment.gaps;
const GAPS = Object.keys(CHASE.segment.gaps) as Gap[];

/** The most short gaps in a row at a distance run: two, then three further in. */
export const shortRunAt = (distance: number) =>
  distance >= CHASE.segment.longerRunsFrom ? CHASE.segment.longerRun : CHASE.segment.shortRun;

/**
 * How long a gap the stretch after `prev` gets: short, medium or long, by
 * their weights, but never short in the first corners, or once the run of
 * short gaps in a row is as long as it may be.
 */
const pickGap = (rng: { seed: number }, prev: Segment): Gap => {
  const { gaps, shortFrom } = CHASE.segment;
  const from = prev.from + prev.length;
  const shortOk = prev.depth + 1 >= shortFrom && prev.shorts < shortRunAt(from);
  const open = GAPS.filter((gap) => gap !== "short" || shortOk);
  const total = open.reduce((sum, gap) => sum + gaps[gap].weight, 0);
  let roll = random(rng) * total;
  for (const gap of open) {
    roll -= gaps[gap].weight;
    if (roll < 0) return gap;
  }
  return open[open.length - 1];
};

/** A stretch's length for a gap drawn `seconds` long, starting `from` units into the run: never less than the room for its corner. */
export const gapLength = (seconds: number, from: number) => {
  const rough = seconds * speedAt(from);
  let length = Math.ceil(rough / 2) * 2;
  // The room is for the speed at the corner itself, which a longer stretch makes a little higher.
  while (length < turnRoom(speedAt(from + length))) length += 2;
  return length;
};

/** The least distance between one row's start and the next, at a speed. */
export const rowSpacing = (speed: number) => speed * CHASE.rowSeconds + CHASE.rowExtra;

/** How hard the mix of obstacles is, from 0 at the start to 1. */
const hardness = (distance: number) => clamp(distance / 1200, 0, 1);

const KIND_WEIGHTS = (h: number): [RowKind, number][] => {
  return [
    ["fence", 0.45 - 0.25 * h],
    ["wall", 0.45 - 0.15 * h],
    ["gap", 0.1 + 0.1 * h],
    ["pit", 0.16 + 0.1 * h],
    ["branch", 0.25 * h],
  ];
};

const pickKind = (rng: { seed: number }, hard: number): RowKind => {
  const weights = KIND_WEIGHTS(hard);
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  let roll = random(rng) * total;
  for (const [kind, w] of weights) {
    roll -= w;
    if (roll < 0) return kind;
  }
  return weights[0][0];
};

const ALL: [boolean, boolean, boolean] = [true, true, true];

/** How long a pit in some of the lanes is at a speed: more than a jump covers. */
export const lanePitLength = (speed: number) => speed * CHASE.obstacles.pit.laneSeconds + CHASE.obstacles.pit.laneExtra;

/** Lanes a wall fills: one or two, never all three. A fence fills one to three. */
const pickLanes = (rng: { seed: number }, kind: RowKind, hard: number): [boolean, boolean, boolean] => {
  if (kind === "gap" || kind === "branch") return ALL;
  // A third of pits cross the whole path, to jump. The rest leave a lane or two.
  if (kind === "pit" && random(rng) < 0.34) return ALL;
  const most = kind === "wall" || kind === "pit" ? 2 : 3;
  const count = random(rng) < 0.35 + 0.35 * hard ? Math.min(most, 2 + (random(rng) < 0.4 ? 1 : 0)) : 1;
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

/**
 * The way each whole quarter turn faces, and its right hand: every segment's
 * heading is one, and the scene asks for them thousands of times a frame, so
 * they're looked up, not worked out (the camera's, swinging through a corner,
 * is in between and still is).
 */
const QUARTER_DIRS: readonly (readonly [number, number])[] = [0, 1, 2, 3].map((q) => {
  const a = (q * Math.PI) / 2;
  return Object.freeze([Math.sin(a), -Math.cos(a)] as const);
});
const QUARTER_RIGHTS: readonly (readonly [number, number])[] = [0, 1, 2, 3].map((q) => {
  const a = (q * Math.PI) / 2;
  return Object.freeze([Math.cos(a), Math.sin(a)] as const);
});
const quarter = (heading: number) => (Number.isInteger(heading) ? ((heading % 4) + 4) % 4 : -1);

/** The way a heading faces on the ground, and its right hand. */
export const headingDir = (heading: number): readonly [number, number] => {
  const q = quarter(heading);
  if (q >= 0) return QUARTER_DIRS[q];
  const a = (heading * Math.PI) / 2;
  return [Math.sin(a), -Math.cos(a)];
};
export const headingRight = (heading: number): readonly [number, number] => {
  const q = quarter(heading);
  if (q >= 0) return QUARTER_RIGHTS[q];
  const a = (heading * Math.PI) / 2;
  return [Math.cos(a), Math.sin(a)];
};

/** A point on the ground: `s` along a segment and `lat` to its right. */
const pointOn = (seg: Pick<Segment, "x" | "z" | "heading">, s: number, lat: number): [number, number] => {
  const [dx, dz] = headingDir(seg.heading);
  const [rx, rz] = headingRight(seg.heading);
  return [seg.x + dx * s + rx * lat, seg.z + dz * s + rz * lat];
};

/** The ways out of a segment's junction. */
export const waysOf = (seg: Pick<Segment, "exits">): readonly Way[] => seg.exits.map((exit) => exit.way);

/** The junction at a segment's end: a corner, or (later in the run) a split. */
const pickExits = (rng: { seed: number }, depth: number, prev: Segment | null): Exit[] => {
  const side: Turn = random(rng) < 0.5 ? -1 : 1;
  const roll = random(rng);
  const mix = random(rng);
  const { from, tee, threeWay, sideFork } = CHASE.fork;
  const split = depth >= from && (prev === null || prev.exits.length === 1);
  const ways: Way[] =
    split && roll < tee ? [-1, 1] : split && roll < tee + threeWay ? [-1, 0, 1] : split && roll < tee + threeWay + sideFork ? (side < 0 ? [-1, 0] : [0, 1]) : [];
  if (ways.length === 0) {
    // A corner. The path winds: after two corners the same way, the next goes the other way.
    const twice = prev !== null && prev.exits.length === 1 && prev.entry !== 0 && prev.entry === prev.turn;
    return [{ way: twice ? (-prev.turn as Turn) : side, flavour: "plain" }];
  }
  // At a split, one way has more coins on it and another more in your way.
  const rich = Math.floor(mix * ways.length);
  const rough = (rich + 1 + (Math.floor(mix * 97) % (ways.length - 1))) % ways.length;
  return ways.map((way, i) => ({ way, flavour: i === rich ? "coins" : i === rough ? "rough" : "plain" }));
};

/**
 * How many rows follow one hard on its heels, at a distance run: none until
 * you've met every kind of row on its own, then more often, and longer.
 */
const chainLinks = (rng: { seed: number }, distance: number): number => {
  const { from, full, most } = CHASE.chains;
  const into = (distance - from) / (full - from);
  if (into <= 0 || random(rng) > Math.min(0.65, 0.2 + 0.45 * into)) return 0;
  const longest = Math.min(most, 1 + Math.floor(into * most));
  return 1 + Math.floor(random(rng) * longest);
};

/**
 * The row that follows `prev` in a chain, as close as it can be and still be
 * passed at `speed`: over something, then under a branch; round a wall, then
 * over a fence across the path; under a branch, then round a wall.
 */
const chainAfter = (rng: { seed: number }, prev: Row, speed: number): Omit<Row, "id"> => {
  const end = prev.s + prev.length;
  const over = prev.kind === "gap" || prev.kind === "fence" || (prev.kind === "pit" && prev.lanes.every(Boolean));
  if (over) return { s: end + chainGap(speed, "slide"), length: CHASE.obstacles.branch.length, kind: "branch", lanes: ALL, chain: true };
  if (prev.kind === "branch") {
    const lane = Math.floor(random(rng) * 3);
    const lanes: [boolean, boolean, boolean] = [lane === 0, lane === 1, lane === 2];
    return { s: end + chainGap(speed, "dodge"), length: CHASE.obstacles.wall.length, kind: "wall", lanes, chain: true };
  }
  // After a wall, or a pit in some lanes: a fence across the path, to jump.
  return { s: end + chainGap(speed, "jump"), length: CHASE.obstacles.fence.length, kind: "fence", lanes: ALL, chain: true };
};

/** The least room between a row's end and the next link of a chain, at a speed: a beat to land, slide or change lanes. */
export const chainGap = (speed: number, then: "slide" | "jump" | "dodge") =>
  speed * CHASE.chains.seconds[then] + CHASE.chains.extra;

/** Mixes two whole numbers into a third that looks unrelated, the same every time. */
const mixInts = (a: number, b: number) => {
  let h = Math.imul(a ^ 0x632be5ab, 0x9e3779b1) ^ Math.imul(b + 0x7f4a7c15, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return (h ^ (h >>> 15)) >>> 0;
};

/**
 * Lays out one segment: its length, junction, rows and coins. The first
 * comes from the run's seed; every other one from the segment before it and
 * the way out of it, and nothing else. So the path down any way, however far
 * ahead and whenever it's laid, is always the same: before you turn, after
 * you turn, and down a way you never take.
 */
export const makeSegment = (seed: number, prev: Segment | null = null, way: Way = prev?.turn ?? 0, startAt = 0): Segment => {
  const own = prev ? mixInts(prev.seed, way + 3) : seed >>> 0;
  const rng = { seed: own };
  const depth = prev ? prev.depth + 1 : 0;
  // Ids are for drawing and for remembering what you've hit and picked up: unique enough among what's near.
  const id = prev ? 1 + (mixInts(prev.id, way + 11) % 2_000_000_000) : 0;
  const start = prev ? segmentEnd(prev) : { x: 0, z: 0 };
  const heading = prev ? prev.heading + way : 0;
  // The first stretch starts the run (a test can start one further in, at its speed).
  const from = prev ? prev.from + prev.length : startAt;
  const flavour = prev?.exits.find((exit) => exit.way === way)?.flavour ?? "plain";
  // Corners come unevenly: a short gap, a medium one or a long breather, each
  // so many seconds' run at the speed there, so a faster run's stretches are longer.
  const gap = prev ? pickGap(rng, prev) : "first";
  const [least, most] = gap === "first" ? [0, 0] : CHASE.segment.gaps[gap].seconds;
  const length = prev ? gapLength(between(rng, least, most), from) : CHASE.segment.first;
  const exits = pickExits(rng, depth, prev);
  const turn = exits[Math.floor(random(rng) * exits.length)].way;
  const hard = (distance: number) => clamp(hardness(distance) + (flavour === "rough" ? 0.4 : 0), 0, 1);
  const coinChance = flavour === "coins" ? 0.95 : flavour === "rough" ? 0.35 : 0.65;
  const roomy = flavour === "coins" ? 1.4 : 1;
  const rows: Row[] = [];
  const coins: Coin[] = [];
  const endSpeed = speedAt(from + length);
  const endClear = length - cornerClear(endSpeed);
  let cursor: number = prev ? afterCorner(speedAt(from)) : CHASE.runUp;
  let n = 0;
  while (true) {
    const kind = pickKind(rng, hard(from + cursor));
    const lanes = pickLanes(rng, kind, hard(from + cursor));
    const speed = speedAt(from + cursor);
    const rowLength = kind === "pit" && lanes.includes(false) ? lanePitLength(speed) : CHASE.obstacles[kind].length;
    if (cursor + rowLength > endClear) break;
    const first: Row = { id: id * 1000 + n++, s: cursor, length: rowLength, kind, lanes };
    rows.push(first);
    // Later in a run, a row can have others hard on its heels: a chain.
    let row = first;
    const links = chainLinks(rng, from + cursor);
    for (let i = 0; i < links; i++) {
      const link = chainAfter(rng, row, speedAt(from + row.s));
      if (link.s + link.length > endClear) break;
      row = { id: id * 1000 + n++, ...link };
      rows.push(row);
    }
    const rowLengthLast = row.length;
    // The next row is a reaction's run past where the last of these starts, and past where a long one ends.
    const next = row.s + Math.max(0, rowLengthLast - CHASE.obstacles.gap.length) + rowSpacing(speed) * roomy + random(rng) * speed * CHASE.rowSpread;
    // Coins: a line in one lane between this row and the next, or an arc over a gap.
    const coinRoll = random(rng);
    if (row.kind === "gap" && coinRoll < 0.5) {
      for (let i = 0; i < 3; i++) {
        coins.push({ id: id * 1000 + n++, s: row.s + rowLengthLast * (0.2 + 0.3 * i), lane: 0, y: 1.0 + (i === 1 ? 0.15 : 0) });
      }
    } else if (coinRoll < coinChance) {
      let lane = LANES[Math.floor(random(rng) * 3)];
      const count = Math.floor(between(rng, CHASE.coins.min, CHASE.coins.max + 1)) + (flavour === "coins" ? 3 : 0);
      // Some lines cross to the next lane halfway, to pull you across the path.
      const crossAt = random(rng) < 0.45 ? Math.ceil(count / 2) : -1;
      const crossTo: ChaseLane = lane === 0 ? (random(rng) < 0.5 ? -1 : 1) : 0;
      // Room to change lanes between the two halves.
      const crossing = Math.ceil((speed * 0.2) / CHASE.coins.spacing) * CHASE.coins.spacing;
      const last = Math.min(next - speedAt(from + next) * 0.7, endClear);
      let s = row.s + rowLengthLast + 3;
      for (let i = 0; i < count; i++) {
        if (i === crossAt) {
          lane = crossTo;
          s += crossing;
        }
        if (s > last) break;
        coins.push({ id: id * 1000 + n++, s, lane, y: CHASE.coins.lift });
        s += CHASE.coins.spacing;
      }
    }
    cursor = next;
  }
  return {
    id,
    x: start.x,
    z: start.z,
    heading,
    length,
    exits,
    turn,
    depth,
    seed: own,
    entry: prev ? way : 0,
    flavour,
    zone: turnWindow(endSpeed),
    clean: cleanWindow(endSpeed),
    from,
    gap,
    shorts: gap === "short" ? (prev?.shorts ?? 0) + 1 : 0,
    rows,
    coins,
  };
};

const laidOuts = new WeakMap<Segment, readonly Segment[]>();

/**
 * The first stretch of each way out of a segment's junction, left to right.
 * Each is a pure function of the segment and the way, so this only saves
 * laying the same stretch twice.
 */
export const outsOf = (seg: Segment): readonly Segment[] => {
  let outs = laidOuts.get(seg);
  if (!outs) {
    outs = seg.exits.map((exit) => makeSegment(0, seg, exit.way));
    laidOuts.set(seg, outs);
  }
  return outs;
};

/** The first stretch of one way out of a segment's junction. */
export const outOf = (seg: Segment, way: Way): Segment => {
  const out = outsOf(seg).find((next) => next.entry === way);
  if (!out) throw new Error(`segment ${seg.id} has no way ${way}`);
  return out;
};

/** The path ahead, long enough: from the last segment on it, along the way it's laid. */
const withSegmentsAhead = (state: ChaseState): ChaseState => {
  if (state.segments.length >= SEGMENTS_AHEAD) return state;
  const segments = [...state.segments];
  if (segments.length === 0) segments.push(makeSegment(state.seed, null, 0, state.distance));
  while (segments.length < SEGMENTS_AHEAD) {
    const last = segments[segments.length - 1];
    segments.push(outOf(last, last.turn));
  }
  return { ...state, segments };
};

/** A new run on a seed. The tests can start one `from` further in, at the speed there, on track laid for it. */
export const newChase = (seed: number, from = 0): ChaseState =>
  withSegmentsAhead({
    seed,
    passed: null,
    segments: [],
    s: 0,
    distance: from,
    lane: 0,
    laneX: 0,
    drift: null,
    y: 0,
    vy: 0,
    slideFor: 0,
    speed: speedAt(from),
    coins: 0,
    cleanTurns: 0,
    score: 0,
    time: 0,
    over: false,
    end: null,
    turnQueued: 0,
    turnClean: false,
    turnedAt: null,
    cleanAt: null,
    boostUntil: 0,
    slip: [0, 0],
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

/** In the marked zone before the corner (or on the corner itself): a sideways swipe is the turn. */
export const inTurnWindow = (state: ChaseState) => {
  const seg = state.segments[0];
  return state.s >= seg.length - seg.zone;
};

/** The ways a segment's junction can be turned: not straight on, which needs no swipe. */
export const turnsOf = (seg: Pick<Segment, "exits">): readonly Turn[] => waysOf(seg).filter((way): way is Turn => way !== 0);

/** In the clean stretch at the end of the zone, where a turn swiped is a clean one. */
export const inCleanWindow = (state: ChaseState) => {
  const seg = state.segments[0];
  return state.s < seg.length && turnQuality(seg.length - state.s, seg.clean) === "clean";
};

/** What to show while you're in a turn zone: the ways the path goes, whether now is the clean moment, and the turn you've swiped. */
export const turnCue = (state: ChaseState): { exits: readonly Exit[]; clean: boolean; queued: Turn | 0 } | null =>
  state.end || state.over || !inTurnWindow(state)
    ? null
    : { exits: state.segments[0].exits, clean: inCleanWindow(state), queued: state.turnQueued };

/** A test build's lane drill: the run's first stretch with nothing on it, so lane changes can be checked at any pace. */
export const clearFirstStretch = (state: ChaseState): ChaseState => ({
  ...state,
  segments: [{ ...state.segments[0], rows: [], coins: [] }, ...state.segments.slice(1)],
});

export type ChaseWorld = (typeof CHASE.worlds.order)[number];

/** The world at a distance run. A stretch is all in the world where it starts, so worlds change at corners. */
export const worldAt = (distance: number): ChaseWorld => {
  const { span, order } = CHASE.worlds;
  return order[Math.floor(Math.max(0, distance) / span) % order.length];
};

/** The pit you fell in, once you have. */
export const pitFallenIn = (state: ChaseState): Row | null =>
  state.end?.kind === "pit" ? (state.segments[0].rows.find((row) => row.kind === "pit" && state.s >= row.s && state.s <= row.s + row.length) ?? null) : null;

/** They've reached you for the hug: round you on the path, or, if you're down a pit, at its edge looking in. */
export const huggingOf = (state: ChaseState) => state.end !== null && state.chaserGap < 1.2 && pitFallenIn(state) === null;

/** The chasers are close behind: a stumble now gets you caught. */
export const warned = (state: ChaseState) => state.time < state.warnedUntil;

/** A swipe, or its key. Ignored once you've crashed. */
export const swipe = (state: ChaseState, way: Swipe): ChaseState => {
  if (state.over || state.end) return state;
  if (way === "left" || way === "right") {
    const d: Turn = way === "left" ? -1 : 1;
    const seg = state.segments[0];
    // The corner rule says what this swipe is (chaseCorners.ts).
    const read = readSideways({
      inZone: inTurnWindow(state),
      past: state.s >= seg.length,
      open: turnsOf(seg).includes(d),
      queued: state.turnQueued !== 0,
    });
    if (read === "none") return state;
    if (read === "late") return takeCorner(state, d, "late");
    if (read === "turn") return { ...state, turnQueued: d, turnClean: inCleanWindow(state) };
    // Tilting moves you across the path; a sideways swipe only turns.
    if (state.drift !== null) return state;
    // One swipe is one lane.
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

/** Points for a run so far: one a unit, each coin's points, and each clean turn's. */
export const scoreOf = (state: Pick<ChaseState, "distance" | "coins" | "cleanTurns">) =>
  Math.floor(state.distance * CHASE.pointsPerUnit) + state.coins * CHASE.coins.points + state.cleanTurns * CLEAN_TURN.points;

const crash = (state: ChaseState, kind: CrashKind | "stumble"): ChaseState => ({
  ...state,
  end: { kind, at: state.time, from: state.chaserGap },
  vy: 0,
  y: state.y,
  speed: 0,
  // The score for where you stopped, which may be part of a step past the last scored one.
  score: scoreOf(state),
});

/** A trip: the chasers close in, or catch you if they already had. */
const trip = (state: ChaseState, rowId?: number): ChaseState =>
  warned(state)
    ? crash({ ...state, stumbledAt: state.time }, "stumble")
    : {
        ...state,
        warnedUntil: state.time + CHASE.chasers.recover,
        stumbledAt: state.time,
        hit: rowId === undefined ? state.hit : [...state.hit, rowId],
      };

/**
 * Leaves the junction by `way`, onto that way's first stretch, in the same
 * lane. A clean turn earns its points and a burst of speed; a late one is
 * made with a stumble.
 */
const takeCorner = (state: ChaseState, way: Way, quality: "clean" | "plain" | "late"): ChaseState => {
  const seg = state.segments[0];
  const ahead = state.segments.slice(1);
  const rest = way === seg.turn ? ahead : [outOf(seg, way)];
  const end = segmentEnd(seg);
  const lat = state.laneX * CHASE.laneWidth;
  const s = Math.max(0, state.s - seg.length);
  const before = pointOn(seg, state.s, lat);
  const after = pointOn(rest[0], s, lat);
  const keepIds = (ids: readonly number[]) => ids.filter((id) => Math.floor(id / 1000) !== seg.id);
  const clean = quality === "clean";
  const next = withSegmentsAhead({
    ...state,
    s,
    segments: rest,
    passed: { id: seg.id, depth: seg.depth, from: seg.from, x: end.x, z: end.z, heading: seg.heading, exits: seg.exits, others: outsOf(seg).filter((other) => other.entry !== way) },
    turnQueued: 0,
    turnClean: false,
    cleanTurns: state.cleanTurns + (clean ? 1 : 0),
    turnedAt: way === 0 ? state.turnedAt : state.time,
    cleanAt: clean ? state.time : state.cleanAt,
    boostUntil: clean ? state.time + CLEAN_TURN.boostSeconds : state.boostUntil,
    slip: [state.slip[0] + before[0] - after[0], state.slip[1] + before[1] - after[1]],
    hit: keepIds(state.hit),
    taken: keepIds(state.taken),
  });
  return quality === "late" ? trip(next) : next;
};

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
    if (row.kind === "pit") {
      // Where your feet are: the lane you're nearest.
      const { forgive } = CHASE.obstacles.pit;
      const lane = clamp(Math.round(state.laneX), -1, 1) + 1;
      if (state.y <= 0 && row.lanes[lane] && to > row.s + forgive && to < end - forgive) return { row, kind: "crash" };
      continue;
    }
    // Swept: anything between where you were and where you are.
    if (to + CHASE.half <= row.s || from - CHASE.half >= end) continue;
    const inLane = row.lanes.some((filled, i) => filled && lanes[i]);
    if (row.kind === "branch") {
      // Only a slide gets under it: it's drawn reaching far above any jump, so a jump never clears it.
      if (top > CHASE.obstacles.branch.bottom) return { row, kind: "crash" };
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

/** How fast you're running now: the speed at the distance run, and a clean turn's burst. */
const paceOf = (state: ChaseState) => speedAt(state.distance) * (state.time < state.boostUntil ? 1 + CLEAN_TURN.boost : 1);

/**
 * One step of the run. A long step at speed is cut into pieces no longer
 * than CHASE.stepUnits, so nothing (a stream, a fence, a coin) can be passed
 * between one look and the next, however fast the run.
 */
export const stepChase = (state: ChaseState, dt: number): ChaseState => {
  if (state.over) return state;
  const pieces = state.end ? 1 : Math.ceil((paceOf(state) * dt) / CHASE.stepUnits);
  if (pieces <= 1) return stepOnce(state, dt);
  let current = state;
  for (let i = 0; i < pieces && !current.over; i++) current = stepOnce(current, dt / pieces);
  return current;
};

const stepOnce = (state: ChaseState, dt: number): ChaseState => {
  const time = state.time + dt;
  const { chasers } = CHASE;
  if (state.end) {
    // They close in for the hug; the run is over when they reach you.
    // At a pace that reaches you a little before the end, so the hug shows.
    const chaserGap = approach(state.chaserGap, 0, Math.max(chasers.closeIn, state.end.from / (chasers.catchSeconds * 0.75)), dt);
    const slideFor = Math.max(0, state.slideFor - dt);
    // Into a pit you drop out of sight, and they gather at its edge.
    const floor = state.end.kind === "pit" ? -CHASE.obstacles.pit.depth : 0;
    const y = Math.max(floor, state.y - CHASE.fastFall * dt);
    return { ...state, time, chaserGap, slideFor, y, over: time - state.end.at >= chasers.catchSeconds };
  }
  const speed = paceOf(state);
  const ds = speed * dt;
  const seg = state.segments[0];
  const from = state.s;
  let s = state.s + ds;
  const { drift } = state;
  const laneX =
    drift === null
      ? approach(state.laneX, state.lane, CHASE.laneSpeed, dt)
      : approach(state.laneX, clamp(drift, -1, 1) * CHASE.drift.edge, CHASE.drift.speed, dt);
  // Tilting, the lane is the one you're nearest (a corner keeps it).
  const lane = drift === null ? state.lane : (clamp(Math.round(laneX), -1, 1) as ChaseLane);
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
  const ease = Math.exp(-dt * CHASE.slipEase);
  let next: ChaseState = {
    ...state,
    time,
    speed,
    s,
    distance: state.distance + ds,
    lane,
    laneX,
    y,
    vy,
    slideFor,
    slip: [state.slip[0] * ease, state.slip[1] * ease],
    // Faster than the legs can show, the strides get longer instead of quicker.
    stride: state.stride + (Math.min(ds, CHASE.cadence * CHASE.stride * dt)) / CHASE.stride,
  };
  const hit = hitAt(next, seg.rows, from, s);
  if (hit?.kind === "crash" && hit.row.kind !== "fence") return crash(next, hit.row.kind);
  if (hit?.kind === "stumble") {
    next = trip(next, hit.row.id);
    if (next.end) return next;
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
  // The junction: turned if you swiped in its zone, straight on if the path
  // goes that way. If neither, you run on across its paving, where a late
  // swipe can still turn you, and then into the hedge.
  if (s >= seg.length) {
    if (next.turnQueued !== 0) next = takeCorner(next, next.turnQueued, next.turnClean ? "clean" : "plain");
    else if (waysOf(seg).includes(0)) next = takeCorner(next, 0, "plain");
    else {
      const stop = seg.length + lateRoom(speed);
      if (s > stop) return crash({ ...next, s: stop, distance: next.distance - (s - stop) }, "corner");
    }
  }
  const target = time < chasers.intro || warned(next) ? chasers.close : chasers.far;
  const chaserGap = approach(next.chaserGap, target, target < next.chaserGap ? chasers.closeIn : chasers.dropBack, dt);
  const camTarget = next.segments[0].heading + cornerPeek(next);
  const camHeading = camTarget + (next.camHeading - camTarget) * Math.exp(-dt * CHASE.camera.swing);
  return { ...next, chaserGap, camHeading, score: scoreOf(next) };
};

/**
 * How far the camera looks into the corner ahead, in quarter turns: more the
 * nearer you are, the way it goes (at a split, the way you've picked).
 */
const cornerPeek = (state: ChaseState) => {
  const seg = state.segments[0];
  const way = seg.exits.length === 1 ? seg.exits[0].way : state.turnQueued;
  const t = clamp((state.s - (seg.length - seg.zone)) / seg.zone, 0, 1);
  return way * CHASE.camera.peek * t * t * (3 - 2 * t);
};

// The autopilot: plays like a careful player. The tests run it over many
// tracks to show every one can be passed, and test builds' ?autoplay= runs
// use it to reach a score and then stop dodging.

/** Rows ahead you haven't got past yet, nearest first. */
const rowsAhead = (state: ChaseState) =>
  state.segments[0].rows.filter((row) => row.s + row.length + CHASE.half > state.s).sort((a, b) => a.s - b.s);

const laneFor = (row: Row, current: ChaseLane): ChaseLane => {
  const free = LANES.filter((lane) => !((row.kind === "wall" || row.kind === "pit") && row.lanes[lane + 1]));
  const clear = free.filter((lane) => !(row.kind === "fence" && row.lanes[lane + 1]));
  const pool = clear.length > 0 ? clear : free;
  return pool.reduce((best, lane) => (Math.abs(lane - current) < Math.abs(best - current) ? lane : best), pool[0]);
};

/** Where to take off: early enough to be up over a fence, in time, at any speed. */
export const jumpLead = (speed: number) => speed * 0.12 + CHASE.half;
export const slideLead = (speed: number) => speed * 0.15 + 0.5;

/**
 * The swipe a careful player makes now, if any. It follows the path as laid
 * at each junction, turning in the clean stretch (or, `early`, as soon as
 * the zone starts).
 */
export const autopilot = (state: ChaseState, early = false): Swipe | null => {
  if (state.over || state.end) return null;
  const seg = state.segments[0];
  if (inTurnWindow(state)) {
    // Nothing to dodge in a zone, and a sideways swipe there is a turn.
    const from = early ? seg.length - seg.zone + 0.5 : seg.length - seg.clean * 0.7;
    return seg.turn !== 0 && state.turnQueued === 0 && state.s >= from ? (seg.turn < 0 ? "left" : "right") : null;
  }
  const row = rowsAhead(state)[0];
  if (!row) return state.lane === 0 ? null : state.lane < 0 ? "right" : "left";
  const dist = row.s - state.s;
  const across = row.lanes.every(Boolean);
  if (row.kind === "wall" || row.kind === "fence" || (row.kind === "pit" && !across)) {
    const lane = laneFor(row, state.lane);
    if (lane !== state.lane) return lane < state.lane ? "left" : "right";
  }
  const lanes = occupiedLanes(state.laneX);
  const mustJump = row.kind === "gap" || (row.kind === "pit" && across) || (row.kind === "fence" && row.lanes.some((filled, i) => filled && lanes[i]));
  if (mustJump && onGround(state) && dist <= jumpLead(state.speed) && dist > -CHASE.half) return "up";
  if (row.kind === "branch" && state.slideFor <= 0.05 && dist <= slideLead(state.speed)) return "down";
  return null;
};

/** Tilt steering for a step: where the tilt holds you, -1 to 1 (or null to steer by swipes). */
export const withDrift = (state: ChaseState, drift: number | null): ChaseState => (state.drift === drift ? state : { ...state, drift });

/**
 * The tilt a careful player holds now, when steering by tilt: the place of
 * the lane the autopilot would take for what's ahead.
 */
const driftPilot = (state: ChaseState): number => {
  const row = rowsAhead(state)[0];
  const blocks = row && !inTurnWindow(state) && (row.kind === "wall" || row.kind === "fence" || (row.kind === "pit" && !row.lanes.every(Boolean)));
  const target = blocks ? laneFor(row, state.lane) : state.lane;
  return clamp(target / CHASE.drift.edge, -1, 1);
};

/** An autopilot step steering by tilt: the tilt it holds, its jumps, slides and turns, then the step. */
export const driftStep = (state: ChaseState, dt: number): ChaseState => {
  const tilted = withDrift(state, driftPilot(state));
  const way = autopilot(tilted);
  return stepChase(way ? swipe(tilted, way) : tilted, dt);
};

/** One autopilot step: its swipe, then the step. */
export const autoStep = (state: ChaseState, dt: number): ChaseState => {
  const way = autopilot(state);
  return stepChase(way ? swipe(state, way) : state, dt);
};

/** The same, turning as soon as each zone starts. */
export const autoStepEarly = (state: ChaseState, dt: number): ChaseState => {
  const way = autopilot(state, true);
  return stepChase(way ? swipe(state, way) : state, dt);
};

/**
 * An autopilot step that leaves the corners alone: it dodges what's in the
 * way and makes no swipe in a turn zone. Left to itself it runs straight on
 * where the path goes that way, and off the first corner. A test build's
 * corner drill steps a run with it, and the player takes the corners.
 */
export const straightOnStep = (state: ChaseState, dt: number): ChaseState => {
  const way = inTurnWindow(state) ? null : autopilot(state);
  return stepChase(way ? swipe(state, way) : state, dt);
};

/** A test build's run that plays itself to `target` points, then stops turning, so the next corner ends it. */
export const autoStepTo = (target: number) => (state: ChaseState, dt: number): ChaseState =>
  state.score < target ? autoStep(state, dt) : straightOnStep(state, dt);

// The sky: day, then the sunset, then night, as you run further.

/** How far into the sunset (0 day, 1 the sunset's height) and into night (0 to 1). */
export const skyAt = (distance: number) => {
  const { dayUntil, duskAt, nightAt } = CHASE.sky;
  const dusk = clamp((distance - dayUntil) / (duskAt - dayUntil), 0, 1);
  const night = clamp((distance - duskAt) / (nightAt - duskAt), 0, 1);
  return { dusk, night };
};

// Still moments, for screenshots in test builds (?preview=).

export const CHASE_PREVIEWS = [
  "start",
  "stumble",
  "jump",
  "slide",
  "pit",
  "fell",
  "corner",
  "clean",
  "fork",
  "threeway",
  "turning",
  "late",
  "missed",
  "fast",
  "dusk",
  "night",
  "caught",
  "forest",
  "farm",
  "chain",
  "fence",
  "fence-night",
  "overhead",
  "overhead-night",
] as const;
export type ChasePreview = (typeof CHASE_PREVIEWS)[number];
export const isChasePreview = (value: string): value is ChasePreview => (CHASE_PREVIEWS as readonly string[]).includes(value);

const PREVIEW_SEED = 2026;
/** The "fast" preview's speed: past where the old game topped out. */
export const FAST_PREVIEW = 29;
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
    case "pit": {
      // Beside a pit that fills a lane or two.
      const beside = (s: ChaseState) => {
        const row = rowsAhead(s)[0];
        return row?.kind === "pit" && row.lanes.includes(false) && s.s > row.s + 0.5;
      };
      return runUntil(start, beside);
    }
    case "fell": {
      // Into a pit: a run that stops changing lanes for them.
      const noDodge = (s: ChaseState, dt: number) => {
        const way = autopilot(s);
        const row = rowsAhead(s)[0];
        const skip = row?.kind === "pit" && row.lanes.includes(false) && s.distance > 60 && !inTurnWindow(s);
        return stepChase(way && !skip ? swipe(s, way) : s, dt);
      };
      const fallen = runUntil(start, (s) => s.end !== null, noDodge);
      return runUntil(fallen, (s) => s.end !== null && s.time - s.end.at >= CHASE.chasers.catchSeconds * 0.8);
    }
    case "slide":
      return runUntil(start, (s) => sliding(s) && rowsAhead(s)[0]?.kind === "branch" && rowsAhead(s)[0].s - s.s < 1);
    case "corner":
      // In a corner's turn zone, the turn not yet swiped.
      return runUntil(start, (s) => s.s > s.segments[0].length - s.segments[0].zone * 0.75, straightOnStep);
    case "fork":
    case "threeway": {
      // In a split's zone, no way swiped yet: a T-junction (left or right) for "fork", a three-way for "threeway".
      const shape = kind === "fork" ? "-1,1" : "-1,0,1";
      const before = runUntil(start, (s) => waysOf(s.segments[0]).join() === shape && s.s < s.segments[0].length - s.segments[0].zone - 1);
      return runUntil(before, (s) => s.s > s.segments[0].length - s.segments[0].zone * 0.7, straightOnStep);
    }
    case "clean": {
      // Just after a clean turn: the cue, and the burst of speed.
      const turned = runUntil(start, (s) => s.cleanAt !== null && s.segments[0].id >= 2);
      return runUntil(turned, (s) => s.cleanAt !== null && s.time - s.cleanAt >= 0.25);
    }
    case "turning": {
      // Just round the second corner, the camera still swinging after you.
      const second = runUntil(start, (s) => s.segments[0].id >= 2);
      const at = second.turnedAt;
      return runUntil(second, (s) => s.turnedAt !== at && s.turnedAt !== null && s.time - s.turnedAt >= 0.1);
    }
    case "late": {
      // The turn swiped just past the corner: made, with a stumble.
      const past = runUntil(start, (s) => s.s >= s.segments[0].length, straightOnStep);
      const turned = swipe(past, turnsOf(past.segments[0])[0] < 0 ? "left" : "right");
      return runUntil(turned, (s) => s.time - turned.time >= 0.35);
    }
    case "missed": {
      // No turn at all: off the corner's paving into the hedge, before they reach you.
      const crashed = runUntil(start, (s) => s.end !== null, straightOnStep);
      return runUntil(crashed, (s) => s.end !== null && s.time - s.end.at >= 0.3);
    }
    case "fast":
      // Well past the old top speed (25), which a run now passes in under a minute.
      return runUntil(start, (s) => s.speed > FAST_PREVIEW && s.s > 12 && !inTurnWindow(s));
    case "dusk":
      return runUntil(start, (s) => s.distance >= CHASE.sky.duskAt);
    case "night":
      return runUntil(start, (s) => s.distance >= CHASE.sky.nightAt + 300);
    case "forest":
    case "farm": {
      // Well into the world's first stretch, short of its turn zone.
      const world = kind;
      return runUntil(start, (s) => worldAt(s.segments[0].from) === world && s.s > 20 && !inTurnWindow(s));
    }
    case "chain": {
      // Running up to the first chain: a row with another hard on its heels.
      const chained = (s: ChaseState) => {
        const ahead = rowsAhead(s);
        return ahead.length > 1 && ahead[1].chain === true && ahead[0].s - s.s < 9 && ahead[0].s - s.s > 5;
      };
      return runUntil(start, chained);
    }
    case "fence":
    case "fence-night":
    case "overhead":
    case "overhead-night": {
      // Running up to a fence to jump, or a branch to slide under, a few strides off: by day, or by night.
      const want: RowKind = kind.startsWith("fence") ? "fence" : "branch";
      const from = kind.endsWith("night") ? CHASE.sky.nightAt + 300 : 0;
      const coming = (s: ChaseState) => {
        const row = rowsAhead(s)[0];
        return s.distance >= from && row?.kind === want && row.s - s.s < 7 && row.s - s.s > 4.5 && !inTurnWindow(s);
      };
      return runUntil(start, coming);
    }
    case "caught": {
      const crashed = runUntil(start, (s) => s.end !== null, autoStepTo(150));
      return runUntil(crashed, (s) => s.end !== null && s.time - s.end.at >= CHASE.chasers.catchSeconds * 0.85);
    }
  }
};

/** The most coins a stretch can lay per unit at a speed: a full line (plus a coin branch's extra) at each row, no closer than row spacing. */
export const mostCoinsPerUnit = (speed: number) => (CHASE.coins.max + 3) / rowSpacing(speed);

/**
 * The most a run could have scored `seconds` in: as if it ran every moment in
 * a clean turn's burst, took every coin laid, and turned clean at corners as
 * close together as they ever come. Speed has no top, so there's no fixed
 * most a second: the tests check this against the server's limit (points a
 * second over the run, and the most in all) for every length of run it takes.
 */
export const mostScoreBy = (seconds: number, dt = 0.1): number => {
  let distance = 0;
  let score = 0;
  const turns = CLEAN_TURN.points / (CHASE.afterCornerSeconds + CHASE.turnSeconds);
  for (let t = 0; t < seconds; t += dt) {
    const base = speedAt(distance);
    const ds = base * (1 + CLEAN_TURN.boost) * dt;
    distance += ds;
    score += ds * (CHASE.pointsPerUnit + CHASE.coins.points * mostCoinsPerUnit(base)) + turns * dt;
  }
  return score;
};
