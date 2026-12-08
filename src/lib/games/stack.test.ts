import { describe, expect, test } from "vitest";
import { SCORE_LIMITS } from "../../../shared/games";
import { autoStep, cameraFor, canDrop, drop, newStack, perfectLine, PERFECT_SHOWN, slideSpeed, stacked, stepStack, type StackState } from "./stack";
import { maxStackPerSecond, maxStackScore, STACK } from "./stackTuning";

/** Runs a state forward by dt in frames of a sixtieth of a second, as the game loop does. */
const advance = (state: StackState, dt: number, step: (s: StackState, dt: number) => StackState) => {
  let s = state;
  for (let left = dt; left > 1e-9 && !s.over; left -= 1 / 60) s = step(s, Math.min(1 / 60, left));
  return s;
};

const W = 390;
const H = 700;

/** A run whose sliding bale sits at x, ready to drop. */
const at = (state: StackState, x: number): StackState => ({ ...state, moving: state.moving && { ...state.moving, x }, readyAt: state.time });

/** A run with the next bale ready to drop. */
const ready = (state: StackState): StackState => ({ ...state, readyAt: state.time });

const top = (state: StackState) => state.bales[state.bales.length - 1];

/** The sliding bale, which a test expects there to be. */
const slider = (state: StackState) => {
  if (!state.moving) throw new Error("no bale sliding");
  return state.moving;
};

describe("the start", () => {
  test("one bale on the pallet, in the middle, and the next coming in from the left", () => {
    const s = newStack(W, H);
    expect(s.bales).toEqual([{ x: (W - STACK.startWidth) / 2, w: STACK.startWidth }]);
    expect(s.moving).toEqual({ x: 0, w: STACK.startWidth, dir: 1 });
    expect(stacked(s)).toBe(0);
    expect(s.score).toBe(0);
    expect(canDrop(s)).toBe(true);
  });
});

describe("sliding", () => {
  test("the bale slides at the starting speed and turns back at the far side", () => {
    const s = newStack(W, H);
    const moved = stepStack(s, 0.1);
    expect(slider(moved).x).toBeCloseTo(STACK.speed.start * 0.1);
    const far = W - STACK.startWidth;
    const nearEnd = { ...s, moving: { ...slider(s), x: far - 5 } };
    const bounced = stepStack(nearEnd, 0.1);
    expect(slider(bounced).dir).toBe(-1);
    expect(slider(bounced).x).toBeCloseTo(far - (STACK.speed.start * 0.1 - 5));
    // And at the near side.
    const back = stepStack({ ...s, moving: { x: 3, w: STACK.startWidth, dir: -1 } }, 0.1);
    expect(slider(back).dir).toBe(1);
    expect(slider(back).x).toBeCloseTo(STACK.speed.start * 0.1 - 3);
  });

  test("every bale is a little faster, up to a top speed reached at bale 250", () => {
    expect(slideSpeed(0)).toBe(STACK.speed.start);
    expect(slideSpeed(1)).toBe(STACK.speed.start + STACK.speed.perBale);
    expect(slideSpeed(100)).toBe(350);
    expect(slideSpeed(250)).toBe(STACK.speed.top);
    expect(slideSpeed(10_000)).toBe(STACK.speed.top);
    for (let n = 1; n < 300; n++) expect(slideSpeed(n)).toBeGreaterThanOrEqual(slideSpeed(n - 1));
  });

  test("the clock runs and nothing ends while bales keep landing", () => {
    const s = advance(newStack(W, H), 2, stepStack);
    expect(s.time).toBeCloseTo(2);
    expect(s.over).toBe(false);
  });
});

describe("dropping", () => {
  test("a drop square on the stack is perfect: nothing is cut, and it's worth two", () => {
    const s = newStack(W, H);
    const landed = drop(at(s, s.bales[0].x + STACK.perfect));
    expect(landed.bales).toHaveLength(2);
    expect(top(landed)).toEqual(s.bales[0]);
    expect(landed.score).toBe(STACK.points.perfect);
    expect(landed.streak).toBe(1);
    expect(landed.falling).toEqual([]);
    expect(perfectLine(landed)).toBe("Perfect!");
  });

  test("an overhang is cut off and falls; what's left is the next bale's width, and it's worth one", () => {
    const s = newStack(W, H);
    const x = s.bales[0].x + 30;
    const landed = drop(at(s, x));
    expect(top(landed)).toEqual({ x, w: STACK.startWidth - 30 });
    expect(landed.score).toBe(STACK.points.drop);
    expect(landed.streak).toBe(0);
    expect(landed.falling).toHaveLength(1);
    expect(landed.falling[0]).toMatchObject({ x: s.bales[0].x + STACK.startWidth, w: 30, y: STACK.baleHeight });
    expect(landed.moving).toEqual({ x: W - (STACK.startWidth - 30), w: STACK.startWidth - 30, dir: -1 });
    expect(perfectLine(landed)).toBeNull();
    // Hanging over the left is cut on the left.
    const left = drop(at(s, s.bales[0].x - 50));
    expect(top(left)).toEqual({ x: s.bales[0].x, w: STACK.startWidth - 50 });
    expect(left.falling[0]).toMatchObject({ x: s.bales[0].x - 50, w: 50 });
  });

  test("bales come in from alternate sides", () => {
    let s = newStack(W, H);
    s = drop(at(s, s.bales[0].x));
    expect(s.moving).toMatchObject({ x: W - STACK.startWidth, dir: -1 });
    s = drop(at(s, top(s).x));
    expect(s.moving).toMatchObject({ x: 0, dir: 1 });
  });

  test("a bale can't be dropped until the last has settled", () => {
    const s = newStack(W, H);
    const landed = drop(at(s, s.bales[0].x));
    expect(canDrop(landed)).toBe(false);
    expect(drop(landed)).toBe(landed);
    const settled = advance(landed, STACK.settle, stepStack);
    expect(canDrop(settled)).toBe(true);
  });

  test("three perfect drops in a row widen the bale, never past the start width", () => {
    let s = newStack(W, H);
    s = drop(at(s, s.bales[0].x + 40));
    const narrow = top(s).w;
    for (let i = 0; i < 2; i++) s = drop(at(ready(s), top(s).x));
    expect(top(s).w).toBe(narrow);
    s = drop(at(ready(s), top(s).x));
    expect(s.streak).toBe(3);
    expect(top(s).w).toBe(narrow + STACK.regrow.by);
    expect(perfectLine(s)).toBe("Perfect! Wider bale");
    // Grown about its middle.
    expect(top(s).x).toBeCloseTo(s.bales[s.bales.length - 2].x - STACK.regrow.by / 2);
    // Many more perfect drops: back to full width, and no wider.
    for (let i = 0; i < 30; i++) s = drop(at(ready(s), top(s).x));
    expect(top(s).w).toBe(STACK.startWidth);
    expect(Math.max(...s.bales.map((b) => b.w))).toBe(STACK.startWidth);
  });

  test("a bale grown at the side of the board stays on it", () => {
    let s = newStack(W, H);
    s = { ...s, bales: [{ x: 0, w: 100 }] };
    for (let i = 0; i < 3; i++) s = drop(at(ready(s), top(s).x));
    expect(top(s)).toEqual({ x: 0, w: 100 + STACK.regrow.by });
  });

  test("the streak's count shows, and the words go after a moment", () => {
    let s = newStack(W, H);
    s = drop(at(s, s.bales[0].x));
    s = drop(at(ready(s), top(s).x));
    expect(perfectLine(s)).toBe("Perfect ×2");
    expect(perfectLine({ ...s, time: s.time + PERFECT_SHOWN + 0.01 })).toBeNull();
  });

  test("missing the stack drops the whole bale, and the run ends once it has fallen", () => {
    const s = { ...newStack(W, H), bales: [{ x: 250, w: 100 }] };
    const missed = drop(at(s, 0));
    expect(missed.moving).toBeNull();
    expect(missed.missedAt).toBe(0);
    expect(missed.falling).toHaveLength(1);
    expect(missed.score).toBe(0);
    expect(missed.over).toBe(false);
    expect(drop(missed)).toBe(missed);
    const falling = advance(missed, STACK.topple / 2, stepStack);
    expect(falling.over).toBe(false);
    expect(falling.falling[0].y).toBeLessThan(STACK.baleHeight);
    const over = advance(missed, STACK.topple + 0.05, stepStack);
    expect(over.over).toBe(true);
    // Nothing moves on after the end.
    expect(stepStack(over, 1)).toBe(over);
  });

  test("an overlap thinner than a sliver is a miss", () => {
    const s = { ...newStack(W, H), bales: [{ x: 100, w: 100 }] };
    expect(drop(at(s, 100 - STACK.startWidth + 1)).missedAt).toBe(0);
  });

  test("on a stack narrower than the perfect window, a bale wholly beside it misses rather than snapping on", () => {
    const s = { ...newStack(W, H), bales: [{ x: 100, w: 3 }] };
    const beside = drop({ ...at(s, 104), moving: { x: 104, w: 3, dir: 1 } });
    expect(beside.missedAt).toBe(0);
    expect(beside.score).toBe(0);
    const square = drop({ ...at(s, 101), moving: { x: 101, w: 3, dir: 1 } });
    expect(square.missedAt).toBeNull();
    expect(square.score).toBe(STACK.points.perfect);
  });
});

describe("the view", () => {
  test("keeps still while the stack is low, then rises with it", () => {
    const s = newStack(W, H);
    expect(s.camera).toBe(0);
    const tall = { ...s, bales: Array.from({ length: 60 }, () => s.bales[0]) };
    const target = cameraFor(tall);
    expect(target).toBeGreaterThan(0);
    // The sliding bale's top is kept at the focus line.
    expect(H - STACK.ground - (tall.bales.length + 1) * STACK.baleHeight + target).toBeCloseTo(H * STACK.focus);
    const followed = advance(tall, 3, stepStack);
    expect(followed.camera).toBeCloseTo(target, 0);
  });

  test("pieces that have fallen out of sight are let go", () => {
    const s = drop(at(newStack(W, H), newStack(W, H).bales[0].x + 30));
    expect(advance(s, 0.5, stepStack).falling).toHaveLength(1);
    expect(advance(s, 3, stepStack).falling).toHaveLength(0);
  });
});

describe("the leaderboard's limits", () => {
  test("cover the best run the rules allow", () => {
    const limit = SCORE_LIMITS[2].stack;
    expect(maxStackPerSecond()).toBeLessThanOrEqual(limit.perSecond);
    expect(maxStackScore()).toBeLessThanOrEqual(limit.max);
    expect(maxStackPerSecond()).toBeCloseTo(STACK.points.perfect / STACK.settle);
  });

  test("tapping as fast as possible, every tap perfect, never beats them", () => {
    let s: StackState = { ...newStack(W, H), bales: [{ x: 0, w: STACK.startWidth }] };
    // The stack against the left, where every other bale comes in: drop the moment each can.
    for (let i = 0; i < 2000; i++) {
      s = stepStack(s, 1 / 60);
      if (canDrop(s)) s = drop(at(s, top(s).x));
    }
    expect(s.over).toBe(false);
    expect(s.score).toBeLessThanOrEqual(SCORE_LIMITS[2].stack.perSecond * s.time);
  });

  test("a run that plays itself stacks perfectly to its score, then misses and ends", () => {
    let s = newStack(W, H);
    const step = autoStep(60);
    for (let i = 0; i < 60 * 120 && !s.over; i++) s = step(s, 1 / 60);
    expect(s.over).toBe(true);
    expect(s.score).toBeGreaterThanOrEqual(60);
    expect(s.score).toBeLessThan(70);
    expect(s.bales.slice(0, 31).every((b) => b.w === STACK.startWidth)).toBe(true);
    expect(s.score).toBeLessThanOrEqual(SCORE_LIMITS[2].stack.perSecond * s.time);
  });
});
