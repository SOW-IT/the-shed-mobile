// Slicer: produce from the Garden is tossed up from below in arcs and falls
// back down; a fast swipe across a piece slices it in two. Let produce fall
// unsliced and you lose one of three lives; slice a beehive or Josh K.'s
// garden gnome and you lose one too. Three or more in one swipe is a combo.
//
// The state is mutated in place, and everything that comes and goes (pieces
// in the air, cut halves, juice, the blade's trail, callouts) lives in pools
// made once per run, so a frame allocates nothing. Every step is a function
// of the state and its seed, so tests can replay a run.

import { random } from "./random";

export type ProduceKind = "lettuce" | "tomato" | "carrot" | "strawberry" | "pumpkin" | "watermelon";
export type SpecialKind = "golden" | "can";
export type HazardKind = "hive" | "gnome";
export type ItemKind = ProduceKind | SpecialKind | HazardKind;

const PRODUCE: readonly ProduceKind[] = ["lettuce", "tomato", "carrot", "strawberry", "pumpkin", "watermelon"];
const HAZARDS: readonly HazardKind[] = ["hive", "gnome"];

export const isHazard = (kind: ItemKind): kind is HazardKind => kind === "hive" || kind === "gnome";

/**
 * Each kind's size (its hit circle's radius, board pixels), its points, and
 * how high it flies: the apex as a share of the board's height from the
 * top, lowest and highest. Small things are worth more and fly higher;
 * the watermelon is big, heavy and low.
 */
export const KINDS: Record<ItemKind, { r: number; points: number; apex: readonly [number, number] }> = {
  lettuce: { r: 40, points: 1, apex: [0.2, 0.42] },
  tomato: { r: 35, points: 1, apex: [0.15, 0.4] },
  carrot: { r: 32, points: 2, apex: [0.12, 0.35] },
  strawberry: { r: 26, points: 3, apex: [0.1, 0.3] },
  pumpkin: { r: 48, points: 2, apex: [0.3, 0.5] },
  watermelon: { r: 56, points: 2, apex: [0.35, 0.55] },
  // The golden pumpkin: rare, and worth a lot.
  golden: { r: 46, points: 25, apex: [0.15, 0.3] },
  // Josh K.'s watering can: a frenzy, a burst of produce from both sides.
  can: { r: 38, points: 5, apex: [0.18, 0.35] },
  hive: { r: 40, points: 0, apex: [0.15, 0.45] },
  gnome: { r: 40, points: 0, apex: [0.15, 0.45] },
};

export const SLICER = {
  lives: 3,
  /**
   * Board pixels per second², at the start's pace. Low, so pieces hang in
   * the air on the landscape board (staging feedback: 700 fell too fast).
   */
  gravity: 220,
  /**
   * The pace rises with each wave, quickly to `brisk` (wave 13), then slowly
   * on to `maxSpeed` (wave 53).
   */
  speedStep: 0.035,
  brisk: 1.45,
  lateSpeedStep: 0.005,
  maxSpeed: 1.65,
  /** A blade segment slower than this (board pixels a second) doesn't cut. */
  minBladeSpeed: 380,
  /** Nor does a stroke until the finger has moved this far: a tap never slices. */
  minTravel: 18,
  /**
   * A combo ("N in one swipe") counts what one roughly straight stretch of a
   * stroke cuts. The blade cuts wherever it's dragged; a bend only starts a
   * new stretch, and a new count (Daniel, 1 Dec: "it shouldn't stop slicing
   * ... but it shouldn't give you the combo"). A stretch's direction is set
   * once it has gone this far (board px) from where it began to cut...
   */
  aimTravel: 28,
  /**
   * ...and a stroke whose path runs this far (board px) from where it began
   * to cut, without getting SLICER.aimTravel away, is going round in tight
   * circles, not swiping: its stretch ends as well. A half circle across 28 px is
   * about 44 px of path, so arcs get their aim long before this. Once the
   * direction is set, the same goes for a path this long that never gets
   * SLICER.headingStep from the last heading read.
   */
  aimPath: 56,
  /**
   * ...and once the path heads more than this many degrees off that
   * direction, the stretch is over and its combo is counted. Gentle curves
   * stay inside it; a circle, a zigzag or a fast scribble doesn't.
   */
  maxTurn: 55,
  /** The path's heading is read over steps at least this long (board px), so a finger's jitter isn't a turn. */
  headingStep: 12,
  /** Slices this close together (seconds) in one stroke are one swipe. */
  comboGap: 0.28,
  comboMin: 3,
  /** A combo of n pays n more points. */
  comboEach: 1,
  /** How long the blade's trail takes to fade (seconds). */
  trailSeconds: 0.14,
  /**
   * Between waves, at the start and at the fastest (from wave `gapWaves` on).
   * Never under 0.35 s: closer, a late wave could pay faster than the
   * server's 80 points a second. Later waves get busier inside instead.
   */
  waveGap: [0.9, 0.35] as const,
  gapWaves: 20,
  /** A watering can's frenzy: how long, and a toss this often (seconds of game time). */
  frenzySeconds: 3,
  frenzyEvery: 0.2,
  /** The edge pieces keep clear of, beyond their own size. */
  margin: 8,
  /** Nothing flies up behind the lives row. */
  topClear: 40,
  /** Required produce is on screen for at least this long (real seconds). */
  minVisible: 0.75,
  /** Room left between a hazard and a piece of produce, beyond both their sizes. */
  hazardClear: 40,
  /**
   * And for this long, at least: a comfortable time to slice it there (real
   * seconds). 0.25 let a hive shadow a piece for nearly its whole flight
   * (staging feedback).
   */
  clearWindow: 0.6,
  /**
   * A player can make a straight swipe this often (real seconds: lift, aim,
   * swipe). Each wave can be cleared one piece a swipe at this pace, each
   * cut at a moment it's clear of every hazard (swipeable).
   */
  swipeEvery: 0.25,
  /**
   * A cut throws its halves apart, across the swipe, and drags them along it
   * (board px/s at the fastest cut, SLICER.fastCut, and a quarter of that at
   * the slowest that cuts). Capped, so halves clear the scene briskly
   * without flying far across what's still in the air.
   */
  halfApart: 300,
  halfAlong: 220,
  fastCut: 2400,
  /** Halves are drawn this much smaller than the whole piece. */
  halfScale: 0.85,
  /** How long a cut half lasts (real seconds) before it has faded away. */
  halfSeconds: 1.1,
  /** Juice drops per slice (the board draws fewer with less animation on). */
  drops: 7,
} as const;

const TRAIL = 12;
/** Half a callout's widest, so it stays on the board. */
const CALLOUT_HALF = 105;
// Sized for the busiest late wave plus a frenzy: no pool runs dry, and a frame
// still allocates nothing.
const ITEM_POOL = 32;
const HALF_POOL = 64;
const DROP_POOL = 128;
const CALLOUT_POOL = 4;
const STROKE_POOL = 2;
const MAX_TOSSES = 18;

export type Item = {
  key: string;
  active: boolean;
  kind: ItemKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  spin: number;
  /** Costs a life if it falls unsliced. */
  required: boolean;
  /** A hazard that's been hit: it tumbles away and can't be hit again. */
  hit: boolean;
  /** Test builds: hangs where it is until it's sliced. */
  still: boolean;
};

export type Half = {
  key: string;
  active: boolean;
  kind: ItemKind;
  side: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Degrees: the cut's direction, then the spin since. */
  angle: number;
  spin: number;
  /** 1 when cut, fading to 0 within SLICER.halfSeconds, so halves never pile up. */
  life: number;
};

export type Drop = { key: string; active: boolean; kind: ItemKind; x: number; y: number; vx: number; vy: number; life: number; size: number };

type TrailPoint = { x: number; y: number; at: number };

export type Stroke = {
  key: string;
  /** The touch's id while a finger is down, else null (its trail still fades). */
  touch: number | null;
  points: TrailPoint[];
  /** Where the next point goes, and how many are in use. */
  head: number;
  count: number;
  lastX: number;
  lastY: number;
  /** The input clock (seconds) at the last point, for the blade's speed. */
  lastT: number;
  travel: number;
  /** Slices in this straight stretch so far, and the game time of the last. */
  chain: number;
  chainAt: number;
  /** This stretch has begun cutting, and its heading is read from (stepX, stepY). */
  aiming: boolean;
  /** Where it began to cut, and how far it had travelled by then. */
  startX: number;
  startTravel: number;
  startY: number;
  stepX: number;
  stepY: number;
  /** How far it had travelled when the heading was last read at (stepX, stepY). */
  stepTravel: number;
  /** The stretch's direction (a unit vector), or 0, 0 until it has gone SLICER.aimTravel. */
  aimX: number;
  aimY: number;
};

export type CalloutTone = "combo" | "golden" | "frenzy" | "hazard" | "miss";
export type Callout = { key: string; active: boolean; text: string; tone: CalloutTone; x: number; y: number; life: number };

/** A toss waiting to go, in game time. */
type Toss = { at: number; kind: ItemKind; x: number; vx: number; vy: number; required: boolean };

export type SlicerEnd = "misses" | "hive" | "gnome";

export type SlicerState = {
  over: boolean;
  score: number;
  /** Real seconds since the run began (the run's length the server checks). */
  time: number;
  /** Game seconds: real time at the wave's pace. */
  clock: number;
  seed: number;
  width: number;
  height: number;
  lives: number;
  wave: number;
  /** The pace of the wave in play: the one its tosses were checked at. */
  speed: number;
  nextWaveAt: number;
  pending: Toss[];
  pendingCount: number;
  items: Item[];
  halves: Half[];
  drops: Drop[];
  strokes: Stroke[];
  callouts: Callout[];
  frenzyUntil: number;
  frenzyNext: number;
  frenzySide: number;
  end: SlicerEnd | null;
  /** Counters the screen reads for haptics: each goes up when it happens. */
  sliced: number;
  hazardsHit: number;
  missed: number;
  combos: number;
  best: number;
};

const pool = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));

export const newSlicer = (width: number, height: number, seed: number): SlicerState => ({
  over: false,
  score: 0,
  time: 0,
  clock: 0,
  seed,
  width,
  height,
  lives: SLICER.lives,
  wave: 0,
  nextWaveAt: 0.5,
  speed: speedAt(0),
  pending: pool(MAX_TOSSES, () => ({ at: 0, kind: "tomato", x: 0, vx: 0, vy: 0, required: false })),
  pendingCount: 0,
  items: pool(ITEM_POOL, (i) => ({ key: `item-${i}`, active: false, kind: "tomato", x: 0, y: 0, vx: 0, vy: 0, r: 0, angle: 0, spin: 0, required: false, hit: false, still: false })),
  halves: pool(HALF_POOL, (i) => ({ key: `half-${i}`, active: false, kind: "tomato", side: 0, x: 0, y: 0, vx: 0, vy: 0, r: 0, angle: 0, spin: 0, life: 0 })),
  drops: pool(DROP_POOL, (i) => ({ key: `drop-${i}`, active: false, kind: "tomato", x: 0, y: 0, vx: 0, vy: 0, life: 0, size: 0 })),
  strokes: pool(STROKE_POOL, (i) => ({
    key: `stroke-${i}`,
    touch: null,
    points: pool(TRAIL, () => ({ x: 0, y: 0, at: -1 })),
    head: 0,
    count: 0,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    travel: 0,
    chain: 0,
    chainAt: 0,
    aiming: false,
    startX: 0,
    startTravel: 0,
    startY: 0,
    stepX: 0,
    stepY: 0,
    stepTravel: 0,
    aimX: 0,
    aimY: 0,
  })),
  callouts: pool(CALLOUT_POOL, (i) => ({ key: `callout-${i}`, active: false, text: "", tone: "combo", x: 0, y: 0, life: 0 })),
  frenzyUntil: 0,
  frenzyNext: 0,
  frenzySide: 0,
  end: null,
  sliced: 0,
  hazardsHit: 0,
  missed: 0,
  combos: 0,
  best: 0,
});

// ---------------------------------------------------------------- waves

/** How much faster than the start wave `wave` plays. */
export const speedAt = (wave: number) => {
  const early = 1 + SLICER.speedStep * wave;
  if (early <= SLICER.brisk) return early;
  const brisk = (SLICER.brisk - 1) / SLICER.speedStep;
  return Math.min(SLICER.maxSpeed, SLICER.brisk + SLICER.lateSpeedStep * (wave - brisk));
};

/**
 * Required produce in a wave: one or two at a time for the first waves,
 * six by wave 9, then one more every five waves, to twelve by wave 39.
 */
export const produceCount = (wave: number) => (wave < 10 ? Math.min(6, 1 + Math.floor((wave + 1) / 2)) : Math.min(12, 6 + Math.floor((wave - 9) / 5)));

/** Chances at a hazard in a wave (none in the first two), and the chance of each. */
export const hazardTries = (wave: number) => (wave < 2 ? 0 : wave < 6 ? 1 : wave < 14 ? 2 : wave < 26 ? 3 : wave < 40 ? 4 : 5);
const hazardChance = (wave: number) => Math.min(0.85, 0.2 + 0.04 * wave);

/** How far apart a wave's tosses go up (game seconds): one at a time at first, then quicker bunches. */
const tossSpacing = (rng: Rng, wave: number) => {
  if (wave < 4) return 0.45;
  const k = Math.min(1, (wave - 4) / 36);
  return between(rng, 0.08, 0.32 - 0.12 * k);
};

export type WaveToss = { at: number; kind: ItemKind; x: number; vx: number; vy: number; required: boolean; r: number };
export type Wave = { tosses: WaveToss[]; speed: number };

type Rng = { seed: number };
const between = (rng: Rng, low: number, high: number) => low + random(rng) * (high - low);
const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(random(rng) * list.length))];

/**
 * A toss from below the board that peaks at `apexY` (from the top) and lands
 * at `xEnd`: its start and its speed. Gravity is the game's, in game time.
 */
const aimed = (kind: ItemKind, x: number, xEnd: number, apexY: number, height: number) => {
  const r = KINDS[kind].r;
  const rise = height + r - apexY;
  const vy = -Math.sqrt(2 * SLICER.gravity * rise);
  const flight = (2 * -vy) / SLICER.gravity;
  return { x, vx: (xEnd - x) / flight, vy, r };
};

/** Where a toss is `t` game seconds after it goes up. */
export const tossAt = (toss: { x: number; vx: number; vy: number; r: number }, t: number, height: number) => ({
  x: toss.x + toss.vx * t,
  y: height + toss.r + toss.vy * t + 0.5 * SLICER.gravity * t * t,
});

/** Game seconds a toss is on the board, wholly above its bottom edge. */
const visibleSpan = (toss: { vy: number; r: number }): [number, number] => {
  // y(t) = H + r + vy t + g t²/2 ≤ H - r  ⇔  g t²/2 + vy t + 2r ≤ 0.
  const g = SLICER.gravity;
  const disc = toss.vy * toss.vy - 4 * (g / 2) * (2 * toss.r);
  if (disc <= 0) return [0, 0];
  const root = Math.sqrt(disc);
  return [(-toss.vy - root) / g, (-toss.vy + root) / g];
};

const randomToss = (rng: Rng, kind: ItemKind, wave: number, width: number, height: number, at: number, required: boolean): WaveToss => {
  const { r, apex } = KINDS[kind];
  const edge = r + SLICER.margin;
  const x = between(rng, edge, width - edge);
  // Trickier arcs as the waves go on: wider drifts across the board. On a
  // wide board the drift is held to what the height allows, so nothing
  // flies sideways faster than it could be followed.
  // Wider still after wave 12, slowly, to 0.95 by wave 32.
  const share = wave <= 12 ? Math.min(0.75, 0.22 + 0.045 * wave) : Math.min(0.95, 0.76 + 0.01 * (wave - 12));
  const drift = Math.min(width, 1.4 * height) * share;
  const xEnd = Math.min(width - edge, Math.max(edge, x + between(rng, -drift, drift)));
  const apexY = Math.max(SLICER.topClear + r, height * between(rng, apex[0], apex[1]));
  return { at, kind, required, ...aimed(kind, x, xEnd, apexY, height) };
};

/** When each toss of a wave has room to be sliced, clear of the wave's hazards (game seconds, sampled). */
/**
 * The longest stretch (real seconds) of a toss's time on the board when
 * every hazard is at least SLICER.hazardClear clear of it, beyond both their
 * sizes. Then a straight swipe through it, at right angles to the nearest
 * hazard, can't touch that hazard: a hive and a piece of produce may cross,
 * but never overlap for the whole flight.
 */
export const longestClear = (toss: WaveToss, hazards: readonly WaveToss[], height: number, speed: number, enough = Number.POSITIVE_INFINITY, step = 1 / 120): number => {
  const [from, to] = visibleSpan(toss);
  // A run of n clear samples spans n - 1 steps: the first adds nothing.
  let run = -step;
  let longest = 0;
  for (let t = from; t <= to; t += step) {
    const here = tossAt(toss, t, height);
    const clear = hazards.every((hazard) => {
      const since = toss.at + t - hazard.at;
      if (since < 0) return true;
      const there = tossAt(hazard, since, height);
      return Math.hypot(here.x - there.x, here.y - there.y) >= toss.r + hazard.r + SLICER.hazardClear;
    });
    run = clear ? run + step : -step;
    longest = Math.max(longest, run);
    // Long enough for the caller: no need to look further.
    if (longest / speed >= enough) break;
  }
  return longest / speed;
};

/** Whether every piece of produce, and any special, in a wave has its reaction window clear of the hazards. */
export const clearOfHazards = (wave: Wave, height: number): boolean => {
  const hazards = wave.tosses.filter((toss) => isHazard(toss.kind));
  if (hazards.length === 0) return true;
  return wave.tosses.filter((toss) => !isHazard(toss.kind)).every((toss) => longestClear(toss, hazards, height, wave.speed, SLICER.clearWindow, 1 / 60) >= SLICER.clearWindow);
};

/**
 * Whether one straight swipe every SLICER.swipeEvery, each cutting a single
 * piece, can cut every piece of produce (and any special) in a wave while it
 * is on the board and clear of every hazard: the piece that leaves soonest is
 * cut first. More pieces at once is harder, never impossible.
 */
const swipeable = (wave: Wave, height: number): boolean => swipePlan(wave, height) !== null;

/**
 * The plan behind swipeable(): for each piece of produce and special, in the
 * order of `wave.tosses`, the moment (real seconds from the wave's start) one
 * straight swipe cuts it; or null when no such plan exists.
 */
const swipePlan = (wave: Wave, height: number, step = 1 / 30): Map<WaveToss, number> | null => {
  const hazards = wave.tosses.filter((toss) => isHazard(toss.kind));
  // Each piece's clear stretches, in real seconds: [start, end, start, end, ...].
  const windows: { toss: WaveToss; spans: number[]; last: number }[] = [];
  for (const toss of wave.tosses) {
    if (isHazard(toss.kind)) continue;
    const [from, to] = visibleSpan(toss);
    const spans: number[] = [];
    if (hazards.length === 0) spans.push(toss.at + from, toss.at + to);
    else {
      let open = -1;
      for (let t = from; t <= to + 1e-9; t += step) {
        const here = tossAt(toss, t, height);
        const clear = hazards.every((hazard) => {
          const since = toss.at + t - hazard.at;
          if (since < 0) return true;
          const there = tossAt(hazard, since, height);
          return Math.hypot(here.x - there.x, here.y - there.y) >= toss.r + hazard.r + SLICER.hazardClear;
        });
        if (clear && open < 0) open = toss.at + t;
        if (!clear && open >= 0) {
          spans.push(open, toss.at + t - step);
          open = -1;
        }
      }
      if (open >= 0) spans.push(open, toss.at + to);
    }
    if (spans.length === 0) return null;
    for (let i = 0; i < spans.length; i++) spans[i] /= wave.speed;
    windows.push({ toss, spans, last: spans[spans.length - 1] });
  }
  windows.sort((a, b) => a.last - b.last);
  const plan = new Map<WaveToss, number>();
  let free = 0;
  for (const { toss, spans } of windows) {
    let at = -1;
    for (let i = 0; i < spans.length && at < 0; i += 2) if (spans[i + 1] >= free) at = Math.max(free, spans[i]);
    if (at < 0) return null;
    plan.set(toss, at);
    free = at + SLICER.swipeEvery;
  }
  return plan;
};

/**
 * The tosses of wave `wave`: its produce, now and then a special, and from
 * the third wave on, hazards. Every piece of produce is on the board long
 * enough to slice (SLICER.minVisible), and a hazard that would leave one with
 * no clear moment to slice it is tossed elsewhere, or not at all.
 */
export const makeWave = (rng: Rng, wave: number, width: number, height: number): Wave => {
  const speed = speedAt(wave);
  const count = produceCount(wave);
  const tosses: WaveToss[] = [];
  // Early waves go one at a time; later ones in quick bunches.
  const spacing = tossSpacing(rng, wave);
  let at = 0;
  for (let i = 0; i < count; i++) {
    const toss = randomToss(rng, pick(rng, PRODUCE), wave, width, height, at, true);
    tosses.push(toss);
    // A bunch too tight to clear one swipe at a time waits a little.
    while (!swipeable({ tosses, speed }, height)) toss.at += 0.05;
    at = toss.at + spacing;
  }
  const span = at;
  // Specials, now and then: never in the first two waves, one at most.
  if (wave >= 2) {
    const roll = random(rng);
    const kind = roll < 0.05 ? "golden" : roll < 0.1 ? "can" : null;
    if (kind) {
      const special = randomToss(rng, kind, wave, width, height, between(rng, 0, span), false);
      tosses.push(special);
      while (!swipeable({ tosses, speed }, height)) special.at += 0.05;
    }
  }
  for (let i = 0; i < hazardTries(wave); i++) {
    if (random(rng) >= hazardChance(wave)) continue;
    const kind = pick(rng, HAZARDS);
    for (let attempt = 0; attempt < 24; attempt++) {
      const hazard = randomToss(rng, kind, wave, width, height, between(rng, 0, span + 0.2), false);
      const tried: Wave = { tosses: [...tosses, hazard], speed };
      if (clearOfHazards(tried, height) && swipeable(tried, height)) {
        tosses.push(hazard);
        break;
      }
    }
  }
  return { tosses: tosses.sort((a, b) => a.at - b.at), speed };
};

/** Real seconds the produce of a toss is wholly on the board. */
export const visibleSeconds = (toss: WaveToss, speed: number) => {
  const [from, to] = visibleSpan(toss);
  return (to - from) / speed;
};

// ---------------------------------------------------------------- the run

const free = <T extends { active: boolean }>(list: readonly T[]): T | null => {
  for (const slot of list) if (!slot.active) return slot;
  return null;
};

const launch = (state: SlicerState, toss: { kind: ItemKind; x: number; vx: number; vy: number; required: boolean }): Item | null => {
  const slot = free(state.items);
  if (!slot) return null;
  slot.active = true;
  slot.kind = toss.kind;
  slot.r = KINDS[toss.kind].r;
  slot.x = toss.x;
  slot.y = state.height + slot.r;
  slot.vx = toss.vx;
  slot.vy = toss.vy;
  // A hazard starts near upright, so its shape reads at once.
  slot.angle = isHazard(toss.kind) ? (random(state) - 0.5) * 30 : random(state) * 360;
  // A hazard barely turns, so it reads the right way up as it flies.
  slot.spin = (random(state) - 0.5) * (isHazard(toss.kind) ? 50 : 240);
  slot.required = toss.required;
  slot.hit = false;
  slot.still = false;
  return slot;
};

const queueWave = (state: SlicerState) => {
  const wave = makeWave(state, state.wave, state.width, state.height);
  // Played at the pace it was checked at, until the next wave.
  state.speed = wave.speed;
  state.pendingCount = 0;
  for (const toss of wave.tosses) {
    if (state.pendingCount >= state.pending.length) break;
    const slot = state.pending[state.pendingCount++];
    slot.at = state.clock + toss.at;
    slot.kind = toss.kind;
    slot.x = toss.x;
    slot.vx = toss.vx;
    slot.vy = toss.vy;
    slot.required = toss.required;
  }
};

const say = (state: SlicerState, text: string, tone: CalloutTone, x: number, y: number) => {
  let slot = free(state.callouts);
  if (!slot) {
    // The oldest gives way.
    slot = state.callouts[0];
    for (const callout of state.callouts) if (callout.life < slot.life) slot = callout;
  }
  slot.active = true;
  slot.text = text;
  slot.tone = tone;
  // Kept clear of the edges: a callout is up to CALLOUT_HALF either side.
  slot.x = Math.min(state.width - CALLOUT_HALF, Math.max(CALLOUT_HALF, x));
  slot.y = Math.min(state.height - 40, Math.max(SLICER.topClear + 20, y));
  slot.life = 1;
};

const loseLife = (state: SlicerState, why: SlicerEnd) => {
  if (state.over) return;
  state.lives = Math.max(0, state.lives - 1);
  if (state.lives === 0) {
    // A swipe's combo still waiting to be counted is counted now, before the
    // run (and its score) is over; a later lift can't pay it again.
    for (const stroke of state.strokes) if (stroke.chain > 0) endCombo(state, stroke);
    state.over = true;
    state.end = why;
  }
};

const splash = (state: SlicerState, item: Item, count: number) => {
  for (let i = 0; i < count; i++) {
    const drop = free(state.drops);
    if (!drop) return;
    const a = random(state) * Math.PI * 2;
    const speed = 80 + random(state) * 220;
    drop.active = true;
    drop.kind = item.kind;
    drop.x = item.x;
    drop.y = item.y;
    drop.vx = item.vx * 0.3 + Math.cos(a) * speed;
    drop.vy = item.vy * 0.3 + Math.sin(a) * speed;
    drop.life = 1;
    drop.size = 5 + random(state) * 8;
  }
};

/** How hard a cut throws its halves, from the blade's speed (board px/s): a share of the fastest push, 0.25 to 1. */
export const cutPush = (bladeSpeed: number) => Math.min(1, Math.max(0.25, bladeSpeed / SLICER.fastCut));

const cutInTwo = (state: SlicerState, item: Item, dx: number, dy: number, bladeSpeed: number) => {
  const length = Math.hypot(dx, dy) || 1;
  // Along the swipe, as the blade drags them.
  const ux = dx / length;
  const uy = dy / length;
  const push = cutPush(bladeSpeed);
  const apart = SLICER.halfApart * push;
  const along = SLICER.halfAlong * push;
  // Apart, across the cut.
  const nx = -dy / length;
  const ny = dx / length;
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  for (const side of [0, 1] as const) {
    const half = free(state.halves);
    if (!half) return;
    const away = side === 0 ? -1 : 1;
    half.active = true;
    half.kind = item.kind;
    half.side = side;
    // A bit smaller than the whole piece, so they don't crowd what's left.
    half.r = item.r * SLICER.halfScale;
    half.x = item.x + nx * away * item.r * 0.3;
    half.y = item.y + ny * away * item.r * 0.3;
    half.vx = item.vx * 0.5 + nx * away * apart + ux * along;
    half.vy = Math.min(item.vy, 0) * 0.3 + ny * away * apart + uy * along - 40;
    half.angle = angle;
    half.spin = away * (60 + 240 * push + random(state) * 60);
    half.life = 1;
  }
};

/** What slicing one item does. `dx, dy` is the blade's direction. */
const sliceItem = (state: SlicerState, item: Item, dx: number, dy: number, stroke: Stroke | null, bladeSpeed = SLICER.fastCut / 2) => {
  if (isHazard(item.kind)) {
    // Knocked away, tumbling.
    item.hit = true;
    item.vx = dx >= 0 ? 160 : -160;
    item.vy = Math.min(item.vy, 0) * 0.3 - 180;
    item.spin = dx >= 0 ? 540 : -540;
    state.hazardsHit++;
    say(state, item.kind === "hive" ? "Bzzz! Leave the bees be" : "Not Josh's gnome!", "hazard", item.x, item.y - item.r - 40);
    splash(state, item, 6);
    loseLife(state, item.kind);
    return;
  }
  item.active = false;
  state.sliced++;
  state.score += KINDS[item.kind].points;
  cutInTwo(state, item, dx, dy, bladeSpeed);
  splash(state, item, SLICER.drops);
  if (item.kind === "golden") say(state, `Golden pumpkin +${KINDS.golden.points}`, "golden", item.x, item.y - 40);
  if (item.kind === "can") {
    say(state, "Frenzy!", "frenzy", state.width / 2, state.height * 0.3);
    state.frenzyUntil = state.clock + SLICER.frenzySeconds;
    state.frenzyNext = state.clock;
  }
  if (stroke) {
    stroke.chain++;
    stroke.chainAt = state.time;
  }
};

const endCombo = (state: SlicerState, stroke: Stroke) => {
  const n = stroke.chain;
  stroke.chain = 0;
  if (n < SLICER.comboMin) return;
  const bonus = n * SLICER.comboEach;
  state.score += bonus;
  state.combos++;
  state.best = Math.max(state.best, n);
  say(state, `${n} in one swipe! +${bonus}`, "combo", stroke.lastX, stroke.lastY - 50);
};

/** Distance from (px, py) to the segment from (ax, ay) to (bx, by). */
export const segmentDistance = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => {
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const k = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length2));
  return Math.hypot(ax + dx * k - px, ay + dy * k - py);
};

/** Whether a blade segment cuts a circle. */
export const segmentHitsCircle = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, r: number) =>
  segmentDistance(ax, ay, bx, by, cx, cy) <= r;

const strokeOf = (state: SlicerState, touch: number) => state.strokes.find((stroke) => stroke.touch === touch) ?? null;

const addPoint = (state: SlicerState, stroke: Stroke, x: number, y: number) => {
  const point = stroke.points[stroke.head];
  point.x = x;
  point.y = y;
  point.at = state.time;
  stroke.head = (stroke.head + 1) % stroke.points.length;
  stroke.count = Math.min(stroke.points.length, stroke.count + 1);
};

/** A finger (or the mouse) goes down at (x, y). `t` is the input clock in seconds. */
export const bladeDown = (state: SlicerState, touch: number, x: number, y: number, t: number) => {
  if (state.over || strokeOf(state, touch)) return;
  // A free stroke, else the one whose trail is oldest.
  let stroke = state.strokes.find((s) => s.touch === null && s.chain === 0) ?? state.strokes.find((s) => s.touch === null);
  if (!stroke) return;
  if (stroke.chain > 0) endCombo(state, stroke);
  stroke.touch = touch;
  stroke.count = 0;
  stroke.head = 0;
  stroke.travel = 0;
  stroke.lastX = x;
  stroke.lastY = y;
  stroke.lastT = t;
  stroke.aiming = false;
  stroke.aimX = 0;
  stroke.aimY = 0;
  addPoint(state, stroke, x, y);
};

/** cos(SLICER.maxTurn): a heading whose dot with the aim is below this has turned too far. */
const MAX_TURN_COS = Math.cos((SLICER.maxTurn * Math.PI) / 180);

/**
 * Whether the stroke, moving to (x, y), is still one straight stretch. Before
 * it first cuts it may wander; from there its direction is set over
 * SLICER.aimTravel, and a heading past SLICER.maxTurn off it ends the stretch.
 */
const staysStraight = (stroke: Stroke, x: number, y: number) => {
  if (!stroke.aiming) return true;
  if (stroke.aimX === 0 && stroke.aimY === 0) {
    const ax = x - stroke.startX;
    const ay = y - stroke.startY;
    const far = Math.hypot(ax, ay);
    // Not far yet: fine, unless it's been going round in tight circles.
    if (far < SLICER.aimTravel) return stroke.travel - stroke.startTravel < SLICER.aimPath;
    stroke.aimX = ax / far;
    stroke.aimY = ay / far;
    stroke.stepX = x;
    stroke.stepY = y;
    stroke.stepTravel = stroke.travel;
    return true;
  }
  // The heading since the last step, or this segment's if it alone is long enough.
  let hx = x - stroke.stepX;
  let hy = y - stroke.stepY;
  let step = Math.hypot(hx, hy);
  if (step < SLICER.headingStep) {
    hx = x - stroke.lastX;
    hy = y - stroke.lastY;
    step = Math.hypot(hx, hy);
    // Too short to read a heading: fine, unless it's circling on the spot.
    if (step < SLICER.headingStep) return stroke.travel - stroke.stepTravel < SLICER.aimPath;
  }
  if ((hx * stroke.aimX + hy * stroke.aimY) / step < MAX_TURN_COS) return false;
  stroke.stepX = x;
  stroke.stepY = y;
  stroke.stepTravel = stroke.travel;
  return true;
};

/** The stretch begins cutting at the start of the segment just moved, `length` long. */
const beginStretch = (stroke: Stroke, length: number) => {
  stroke.aiming = true;
  stroke.startX = stroke.lastX;
  stroke.startY = stroke.lastY;
  stroke.startTravel = stroke.travel - length;
  stroke.aimX = 0;
  stroke.aimY = 0;
};

/**
 * The finger moves to (x, y). A segment that's fast enough, once the stroke
 * has gone far enough, slices whatever it crosses, wherever the finger goes.
 * Only what one roughly straight stretch cuts counts as one swipe's combo
 * (staysStraight): when the path bends too far, that combo is counted and the
 * next stretch counts from nothing.
 */
export const bladeMove = (state: SlicerState, touch: number, x: number, y: number, t: number) => {
  const stroke = strokeOf(state, touch);
  if (!stroke || state.over) return;
  const dx = x - stroke.lastX;
  const dy = y - stroke.lastY;
  const length = Math.hypot(dx, dy);
  if (length < 0.5) return;
  const seconds = Math.max(1 / 1000, t - stroke.lastT);
  stroke.travel += length;
  const fast = stroke.travel >= SLICER.minTravel && length / seconds >= SLICER.minBladeSpeed;
  // A stretch begins where it first cuts: its direction is read from there.
  if (fast && !stroke.aiming) beginStretch(stroke, length);
  if (!staysStraight(stroke, x, y)) {
    // Turned too far: that stretch's combo is counted, and the blade cuts on
    // in a new stretch from the bend, counting from nothing.
    endCombo(state, stroke);
    stroke.aiming = false;
    if (fast) {
      beginStretch(stroke, length);
      staysStraight(stroke, x, y);
    }
  }
  if (fast) {
    for (const item of state.items) {
      if (item.active && !item.hit && segmentHitsCircle(stroke.lastX, stroke.lastY, x, y, item.x, item.y, item.r)) sliceItem(state, item, dx, dy, stroke, length / seconds);
      if (state.over) break;
    }
  }
  stroke.lastX = x;
  stroke.lastY = y;
  stroke.lastT = t;
  addPoint(state, stroke, x, y);
};

/** The finger lifts: its swipe's combo, if any, is counted. */
export const bladeUp = (state: SlicerState, touch: number) => {
  const stroke = strokeOf(state, touch);
  if (!stroke) return;
  endCombo(state, stroke);
  stroke.touch = null;
};

/** Every finger lifts (the touch was cancelled, or the screen lost it). */
export const bladesUp = (state: SlicerState) => {
  for (const stroke of state.strokes) if (stroke.touch !== null) bladeUp(state, stroke.touch);
};

const frenzyToss = (state: SlicerState) => {
  const kind = PRODUCE[Math.floor(random(state) * PRODUCE.length) % PRODUCE.length];
  const r = KINDS[kind].r;
  const fromLeft = state.frenzySide++ % 2 === 0;
  const edge = r + SLICER.margin;
  const x = fromLeft ? edge + random(state) * state.width * 0.2 : state.width - edge - random(state) * state.width * 0.2;
  const xEnd = fromLeft ? state.width * (0.55 + random(state) * 0.3) : state.width * (0.15 + random(state) * 0.3);
  const apexY = Math.max(SLICER.topClear + r, state.height * (0.15 + random(state) * 0.25));
  launch(state, { kind, required: false, ...aimed(kind, x, Math.min(state.width - edge, Math.max(edge, xEnd)), apexY, state.height) });
};

/** One step of `dt` real seconds. */
export const stepSlicer = (state: SlicerState, dt: number): SlicerState => {
  if (state.over) return state;
  state.time += dt;
  const gdt = dt * state.speed;
  state.clock += gdt;
  const g = SLICER.gravity;

  // Tosses due.
  let kept = 0;
  for (let i = 0; i < state.pendingCount; i++) {
    const toss = state.pending[i];
    if (toss.at <= state.clock) launch(state, toss);
    else {
      if (kept !== i) Object.assign(state.pending[kept], toss);
      kept++;
    }
  }
  state.pendingCount = kept;

  // A frenzy tosses produce from both sides.
  if (state.clock < state.frenzyUntil) {
    while (state.frenzyNext <= state.clock) {
      frenzyToss(state);
      state.frenzyNext += SLICER.frenzyEvery;
    }
  }

  // The pieces fly; one that falls unsliced off the bottom is a miss.
  let flying = 0;
  for (const item of state.items) {
    if (!item.active) continue;
    if (item.still) {
      flying++;
      continue;
    }
    item.vy += g * gdt;
    item.x += item.vx * gdt;
    item.y += item.vy * gdt;
    item.angle += item.spin * gdt;
    if (item.vy > 0 && item.y > state.height + item.r) {
      item.active = false;
      if (item.required) {
        state.missed++;
        say(state, "Missed", "miss", item.x, state.height - 50);
        loseLife(state, "misses");
        if (state.over) return state;
      }
      continue;
    }
    flying++;
  }

  for (const half of state.halves) {
    if (!half.active) continue;
    half.vy += g * gdt;
    half.x += half.vx * gdt;
    half.y += half.vy * gdt;
    half.angle += half.spin * gdt;
    half.life -= dt / SLICER.halfSeconds;
    if (half.life <= 0 || half.y > state.height + half.r * 2) half.active = false;
  }
  for (const drop of state.drops) {
    if (!drop.active) continue;
    drop.vy += g * 0.6 * gdt;
    drop.x += drop.vx * gdt;
    drop.y += drop.vy * gdt;
    drop.life -= dt * 1.6;
    if (drop.life <= 0) drop.active = false;
  }
  for (const callout of state.callouts) {
    if (!callout.active) continue;
    callout.life -= dt / 1.1;
    callout.y -= 24 * dt;
    if (callout.life <= 0) callout.active = false;
  }
  // A swipe that's gone quiet counts its combo.
  for (const stroke of state.strokes) {
    if (stroke.chain > 0 && state.time - stroke.chainAt > SLICER.comboGap) endCombo(state, stroke);
  }

  // The next wave, once this one is over.
  if (state.pendingCount === 0 && flying === 0 && state.clock >= state.frenzyUntil) {
    if (state.nextWaveAt < 0) {
      const k = Math.min(1, state.wave / SLICER.gapWaves);
      state.nextWaveAt = state.time + SLICER.waveGap[0] + (SLICER.waveGap[1] - SLICER.waveGap[0]) * k;
    } else if (state.time >= state.nextWaveAt) {
      queueWave(state);
      state.wave++;
      state.nextWaveAt = -1;
    }
  }
  return state;
};

/** The blade's trail: each stroke's points, newest last, with how faded each is (1 fresh, 0 gone). */
export const trailOf = (state: SlicerState, stroke: Stroke, into: { x: number; y: number; fade: number }[]) => {
  let n = 0;
  for (let i = stroke.count; i > 0; i--) {
    const point = stroke.points[(stroke.head - i + stroke.points.length) % stroke.points.length];
    const age = state.time - point.at;
    if (age > SLICER.trailSeconds || point.at < 0) continue;
    const slot = into[n++];
    slot.x = point.x;
    slot.y = point.y;
    slot.fade = 1 - age / SLICER.trailSeconds;
  }
  return n;
};

export const TRAIL_POINTS = TRAIL;

/**
 * A touch on the screen as a point on the board. `box` is the board's box on
 * the screen. Turned a quarter turn clockwise, the board's left edge runs
 * down the screen from the box's top-right corner, and its top runs leftward.
 */
export const boardPoint = (box: { x: number; y: number; w: number; h: number }, turned: boolean, boardWidth: number, pageX: number, pageY: number) => {
  if (turned) {
    const scale = box.h / boardWidth || 1;
    return { x: (pageY - box.y) / scale, y: (box.x + box.w - pageX) / scale };
  }
  const scale = box.w / boardWidth || 1;
  return { x: (pageX - box.x) / scale, y: (pageY - box.y) / scale };
};


// ---------------------------------------------------------------- self-play

/**
 * Test builds: a run that plays itself, slicing each piece of produce (and
 * any special) once it's well on the board and never a hazard, until the
 * score reaches `target`. Then it stops, and three pieces fall.
 */
export const autoStepTo =
  (target: number) =>
  (state: SlicerState, dt: number): SlicerState => {
    stepSlicer(state, dt);
    if (state.over || state.score >= target) return state;
    for (const item of state.items) {
      if (!item.active || isHazard(item.kind)) continue;
      if (item.y < state.height * 0.75 && item.vy > -200) sliceItem(state, item, 1, -0.3, null);
    }
    return state;
  };

/**
 * Test builds: a practice run that opens with three tomatoes hanging still
 * across the middle of the board, for a check to slice in one swipe. They
 * never fall; the waves start once they're sliced.
 */
/** Test builds: a run that starts at wave `wave`, to see (and time) a late wave. */
export const fromWave = (state: SlicerState, wave: number): SlicerState => {
  state.wave = Math.max(0, Math.floor(wave));
  state.speed = speedAt(state.wave);
  return state;
};

export const HANG_Y = 0.45;
export const hangingStart = (state: SlicerState): SlicerState => {
  for (const x of [0.25, 0.5, 0.75]) {
    const item = launch(state, { kind: "tomato", x: x * state.width, vx: 0, vy: 0, required: false });
    if (!item) continue;
    item.y = HANG_Y * state.height;
    item.still = true;
    item.spin = 0;
    item.angle = 0;
  }
  return state;
};

// ---------------------------------------------------------------- previews

export const SLICER_PREVIEWS = ["start", "midwave", "combo", "hazard", "late", "over"] as const;
export type SlicerPreview = (typeof SLICER_PREVIEWS)[number];
export const isSlicerPreview = (value: string): value is SlicerPreview => (SLICER_PREVIEWS as readonly string[]).includes(value);

const place = (state: SlicerState, kind: ItemKind, x: number, y: number, required = true) => {
  const item = launch(state, { kind, x: x * state.width, vx: 0, vy: -100, required });
  if (item) item.y = y * state.height;
};

const swipeAcross = (state: SlicerState, points: readonly (readonly [number, number])[]) => {
  const touch = 99;
  let t = 0;
  bladeDown(state, touch, points[0][0] * state.width, points[0][1] * state.height, t);
  for (const [x, y] of points.slice(1)) {
    t += 0.02;
    bladeMove(state, touch, x * state.width, y * state.height, t);
  }
};

/**
 * A preview's moment, a breath after the swipe: the halves apart and the
 * juice flying, the blade's trail still showing, nothing else moved.
 */
const settle = (state: SlicerState) => {
  const dt = 0.07;
  for (const half of state.halves) {
    if (!half.active) continue;
    half.x += half.vx * dt;
    half.y += half.vy * dt;
    half.angle += half.spin * dt;
  }
  for (const drop of state.drops) {
    if (!drop.active) continue;
    drop.x += drop.vx * dt;
    drop.y += drop.vy * dt;
  }
  for (const item of state.items) {
    if (item.active && item.hit) {
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.angle += item.spin * dt;
    }
  }
};

/** A still moment of a run, for screenshots: the same every time. */
export const previewSlicer = (preview: SlicerPreview, width: number, height: number): SlicerState => {
  const state = newSlicer(width, height, 7);
  state.nextWaveAt = Number.POSITIVE_INFINITY;
  state.time = 1;
  if (preview === "start") {
    place(state, "tomato", 0.3, 0.55);
    place(state, "watermelon", 0.68, 0.7);
    return state;
  }
  if (preview === "midwave") {
    state.wave = 6;
    state.score = 42;
    place(state, "pumpkin", 0.22, 0.42);
    place(state, "strawberry", 0.5, 0.25);
    place(state, "carrot", 0.78, 0.5);
    place(state, "lettuce", 0.62, 0.72);
    place(state, "hive", 0.36, 0.66, false);
    swipeAcross(state, [[0.3, 0.86], [0.55, 0.78], [0.7, 0.74]]);
    settle(state);
    return state;
  }
  if (preview === "combo") {
    state.wave = 9;
    state.score = 118;
    place(state, "tomato", 0.2, 0.45);
    place(state, "carrot", 0.4, 0.42);
    place(state, "strawberry", 0.6, 0.4);
    place(state, "lettuce", 0.8, 0.38);
    place(state, "golden", 0.5, 0.7, false);
    swipeAcross(state, [[0.06, 0.48], [0.25, 0.45], [0.45, 0.42], [0.65, 0.4], [0.9, 0.37]]);
    const stroke = state.strokes[0];
    endCombo(state, stroke);
    state.strokes[0].touch = null;
    settle(state);
    return state;
  }
  if (preview === "hazard") {
    state.wave = 5;
    state.score = 27;
    state.lives = 2;
    place(state, "gnome", 0.5, 0.45, false);
    place(state, "tomato", 0.25, 0.62);
    place(state, "pumpkin", 0.75, 0.6);
    swipeAcross(state, [[0.3, 0.3], [0.45, 0.4], [0.6, 0.5]]);
    settle(state);
    return state;
  }
  if (preview === "late") {
    // Wave 50: a sky full of produce, two hives and a gnome among it, a
    // straight swipe through three, and their halves and juice flying.
    state.wave = 50;
    state.score = 1240;
    state.lives = 2;
    place(state, "tomato", 0.12, 0.62);
    place(state, "strawberry", 0.24, 0.3);
    place(state, "lettuce", 0.36, 0.55);
    place(state, "carrot", 0.47, 0.36);
    place(state, "watermelon", 0.6, 0.66);
    place(state, "pumpkin", 0.72, 0.42);
    place(state, "tomato", 0.84, 0.28);
    place(state, "strawberry", 0.9, 0.7);
    place(state, "carrot", 0.3, 0.8);
    place(state, "lettuce", 0.66, 0.18);
    place(state, "hive", 0.52, 0.16, false);
    place(state, "hive", 0.18, 0.84, false);
    place(state, "gnome", 0.8, 0.86, false);
    swipeAcross(state, [[0.05, 0.6], [0.25, 0.58], [0.42, 0.56], [0.6, 0.54]]);
    settle(state);
    return state;
  }
  // Over: the last life lost to a missed piece.
  state.wave = 7;
  state.score = 64;
  state.lives = 0;
  state.over = true;
  state.end = "misses";
  say(state, "Missed", "miss", width * 0.4, height - 50);
  place(state, "watermelon", 0.7, 0.8);
  return state;
};
