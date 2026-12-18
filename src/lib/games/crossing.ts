// Crossing: hop across the World's garden, one square at a time,
// over paths the garden's vehicles drive along, water you cross on planks
// and lily pads, and the garden train's fast lane. Rows are made ahead of
// you for ever. Everything here is pure: a step takes a state and returns
// the next, and everything that moves is where the clock says it is, so the
// solver and the tests can replay a run.

import { LOOK_VERSION, type Look } from "../../../shared/world";
import { CROSSING as C, levelAt, rampAt, VEHICLE_KINDS, VEHICLES, type VehicleKind } from "./crossingTuning";
import { between, random } from "./random";

/**
 * Who you hop as when you pick Original: a Shed gardener in the Garden's
 * forest green.
 */
export const ORIGINAL_GARDENER: Look = {
  v: LOOK_VERSION,
  skin: 3,
  hair: 2,
  hairColour: 1,
  shirt: 2,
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
  pantsColour: 2,
  favourite: 3,
};

export type Move = "up" | "down" | "left" | "right";

/** Something that moves along a lane: where it starts along the lane's loop, and how long it is. */
type Mover = { id: number; offset: number; length: number };

/**
 * A lane of things moving one way at one speed, round a loop `period`
 * squares long. A loop is longer than the board, so each mover leaves one
 * side before it comes back in at the other.
 */
type Lane = { dir: -1 | 1; speed: number; period: number; pad: number; movers: readonly Mover[] };

export const PROP_KINDS = ["tree", "rock", "planter"] as const;
export type PropKind = (typeof PROP_KINDS)[number];

/** Safe grass. Each square is clear (null) or has something in the way. A coin sits on the square it names. */
export type GrassRow = { kind: "grass"; index: number; props: readonly (PropKind | null)[]; coin: number | null };
export type RoadRow = Lane & { kind: "road"; index: number; vehicle: VehicleKind; coin: number | null };
/** Water with planks or logs drifting along it, which carry you. */
export type PlankRow = Lane & { kind: "planks"; index: number; style: "plank" | "log" };
/** Water with lily pads that stay put, on the squares listed. */
export type LilyRow = { kind: "lilies"; index: number; pads: readonly number[]; coin: number | null };
/** The fast lane: the garden train, with `warn` seconds of warning before it. */
export type RailRow = Lane & { kind: "rail"; index: number; warn: number };
export type Row = GrassRow | RoadRow | PlankRow | LilyRow | RailRow;

export type EndKind = keyof typeof C.endSeconds;
/** How a run ended, when, and where you were. */
export type CrossingEnd = { kind: EndKind; at: number; x: number; row: number };

type Hop = {
  fromX: number;
  fromRow: number;
  toX: number;
  toRow: number;
  t: number;
  /** A hop forward round something in the way, to the square beside it. */
  diagonal?: true;
  /** A hop forward into a vehicle or the train that was in front when you went: it hits you at half way. */
  into?: "hit" | "train";
};

/** What the generator carries from one strip to the next. */
type Gen = {
  /** The next row to make. */
  next: number;
  /** Hazard rows in a row so far, with no grass between. */
  run: number;
};

export type CrossingState = {
  seed: number;
  /** Rows in order, from `firstRow`. */
  rows: readonly Row[];
  firstRow: number;
  gen: Gen;
  /** Where you stand, or where the hop in progress will land. Across is in squares: 0 is the middle of the left one. */
  x: number;
  row: number;
  hop: Hop | null;
  /** One more hop, waiting for this one to land. */
  queued: Move | null;
  facing: Move;
  /** Your last hop sideways: which way a hop round something in the way goes from the middle square. */
  side: -1 | 1;
  /** The furthest row reached. */
  maxRow: number;
  coins: number;
  /** Rows whose coin has been picked up. */
  taken: readonly number[];
  score: number;
  time: number;
  over: boolean;
  /** Set when the run ends; its ending plays out, then the run is over. */
  end: CrossingEnd | null;
  /** The row at the bottom edge of the board. */
  camRow: number;
  /**
   * When the score last went up (or the run began). Hopping about without
   * reaching a new row or a coin doesn't count: seven seconds of that and
   * Josh comes.
   */
  progressAt: number;
  /** When a hop was last refused (something in the way), for the drawing. */
  bumpedAt: number | null;
};

type Rng = { seed: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const mod = (value: number, by: number) => ((value % by) + by) % by;
const pick = <T,>(rng: Rng, from: readonly T[]): T => from[Math.floor(random(rng) * from.length)];

/** Rows a second the camera creeps forward, at a row. */
export const creepAt = (row: number) => rampAt("creep", row);

/** Where a mover's left end is at a time. Squares, like `x`: a mover `length` long covers left to left + length. */
export const moverLeft = (lane: Lane, mover: Mover, time: number) =>
  mod(mover.offset + lane.dir * lane.speed * time, lane.period) - 0.5 - lane.pad;

/** Seconds until the train's nose reaches the board: 0 while it's on it. */
export const trainDue = (row: RailRow, time: number) => {
  const train = row.movers[0];
  const left = moverLeft(row, train, time);
  if (left + train.length > -0.5 && left < C.cols - 0.5) return 0;
  const away = row.dir > 0 ? mod(-0.5 - train.length - left, row.period) : mod(left - (C.cols - 0.5), row.period);
  return away / row.speed;
};

/** The fast lane's bell is ringing: the train is nearly here, or going through. */
export const warning = (row: RailRow, time: number) => trainDue(row, time) <= row.warn;

// Making rows.

const openRuns = (props: readonly (PropKind | null)[]) => {
  const runs: number[][] = [];
  let run: number[] = [];
  props.forEach((prop, col) => {
    if (prop === null) run.push(col);
    else if (run.length > 0) {
      runs.push(run);
      run = [];
    }
  });
  if (run.length > 0) runs.push(run);
  return runs;
};

const padsOf = (row: Row | undefined) => (row?.kind === "lilies" ? row.pads : []);

const isWater = (row: Row | undefined) => row?.kind === "planks" || row?.kind === "lilies";

/**
 * A grass row. Beside water it only has things at its ends, and keeps any
 * lily pads' squares clear, so its clear squares are one stretch: you can
 * walk to any pad, and to wherever a plank is. (A bank cut in two could
 * leave you on the half no plank can carry you from.) Elsewhere things sit
 * anywhere. Either way, each clear stretch of a grass row below it has a
 * clear square above, so no stretch is a dead end.
 */
const grassRow = (rng: Rng, index: number, below: Row | undefined, above: Row | undefined, bare = false, keep: readonly number[] = []): GrassRow => {
  const props: (PropKind | null)[] = Array.from({ length: C.cols }, () => null);
  const pads = [...padsOf(below), ...padsOf(above)];
  const bank = isWater(below) || isWater(above);
  // With no pads to keep clear, the middle three squares are.
  const low = pads.length > 0 ? Math.min(...pads) : 3;
  const high = pads.length > 0 ? Math.max(...pads) : C.cols - 4;
  if (bare) {
    // The square you start on, and its row.
  } else if (bank) {
    const left = Math.floor(random(rng) * (Math.min(low, 3) + 1));
    const right = Math.floor(random(rng) * (Math.min(C.cols - 1 - high, 3) + 1));
    for (let i = 0; i < left; i++) props[i] = pick(rng, PROP_KINDS);
    for (let i = 0; i < right; i++) props[C.cols - 1 - i] = pick(rng, PROP_KINDS);
  } else {
    const count = Math.floor(random(rng) * levelAt(index).props);
    for (let i = 0; i < count; i++) props[Math.floor(random(rng) * C.cols)] = pick(rng, PROP_KINDS);
  }
  if (below?.kind === "grass") {
    for (const run of openRuns(below.props)) {
      if (!run.every((col) => props[col] !== null)) continue;
      if (!bank) props[pick(rng, run)] = null;
      // On a bank, clear from the stretch's near end to the middle, so the clear squares stay one stretch.
      else if (run[0] > high) for (let col = high; col <= run[0]; col++) props[col] = null;
      else for (let col = run[run.length - 1]; col <= low; col++) props[col] = null;
    }
  }
  for (const col of keep) props[col] = null;
  const open = props.flatMap((prop, col) => (prop === null ? [col] : []));
  const coin = !bare && random(rng) < C.coinChance ? pick(rng, open) : null;
  return { kind: "grass", index, props, coin };
};

/** Slow, long vehicles at the start; the quick ones turn up more as it gets harder. */
const vehicleFor = (rng: Rng, quick: number): VehicleKind => {
  const weights: Record<VehicleKind, number> = { tractor: 3, excavator: 2.5, cart: 2.5, ute: 1.5 + 2 * quick, mower: 1 + 3 * quick };
  let at = random(rng) * VEHICLE_KINDS.reduce((sum, kind) => sum + weights[kind], 0);
  for (const kind of VEHICLE_KINDS) {
    at -= weights[kind];
    if (at < 0) return kind;
  }
  return "tractor";
};

/** The least space between two vehicles at a speed. */
export const minGap = (speed: number) => C.gap.base + speed * C.gap.perSpeed;

/**
 * Which way a lane goes, given the lane under it. Two lanes side by side
 * going the same way at about the same speed would keep their gaps (or
 * their planks) out of step for a long while, so such a lane goes the other
 * way: what's beside you always slides past.
 */
const laneDir = (rng: Rng, speed: number, below: Row | undefined): -1 | 1 => {
  const dir = random(rng) < 0.5 ? -1 : 1;
  const beside = below && below.kind !== "grass" && below.kind !== "lilies" && below.kind !== "rail" ? below : null;
  if (!beside || beside.dir !== dir || Math.abs(beside.speed - speed) >= C.lanesApart) return dir;
  return dir > 0 ? -1 : 1;
};

const roadRow = (rng: Rng, index: number, below: Row | undefined): RoadRow => {
  const level = levelAt(index);
  const vehicle = vehicleFor(rng, level.quick);
  const { length, speed: range } = VEHICLES[vehicle];
  const speed = between(rng, range[0], range[1]) * level.carSpeed;
  const least = minGap(speed);
  const gap = least + level.carGap * between(rng, 0.6, 1.4);
  const count = Math.max(1, Math.round(between(rng, 13, 18) / (length + gap)));
  const period = Math.max(count * (length + gap), C.cols + length + 1);
  const each = period / count;
  const jitter = clamp(each - length - least, 0, 1.5);
  const start = random(rng) * period;
  const movers = Array.from({ length: count }, (_, id) => ({ id, offset: start + id * each + random(rng) * jitter, length }));
  const coin = random(rng) < C.coinChance ? Math.floor(random(rng) * C.cols) : null;
  return { kind: "road", index, vehicle, dir: laneDir(rng, speed, below), speed, period, pad: length, movers, coin };
};

/** The longest plank, which is also a plank lane's `pad`. */
const PLANK_MAX = 4;

const plankRow = (rng: Rng, index: number, below: Row | undefined): PlankRow => {
  const level = levelAt(index);
  const speed = between(rng, C.planks.speed[0], C.planks.speed[1]) * level.plankSpeed;
  // Lengths of 2 to 4 squares, a whole number either side of the level's average.
  const short = Math.floor(level.plankLength);
  const movers: Mover[] = [];
  let at = 0;
  while (at < C.cols + PLANK_MAX + 1) {
    const length = clamp(short + (random(rng) < level.plankLength - short ? 1 : 0), 2, PLANK_MAX);
    movers.push({ id: movers.length, offset: at, length });
    at += length + between(rng, C.planks.gap[0], C.planks.gap[1] + level.plankGap);
  }
  const start = random(rng) * at;
  return {
    kind: "planks",
    index,
    style: random(rng) < 0.5 ? "plank" : "log",
    dir: laneDir(rng, speed, below),
    speed,
    period: at,
    pad: PLANK_MAX,
    movers: movers.map((mover) => ({ ...mover, offset: mover.offset + start })),
  };
};

/** A row of lily pads. Under another row of them, two of its pads are straight above two of theirs. */
const lilyRow = (rng: Rng, index: number, below: Row | undefined): LilyRow => {
  const count = Math.max(3, Math.floor(levelAt(index).lilyPads + random(rng)));
  const pads = new Set<number>();
  const shared = [...padsOf(below)];
  while (pads.size < 2 && shared.length > 0) pads.add(shared.splice(Math.floor(random(rng) * shared.length), 1)[0]);
  while (pads.size < count) pads.add(Math.floor(random(rng) * C.cols));
  const sorted = [...pads].sort((a, b) => a - b);
  return { kind: "lilies", index, pads: sorted, coin: random(rng) < C.coinChance ? pick(rng, sorted) : null };
};

const railRow = (rng: Rng, index: number): RailRow => {
  const level = levelAt(index);
  const speed = level.railSpeed;
  const every = between(rng, C.rail.every[0], C.rail.every[1]) - level.railSooner;
  const period = Math.max(speed * every, C.cols + C.rail.length + 1);
  return {
    kind: "rail",
    index,
    dir: random(rng) < 0.5 ? -1 : 1,
    speed,
    period,
    pad: C.rail.length,
    movers: [{ id: 0, offset: random(rng) * period, length: C.rail.length }],
    warn: level.railWarn,
  };
};

type StripKind = "road" | "water" | "rail";

/** A strip's kind. Straight after water it's never more water, so a river is at most one strip long. */
const stripKind = (rng: Rng, index: number, below: Row | undefined): StripKind => {
  const water = index >= C.waterFrom && !isWater(below) ? 3 : 0;
  const rail = index >= C.railFrom ? 2 : 0;
  const at = random(rng) * (5 + water + rail);
  return at < 5 ? "road" : at < 5 + water ? "water" : "rail";
};

/** A strip of hazard lanes starting at `index`, on top of `below`. */
const strip = (rng: Rng, index: number, below: Row | undefined, room: number): Row[] => {
  const level = levelAt(index);
  const kind = stripKind(rng, index, below);
  const rows: Row[] = [];
  const last = () => rows[rows.length - 1] ?? below;
  if (kind === "road") {
    const lanes = Math.min(room, 5, 1 + Math.floor(random(rng) * level.roadLanes));
    for (let i = 0; i < lanes; i++) rows.push(roadRow(rng, index + i, last()));
  } else if (kind === "water") {
    const lanes = Math.min(room, 6, 1 + Math.floor(random(rng) * level.riverLanes));
    let lilies = below?.kind === "lilies" ? 1 : 0;
    for (let i = 0; i < lanes; i++) {
      if (lilies < 2 && random(rng) < 0.4) {
        rows.push(lilyRow(rng, index + i, last()));
        lilies++;
      } else {
        rows.push(plankRow(rng, index + i, last()));
        lilies = 0;
      }
    }
  } else {
    // The train's lane, with a path either side of it now and then once it's harder.
    const flank = () => rows.length < room - 1 && random(rng) < level.railFlank;
    if (flank()) rows.push(roadRow(rng, index, below));
    rows.push(railRow(rng, index + rows.length));
    if (flank()) rows.push(roadRow(rng, index + rows.length, undefined));
  }
  return rows;
};

/** The next stretch: some grass (less of it further on, and sometimes none), then a strip of lanes. */
const stretch = (rng: Rng, gen: Gen, below: Row | undefined): { rows: Row[]; gen: Gen } => {
  const level = levelAt(gen.next);
  const wanted = gen.next < 4 ? 1 : 1 + Math.floor(random(rng) * level.grass);
  const skip = gen.run < C.maxHazards - 1 && random(rng) < level.skipGrass;
  const grass = skip ? 0 : wanted;
  const lanes = strip(rng, gen.next + grass, grass === 0 ? below : undefined, grass === 0 ? C.maxHazards - gen.run : C.maxHazards);
  const rows: Row[] = [];
  for (let i = 0; i < grass; i++) rows.push(grassRow(rng, gen.next + i, rows[i - 1] ?? below, i === grass - 1 ? lanes[0] : undefined));
  rows.push(...lanes);
  return { rows, gen: { next: gen.next + rows.length, run: (grass === 0 ? gen.run : 0) + lanes.length } };
};

export const rowAt = (state: Pick<CrossingState, "rows" | "firstRow">, index: number): Row | undefined => state.rows[index - state.firstRow];

/** Makes rows as far ahead as the camera needs, and drops the ones well behind it. */
const withRows = (state: CrossingState): CrossingState => {
  const need = Math.max(state.camRow, state.row) + C.ahead;
  const cut = Math.floor(state.camRow) - C.behind - state.firstRow;
  if (state.gen.next > need && cut < 3) return state;
  const rng = { seed: state.seed };
  let rows = state.rows;
  let gen = state.gen;
  if (gen.next <= need) {
    const made = [...rows];
    while (gen.next <= need) {
      const next = stretch(rng, gen, made[made.length - 1]);
      made.push(...next.rows);
      gen = next.gen;
    }
    rows = made;
  }
  if (cut < 3) return { ...state, seed: rng.seed, rows, gen };
  const firstRow = state.firstRow + cut;
  return { ...state, seed: rng.seed, rows: rows.slice(cut), gen, firstRow, taken: state.taken.filter((index) => index >= firstRow) };
};

/** Grass rows before the first stretch: the one you start on, bare, and two with the way ahead clear. */
const START_ROWS = 3;
const RUN_UP = [C.startCol - 1, C.startCol, C.startCol + 1];

export const newCrossing = (seed: number): CrossingState => {
  const rng = { seed };
  const rows: Row[] = [];
  for (let index = -C.behind; index < START_ROWS; index++) rows.push(grassRow(rng, index, rows[rows.length - 1], undefined, index === 0, index > 0 ? RUN_UP : []));
  return withRows({
    seed: rng.seed,
    rows,
    firstRow: -C.behind,
    gen: { next: START_ROWS, run: 0 },
    x: C.startCol,
    row: 0,
    hop: null,
    queued: null,
    facing: "up",
    side: 1,
    maxRow: 0,
    coins: 0,
    taken: [],
    score: 0,
    time: 0,
    over: false,
    end: null,
    camRow: -C.camera.back,
    progressAt: 0,
    bumpedAt: null,
  });
};

// Playing.

/** Where you are right now: part way through a hop, in the row you left until half way. */
export const whereAt = (state: CrossingState) => {
  if (!state.hop) return { x: state.x, row: state.row, lift: 0 };
  const p = clamp(state.hop.t / C.hopSeconds, 0, 1);
  return {
    x: state.hop.fromX + (state.hop.toX - state.hop.fromX) * p,
    row: p < 0.5 ? state.hop.fromRow : state.hop.toRow,
    /** How far through the hop, for the drawing. */
    lift: p,
  };
};

/** The clock the lanes run on: it stops when the run ends, so whatever ended it stays where it was. */
export const worldTime = (state: CrossingState) => state.end?.at ?? state.time;

/**
 * Is a vehicle or the train on you? `care` (seconds) is for the solver: it
 * treats everything as that much earlier and later than it is, so a plan it
 * makes still works a frame or two off.
 */
const struck = (row: RoadRow | RailRow, x: number, time: number, care: number) => {
  const inset = C.inset - (care > 0 ? row.speed * care + 0.05 : 0);
  return row.movers.some((mover) => {
    const left = moverLeft(row, mover, time);
    return x + C.playerHalf > left + inset && x - C.playerHalf < left + mover.length - inset;
  });
};

/** Is there a plank or a pad under you? */
export const afloat = (row: PlankRow | LilyRow, x: number, time: number, care = 0) => {
  if (row.kind === "lilies") return row.pads.includes(Math.round(x));
  const grace = C.plankGrace - (care > 0 ? row.speed * care + 0.1 : 0);
  return row.movers.some((mover) => {
    const left = moverLeft(row, mover, time);
    return x >= left - grace && x <= left + mover.length + grace;
  });
};

export const scoreOf = (maxRow: number, coins: number) => maxRow + coins * C.coinPoints;

const finish = (state: CrossingState, kind: EndKind): CrossingState => {
  const at = whereAt(state);
  // The row and coin of a landing that ends the run still count.
  return { ...state, x: at.x, row: at.row, hop: null, queued: null, score: scoreOf(state.maxRow, state.coins), end: { kind, at: state.time, x: at.x, row: at.row } };
};

const MIDDLE = (C.cols - 1) / 2;

/** Can you land on this square of a grass row or a row of lily pads? */
const footing = (row: GrassRow | LilyRow, col: number) =>
  col >= 0 && col < C.cols && (row.kind === "grass" ? row.props[col] === null : row.pads.includes(col));

/**
 * Where a hop forward lands when the square ahead has nowhere to land (a
 * tree, rock or planter, or open water with no pad): the square beside it,
 * forward-left or forward-right, that you can land on. With both it's the
 * one nearer the middle of the board; from the middle square, the way you
 * last hopped sideways. Null when neither will do.
 */
const diagonalTo = (row: GrassRow | LilyRow, col: number, side: -1 | 1): number | null => {
  const sides = [col - 1, col + 1].filter((to) => footing(row, to));
  if (sides.length < 2) return sides[0] ?? null;
  if (col === MIDDLE) return col + side;
  return col < MIDDLE ? col + 1 : col - 1;
};

const startHop = (state: CrossingState, move: Move): CrossingState => {
  const carried = rowAt(state, state.row)?.kind === "planks";
  const forward = move === "up" || move === "down";
  const toRow = state.row + (move === "up" ? 1 : move === "down" ? -1 : 0);
  // A hop to another row lands square on a column; along a plank it's one square from where you are.
  let toX = forward ? clamp(Math.round(state.x), 0, C.cols - 1) : (carried ? state.x : Math.round(state.x)) + (move === "left" ? -1 : 1);
  const target = rowAt(state, toRow);
  const side = move === "left" ? -1 : move === "right" ? 1 : state.side;
  const off = carried && !forward ? toX < -0.5 || toX > C.cols - 0.5 : toX < 0 || toX > C.cols - 1;
  // Something in the way ahead, or open water: forward goes to the square beside it, if you can land there.
  const round = move === "up" && (target?.kind === "grass" || target?.kind === "lilies") && !footing(target, toX) ? diagonalTo(target, toX, side) : null;
  if (round !== null) toX = round;
  if (!target || off || (target.kind === "grass" && target.props[toX] !== null)) {
    return { ...state, facing: move, side, queued: null, bumpedAt: state.time };
  }
  // A vehicle or the train in front as you hop forward: you hop into it.
  const into = move === "up" && (target.kind === "road" || target.kind === "rail") && struck(target, toX, state.time, 0) ? (target.kind === "rail" ? "train" : "hit") : undefined;
  const hop: Hop = { fromX: state.x, fromRow: state.row, toX, toRow, t: 0, ...(round !== null && { diagonal: true }), ...(into && { into }) };
  return { ...state, facing: move, side, queued: null, hop };
};

/**
 * A hop, one square that way. While a hop is in the air one more waits
 * behind it: the latest asked for.
 */
export const press = (state: CrossingState, move: Move): CrossingState => {
  if (state.over || state.end) return state;
  if (state.hop) return state.queued === move ? state : { ...state, queued: move };
  return startHop(state, move);
};

const land = (state: CrossingState, hop: Hop, care: number): CrossingState => {
  const row = rowAt(state, hop.toRow);
  let next: CrossingState = { ...state, x: hop.toX, row: hop.toRow, hop: null, maxRow: Math.max(state.maxRow, hop.toRow) };
  if (hop.into) return finish(next, hop.into);
  if (row && (row.kind === "planks" || row.kind === "lilies") && !afloat(row, next.x, next.time, care)) return finish(next, "splash");
  if (row && row.kind !== "planks" && row.kind !== "rail" && row.coin === Math.round(next.x) && !next.taken.includes(row.index)) {
    next = { ...next, coins: next.coins + 1, taken: [...next.taken, row.index] };
  }
  return next.queued ? startHop(next, next.queued) : next;
};

/**
 * Standing on a plank: it carries you, and off the side of the board if you
 * let it. Whether it's under you is asked of where it was before this step,
 * when you were where `x` says: you and it then move on together.
 */
const carry = (state: CrossingState, dt: number, care: number): CrossingState => {
  const row = rowAt(state, state.row);
  if (row?.kind !== "planks") return state;
  if (!afloat(row, state.x, state.time - dt, care)) return finish(state, "splash");
  const x = state.x + row.dir * row.speed * dt;
  const edge = care > 0 ? 0.3 : 0;
  const next = { ...state, x };
  return x < -0.5 + edge || x > C.cols - 0.5 - edge ? finish(next, "swept") : next;
};

const stepWith = (state: CrossingState, dt: number, care: number): CrossingState => {
  if (state.over) return state;
  const time = state.time + dt;
  if (state.end) {
    // The camera comes back for you if you fell off the bottom of the screen.
    const target = state.end.row - C.camera.endBack;
    const camRow = target < state.camRow ? state.camRow + (target - state.camRow) * (1 - Math.exp(-C.camera.ease * dt)) : state.camRow;
    return { ...state, time, camRow, over: time - state.end.at >= C.endSeconds[state.end.kind] };
  }
  let next: CrossingState = { ...state, time };
  if (next.hop) {
    const t = next.hop.t + dt;
    next = t >= C.hopSeconds ? land(next, next.hop, care) : { ...next, hop: { ...next.hop, t } };
  } else {
    next = carry(next, dt, care);
  }
  if (next.end) return next;
  const at = whereAt(next);
  const row = rowAt(next, at.row);
  if (next.hop?.into && at.row === next.hop.toRow) return finish(next, next.hop.into);
  if (row && (row.kind === "road" || row.kind === "rail") && struck(row, at.x, time, care)) return finish(next, row.kind === "rail" ? "train" : "hit");
  const score = scoreOf(next.maxRow, next.coins);
  if (score > state.score) next = { ...next, score, progressAt: time };
  if (time - next.progressAt > C.idleSeconds) return finish(next, "idle");
  const lead = next.row - C.camera.back;
  let camRow = next.camRow + creepAt(next.maxRow) * dt;
  if (lead > camRow) camRow += (lead - camRow) * (1 - Math.exp(-C.camera.ease * dt));
  if (next.row + 0.5 < camRow) return finish({ ...next, camRow }, "behind");
  return withRows({ ...next, camRow });
};

export const stepCrossing = (state: CrossingState, dt: number): CrossingState => stepWith(state, dt, 0);

/** Has Josh nearly had enough of you getting nowhere? */
export const dawdling = (state: CrossingState) =>
  !state.end && (state.time - state.progressAt > C.idleWarn || state.row - state.camRow < 1.2);

/**
 * Josh on his way, in the last seconds before he's had enough of you
 * getting nowhere: his mower noses in at the board's edge, on your row, from
 * the side he'll ride in from. Null the rest of the time.
 */
export const joshPeek = (state: CrossingState) => {
  if (state.end || state.over) return null;
  const waited = state.time - state.progressAt;
  if (waited <= C.idleWarn) return null;
  const p = clamp((waited - C.idleWarn) / (C.idleSeconds - C.idleWarn), 0, 1);
  const x = clamp(state.x, 0, C.cols - 1);
  const from: -1 | 1 = x >= (C.cols - 1) / 2 ? -1 : 1;
  return { row: state.row, from, joshX: joshEdge(from, p) };
};

/** Where Josh's mower is at the edge: just out of sight (0) to on the board's end square (1). */
const joshEdge = (from: -1 | 1, p: number) => (from < 0 ? -1 + p : C.cols - p);

/**
 * Josh's visit, when a run ends with you standing about or off the back of
 * the screen: he rides in on his mower from the far side, stops beside you,
 * tells you off, and sees you out the other way.
 */
export const joshVisit = (state: CrossingState) => {
  const end = state.end;
  if (!end || (end.kind !== "idle" && end.kind !== "behind")) return null;
  const since = state.time - end.at;
  const x = clamp(end.x, 0, C.cols - 1);
  /** The side he comes from: -1 is the left. */
  const from: -1 | 1 = x >= (C.cols - 1) / 2 ? -1 : 1;
  // Off the back of the screen he comes from out of sight; for getting nowhere he's already at the edge.
  const start = end.kind === "idle" ? joshEdge(from, 1) : from < 0 ? -2.5 : C.cols + 1.5;
  const stop = x + from * 1.25;
  const ride = clamp(since / C.josh.ride, 0, 1);
  const eased = 1 - (1 - ride) * (1 - ride);
  const leave = clamp((since - C.josh.ride - C.josh.shoo) / (C.endSeconds[end.kind] - C.josh.ride - C.josh.shoo), 0, 1);
  return {
    row: end.row,
    from,
    joshX: start + (stop - start) * eased - from * leave * 3,
    playerX: x - from * leave * leave * (C.cols + 2),
    /** He's beside you and saying so. */
    shooing: ride >= 1,
    leaving: leave > 0,
  };
};

// One touch, one hop.

/** A finger moving this far (pixels) is a swipe. */
export const SWIPE_MIN = 22;

/** A touch in progress: whether it has made its hop yet. */
type Touch = { used: boolean };
export const touchDown = (): Touch => ({ used: false });

/** The finger moved: the first time it has gone far enough, that's a swipe, and the touch's one hop. */
export const touchMoved = (touch: Touch, dx: number, dy: number): Move | null => {
  if (touch.used || Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return null;
  touch.used = true;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
};

/** The finger lifted: a touch that never swiped was a tap, a hop forward. */
export const touchUp = (touch: Touch): Move | null => {
  if (touch.used) return null;
  touch.used = true;
  return "up";
};

// The solver. It looks for the quickest way from where you are to the next
// grass row, trying every hop and every wait, with the game's own step. The
// tests run it over many gardens to show each can be crossed, and test
// builds' ?autoplay= runs follow its plans.

/** The solver decides once a tick: long enough for a hop to land. */
export const PLAN_TICK = 0.125;
const PLAN_SLICE = 1 / 60;
/** The solver keeps this many seconds clear of everything, so a plan survives being played a frame late. */
const PLAN_CARE = 0.08;
const PLAN_TICKS = 96;
const PLAN_MOVES: readonly (Move | null)[] = ["up", null, "left", "right", "down"];

const tick = (state: CrossingState, care: number) => {
  let current = state;
  let left = PLAN_TICK;
  while (left > 1e-9 && !current.end) {
    const slice = Math.min(left, PLAN_SLICE);
    current = stepWith(current, slice, care);
    left -= slice;
  }
  return current;
};

type PlanNode = { state: CrossingState; parent: PlanNode | null; move: Move | null };

/**
 * The hops (and waits, as nulls), one a tick, that take you from here to
 * standing on the next grass row; null if there's no way.
 */
export const planAhead = (start: CrossingState, care = PLAN_CARE, { diagonals = true } = {}): (Move | null)[] | null => {
  if (start.end || start.hop) return null;
  let frontier: PlanNode[] = [{ state: start, parent: null, move: null }];
  for (let i = 0; i < PLAN_TICKS && frontier.length > 0; i++) {
    const next = new Map<string, PlanNode>();
    for (const node of frontier) {
      for (const move of PLAN_MOVES) {
        const pressed = move ? press(node.state, move) : node.state;
        if (move && !pressed.hop) continue;
        // Without hops round things in the way, to show a garden doesn't need them.
        if (!diagonals && pressed.hop?.diagonal) continue;
        // Off a plank, which column you land on turns on where the plank is
        // at that instant: not a hop to plan when it's a close call.
        const under = rowAt(node.state, node.state.row);
        if (care > 0 && under?.kind === "planks" && (move === "up" || move === "down")) {
          const off = Math.abs(node.state.x - Math.round(node.state.x));
          if (off > 0.5 - under.speed * care - 0.1) continue;
        }
        const state = tick(pressed, care);
        if (state.end) continue;
        const reached: PlanNode = { state, parent: node, move };
        if (!state.hop && state.row > start.row && rowAt(state, state.row)?.kind === "grass") {
          const moves: (Move | null)[] = [];
          for (let at: PlanNode | null = reached; at?.parent; at = at.parent) moves.unshift(at.move);
          return moves;
        }
        const key = `${state.row}:${Math.round(state.x * 4)}:${state.hop ? 1 : 0}`;
        if (!next.has(key)) next.set(key, reached);
      }
    }
    frontier = [...next.values()];
  }
  return null;
};

/**
 * A step that plays by itself: it follows the solver's plan, a hop a tick,
 * and makes the next plan when one runs out. Once it has `target` points and
 * is on grass it stops hopping, so Josh comes for it.
 */
export const autoStepTo = (target: number) => {
  let plan: { from: number; moves: readonly (Move | null)[]; done: number } | null = null;
  let retryAt = 0;
  let stopped = false;
  let last = 0;
  return (state: CrossingState, dt: number): CrossingState => {
    // A new run starts its clock again.
    if (state.time < last) {
      plan = null;
      retryAt = 0;
      stopped = false;
    }
    last = state.time;
    stopped ||= state.score >= target && !state.hop && rowAt(state, state.row)?.kind === "grass";
    if (state.end || state.over || stopped) return stepCrossing(state, dt);
    let current = state;
    if (plan && plan.done >= plan.moves.length) plan = null;
    if (!current.hop) {
      if (!plan && current.time >= retryAt) {
        const moves = planAhead(current);
        plan = moves ? { from: current.time, moves, done: 0 } : null;
        retryAt = current.time + PLAN_TICK;
      }
      if (plan && current.time >= plan.from + plan.done * PLAN_TICK - 1e-9) {
        const move = plan.moves[plan.done++];
        if (move) current = press(current, move);
      }
    }
    return stepCrossing(current, dt);
  };
};

// Still moments, for screenshots in test builds (?preview=).

export const CROSSING_PREVIEWS = ["start", "road", "water", "warning", "coming", "far", "caught", "over"] as const;
export type CrossingPreview = (typeof CROSSING_PREVIEWS)[number];
export const isCrossingPreview = (value: string): value is CrossingPreview => (CROSSING_PREVIEWS as readonly string[]).includes(value);

const PREVIEW_SEED = 2026;
const PREVIEW_DT = 1 / 60;
const PREVIEW_LIMIT = 60 * 60 * 5;

const runUntil = (state: CrossingState, done: (s: CrossingState) => boolean, step: (s: CrossingState, dt: number) => CrossingState) => {
  let current = state;
  for (let i = 0; i < PREVIEW_LIMIT && !done(current) && !current.over; i++) current = step(current, PREVIEW_DT);
  return current;
};

const standingBelow = (kind: Row["kind"]) => (s: CrossingState) =>
  !s.hop && !s.end && rowAt(s, s.row)?.kind === "grass" && rowAt(s, s.row + 1)?.kind === kind;

export const previewCrossing = (kind: CrossingPreview): CrossingState => {
  const start = newCrossing(PREVIEW_SEED);
  const auto = autoStepTo(Infinity);
  switch (kind) {
    case "start":
      return start;
    case "road":
      return runUntil(start, (s) => s.row >= 5 && standingBelow("road")(s), auto);
    case "water":
      return runUntil(start, (s) => !s.hop && rowAt(s, s.row)?.kind === "planks" && s.x > 2 && s.x < C.cols - 3, auto);
    case "warning": {
      // Standing at the fast lane, at a moment its bell is ringing and the train isn't here yet.
      const waiting = runUntil(start, standingBelow("rail"), auto);
      const rail = rowAt(waiting, waiting.row + 1);
      if (rail?.kind !== "rail") return waiting;
      let time = waiting.time;
      while (!(warning(rail, time) && trainDue(rail, time) > rail.warn * 0.4)) time += PREVIEW_DT;
      return { ...waiting, time, progressAt: time };
    }
    case "coming": {
      // Hopping side to side, getting nowhere: the warning, and Josh's mower at the edge.
      const stopped = runUntil(start, (s) => s.row >= 8 && !s.hop && rowAt(s, s.row)?.kind === "grass", auto);
      const shuffle = (s: CrossingState, dt: number) => {
        const row = rowAt(s, s.row) as GrassRow;
        const way = row.props[Math.round(s.x) + 1] === null ? "right" : "left";
        const back = way === "right" ? "left" : "right";
        return stepCrossing(s.hop ? s : press(s, Math.floor(s.time * 2) % 2 ? way : back), dt);
      };
      return runUntil(stopped, (s) => !s.hop && s.time - s.progressAt >= C.idleWarn + (C.idleSeconds - C.idleWarn) * 0.6, shuffle);
    }
    case "caught": {
      const stopped = runUntil(start, (s) => s.row >= 8 && !s.hop && rowAt(s, s.row)?.kind === "grass", auto);
      return runUntil(stopped, (s) => s.end !== null && s.time - s.end.at >= C.josh.ride + C.josh.shoo * 0.6, stepCrossing);
    }
    case "far": {
      // Further on, where it's harder: longer rivers, quicker traffic, more trees.
      return runUntil(start, (s) => s.row >= 90 && !s.hop && rowAt(s, s.row)?.kind === "grass", auto);
    }
    case "over": {
      // Hopping forward without looking, into whatever comes.
      const reckless = (s: CrossingState, dt: number) => stepCrossing(s.hop || s.end ? s : press(s, "up"), dt);
      return runUntil(start, () => false, reckless);
    }
  }
};

/** The fastest a run can score: a hop a row, with a coin on every one. */
export const maxPointsPerSecond = () => (1 + C.coinPoints) / C.hopSeconds;
