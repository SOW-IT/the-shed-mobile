// @module-tag simulation
import { describe, expect, test } from "vitest";
import { CURRENT_GAME_VERSION, MAX_RUN_MS, SCORE_LIMITS, scoreProblem } from "../../../shared/games";
import { isValidLook, JOSH_QUEK, WILFRED } from "../../../shared/world";
import {
  afterCorner,
  airTime,
  autopilot,
  autoStep,
  autoStepEarly,
  autoStepTo,
  chainGap,
  clearFirstStretch,
  CHASE_PREVIEWS,
  hitAt,
  inCleanWindow,
  inTurnWindow,
  isChasePreview,
  jumpLead,
  lanePitLength,
  lateRoom,
  makeSegment,
  outOf,
  outsOf,
  distanceAtSpeed,
  drawAheadAt,
  FAST_PREVIEW,
  gapLength,
  mostCoinsPerUnit,
  mostScoreBy,
  shortRunAt,
  turnRoom,
  newChase,
  occupiedLanes,
  pathHalf,
  previewChase,
  rowSpacing,
  scoreOf,
  segmentEnd,
  skyAt,
  slideLead,
  speedAt,
  stepChase,
  swipe,
  turnCue,
  turnsOf,
  turnWindow,
  warned,
  waysOf,
  type ChaseState,
  type Exit,
  type Row,
  type Segment,
  type Way,
  headingDir,
  headingRight,
} from "./chase";
import { CLEAN_TURN, cleanWindow, readSideways, turnQuality } from "./chaseCorners";
import { CHASE } from "./chaseTuning";

const DT = 1 / 60;

const run = (state: ChaseState, seconds: number, step: (s: ChaseState, dt: number) => ChaseState = stepChase) => {
  let current = state;
  for (let i = 0; i < Math.round(seconds / DT) && !current.over; i++) current = step(current, DT);
  return current;
};

/** A state on a straight, empty segment, with the rows given. */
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

/** Speeds far past the old top speed (25), up to about what a six-hour run reaches. */
const FAST = [40, 60, 90] as const;
/** The old curve (2.14.59 and before), for comparing: 11 rising toward a top of 25. */
const oldSpeedAt = (d: number) => 11 + 14 * (1 - Math.exp(-d / 500));

/** Seconds of running to cover `distance` at speedAt, with no bursts. */
const secondsTo = (distance: number, speedOf = speedAt) => {
  let t = 0;
  for (let d = 0; d < distance; d += 1) t += 1 / speedOf(d);
  return t;
};

describe("speed", () => {
  test("starts at the start speed and rises with every unit run, with no top: the same rise never levels off", () => {
    expect(speedAt(0)).toBe(CHASE.speed.start);
    let last = 0;
    for (let d = 0; d <= 2_000_000; d += d < 10_000 ? 50 : 5_000) {
      const v = speedAt(d);
      expect(v).toBeGreaterThan(last);
      last = v;
    }
    // Past the old top within the first minute, and still climbing an hour in, and ten.
    expect(speedAt(1_000)).toBeGreaterThan(25);
    for (const d of [10_000, 100_000, 1_000_000]) expect(speedAt(d * 2) - speedAt(d)).toBeGreaterThan(CHASE.speed.climb.gain * 0.6);
  });

  test("an hour in, it's fast but sane: finite, and slow enough that the run's numbers hold", () => {
    let d = 0;
    for (let t = 0; t < 3600; t += 0.05) d += speedAt(d) * 0.05;
    const v = speedAt(d);
    expect(Number.isFinite(d)).toBe(true);
    expect(v).toBeGreaterThan(45);
    expect(v).toBeLessThan(60);
    expect(distanceAtSpeed(v)).toBeCloseTo(d, -1);
  });

  test("harder than before from the start: faster at every moment of the run", () => {
    const old = { d: 0 };
    const now = { d: 0 };
    for (let t = 0; t < 600; t += 0.05) {
      old.d += oldSpeedAt(old.d) * 0.05;
      now.d += speedAt(now.d) * 0.05;
      expect(speedAt(now.d)).toBeGreaterThan(oldSpeedAt(old.d));
    }
    // Past the old top speed (which it took about two minutes to near) in under 50 seconds.
    expect(secondsTo(distanceAtSpeed(25))).toBeLessThan(50);
  });

  test("a run speeds up as it goes, and keeps speeding up", () => {
    const at30 = run(newChase(4), 30, autoStep);
    const at60 = run(at30, 30, autoStep);
    expect(at60.end).toBeNull();
    expect(at30.speed).toBeGreaterThan(CHASE.speed.start + 8);
    expect(at60.speed).toBeGreaterThan(at30.speed + 3);
  });

  test("everything that comes with speed keeps up: draw distance, turn zones and the clean stretch are a fair time at any speed", () => {
    for (const speed of [CHASE.speed.start, 25, ...FAST]) {
      expect(drawAheadAt(speed) / speed).toBeGreaterThanOrEqual(CHASE.drawAhead.seconds - 1e-9);
      expect(drawAheadAt(speed)).toBeGreaterThanOrEqual(CHASE.drawAhead.least);
      expect(turnWindow(speed) / speed).toBeGreaterThanOrEqual(CHASE.turnSeconds);
      expect(cleanWindow(speed) / speed).toBeGreaterThanOrEqual(CLEAN_TURN.seconds);
      expect(rowSpacing(speed) / speed).toBeGreaterThanOrEqual(CHASE.rowSeconds);
    }
  });
});

describe("the track", () => {
  const segmentsOf = (seed: number, count: number) => {
    const out: Segment[] = [makeSegment(seed)];
    while (out.length < count) out.push(outOf(out[out.length - 1], out[out.length - 1].turn));
    return out;
  };

  test("is the same for the same seed", () => {
    expect(segmentsOf(9, 6)).toEqual(segmentsOf(9, 6));
  });

  test("segments join end to start, turning a quarter at each corner (or none, straight on)", () => {
    const segs = segmentsOf(3, 12);
    for (let i = 1; i < segs.length; i++) {
      const end = segmentEnd(segs[i - 1]);
      expect(segs[i].x).toBeCloseTo(end.x);
      expect(segs[i].z).toBeCloseTo(end.z);
      expect(segs[i].heading).toBe(segs[i - 1].heading + segs[i - 1].turn);
      expect(segs[i].entry).toBe(segs[i - 1].turn);
      expect(segs[i].from).toBeCloseTo(segs[i - 1].from + segs[i - 1].length);
    }
  });

  test("corners come unevenly: short, medium and long gaps, each the time it says at the speed there, and the path winds: never three corners the same way", () => {
    const { gaps } = CHASE.segment;
    for (let seed = 1; seed <= 20; seed++) {
      const segs = segmentsOf(seed, 40);
      segs.slice(1).forEach((seg, i) => {
        expect(seg.gap).not.toBe("first");
        const [least, most] = gaps[seg.gap as keyof typeof gaps].seconds;
        const seconds = seg.length / speedAt(seg.from);
        // Never shorter than the room a corner needs; otherwise in its gap's range (rounded to 2 units, the speed rising along it).
        expect(seg.length).toBeGreaterThanOrEqual(turnRoom(speedAt(seg.from + seg.length)) - 1e-9);
        expect(seconds).toBeGreaterThan(Math.min(least - 0.1, turnRoom(speedAt(seg.from)) / speedAt(seg.from)));
        expect(seconds).toBeLessThan(Math.max(most, turnRoom(speedAt(seg.from + seg.length)) / speedAt(seg.from)) + 0.2);
        const before = segs[i];
        const corner = (s: Segment) => s.exits.length === 1;
        if (i > 0 && corner(seg) && corner(before) && corner(segs[i - 1]) && before.turn === segs[i - 1].turn) expect(seg.turn).not.toBe(before.turn);
      });
    }
  });

  test("the gaps between corners are spread: short runs, medium and long breathers in about their shares, at every stage of a run", () => {
    const counts = { short: 0, medium: 0, long: 0 };
    let longestShortRun = { early: 0, late: 0 };
    for (let seed = 1; seed <= 60; seed++) {
      for (const seg of segmentsOf(seed, 60).slice(1)) {
        if (seg.gap === "first") continue;
        counts[seg.gap]++;
        const stage = seg.from >= CHASE.segment.longerRunsFrom ? "late" : "early";
        longestShortRun = { ...longestShortRun, [stage]: Math.max(longestShortRun[stage], seg.shorts) };
        // A short gap's run never passes the most for where it is, and none in the first corners.
        expect(seg.shorts).toBeLessThanOrEqual(shortRunAt(seg.from));
        if (seg.depth < CHASE.segment.shortFrom) expect(seg.gap).not.toBe("short");
      }
    }
    const total = counts.short + counts.medium + counts.long;
    for (const gap of ["short", "medium", "long"] as const) expect(Math.abs(counts[gap] / total - CHASE.segment.gaps[gap].weight)).toBeLessThan(0.08);
    // Two or three corners close together do come: two in a row early on, three further in.
    expect(longestShortRun).toEqual({ early: CHASE.segment.shortRun, late: CHASE.segment.longerRun });
  });

  test("corners close together stay humanly possible at any speed: a short gap is at least the clear stretch after a corner and the next one's whole zone", () => {
    for (const speed of [CHASE.speed.start, 25, ...FAST]) {
      const from = distanceAtSpeed(speed);
      const length = gapLength(CHASE.segment.gaps.short.seconds[0], from);
      const end = speedAt(from + length);
      // From one corner to the next zone's start, then through that zone, at the speed there.
      const toZone = (length - turnWindow(end)) / end;
      expect(toZone).toBeGreaterThanOrEqual(CHASE.afterCornerSeconds);
      expect((length - afterCorner(speed)) / end).toBeGreaterThanOrEqual(CHASE.turnSeconds);
      expect(length / end).toBeGreaterThanOrEqual(CHASE.afterCornerSeconds + CHASE.turnSeconds);
    }
  });

  test("a gap is never shorter than the room for its corner at the speed where it ends, from anywhere in a run", () => {
    for (let from = 0; from <= 200_000; from += from < 2_000 ? 7 : 997) {
      for (const seconds of [0, CHASE.segment.gaps.short.seconds[0], CHASE.segment.gaps.medium.seconds[0]]) {
        const length = gapLength(seconds, from);
        expect({ from, seconds, ok: length >= turnRoom(speedAt(from + length)) }).toEqual({ from, seconds, ok: true });
      }
    }
  });

  test("the same seed lays the same gaps; a different seed, different ones", () => {
    const gapsOf = (seed: number) => segmentsOf(seed, 30).map((seg) => `${seg.gap}:${seg.length}`);
    expect(gapsOf(5)).toEqual(gapsOf(5));
    expect(gapsOf(5)).not.toEqual(gapsOf(6));
  });

  test("junctions: mostly corners, with T-junctions, three-ways and side forks; never two splits in a row, none at the start", () => {
    const shapes = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const segs = segmentsOf(seed, 30);
      expect(segs[0].exits.length).toBe(1);
      expect(segs[1].exits.length).toBe(1);
      segs.forEach((seg, i) => {
        const ways = waysOf(seg);
        shapes.add(ways.join());
        expect(ways).toContain(seg.turn);
        expect([...ways].sort((a, b) => a - b)).toEqual(ways);
        if (i > 0 && seg.exits.length > 1) expect(segs[i - 1].exits.length).toBe(1);
        // A split's ways differ: one has more coins on it, another more in your way.
        const flavours = seg.exits.map((exit) => exit.flavour);
        if (seg.exits.length === 1) expect(flavours).toEqual(["plain"]);
        else {
          expect(flavours.filter((f) => f === "coins").length).toBe(1);
          expect(flavours.filter((f) => f === "rough").length).toBe(1);
        }
      });
    }
    expect([...shapes].sort()).toEqual(["-1", "-1,0", "-1,0,1", "-1,1", "0,1", "1"]);
  });

  test("a coins branch has more coins on it than a rough one, and a rough one more in the way", () => {
    const totals = { coins: { coins: 0, rows: 0, length: 0 }, rough: { coins: 0, rows: 0, length: 0 }, plain: { coins: 0, rows: 0, length: 0 } };
    // Every way out of each junction along the path as laid, twelve junctions a seed.
    for (let seed = 1; seed <= 60; seed++) {
      for (const parent of segmentsOf(seed, 12)) {
        for (const seg of outsOf(parent)) {
          totals[seg.flavour].coins += seg.coins.length;
          totals[seg.flavour].rows += seg.rows.length;
          totals[seg.flavour].length += seg.length;
        }
      }
    }
    const per = (f: keyof typeof totals, what: "coins" | "rows") => totals[f][what] / totals[f].length;
    expect(per("coins", "coins")).toBeGreaterThan(per("rough", "coins") * 2);
    expect(per("rough", "rows")).toBeGreaterThan(per("coins", "rows"));
  });

  test("every row leaves a way through, spaced far enough apart to reach it, and clear of corners", () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const seg of segmentsOf(seed, 15)) {
        expect(seg.rows[0]?.s ?? Infinity).toBeGreaterThanOrEqual(seg.id === 0 ? CHASE.runUp : afterCorner(speedAt(seg.from)));
        expect(seg.zone).toBe(turnWindow(speedAt(seg.from + seg.length)));
        seg.rows.forEach((r, i) => {
          // A wall never fills all three lanes; streams and branches have their own way through.
          if (r.kind === "wall") expect(r.lanes.filter(Boolean).length).toBeLessThan(3);
          const speed = speedAt(seg.from + r.s);
          const next = seg.rows[i + 1];
          // A reaction's run from one row's start to the next, and from a long pit's end. A chain's
          // next link is closer: a beat to land, slide or change lanes after this one ends.
          if (next && !next.chain) expect(next.s - r.s).toBeGreaterThanOrEqual(rowSpacing(speed) - 1e-9);
          if (next && !next.chain) expect(next.s - (r.s + r.length)).toBeGreaterThanOrEqual(rowSpacing(speed) - CHASE.obstacles.gap.length - 1e-9);
          if (next?.chain) expect(next.s - (r.s + r.length)).toBeGreaterThanOrEqual(chainGap(speed, "jump") - 1e-9);
          // Nothing in the turn zone, or the half second's run before it.
          expect(r.s + r.length).toBeLessThan(seg.length - seg.zone - speed * 0.4);
        });
        // A stream, or a pit across the path, can always be jumped from where the autopilot takes off.
        for (const gap of seg.rows.filter((r) => r.kind === "gap" || (r.kind === "pit" && r.lanes.every(Boolean)))) {
          const speed = speedAt(seg.from + gap.s);
          expect(gap.length).toBe(CHASE.obstacles[gap.kind].length);
          expect(speed * airTime() - jumpLead(speed)).toBeGreaterThan(gap.length);
        }
        // A pit in some lanes leaves a lane, and is too long to jump: you go round.
        for (const pit of seg.rows.filter((r) => r.kind === "pit" && r.lanes.includes(false))) {
          const speed = speedAt(seg.from + pit.s);
          expect(pit.lanes.filter(Boolean).length).toBeLessThan(3);
          expect(pit.length).toBe(lanePitLength(speed));
          expect(pit.length - 2 * CHASE.obstacles.pit.forgive).toBeGreaterThan(speed * (1 + CLEAN_TURN.boost) * airTime());
        }
      }
    }
  });

  test("chains: none until every kind of row has come on its own, then more and longer as the run goes on, and the autopilot gets through them", () => {
    const early = { chained: 0, rows: 0 };
    const late = { chained: 0, rows: 0, longest: 0 };
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      for (const seg of segmentsOf(seed, 40)) {
        let run = 0;
        for (const r of seg.rows) {
          const d = seg.from + r.s;
          if (d < CHASE.chains.from) expect(r.chain).toBeUndefined();
          const bucket = d < 1500 ? early : late;
          bucket.rows++;
          if (r.chain) bucket.chained++;
          run = r.chain ? run + 1 : 0;
          late.longest = Math.max(late.longest, run);
          if (r.chain) kinds.add(r.kind);
        }
      }
    }
    expect(early.chained / early.rows).toBeLessThan(late.chained / late.rows);
    expect(late.longest).toBeGreaterThanOrEqual(2);
    expect([...kinds].sort()).toEqual(["branch", "fence", "wall"]);
    // Through chains at every speed: far enough that they're long and fast.
    for (let seed = 1; seed <= 12; seed++) {
      let state = newChase(seed);
      while (state.distance < 5000 && state.end === null) state = autoStep(state, DT);
      expect({ seed, end: state.end, stumbled: state.stumbledAt }).toEqual({ seed, end: null, stumbled: null });
    }
  });

  test("each kind of chain can be passed at every speed, tight as the generator lays it: over then under, round then over, under then round", () => {
    const distanceFor = distanceAtSpeed;
    const at = 30;
    const patterns: { name: string; first: Row; next: (end: number, speed: number) => Row }[] = [
      { name: "jump then slide", first: row("fence", at), next: (end, v) => ({ ...row("branch", end + chainGap(v, "slide")), id: 900, chain: true }) },
      { name: "stream then slide", first: row("gap", at), next: (end, v) => ({ ...row("branch", end + chainGap(v, "slide")), id: 900, chain: true }) },
      { name: "lane change then jump", first: row("wall", at, [false, true, true]), next: (end, v) => ({ ...row("fence", end + chainGap(v, "jump")), id: 900, chain: true }) },
      { name: "slide then lane change", first: row("branch", at), next: (end, v) => ({ ...row("wall", end + chainGap(v, "dodge"), [false, true, false]), id: 900, chain: true }) },
    ];
    for (const speed of [CHASE.speed.start, 15, 25, ...FAST]) {
      for (const { name, first, next } of patterns) {
        const second = next(first.s + first.length, speed);
        // Starting in the middle lane, a reaction's run before the first row.
        let state = onRows([first, second], { s: at - rowSpacing(speed), distance: distanceFor(speed), lane: 0, laneX: 0 });
        for (let i = 0; i < 60 * 6 && state.end === null && state.s < second.s + second.length + 2; i++) state = autoStep(state, DT);
        expect({ speed, name, end: state.end?.kind ?? null, stumbled: state.stumbledAt }).toEqual({ speed, name, end: null, stumbled: null });
      }
    }
  });

  test("a chain never runs into a turn zone: its last link ends before the clear run-up to the corner", () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const seg of segmentsOf(seed, 40)) {
        for (const r of seg.rows.filter((x) => x.chain)) expect(r.s + r.length).toBeLessThan(seg.length - seg.zone);
      }
    }
  });

  test("coins sit on the path's lanes, never inside a row", () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const seg of segmentsOf(seed, 10)) {
        for (const coin of seg.coins) {
          expect(CHASE.lanes).toContain(coin.lane);
          const inside = seg.rows.find((r) => r.kind !== "gap" && coin.s > r.s - CHASE.half && coin.s < r.s + r.length + CHASE.half);
          expect(inside).toBeUndefined();
          // And never in a turn zone, where a swipe is a turn.
          expect(coin.s).toBeLessThan(seg.length - seg.zone);
        }
      }
    }
  });

  test("some coin lines cross to the next lane, with room to change lanes", () => {
    let crossings = 0;
    for (let seed = 1; seed <= 20; seed++) {
      for (const seg of segmentsOf(seed, 10)) {
        const line = [...seg.coins].filter((coin) => coin.y === CHASE.coins.lift).sort((a, b) => a.s - b.s);
        line.slice(1).forEach((coin, i) => {
          const before = line[i];
          if (coin.s - before.s > 12 || coin.lane === before.lane) return;
          crossings++;
          expect(Math.abs(coin.lane - before.lane)).toBe(1);
          expect(coin.s - before.s).toBeGreaterThanOrEqual(speedAt(seg.from + coin.s) * 0.18);
        });
      }
    }
    expect(crossings).toBeGreaterThan(5);
  });

  /** A run that takes a way of its own at every split: the path as laid, or the nth other way. */
  const choosing = (pick: number, step: (s: ChaseState, dt: number) => ChaseState) => (state: ChaseState, dt: number) => {
    const seg = state.segments[0];
    const turns = turnsOf(seg);
    if (seg.exits.length > 1 && state.turnQueued === 0 && inCleanWindow(state)) {
      const ways = waysOf(seg);
      const way = ways[(seg.id + pick) % ways.length];
      if (way === 0) return stepChase(state, dt);
      if (turns.includes(way)) return stepChase(swipe(state, way < 0 ? "left" : "right"), dt);
    }
    if (seg.exits.length > 1 && inTurnWindow(state)) return stepChase(state, dt);
    return step(state, dt);
  };

  test("a careful player can always get through: the autopilot runs far on every seed without a trip, turning clean or early", () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const step of [autoStep, autoStepEarly]) {
        let state = newChase(seed);
        while (state.distance < 3000 && !state.over && state.end === null) state = step(state, DT);
        expect({ seed, end: state.end, stumbled: state.stumbledAt }).toEqual({ seed, end: null, stumbled: null });
        expect(state.distance).toBeGreaterThanOrEqual(3000);
      }
    }
  });

  test("every branch is passable: whichever way a run goes at each split, it gets through", () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const pick of [0, 1, 2]) {
        let state = newChase(seed);
        const step = choosing(pick, autoStep);
        const headings = new Set<number>();
        while (state.distance < 4000 && state.end === null) {
          state = step(state, DT);
          headings.add(state.segments[0].heading);
        }
        expect({ seed, pick, end: state.end, stumbled: state.stumbledAt }).toEqual({ seed, pick, end: null, stumbled: null });
        expect(headings.size).toBeGreaterThan(1);
      }
    }
  });

  test("far past the old top speed, every run is still passable: the autopilot gets through on every seed and down every way, at each speed", () => {
    for (const speed of FAST) {
      for (let seed = 1; seed <= 8; seed++) {
        for (const pick of [0, 2]) {
          let state = newChase(seed, distanceAtSpeed(speed));
          const step = choosing(pick, autoStep);
          let bursts = 0;
          let corners = 0;
          const until = state.time + 45;
          while (state.time < until && state.end === null) {
            const id = state.segments[0].id;
            state = step(state, DT);
            if (state.speed > speedAt(state.distance) + 0.01) bursts++;
            if (state.segments[0].id !== id) corners++;
          }
          expect({ speed, seed, pick, end: state.end, stumbled: state.stumbledAt }).toEqual({ speed, seed, pick, end: null, stumbled: null });
          expect(corners).toBeGreaterThan(4);
          expect(bursts).toBeGreaterThan(0);
        }
      }
    }
  });

  test("a long run's numbers stay sound: an hour in, nothing is NaN or past what a number holds exactly", () => {
    let state = newChase(31, distanceAtSpeed(50));
    while (state.time < 60 && state.end === null) state = autoStep(state, DT);
    expect(state.end).toBeNull();
    for (const value of [state.distance, state.s, state.speed, state.score, state.stride, state.camHeading, state.laneX, ...state.slip]) expect(Number.isFinite(value)).toBe(true);
    const ids = state.segments.flatMap((seg) => [seg.id, ...seg.rows.map((r) => r.id), ...seg.coins.map((c) => c.id)]);
    for (const id of ids) expect(Number.isSafeInteger(id)).toBe(true);
    // The legs show a stride, not a blur: no more strides a second than the cadence allows.
    const before = state;
    const after = run(before, 1, autoStep);
    expect(after.stride - before.stride).toBeLessThanOrEqual(CHASE.cadence + 1e-6);
  });

  test("the world ahead never changes at a turn: what was laid past a corner, and down every way of a split, is what's there after it", () => {
    /** Every segment within `reach` of a point `from` along a segment, down every way out, by id. */
    const tree = (seg: Segment, from: number, reach: number, out = new Map<number, Segment>()) => {
      out.set(seg.id, seg);
      const left = reach - (seg.length - from);
      if (left > 0) for (const next of outsOf(seg)) tree(next, 0, left, out);
      return out;
    };
    let corners = 0;
    const splits = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      for (const pick of [0, 1, 2]) {
        let state = newChase(seed);
        const step = choosing(pick, autoStep);
        // The ways taken so far, to lay the path again from nothing but the seed.
        const taken: Way[] = [];
        while (state.distance < 2500 && state.end === null) {
          const before = state;
          state = step(state, DT);
          if (state.segments[0].id === before.segments[0].id) continue;
          const junction = before.segments[0];
          const way = state.segments[0].entry;
          taken.push(way);
          // Everything in sight down every way before the junction (and further), and after it.
          const reach = drawAheadAt(speedAt(state.distance));
          const ahead = tree(junction, before.s, reach * 1.5);
          const now = tree(state.segments[0], state.s, reach);
          for (const [id, seg] of now) if (ahead.has(id)) expect(seg).toEqual(ahead.get(id));
          // Down the way taken, nothing that was in sight is missing.
          for (const [id, seg] of tree(state.segments[0], state.s, reach - (junction.length - before.s) - 1)) expect(ahead.get(id)).toEqual(seg);
          // And laid again from the seed and the ways taken alone, the path is the same.
          let fresh = makeSegment(seed);
          for (const w of taken) fresh = makeSegment(seed, fresh, w);
          expect(fresh).toEqual(state.segments[0]);
          expect(state.segments[0].entry).toBe(state.segments[0].heading - junction.heading);
          // The ways not taken are still what they were, for the look back.
          expect(state.passed?.others).toEqual(outsOf(junction).filter((seg) => seg.entry !== way));
          if (junction.exits.length === 1) corners++;
          else splits.add(`${waysOf(junction).join()}>${way}`);
        }
        expect(state.end).toBeNull();
      }
    }
    expect(corners).toBeGreaterThan(100);
    // Each way of each kind of split was taken: left and right at a T, all three at a three-way, both at each side fork.
    expect([...splits].sort()).toEqual(["-1,0,1>-1", "-1,0,1>0", "-1,0,1>1", "-1,0>-1", "-1,0>0", "-1,1>-1", "-1,1>1", "0,1>0", "0,1>1"]);
  });

  test("the corner drill's course (seed 1, in ChaseGame) turns right at its first corner, which the iOS check swipes for", () => {
    expect(waysOf(newChase(1).segments[0])).toEqual([1]);
  });

  test("a test build's lane drill clears the first stretch, and only that", () => {
    const start = newChase(3);
    const drill = clearFirstStretch(start);
    expect(drill.segments[0].rows).toEqual([]);
    expect(drill.segments[0].coins).toEqual([]);
    expect(drill.segments.slice(1)).toEqual(start.segments.slice(1));
    expect(start.segments[0].rows.length).toBeGreaterThan(0);
  });

  test("the same seed and the same choices give the same run", () => {
    const play = () => {
      let state = newChase(21);
      const step = choosing(1, autoStep);
      while (state.distance < 1500 && state.end === null) state = step(state, DT);
      return state;
    };
    expect(play()).toEqual(play());
  });

  test("there's fair warning of every corner: its zone is a second's run or so, at every speed", () => {
    for (const speed of [CHASE.speed.start, 15, 25, ...FAST]) {
      expect(turnWindow(speed) / speed).toBeGreaterThanOrEqual(CHASE.turnSeconds);
      // And all of it is drawn well before you reach it.
      expect(drawAheadAt(speed)).toBeGreaterThan(turnWindow(speed) + speed);
      // The clean stretch is as long to hit at top speed as at the start.
      expect(cleanWindow(speed) / speed).toBeGreaterThanOrEqual(CLEAN_TURN.seconds);
      expect(cleanWindow(speed)).toBeLessThan(turnWindow(speed));
      // A late turn is made on the corner's paving, short of the hedge.
      expect(lateRoom(speed)).toBeLessThan(pathHalf());
      expect(lateRoom(speed)).toBeGreaterThan(1);
    }
  });
});

describe("the jump", () => {
  // Daniel, 2 Dec 2026: "make jumping go higher". Before: up at 7.2 under 22.
  const before = { peak: 7.2 ** 2 / (2 * 22), air: (2 * 7.2) / 22 };

  test("goes 1.4 times as high as before, for the same time in the air", () => {
    const peak = CHASE.jumpSpeed ** 2 / (2 * CHASE.gravity);
    expect(peak / before.peak).toBeCloseTo(1.4, 5);
    expect(airTime()).toBeCloseTo(before.air, 5);
    expect(peak).toBeCloseTo(1.65, 2);
    expect(airTime()).toBeCloseTo(0.65, 2);
  });

  test("still lands short of a wall, and clears a fence for most of the air time", () => {
    const peak = CHASE.jumpSpeed ** 2 / (2 * CHASE.gravity);
    expect(peak).toBeLessThan(CHASE.obstacles.wall.height);
    // Time above the fence: the two roots of y(t) = fence height.
    const { height } = CHASE.obstacles.fence;
    const v = CHASE.jumpSpeed;
    const g = CHASE.gravity;
    const over = (2 * Math.sqrt(v * v - 2 * g * height)) / g;
    expect(over / airTime()).toBeGreaterThan(0.8);
  });
});

describe("hits", () => {
  test("a wall in your lane is a crash; one in another lane isn't", () => {
    const wall = row("wall", 5, [false, true, false]);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [wall], 4.6, 5.1)?.kind).toBe("crash");
    expect(hitAt({ laneX: 1, y: 0, slideFor: 0, hit: [] }, [wall], 4.6, 5.1)).toBeNull();
  });

  test("halfway through a lane change you're in both lanes", () => {
    expect(occupiedLanes(0.5)).toEqual([false, true, true]);
    expect(occupiedLanes(0)).toEqual([false, true, false]);
    const wall = row("wall", 5, [false, false, true]);
    expect(hitAt({ laneX: 0.5, y: 0, slideFor: 0, hit: [] }, [wall], 4.8, 5.2)?.kind).toBe("crash");
  });

  test("a fence trips you unless you're over it, and only once", () => {
    const fence = row("fence", 5, [false, true, false]);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [fence], 4.6, 5.0)?.kind).toBe("stumble");
    expect(hitAt({ laneX: 0, y: 0.8, slideFor: 0, hit: [] }, [fence], 4.6, 5.0)).toBeNull();
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [fence.id] }, [fence], 4.6, 5.0)).toBeNull();
  });

  test("a branch hits you standing or jumping, not sliding", () => {
    const branch = row("branch", 5);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [branch], 4.8, 5.1)?.kind).toBe("crash");
    expect(hitAt({ laneX: 0, y: 1.1, slideFor: 0, hit: [] }, [branch], 4.8, 5.1)?.kind).toBe("crash");
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0.3, hit: [] }, [branch], 4.8, 5.1)).toBeNull();
  });

  test("a jump never clears a branch, even at its peak", () => {
    const branch = row("branch", 5);
    const peak = CHASE.jumpSpeed ** 2 / (2 * CHASE.gravity);
    expect(peak).toBeGreaterThan(CHASE.obstacles.branch.top);
    expect(hitAt({ laneX: 0, y: peak, slideFor: 0, hit: [] }, [branch], 4.8, 5.1)?.kind).toBe("crash");
  });

  test("you fall into a gap on the ground, not over it, and its edges forgive a foot", () => {
    const gap = row("gap", 5);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [gap], 6, 6.2)?.kind).toBe("crash");
    expect(hitAt({ laneX: 0, y: 0.4, slideFor: 0, hit: [] }, [gap], 6, 6.2)).toBeNull();
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [gap], 5, 5.1)).toBeNull();
  });

  test("a pit in your lane drops you in; you run past one in the next lane, and jump a short one", () => {
    const pit = { ...row("pit", 5, [false, true, false]), length: 9 };
    const on = { y: 0, slideFor: 0, hit: [] };
    expect(hitAt({ ...on, laneX: 0 }, [pit], 7, 7.2)?.kind).toBe("crash");
    expect(hitAt({ ...on, laneX: 1 }, [pit], 7, 7.2)).toBeNull();
    // Your feet are in the lane you're nearest: most of the way out of its lane, you're out.
    expect(hitAt({ ...on, laneX: 0.4 }, [pit], 7, 7.2)?.kind).toBe("crash");
    expect(hitAt({ ...on, laneX: 0.6 }, [pit], 7, 7.2)).toBeNull();
    // Its edges forgive a foot, and you can be over it in the air.
    expect(hitAt({ ...on, laneX: 0 }, [pit], 5, 5.1)).toBeNull();
    expect(hitAt({ ...on, laneX: 0, y: 0.5 }, [pit], 7, 7.2)).toBeNull();
  });

  test("falling in a pit ends the run: you drop out of sight and they gather round", () => {
    let state = run(onRows([row("pit", 4)]), 0.6);
    expect(state.end?.kind).toBe("pit");
    const { score } = state;
    state = run(state, 3);
    expect(state.over).toBe(true);
    expect(state.y).toBe(-CHASE.obstacles.pit.depth);
    expect(state.score).toBe(score);
    expect(state.chaserGap).toBeLessThan(0.5);
  });

  test("a jump from the autopilot's lead clears a pit across the path at every speed", () => {
    for (const [base, boosted] of [[CHASE.speed.start, false], [25, false], [25, true], ...FAST.map((v) => [v, true] as const)] as const) {
      const at = 30;
      // The run's own speed: far enough along for it, and in a clean turn's burst for the boosted cases.
      const speed = base * (boosted ? 1 + CLEAN_TURN.boost : 1);
      const distance = distanceAtSpeed(base);
      let jumper = swipe(onRows([row("pit", at)], { s: at - jumpLead(speed), distance, boostUntil: boosted ? 1e9 : 0 }), "up");
      for (let i = 0; i < 90 && jumper.end === null && jumper.s < at + CHASE.obstacles.pit.length + 1; i++) jumper = stepChase(jumper, DT);
      expect({ speed, end: jumper.end }).toEqual({ speed, end: null });
      expect(jumper.s).toBeGreaterThan(at + CHASE.obstacles.pit.length);
    }
  });

  test("a fast step can't pass through a wall", () => {
    const wall = row("wall", 5, [false, true, false]);
    expect(hitAt({ laneX: 0, y: 0, slideFor: 0, hit: [] }, [wall], 3, 8)?.kind).toBe("crash");
  });

  test("nothing is passed between frames at any speed: a step's run is cut into pieces, so a stream, a fence and a coin are each met", () => {
    for (const speed of FAST) {
      const distance = distanceAtSpeed(speed);
      // A busy phone's long frame (0.1 s, the most the game loop passes on): at these speeds its
      // run is longer than a stream is wide, so one look before and one after would miss it.
      const dt = 0.1;
      expect(speed * dt).toBeGreaterThan(CHASE.obstacles.gap.length + 1);
      const stream = stepChase(onRows([row("gap", 1.2)], { s: 1, distance }), dt);
      expect({ speed, end: stream.end?.kind }).toEqual({ speed, end: "gap" });
      const fence = stepChase(onRows([row("fence", 1.2)], { s: 1, distance }), dt);
      expect({ speed, tripped: fence.stumbledAt !== null }).toEqual({ speed, tripped: true });
      const base = onRows([], { s: 1, distance });
      const coin = stepChase({ ...base, segments: [{ ...base.segments[0], coins: [{ id: 7, s: 2, lane: 0, y: CHASE.coins.lift }] }, ...base.segments.slice(1)] }, dt);
      expect({ speed, coins: coin.coins }).toEqual({ speed, coins: 1 });
    }
  });

  test("a jump clears a fence and a slide passes a branch at every speed, from the autopilot's leads", () => {
    for (const speed of [CHASE.speed.start, 16, 25, ...FAST]) {
      const at = 20;
      const distance = distanceAtSpeed(speed);
      const fence = row("fence", at, [true, true, true]);
      let jumper = swipe(onRows([fence], { s: at - jumpLead(speed), distance }), "up");
      let slider = swipe(onRows([row("branch", at)], { s: at - slideLead(speed), distance }), "down");
      for (let i = 0; i < 90; i++) {
        jumper = stepChase(jumper, DT);
        slider = stepChase(slider, DT);
      }
      expect({ speed, end: jumper.end, stumbled: jumper.stumbledAt }).toEqual({ speed, end: null, stumbled: null });
      expect(jumper.s).toBeGreaterThan(at + 1);
      expect({ speed, end: slider.end }).toEqual({ speed, end: null });
    }
  });
});

describe("stumble, then caught", () => {
  test("the first stumble brings them close; a second while they're close catches you", () => {
    let state = onRows([row("fence", 4), row("fence", 20)]);
    state = run(state, 0.5);
    expect(state.stumbledAt).not.toBeNull();
    expect(state.end).toBeNull();
    expect(warned(state)).toBe(true);
    state = run(state, 0.6);
    expect(state.chaserGap).toBeLessThan(CHASE.chasers.far);
    state = run(state, 2);
    expect(state.end?.kind).toBe("stumble");
    const caughtAt = state.time;
    state = run(state, 3);
    expect(state.over).toBe(true);
    expect(state.time - caughtAt).toBeLessThan(CHASE.chasers.catchSeconds + 0.1);
    expect(state.chaserGap).toBeLessThan(0.5);
  });

  test("a stumble long after the last is forgiven: they'd dropped back", () => {
    const far = (CHASE.chasers.recover + 2) * speedAt(400) + 30;
    let state = onRows([row("fence", 4), row("fence", far)]);
    for (let i = 0; i < 60 * 60 && state.s < far - 1 && state.end === null; i++) state = stepChase(state, DT);
    expect(state.end).toBeNull();
    expect(state.s).toBeGreaterThanOrEqual(far - 1);
    const first = state.stumbledAt;
    expect(first).not.toBeNull();
    expect(warned(state)).toBe(false);
    expect(state.chaserGap).toBeGreaterThan(CHASE.chasers.close);
    state = run(state, 0.3);
    expect(state.stumbledAt).not.toBe(first);
    expect(state.end).toBeNull();
  });

  test("a crash is caught straight away, and nothing moves you after", () => {
    let state = run(onRows([row("wall", 4, [false, true, false])]), 1);
    expect(state.end?.kind).toBe("wall");
    // The score is for where you stopped, not the step before.
    expect(state.score).toBe(scoreOf(state));
    const { distance, score } = state;
    expect(swipe(state, "left")).toBe(state);
    state = run(state, 0.5);
    expect(state.distance).toBe(distance);
    expect(state.score).toBe(score);
  });

  test("they start on your heels and drop back after the start", () => {
    const start = newChase(5);
    expect(start.chaserGap).toBe(CHASE.chasers.close);
    const later = run(start, CHASE.chasers.intro + 3, autoStep);
    expect(later.chaserGap).toBeGreaterThan(CHASE.chasers.close + 5);
  });
});

describe("corners", () => {
  const exitsFor = (ways: readonly Way[]): Exit[] => ways.map((way) => ({ way, flavour: "plain" as const }));

  /** A state `back` units before a junction with these ways out, the path ahead laid along the first. */
  const nearJunction = (back: number, ways: readonly Way[] = [1]): ChaseState => {
    const base = newChase(1);
    const seg: Segment = { ...base.segments[0], length: 60, rows: [], coins: [], exits: exitsFor(ways), turn: ways[0] };
    return { ...base, time: 10, chaserGap: CHASE.chasers.far, segments: [seg, outOf(seg, ways[0])], s: seg.length - back };
  };
  /** The id of the first stretch of a way out of nearJunction's junction. */
  const idOf = (way: Way) => makeSegment(1, newChase(1).segments[0], way).id;

  test("the rule: in the zone the first swipe a way the path goes is the turn, any other is a lane change; past the corner it's late", () => {
    const zone = { inZone: true, past: false, queued: false };
    expect(readSideways({ ...zone, open: true })).toBe("turn");
    expect(readSideways({ ...zone, open: false })).toBe("lane");
    expect(readSideways({ ...zone, open: true, queued: true })).toBe("lane");
    expect(readSideways({ inZone: false, past: false, open: true, queued: false })).toBe("lane");
    expect(readSideways({ inZone: true, past: true, open: true, queued: false })).toBe("late");
    expect(readSideways({ inZone: true, past: true, open: false, queued: false })).toBe("none");
    expect(turnQuality(2, 5)).toBe("clean");
    expect(turnQuality(8, 5)).toBe("plain");
  });

  test("a swipe the corner's way in the zone turns there, in the same lane; the run carries on along the next segment", () => {
    const state = swipe(nearJunction(40), "left");
    expect(state.lane).toBe(-1);
    const inZone = run(state, (40 - state.segments[0].zone + 1) / state.speed);
    expect(inTurnWindow(inZone)).toBe(true);
    expect(turnCue(inZone)).toEqual({ exits: inZone.segments[0].exits, clean: false, queued: 0 });
    const queued = swipe(inZone, "right");
    expect(queued.turnQueued).toBe(1);
    expect(queued.lane).toBe(-1);
    expect(turnCue(queued)?.queued).toBe(1);
    const after = run(queued, 2);
    expect(after.end).toBeNull();
    expect(after.segments[0].id).toBe(idOf(1));
    expect(after.lane).toBe(-1);
    expect(after.laneX).toBe(-1);
    expect(after.stumbledAt).toBeNull();
    expect(after.camHeading).toBeCloseTo(after.segments[0].heading);
    expect(after.passed?.exits.map((exit) => exit.way)).toEqual([1]);
    expect(turnCue(after)).toBeNull();
  });

  test("the turn steps you sideways on the ground, and that's eased out: no jump on screen", () => {
    const before = swipe(swipe(nearJunction(0.05), "left"), "right");
    const turned = stepChase(before, DT);
    expect(turned.segments[0].id).toBe(idOf(1));
    // Where you are drawn (the ground point plus the slip) moved a step's run, not a lane's width.
    const drawn = (s: ChaseState): [number, number] => {
      const seg = s.segments[0];
      const a = (seg.heading * Math.PI) / 2;
      const lat = s.laneX * CHASE.laneWidth;
      return [seg.x + Math.sin(a) * s.s + Math.cos(a) * lat + s.slip[0], seg.z - Math.cos(a) * s.s + Math.sin(a) * lat + s.slip[1]];
    };
    const [x0, z0] = drawn(before);
    const [x1, z1] = drawn(turned);
    expect(Math.hypot(x1 - x0, z1 - z0)).toBeLessThan(before.speed * DT * 2 + 0.3);
    const later = run(turned, 0.6);
    expect(Math.hypot(later.slip[0], later.slip[1])).toBeLessThan(0.01);
  });

  test("a turn swiped in the clean stretch is clean: points, and a short burst of speed; earlier in the zone it just turns", () => {
    const early = nearJunction(nearJunction(0).segments[0].zone - 0.5);
    expect(inCleanWindow(early)).toBe(false);
    const plain = run(swipe(early, "right"), 2.5);
    expect(plain.segments[0].id).toBe(idOf(1));
    expect(plain.cleanTurns).toBe(0);
    expect(plain.cleanAt).toBeNull();
    expect(plain.score).toBe(scoreOf(plain));

    const late = nearJunction(2);
    expect(inCleanWindow(late)).toBe(true);
    expect(turnCue(late)?.clean).toBe(true);
    const queued = swipe(late, "right");
    expect(queued.turnClean).toBe(true);
    const clean = run(queued, 0.5);
    expect(clean.cleanTurns).toBe(1);
    expect(clean.cleanAt).not.toBeNull();
    expect(clean.speed).toBeCloseTo(speedAt(clean.distance) * (1 + CLEAN_TURN.boost), 1);
    expect(clean.score).toBe(Math.floor(clean.distance) + CLEAN_TURN.points);
    const settled = run(clean, CLEAN_TURN.boostSeconds);
    expect(settled.speed).toBeLessThan(speedAt(settled.distance) + 0.01);
  });

  test("not turning runs you across the corner into the hedge", () => {
    const start = nearJunction(4);
    const after = run(start, 1);
    expect(after.end?.kind).toBe("corner");
    expect(after.s).toBeCloseTo(after.segments[0].length + lateRoom(start.speed), 1);
    expect(after.score).toBe(scoreOf(after));
  });

  test("a swipe just past the corner still turns you, late, with a stumble; a second trip then and they catch you", () => {
    let past = nearJunction(0.2);
    while (past.s < past.segments[0].length) past = stepChase(past, DT);
    expect(past.end).toBeNull();
    // The wrong way does nothing there.
    expect(swipe(past, "left")).toBe(past);
    const turned = swipe(past, "right");
    expect(turned.segments[0].id).toBe(idOf(1));
    expect(turned.stumbledAt).toBe(past.time);
    expect(warned(turned)).toBe(true);
    expect(turned.cleanTurns).toBe(0);
    expect(turned.end).toBeNull();
    const again = swipe({ ...past, warnedUntil: past.time + 1 }, "right");
    expect(again.end?.kind).toBe("stumble");
  });

  test("before the zone, or a way the corner doesn't go, a swipe changes lanes", () => {
    const early = nearJunction(50);
    expect(inTurnWindow(early)).toBe(false);
    expect(turnCue(early)).toBeNull();
    expect(swipe(early, "right").lane).toBe(1);
    expect(swipe(early, "right").turnQueued).toBe(0);
    const late = nearJunction(4);
    const other = swipe(late, "left");
    expect(other.turnQueued).toBe(0);
    expect(other.lane).toBe(-1);
    // Once the turn is swiped, a second swipe the same way is a lane change.
    const twice = swipe(swipe(late, "right"), "right");
    expect(twice.turnQueued).toBe(1);
    expect(twice.lane).toBe(1);
  });

  test("at a T-junction you pick with your swipe, and the path goes on that way", () => {
    for (const [way, id, heading] of [["right", idOf(1), 1], ["left", idOf(-1), -1]] as const) {
      const after = run(swipe(nearJunction(3, [1, -1]), way), 1);
      expect(after.end).toBeNull();
      expect(after.segments[0].id).toBe(id);
      expect(after.segments[0].heading).toBe(heading);
      expect(after.segments.length).toBeGreaterThanOrEqual(3);
      // The way not taken is still there to draw behind you.
      expect(after.passed?.others.map((other) => other.id)).toEqual([way === "right" ? idOf(-1) : idOf(1)]);
      expect(after.passed?.exits.map((exit) => exit.way)).toEqual([1, -1]);
    }
    // No swipe there is the hedge.
    expect(run(nearJunction(3, [1, -1]), 1).end?.kind).toBe("corner");
  });

  test("at a three-way or a side fork, no swipe goes straight on, in your lane", () => {
    let straight = swipe(nearJunction(30, [0, -1, 1]), "left");
    for (let i = 0; i < 60 * 10 && straight.segments[0].id !== idOf(0) && straight.end === null; i++) straight = stepChase(straight, DT);
    expect(straight.end).toBeNull();
    expect(straight.segments[0].id).toBe(idOf(0));
    expect(straight.segments[0].heading).toBe(0);
    expect(straight.lane).toBe(-1);
    expect(straight.cleanTurns).toBe(0);
    expect(straight.turnedAt).toBeNull();
    const left = run(swipe(nearJunction(3, [0, -1, 1]), "left"), 1);
    expect(left.segments[0].heading).toBe(-1);
    expect(left.segments[0].id).toBe(idOf(-1));
    // A side fork goes one way only: a swipe the other way is a lane change, and you run straight on.
    const fork = run(swipe(nearJunction(3, [0, 1]), "left"), 1);
    expect(fork.segments[0].heading).toBe(0);
    expect(fork.lane).toBe(-1);
  });
});

describe("moves", () => {
  test("left and right stop at the edge lanes", () => {
    let state = onRows([]);
    state = swipe(swipe(swipe(state, "left"), "left"), "left");
    expect(state.lane).toBe(-1);
    state = run(state, 0.5);
    expect(state.laneX).toBe(-1);
  });

  test("one swipe is one lane", () => {
    const state = onRows([], { lane: -1, laneX: -1 });
    expect(swipe(state, "right").lane).toBe(0);
    expect(swipe(swipe(state, "right"), "right").lane).toBe(1);
  });

  test("a jump goes up and comes down in its air time; you can't jump again in the air", () => {
    let state = swipe(onRows([]), "up");
    expect(swipe(run(state, 0.1), "up").vy).toBeLessThan(CHASE.jumpSpeed);
    state = run(state, airTime() / 2);
    expect(state.y).toBeGreaterThan(1);
    state = run(state, airTime() / 2 + 0.05);
    expect(state.y).toBe(0);
  });

  test("down in the air drops you into a slide", () => {
    const state = swipe(run(swipe(onRows([]), "up"), 0.15), "down");
    expect(state.vy).toBeLessThanOrEqual(-CHASE.fastFall);
    expect(state.slideFor).toBe(CHASE.slideSeconds);
  });
});

describe("scoring", () => {
  test("a point a unit run, and each coin's points", () => {
    const coin = { id: 7, s: 3, lane: 0 as const, y: CHASE.coins.lift };
    const base = onRows([]);
    const state = run({ ...base, segments: [{ ...base.segments[0], coins: [coin] }, ...base.segments.slice(1)] }, 1);
    expect(state.coins).toBe(1);
    expect(state.score).toBe(Math.floor(state.distance) + CHASE.coins.points);
    // Picked up once.
    expect(run(state, 0.5).coins).toBe(1);
  });

  test("a coin in another lane isn't picked up", () => {
    const coin = { id: 7, s: 3, lane: 1 as const, y: CHASE.coins.lift };
    const base = onRows([]);
    const state = run({ ...base, segments: [{ ...base.segments[0], coins: [coin] }, ...base.segments.slice(1)] }, 1);
    expect(state.coins).toBe(0);
  });

  test("no run can score past the server's limits, however long it lasts: points a second over the run, and the most in all", () => {
    const limit = SCORE_LIMITS[CURRENT_GAME_VERSION.chase].chase;
    const longest = MAX_RUN_MS / 1000;
    for (const seconds of [1, 10, 60, 300, 1800, 3600, 3 * 3600, longest]) {
      const most = mostScoreBy(seconds);
      expect({ seconds, ok: most <= 100 + limit.perSecond * seconds }).toEqual({ seconds, ok: true });
      expect(most).toBeLessThanOrEqual(limit.max);
    }
    // The bound is a real bound: a real run, coins and clean turns and all, stays under it.
    let state = newChase(11);
    while (state.distance < 4000 && state.end === null) state = autoStep(state, DT);
    expect(state.cleanTurns).toBeGreaterThan(5);
    expect(state.score).toBeLessThanOrEqual(mostScoreBy(state.time));
    const entry = { runId: "abcdefgh12", game: "chase" as const, version: CURRENT_GAME_VERSION.chase, score: state.score, durationMs: state.time * 1000, playedAt: Date.now() };
    expect(scoreProblem(entry, Date.now())).toBeNull();
  });

  test("no stretch lays more coins than the bound allows at its speed", () => {
    for (let seed = 1; seed <= 20; seed++) {
      let seg = makeSegment(seed);
      for (let i = 0; i < 80; i++) {
        expect(seg.coins.length).toBeLessThanOrEqual(seg.length * mostCoinsPerUnit(speedAt(seg.from)) + 1e-9);
        seg = outOf(seg, seg.turn);
      }
    }
  });
});

describe("autoplay and previews", () => {
  test("a test build's autoplay plays to its score, then the next corner ends the run", () => {
    let state = newChase(3);
    for (let i = 0; i < 60 * 120 && !state.over; i++) state = autoStepTo(200)(state, DT);
    expect(state.over).toBe(true);
    expect(state.score).toBeGreaterThanOrEqual(200);
    expect(state.end?.kind).toBe("corner");
  });

  test("the autopilot does nothing once you've crashed", () => {
    expect(autopilot({ ...newChase(1), end: { kind: "wall", at: 0, from: 14 } })).toBeNull();
  });

  test("each preview is the moment it names", () => {
    expect(CHASE_PREVIEWS.every(isChasePreview)).toBe(true);
    expect(isChasePreview("nope")).toBe(false);
    expect(previewChase("start").end).toBeNull();
    expect(previewChase("stumble").stumbledAt).not.toBeNull();
    expect(previewChase("jump").y).toBeGreaterThan(1);
    expect(previewChase("slide").slideFor).toBeGreaterThan(0);
    const corner = previewChase("corner");
    expect(inTurnWindow(corner)).toBe(true);
    expect(corner.turnQueued).toBe(0);
    expect(previewChase("fork").segments[0].exits.length).toBe(2);
    expect(previewChase("threeway").segments[0].exits.length).toBe(3);
    expect(turnCue(previewChase("fork"))?.queued).toBe(0);
    const clean = previewChase("clean");
    expect(clean.time - (clean.cleanAt ?? 0)).toBeLessThan(0.4);
    const turning = previewChase("turning");
    expect(Math.abs(turning.camHeading - turning.segments[0].heading)).toBeGreaterThan(0.1);
    const late = previewChase("late");
    expect(late.stumbledAt).not.toBeNull();
    expect(late.end).toBeNull();
    expect(previewChase("missed").end?.kind).toBe("corner");
    expect(previewChase("pit").end).toBeNull();
    expect(previewChase("fell").end?.kind).toBe("pit");
    expect(previewChase("fast").speed).toBeGreaterThan(FAST_PREVIEW);
    expect(skyAt(previewChase("dusk").distance).dusk).toBe(1);
    expect(skyAt(previewChase("night").distance).night).toBe(1);
    const caught = previewChase("caught");
    expect(caught.end).not.toBeNull();
    expect(caught.over).toBe(false);
  });

  test("the sky is day at the start, then sunset, then night", () => {
    expect(skyAt(0)).toEqual({ dusk: 0, night: 0 });
    expect(skyAt(CHASE.sky.duskAt).dusk).toBe(1);
    expect(skyAt(CHASE.sky.duskAt).night).toBe(0);
    expect(skyAt(CHASE.sky.nightAt).night).toBe(1);
  });
});

describe("the chasers", () => {
  test("Wilfred and Josh Q. are looks the World can draw", () => {
    expect(isValidLook(WILFRED.look)).toBe(true);
    expect(isValidLook(JOSH_QUEK.look)).toBe(true);
  });
});

describe("headings", () => {
  test("a whole quarter turn is looked up, and faces the way the sum says", () => {
    for (let heading = -9; heading <= 9; heading += 0.25) {
      const a = (heading * Math.PI) / 2;
      const [dx, dz] = headingDir(heading);
      const [rx, rz] = headingRight(heading);
      expect(dx).toBeCloseTo(Math.sin(a), 12);
      expect(dz).toBeCloseTo(-Math.cos(a), 12);
      expect(rx).toBeCloseTo(Math.cos(a), 12);
      expect(rz).toBeCloseTo(Math.sin(a), 12);
    }
    // The same pair each time, nothing made: the scene asks thousands of times a frame.
    expect(headingDir(1)).toBe(headingDir(5));
    expect(headingRight(-1)).toBe(headingRight(3));
  });
});
