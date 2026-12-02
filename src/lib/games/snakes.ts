// Snakes: a snake on a grid in the garden, a square a step at a steady
// pace. Swipes turn it (two can wait their turn); produce grows it; the
// hedge, its own body and the garden's obstacles end the run. A step is a
// pure function of the state, so the tests can replay a run.
//
// A square is a number, y * cols + x, so the body is a list of numbers
// (head first) and nothing per square is an object.

import { random } from "./random";
import { CELLS, SNAKES } from "./snakesTuning";

export type Dir = "up" | "down" | "left" | "right";
export type Produce = "lettuce" | "carrot" | "strawberry" | "tomato" | "pumpkin" | "watermelon";
export type ObstacleKind = "rock" | "pot" | "scarecrow";

/** The Garden's crops (shared/farm.ts), which the snake eats. */
const PRODUCE: readonly Produce[] = ["lettuce", "carrot", "strawberry", "tomato", "pumpkin", "watermelon"];
const OBSTACLE_KINDS: readonly ObstacleKind[] = ["rock", "pot", "scarecrow"];

const { cols: COLS, rows: ROWS } = SNAKES;

/** Something to eat, and the time it goes (Infinity: it stays). */
export type Item = { cell: number; until: number };
export type Food = Item & { kind: Produce };
export type Obstacle = { cell: number; kind: ObstacleKind; at: number };

export type SnakesEnd = { kind: "wall" | "self" | "full" } | { kind: "obstacle"; obstacle: ObstacleKind };

export type SnakesState = {
  seed: number;
  /** Seconds into the run, as of the last step. */
  time: number;
  /** Steps taken. */
  steps: number;
  over: boolean;
  end: SnakesEnd | null;
  score: number;
  /** Head first. */
  body: number[];
  /** Where the head and the tail were before the last step, for drawing it between squares. */
  from: { head: number; tail: number };
  dir: Dir;
  /** Turns waiting for their step, oldest first; at most two. */
  turns: Dir[];
  bites: number;
  food: Food;
  golden: Item | null;
  snail: Item | null;
  /** When the last golden pumpkin and snail came (-Infinity: none yet). */
  goldenAt: number;
  snailAt: number;
  slowUntil: number;
  obstacles: Obstacle[];
  /** The step a golden pumpkin was eaten on, and where: the "Nice!". */
  nice: { cell: number; step: number } | null;
  /** What the last bite was and where, and the step it was on: drawn until the head reaches it. */
  ate: { cell: number; kind: Produce | "golden" | "snail"; step: number } | null;
};

export const cellX = (cell: number) => cell % COLS;
export const cellY = (cell: number) => Math.floor(cell / COLS);
export const cellAt = (x: number, y: number) => y * COLS + x;

const MOVES: Record<Dir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};
const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };
const DIRS: readonly Dir[] = ["up", "right", "down", "left"];

/** The square a step that way leads to, or -1 past the hedge. */
export const stepFrom = (cell: number, dir: Dir): number => {
  const x = cellX(cell) + MOVES[dir].dx;
  const y = cellY(cell) + MOVES[dir].dy;
  return x < 0 || y < 0 || x >= COLS || y >= ROWS ? -1 : cellAt(x, y);
};

/** The four squares next to one, inside the hedge. */
const neighbours = (cell: number, into: number[]) => {
  into.length = 0;
  for (const dir of DIRS) {
    const next = stepFrom(cell, dir);
    if (next >= 0) into.push(next);
  }
  return into;
};

/** How long a step takes now: quicker in steps as the snake grows, slower after a snail. */
export const stepSeconds = (state: Pick<SnakesState, "bites" | "time" | "slowUntil">): number => {
  const { first, faster, every, fastest } = SNAKES.pace;
  const base = Math.max(fastest, first - faster * Math.floor(state.bites / every));
  return state.time < state.slowUntil ? base * SNAKES.snail.slowBy : base;
};

/** Which step of the pace the snake is on: 0 at the start. */
export const paceStep = (bites: number): number => {
  const { first, faster, every, fastest } = SNAKES.pace;
  return Math.min(Math.floor(bites / every), Math.ceil((first - fastest) / faster - 1e-9));
};

/** When the next step is due. */
export const nextStepAt = (state: SnakesState) => state.time + stepSeconds(state);

// Where things may go.

/** Squares taken: the body, the obstacles, and what's there to eat. */
const takenSquares = (state: SnakesState, taken: Uint8Array) => {
  taken.fill(0);
  for (const cell of state.body) taken[cell] = 1;
  for (const o of state.obstacles) taken[o.cell] = 1;
  if (state.food.cell >= 0) taken[state.food.cell] = 1;
  if (state.golden) taken[state.golden.cell] = 1;
  if (state.snail) taken[state.snail.cell] = 1;
  return taken;
};

/**
 * The squares the head can reach from where it is, going round the
 * obstacles and its own body (the tail's square counts as open: it moves
 * out of the way).
 */
export const reachable = (state: Pick<SnakesState, "body" | "obstacles">): Uint8Array => {
  const blocked = new Uint8Array(CELLS);
  for (const o of state.obstacles) blocked[o.cell] = 1;
  for (let i = 1; i < state.body.length - 1; i++) blocked[state.body[i]] = 1;
  return flood(state.body[0], blocked);
};

/** Every square reachable from `from` without crossing a blocked one. */
const flood = (from: number, blocked: Uint8Array): Uint8Array => {
  const seen = new Uint8Array(CELLS);
  const queue = [from];
  const around: number[] = [];
  seen[from] = 1;
  for (let i = 0; i < queue.length; i++) {
    for (const next of neighbours(queue[i], around)) {
      if (seen[next] || blocked[next]) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
};

/**
 * Whether every square without an obstacle can be reached from every other:
 * the obstacles never wall off a pocket of the garden.
 */
export const fieldConnected = (obstacles: readonly { cell: number }[]): boolean => {
  const blocked = new Uint8Array(CELLS);
  for (const o of obstacles) blocked[o.cell] = 1;
  const start = blocked.indexOf(0);
  if (start < 0) return false;
  const seen = flood(start, blocked);
  for (let cell = 0; cell < CELLS; cell++) if (!blocked[cell] && !seen[cell]) return false;
  return true;
};

/** A random square from those `ok` allows, or -1 when there's none. */
const pickSquare = (state: { seed: number }, ok: (cell: number) => boolean): number => {
  let count = 0;
  for (let cell = 0; cell < CELLS; cell++) if (ok(cell)) count++;
  if (count === 0) return -1;
  let n = Math.floor(random(state) * count);
  for (let cell = 0; cell < CELLS; cell++) {
    if (!ok(cell)) continue;
    if (n-- === 0) return cell;
  }
  return -1;
};

/**
 * Somewhere free for something to eat: never on the snake, an obstacle or
 * another thing to eat, and always where the head can get to. (If the snake
 * has shut its own head in, anywhere free: its body will move.)
 */
export const freeSquareForFood = (state: SnakesState): number => {
  const taken = takenSquares(state, new Uint8Array(CELLS));
  const reach = reachable(state);
  const cell = pickSquare(state, (c) => !taken[c] && reach[c] === 1);
  return cell >= 0 ? cell : pickSquare(state, (c) => !taken[c]);
};

/** The squares the head is about to cross, `ahead` of them the way it's going. */
const inThePath = (state: SnakesState, cell: number) => {
  let at = state.body[0];
  for (let i = 0; i < SNAKES.obstacles.ahead; i++) {
    at = stepFrom(at, state.turns[0] ?? state.dir);
    if (at < 0) return false;
    if (at === cell) return true;
  }
  return false;
};

/**
 * Somewhere for a new obstacle: free, off the squares by the hedge, not next
 * to (or corner to corner with) another obstacle, well clear of the head and
 * its path, and leaving the field all one piece. -1 when there's nowhere.
 */
export const squareForObstacle = (state: SnakesState): number => {
  const taken = takenSquares(state, new Uint8Array(CELLS));
  const head = state.body[0];
  const near = (a: number, b: number, d: number) => Math.abs(cellX(a) - cellX(b)) <= d && Math.abs(cellY(a) - cellY(b)) <= d;
  const candidates: number[] = [];
  for (let cell = 0; cell < CELLS; cell++) {
    const x = cellX(cell);
    const y = cellY(cell);
    if (taken[cell] || x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) continue;
    if (near(cell, head, SNAKES.obstacles.clear - 1) || inThePath(state, cell)) continue;
    if (state.obstacles.some((o) => near(o.cell, cell, 1))) continue;
    candidates.push(cell);
  }
  // A random one of them that keeps the field in one piece.
  while (candidates.length > 0) {
    const i = Math.floor(random(state) * candidates.length);
    const cell = candidates[i];
    if (fieldConnected([...state.obstacles, { cell }])) return cell;
    candidates[i] = candidates[candidates.length - 1];
    candidates.pop();
  }
  return -1;
};

// The run.

const startBody = (): number[] => {
  const y = Math.floor(ROWS / 2);
  return Array.from({ length: SNAKES.start.length }, (_, i) => cellAt(SNAKES.start.x - i, y));
};

const pickProduce = (state: { seed: number }): Produce => PRODUCE[Math.floor(random(state) * PRODUCE.length)];

export const newSnakes = (seed: number): SnakesState => {
  const body = startBody();
  const state: SnakesState = {
    seed,
    time: 0,
    steps: 0,
    over: false,
    end: null,
    score: 0,
    body,
    from: { head: body[0], tail: body[body.length - 1] },
    dir: "right",
    turns: [],
    bites: 0,
    food: { cell: -1, kind: "tomato", until: Infinity },
    golden: null,
    snail: null,
    goldenAt: -Infinity,
    snailAt: -Infinity,
    slowUntil: -Infinity,
    obstacles: [],
    nice: null,
    ate: null,
  };
  // The first bite is on the middle row ahead, a few squares off: the way you're already going.
  state.food = { cell: cellAt(Math.floor(COLS / 2) + 3, cellY(body[0])), kind: pickProduce(state), until: Infinity };
  return state;
};

/**
 * A swipe or key: waits for its step behind any turn already waiting, at
 * most two. A turn back the way the snake came (into its own neck) or the
 * way it's already going does nothing.
 */
export const turn = (state: SnakesState, dir: Dir): SnakesState => {
  if (state.over || state.turns.length >= 2) return state;
  const last = state.turns.at(-1) ?? state.dir;
  if (dir === last || dir === OPPOSITE[last]) return state;
  return { ...state, turns: [...state.turns, dir] };
};

const isBody = (state: SnakesState, cell: number, growing: boolean) => {
  // The tail moves out of its square this step unless the snake is growing.
  const end = growing ? state.body.length : state.body.length - 1;
  for (let i = 0; i < end; i++) if (state.body[i] === cell) return true;
  return false;
};

/** One step: the next turn, the move, a crash or a bite, and what a bite brings. */
export const tick = (state: SnakesState): SnakesState => {
  if (state.over) return state;
  const time = state.time + stepSeconds(state);
  const next: SnakesState = { ...state, time, steps: state.steps + 1 };
  if (next.turns.length > 0) {
    next.dir = next.turns[0];
    next.turns = next.turns.slice(1);
  }
  // Specials that have had their time go.
  if (next.golden && time >= next.golden.until) next.golden = null;
  if (next.snail && time >= next.snail.until) next.snail = null;

  const head = state.body[0];
  const ahead = stepFrom(head, next.dir);
  const eats = ahead >= 0 && (ahead === next.food.cell || ahead === next.golden?.cell || ahead === next.snail?.cell);
  const crash: SnakesEnd | null =
    ahead < 0
      ? { kind: "wall" }
      : next.obstacles.some((o) => o.cell === ahead)
        ? { kind: "obstacle", obstacle: next.obstacles.find((o) => o.cell === ahead)!.kind }
        : isBody(state, ahead, eats)
          ? { kind: "self" }
          : null;
  if (crash) {
    // The snake stays where it was: drawn bumping into what it hit.
    return { ...next, over: true, end: crash, from: { head, tail: state.body[state.body.length - 1] } };
  }

  const tail = state.body[state.body.length - 1];
  next.body = eats ? [ahead, ...state.body] : [ahead, ...state.body.slice(0, -1)];
  next.from = { head, tail };
  // Produce that had nowhere to go when it was last eaten gets another try each step.
  if (!eats) return next.food.cell < 0 ? restock(next) : next;

  next.bites = state.bites + 1;
  if (ahead === next.golden?.cell) {
    next.score += SNAKES.golden.points;
    next.golden = null;
    next.nice = { cell: ahead, step: next.steps };
    next.ate = { cell: ahead, kind: "golden", step: next.steps };
  } else if (ahead === next.snail?.cell) {
    next.score += SNAKES.snail.points;
    next.snail = null;
    next.slowUntil = time + SNAKES.snail.slow;
    next.ate = { cell: ahead, kind: "snail", step: next.steps };
  } else {
    next.score += SNAKES.food.points;
    next.ate = { cell: ahead, kind: next.food.kind, step: next.steps };
    next.food = { cell: -1, kind: next.food.kind, until: Infinity };
  }
  if (next.body.length >= CELLS) return { ...next, over: true, end: { kind: "full" } };
  return afterBite(next, time);
};

/**
 * New produce, if it's been eaten, somewhere free. With nowhere free the
 * garden is full and the run ends, unless a golden pumpkin or a snail is
 * still out: the snake can eat it, or it goes and frees its square.
 */
const restock = (state: SnakesState): SnakesState => {
  if (state.food.cell >= 0) return state;
  const cell = freeSquareForFood(state);
  if (cell >= 0) {
    state.food = { cell, kind: pickProduce(state), until: Infinity };
    return state;
  }
  return state.golden || state.snail ? state : { ...state, over: true, end: { kind: "full" } };
};

/** After a bite: new produce if it was eaten, maybe a special, and the garden's next obstacle. */
const afterBite = (state: SnakesState, time: number): SnakesState => {
  const { obstacles: o, golden: g, snail: s } = SNAKES;
  if (state.bites >= o.first && (state.bites - o.first) % o.every === 0 && state.obstacles.length < o.most) {
    const cell = squareForObstacle(state);
    if (cell >= 0) {
      const kind = OBSTACLE_KINDS[Math.floor(random(state) * OBSTACLE_KINDS.length)];
      state.obstacles = [...state.obstacles, { cell, kind, at: time }];
    }
  }
  const stocked = restock(state);
  if (stocked.over) return stocked;
  if (!state.golden && state.bites >= g.after && time - state.goldenAt >= g.gap && random(state) < g.chance) {
    const cell = freeSquareForFood(state);
    if (cell >= 0) {
      state.golden = { cell, until: time + g.lasts };
      state.goldenAt = time;
    }
  }
  if (!state.snail && state.bites >= s.after && time - state.snailAt >= s.gap && random(state) < s.chance) {
    const cell = freeSquareForFood(state);
    if (cell >= 0) {
      state.snail = { cell, until: time + s.lasts };
      state.snailAt = time;
    }
  }
  return state;
};

/**
 * Every step due by `clock` (seconds into the run), taken by `step` (a run
 * that steers itself has its own). The same state when none is due.
 */
export const advanceTo = (state: SnakesState, clock: number, step: (state: SnakesState) => SnakesState = tick): SnakesState => {
  let current = state;
  while (!current.over && nextStepAt(current) <= clock) current = step(current);
  return current;
};

/** Seconds left of a special, for its blink. */
export const timeLeft = (item: Item, time: number) => item.until - time;

// A snake that steers itself: for the practice runs that play themselves
// (?autoplay=) and the previews.

/**
 * The way to the nearest thing to eat, round the body and the obstacles, or
 * else whichever way keeps the most room. Null when every way is blocked.
 */
const autoDir = (state: SnakesState): Dir | null => {
  const blocked = new Uint8Array(CELLS);
  for (const o of state.obstacles) blocked[o.cell] = 1;
  for (let i = 0; i < state.body.length - 1; i++) blocked[state.body[i]] = 1;
  const targets = new Set([state.food.cell, state.golden?.cell ?? -1, state.snail?.cell ?? -1]);
  const head = state.body[0];
  // Breadth first from the head; each square remembers the first step that reached it.
  const firstStep = new Int8Array(CELLS).fill(-1);
  const queue: number[] = [];
  DIRS.forEach((dir, i) => {
    const next = stepFrom(head, dir);
    if (next < 0 || blocked[next] || dir === OPPOSITE[state.dir]) return;
    firstStep[next] = i;
    queue.push(next);
  });
  const around: number[] = [];
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    // Only go for food the snake can still get away from afterwards.
    if (targets.has(cell) && roomAfter(state, cell, blocked) > state.body.length) return DIRS[firstStep[cell]];
    for (const next of neighbours(cell, around)) {
      if (firstStep[next] >= 0 || blocked[next] || next === head) continue;
      firstStep[next] = firstStep[cell];
      queue.push(next);
    }
  }
  let best: Dir | null = null;
  let room = -1;
  for (const dir of DIRS) {
    const next = stepFrom(head, dir);
    if (next < 0 || blocked[next] || dir === OPPOSITE[state.dir]) continue;
    const here = roomAfter(state, next, blocked);
    if (here > room) {
      room = here;
      best = dir;
    }
  }
  return best;
};

/** How many squares are open from `cell`, the snake's body where it is. */
const roomAfter = (_state: SnakesState, cell: number, blocked: Uint8Array) => {
  const seen = flood(cell, blocked);
  let count = 0;
  for (let i = 0; i < CELLS; i++) count += seen[i];
  return count;
};

/** A step for a run that steers itself until it has `target` points, then lets the hedge stop it. */
export const autoTick = (target: number) => (state: SnakesState): SnakesState => {
  if (state.score >= target || state.turns.length > 0) return tick(state);
  const dir = autoDir(state);
  return tick(dir && dir !== state.dir ? { ...state, turns: [dir] } : state);
};

// Still moments, for screenshots (test builds only).

export const SNAKES_PREVIEWS = ["start", "mid", "long", "obstacles", "golden", "over", "beads"] as const;
export type SnakesPreview = (typeof SNAKES_PREVIEWS)[number];
export const isSnakesPreview = (value: string): value is SnakesPreview => (SNAKES_PREVIEWS as readonly string[]).includes(value);

/** How the body behind a character's face is drawn: one tube, or a line of beads (the other design tried). */
export type Trail = "tube" | "beads";
export const previewTrail = (kind: SnakesPreview | undefined): Trail => (kind === "beads" ? "beads" : "tube");

const PREVIEW_SEED = 20261130;
const PREVIEW_BITES: Record<SnakesPreview, number> = { start: 0, mid: 8, long: 34, obstacles: 22, golden: 9, over: 14, beads: 12 };

/**
 * A run played by the snake that steers itself, from the same seed every
 * time, stopped mid-step after the bites asked for. `golden` waits for a
 * golden pumpkin to be out; `over` runs on into the hedge.
 */
export const previewSnakes = (kind: SnakesPreview): SnakesState => {
  let state = newSnakes(PREVIEW_SEED);
  const steer = autoTick(Infinity);
  const wanted = PREVIEW_BITES[kind];
  for (let i = 0; i < 4000 && !state.over && (state.bites < wanted || (kind === "golden" && !state.golden)); i++) state = steer(state);
  if (kind === "over") {
    const stop = autoTick(0);
    for (let i = 0; i < 100 && !state.over; i++) state = stop(state);
  }
  return state;
};

