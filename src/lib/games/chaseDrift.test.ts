// Dash steered by tilt: the tilt is where you are across the path, instead
// of changing lanes, and everything that hits or picks up goes by where you are.
import { describe, expect, test } from "vitest";
import {
  chainGap,
  distanceAtSpeed,
  driftStep,
  hitAt,
  inTurnWindow,
  newChase,
  rowSpacing,
  stepChase,
  swipe,
  withDrift,
  type ChaseState,
  type Row,
  type Segment,
} from "./chase";
import { CHASE } from "./chaseTuning";

const DT = 1 / 60;
const FAST = [40, 60, 90] as const;

const onRows = (rows: Row[], patch: Partial<ChaseState> = {}): ChaseState => {
  const base = newChase(1);
  const seg: Segment = { ...base.segments[0], length: 400, rows, coins: [] };
  return { ...base, time: 10, chaserGap: CHASE.chasers.far, segments: [seg, ...base.segments.slice(1)], ...patch };
};

const row = (kind: Row["kind"], s: number, lanes: [boolean, boolean, boolean] = [true, true, true]): Row => ({
  id: Math.round(s * 10),
  s,
  length: CHASE.obstacles[kind].length,
  kind,
  lanes,
});

const hold = (state: ChaseState, drift: number, seconds: number) => {
  let current = withDrift(state, drift);
  for (let i = 0; i < Math.round(seconds / DT); i++) current = stepChase(current, DT);
  return current;
};

describe("drifting", () => {
  test("a tilt holds you at its place across the path, and level brings you back to the middle", () => {
    const start = onRows([]);
    expect(hold(start, 1, 0.5).laneX).toBeCloseTo(CHASE.drift.edge, 5);
    expect(hold(start, 0.5, 0.5).laneX).toBeCloseTo(CHASE.drift.edge / 2, 5);
    expect(hold(start, -0.25, 0.5).laneX).toBeCloseTo(-CHASE.drift.edge / 4, 5);
    const back = hold(hold(start, 1, 0.5), 0, 0.5);
    expect(back.laneX).toBeCloseTo(0, 5);
  });

  test("you get there fast: the far edge from the middle in about a tenth of a second", () => {
    const moved = hold(onRows([]), 1, 0.1);
    expect(moved.laneX).toBeCloseTo(CHASE.drift.edge, 5);
    // Not in one frame, though: no jump across the path.
    expect(hold(onRows([]), 1, DT).laneX).toBeLessThan(0.25);
  });

  test("the far edges are as far as you go, and your lane is the one you're nearest", () => {
    const right = hold(onRows([]), 1, 3);
    expect(right.laneX).toBe(CHASE.drift.edge);
    expect(right.lane).toBe(1);
    const left = hold(onRows([]), -1, 3);
    expect(left.laneX).toBe(-CHASE.drift.edge);
    expect(left.lane).toBe(-1);
    expect(hold(onRows([]), 0.3, 1).lane).toBe(0);
  });

  test("a sideways swipe doesn't change lanes while tilting, but jumps and slides still work", () => {
    const state = withDrift(onRows([]), 0);
    expect(swipe(state, "left")).toBe(state);
    expect(swipe(state, "right")).toBe(state);
    expect(swipe(state, "up").vy).toBe(CHASE.jumpSpeed);
    expect(swipe(state, "down").slideFor).toBe(CHASE.slideSeconds);
  });

  test("a sideways swipe in a turn zone still turns while tilting", () => {
    let state = withDrift(newChase(3), 0);
    while (!inTurnWindow(state) && state.distance < 2000) state = driftStep(state, DT);
    const seg = state.segments[0];
    expect(inTurnWindow(state)).toBe(true);
    if (seg.turn === 0) return;
    const turned = swipe(state, seg.turn < 0 ? "left" : "right");
    expect(turned.turnQueued).toBe(seg.turn);
  });

  test("swipe steering is untouched: no tilt, one swipe is one lane", () => {
    const state = onRows([]);
    expect(state.drift).toBeNull();
    expect(swipe(state, "right").lane).toBe(1);
    const moved = stepChase(swipe(state, "right"), 1);
    expect(moved.laneX).toBe(1);
  });

  test("when the tilt stops mid-run, swipes steer again from the lane it held", () => {
    const tilted = hold(onRows([]), -1, 1);
    expect(tilted.lane).toBe(-1);
    const touch = withDrift(tilted, null);
    expect(swipe(touch, "right").lane).toBe(0);
  });

  test("between two lanes you're in both: a wall in either one stops you", () => {
    const between = { laneX: 0.5, y: 0, slideFor: 0, hit: [] };
    expect(hitAt(between, [row("wall", 10, [false, true, false])], 9.9, 10.1)?.kind).toBe("crash");
    expect(hitAt(between, [row("wall", 10, [false, false, true])], 9.9, 10.1)?.kind).toBe("crash");
    expect(hitAt(between, [row("wall", 10, [true, false, false])], 9.9, 10.1)).toBeNull();
    // Clear of a lane's wall once you're past occupy from its middle.
    const clear = { ...between, laneX: 1 - CHASE.occupy - 0.01 };
    expect(hitAt(clear, [row("wall", 10, [false, false, true])], 9.9, 10.1)).toBeNull();
  });

  test("a wall in your lane is cleared well inside a chain's dodge time", () => {
    const seconds = CHASE.occupy / CHASE.drift.speed;
    for (const speed of [CHASE.speed.start, 25, ...FAST]) {
      const room = (chainGap(speed, "dodge") - CHASE.half) / speed;
      // A quarter of a second to see it and tilt, on top.
      expect({ speed, enough: seconds + 0.25 < room }).toEqual({ speed, enough: true });
    }
  });
});

describe("tilt runs are passable", () => {
  test("each kind of chain can be passed by drifting at every speed, tight as the generator lays it", () => {
    const at = 30;
    const patterns: { name: string; first: Row; next: (end: number, speed: number) => Row }[] = [
      { name: "jump then slide", first: row("fence", at), next: (end, v) => ({ ...row("branch", end + chainGap(v, "slide")), id: 900, chain: true }) },
      { name: "stream then slide", first: row("gap", at), next: (end, v) => ({ ...row("branch", end + chainGap(v, "slide")), id: 900, chain: true }) },
      { name: "lane change then jump", first: row("wall", at, [false, true, true]), next: (end, v) => ({ ...row("fence", end + chainGap(v, "jump")), id: 900, chain: true }) },
      { name: "slide then lane change", first: row("branch", at), next: (end, v) => ({ ...row("wall", end + chainGap(v, "dodge"), [false, true, false]), id: 900, chain: true }) },
      { name: "slide then the far lane", first: row("branch", at), next: (end, v) => ({ ...row("wall", end + chainGap(v, "dodge"), [true, true, false]), id: 900, chain: true }) },
    ];
    for (const speed of [CHASE.speed.start, 15, 25, ...FAST]) {
      for (const { name, first, next } of patterns) {
        const second = next(first.s + first.length, speed);
        for (const laneX of [-1, 0, 1]) {
          let state = onRows([first, second], { s: at - rowSpacing(speed), distance: distanceAtSpeed(speed), lane: laneX as -1 | 0 | 1, laneX, drift: 0 });
          for (let i = 0; i < 60 * 6 && state.end === null && state.s < second.s + second.length + 2; i++) state = driftStep(state, DT);
          expect({ speed, name, laneX, end: state.end?.kind ?? null, stumbled: state.stumbledAt }).toEqual({ speed, name, laneX, end: null, stumbled: null });
        }
      }
    }
  });

  test("a careful player drifting gets through whole runs on every seed", () => {
    for (let seed = 1; seed <= 20; seed++) {
      let state = withDrift(newChase(seed), 0);
      while (state.distance < 3000 && !state.over && state.end === null) state = driftStep(state, DT);
      expect({ seed, end: state.end, stumbled: state.stumbledAt }).toEqual({ seed, end: null, stumbled: null });
    }
  });

  test("far past the old top speed, drifting still gets through", () => {
    for (const speed of FAST) {
      for (let seed = 1; seed <= 6; seed++) {
        let state = withDrift(newChase(seed, distanceAtSpeed(speed)), 0);
        const until = state.time + 45;
        while (state.time < until && state.end === null) state = driftStep(state, DT);
        expect({ speed, seed, end: state.end, stumbled: state.stumbledAt }).toEqual({ speed, seed, end: null, stumbled: null });
      }
    }
  });
});
