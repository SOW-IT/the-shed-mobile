// Stack: a hay bale slides back and forth over the stack; tap to drop it.
// Whatever hangs over the bale below is cut off and falls, so the bales get
// narrower, unless the drop is perfect. Miss the stack and the run ends.
// Pure: each step takes a state and returns the next.
//
// Heights are world units up from the top of the pallet, so the stack's
// bale n sits from n * baleHeight to (n + 1) * baleHeight. The view
// follows the stack up (`camera`, world units the view has risen).
import { STACK } from "./stackTuning";

/** A bale on the stack: its left edge and width, in board units. */
export type Bale = { x: number; w: number };

/** A bale, or the piece cut off one, on its way down. */
export type Falling = { id: number; x: number; y: number; w: number; vx: number; vy: number; angle: number; spin: number };

export type StackState = {
  width: number;
  height: number;
  over: boolean;
  /** Seconds since the run began. */
  time: number;
  score: number;
  /** The stack, bottom first: bale 0 is the one on the pallet. */
  bales: Bale[];
  /** The bale sliding over the stack, or null once one has missed. */
  moving: (Bale & { dir: 1 | -1 }) | null;
  /** The time a drop can next be made. */
  readyAt: number;
  /** Perfect drops in a row. */
  streak: number;
  falling: Falling[];
  nextId: number;
  camera: number;
  /** When a bale missed the stack: the run ends once it has fallen. */
  missedAt: number | null;
  /** The last drop, for the "Perfect!" over the stack. */
  last: { at: number; perfect: boolean; streak: number; grew: boolean } | null;
};

/** Bales the player has stacked (the pallet's first one isn't theirs). */
export const stacked = (state: StackState) => state.bales.length - 1;

/** How fast the bale slides once this many bales are stacked. */
export const slideSpeed = (bales: number) => Math.min(STACK.speed.top, STACK.speed.start + Math.max(0, bales) * STACK.speed.perBale);

/** A new bale coming in over the stack: from the left on odd levels, from the right on even ones. */
const incoming = (width: number, level: number, w: number): StackState["moving"] =>
  level % 2 === 1 ? { x: 0, w, dir: 1 } : { x: Math.max(0, width - w), w, dir: -1 };

/** How far the view has to rise to keep the sliding bale at its place on the board. */
export const cameraFor = (state: Pick<StackState, "height" | "bales">) =>
  Math.max(0, (state.bales.length + 1) * STACK.baleHeight + STACK.ground - state.height * (1 - STACK.focus));

export const newStack = (width: number, height: number): StackState => {
  const first: Bale = { x: (width - STACK.startWidth) / 2, w: STACK.startWidth };
  const state: StackState = {
    width,
    height,
    over: false,
    time: 0,
    score: 0,
    bales: [first],
    moving: incoming(width, 1, STACK.startWidth),
    readyAt: 0,
    streak: 0,
    falling: [],
    nextId: 1,
    camera: 0,
    missedAt: null,
    last: null,
  };
  return { ...state, camera: cameraFor(state) };
};

/** Whether a drop now would do anything. */
export const canDrop = (state: StackState) => !state.over && state.moving !== null && state.time >= state.readyAt;

/** Drops the sliding bale onto the stack. */
export const drop = (state: StackState): StackState => {
  const moving = state.moving;
  if (!canDrop(state) || !moving) return state;
  const level = state.bales.length;
  const top = state.bales[level - 1];
  const y = level * STACK.baleHeight;
  const offset = moving.x - top.x;

  // A narrow stack's perfect window shrinks with it, so a bale wholly beside the top can't snap on.
  if (Math.abs(offset) <= Math.min(STACK.perfect, top.w - STACK.narrowest)) {
    const streak = state.streak + 1;
    const grew = streak % STACK.regrow.every === 0 && top.w < STACK.startWidth;
    const w = grew ? Math.min(STACK.startWidth, top.w + STACK.regrow.by) : top.w;
    const x = Math.max(0, Math.min(state.width - w, top.x - (w - top.w) / 2));
    const bales = [...state.bales, { x, w }];
    return {
      ...state,
      bales,
      score: state.score + STACK.points.perfect,
      streak,
      moving: incoming(state.width, level + 1, w),
      readyAt: state.time + STACK.settle,
      last: { at: state.time, perfect: true, streak, grew },
    };
  }

  const left = Math.max(moving.x, top.x);
  const right = Math.min(moving.x + moving.w, top.x + top.w);
  if (right - left < STACK.narrowest) {
    const whole: Falling = { id: state.nextId, x: moving.x, y, w: moving.w, vx: Math.sign(offset) * 60, vy: 0, angle: 0, spin: Math.sign(offset) * 70 };
    return { ...state, moving: null, falling: [...state.falling, whole], nextId: state.nextId + 1, missedAt: state.time, streak: 0, last: null };
  }

  const w = right - left;
  const cutX = offset > 0 ? right : moving.x;
  const cut: Falling = { id: state.nextId, x: cutX, y, w: moving.w - w, vx: Math.sign(offset) * 40, vy: 0, angle: 0, spin: Math.sign(offset) * 90 };
  return {
    ...state,
    bales: [...state.bales, { x: left, w }],
    score: state.score + STACK.points.drop,
    streak: 0,
    moving: incoming(state.width, level + 1, w),
    falling: [...state.falling, cut],
    nextId: state.nextId + 1,
    readyAt: state.time + STACK.settle,
    last: { at: state.time, perfect: false, streak: 0, grew: false },
  };
};

/** The sliding bale, moved on by dt and turned back at either side of the board. */
const slide = (moving: NonNullable<StackState["moving"]>, width: number, speed: number, dt: number) => {
  const far = Math.max(0, width - moving.w);
  let x = moving.x + moving.dir * speed * dt;
  let dir = moving.dir;
  // A frame can't carry it across the board and back (dt is at most 1/60), so one bounce is enough.
  if (x > far) {
    x = far - (x - far);
    dir = -1;
  } else if (x < 0) {
    x = -x;
    dir = 1;
  }
  return { ...moving, x: Math.max(0, Math.min(far, x)), dir };
};

export const stepStack = (state: StackState, dt: number): StackState => {
  if (state.over) return state;
  const time = state.time + dt;
  const moving = state.moving && slide(state.moving, state.width, slideSpeed(stacked(state)), dt);
  const target = cameraFor(state);
  const camera = state.camera + (target - state.camera) * Math.min(1, dt * STACK.follow);
  // The view's bottom edge, in world units: a piece below it has fallen out of sight.
  const bottom = camera - STACK.ground - STACK.baleHeight;
  const falling = state.falling
    .map((piece) => ({
      ...piece,
      x: piece.x + piece.vx * dt,
      vy: piece.vy - STACK.gravity * dt,
      y: piece.y + (piece.vy - STACK.gravity * dt) * dt,
      angle: piece.angle + piece.spin * dt,
    }))
    .filter((piece) => piece.y > bottom - 400);
  const over = state.missedAt !== null && time - state.missedAt >= STACK.topple;
  return { ...state, time, moving, camera, falling, over };
};

/**
 * Test builds only: a step that plays the run itself, dropping perfectly
 * until the score reaches `target`, then dropping at the far side of the
 * board until a bale misses.
 */
export const autoStep = (target: number) => (state: StackState, dt: number): StackState => {
  const next = stepStack(state, dt);
  const before = state.moving;
  const after = next.moving;
  if (!before || !after || !canDrop(next)) return next;
  const top = next.bales[next.bales.length - 1];
  if (next.score < target) {
    const crossed = (before.x - top.x) * (after.x - top.x) <= 0 || Math.abs(after.x - top.x) <= STACK.perfect;
    return crossed ? drop({ ...next, moving: { ...after, x: top.x } }) : next;
  }
  return after.dir !== before.dir ? drop(next) : next;
};

/** A drop's "Perfect!" stays up this long. */
export const PERFECT_SHOWN = 0.7;

/** The words over the stack after a perfect drop, while they're up, or null. */
export const perfectLine = (state: StackState): string | null => {
  const last = state.last;
  if (!last?.perfect || state.time - last.at > PERFECT_SHOWN) return null;
  if (last.grew) return "Perfect! Wider bale";
  return last.streak > 1 ? `Perfect ×${last.streak}` : "Perfect!";
};
