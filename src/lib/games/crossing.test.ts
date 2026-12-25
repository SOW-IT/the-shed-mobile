// @module-tag simulation
import { describe, expect, test } from "vitest";
import { CURRENT_GAME_VERSION, MAX_RUN_MS, SCORE_LIMITS, scoreProblem } from "../../../shared/games";
import { isValidLook } from "../../../shared/world";
import {
  afloat,
  autoStepTo,
  creepAt,
  CROSSING_PREVIEWS,
  dawdling,
  joshPeek,
  isCrossingPreview,
  joshVisit,
  maxPointsPerSecond,
  minGap,
  moverLeft,
  newCrossing,
  ORIGINAL_GARDENER,
  PLAN_TICK,
  planAhead,
  press,
  previewCrossing,
  rowAt,
  scoreOf,
  stepCrossing,
  SWIPE_MIN,
  touchDown,
  touchMoved,
  touchUp,
  trainDue,
  warning,
  whereAt,
  worldTime,
  type CrossingState,
  type GrassRow,
  type LilyRow,
  type Move,
  type PlankRow,
  type RailRow,
  type RoadRow,
  type Row,
} from "./crossing";
import { CROSSING as C, levelAt, RAMP, RAMP_ROWS, rampAt, VEHICLES } from "./crossingTuning";

const DT = 1 / 60;

const run = (state: CrossingState, seconds: number, step: (s: CrossingState, dt: number) => CrossingState = stepCrossing, dt = DT) => {
  let current = state;
  for (let i = 0; i < Math.round(seconds / dt) && !current.over; i++) current = step(current, dt);
  return current;
};

/** Long enough for a hop to land. */
const hopped = (state: CrossingState, move: Move) => run(press(state, move), C.hopSeconds + 2 * DT);

const grass = (index: number, blocked: number[] = [], coin: number | null = null): GrassRow => ({
  kind: "grass",
  index,
  props: Array.from({ length: C.cols }, (_, col) => (blocked.includes(col) ? "tree" : null)),
  coin,
});

/** A lane with one vehicle whose left end is at `left` when the clock reads `at`, moving at `speed`. */
const road = (index: number, left: number, speed = 0, at = 10, dir: -1 | 1 = 1, coin: number | null = null): RoadRow => {
  const period = 40;
  return { kind: "road", index, vehicle: "tractor", dir, speed, period, pad: 3, movers: [{ id: 0, offset: left + 0.5 + 3 - dir * speed * at + period * 10, length: 3 }], coin };
};

const planks = (index: number, left: number, length: number, speed: number, dir: -1 | 1 = 1, at = 10): PlankRow => {
  const period = 40;
  return { kind: "planks", index, style: "plank", dir, speed, period, pad: 4, movers: [{ id: 0, offset: left + 0.5 + 4 - dir * speed * at + period * 10, length }] };
};

const lilies = (index: number, pads: number[], coin: number | null = null): LilyRow => ({ kind: "lilies", index, pads, coin });

const rail = (index: number, due: number, dir: -1 | 1 = 1, at = 10): RailRow => {
  const speed = 26;
  const period = speed * 8;
  // The train's nose reaches the board `due` seconds after `at`.
  const left = dir > 0 ? -0.5 - C.rail.length - due * speed : C.cols - 0.5 + due * speed;
  return { kind: "rail", index, dir, speed, period, pad: C.rail.length, movers: [{ id: 0, offset: left + 0.5 + C.rail.length - dir * speed * at + period * 10, length: C.rail.length }], warn: 1.2 };
};

/** You, standing on row 0 at the start square with the clock at 10, and these rows from row 0 up (grass past them). */
const onRows = (rows: Row[], patch: Partial<CrossingState> = {}): CrossingState => {
  const base = newCrossing(1);
  const made = [...rows];
  while (made.length < C.ahead + 12) made.push(grass(made.length));
  return { ...base, rows: [grass(-2), grass(-1), ...made], firstRow: -2, gen: { next: made.length, run: 0 }, time: 10, progressAt: 10, camRow: -C.camera.back, ...patch };
};

describe("the grid", () => {
  test("a hop goes one square: forward, back, left or right", () => {
    const start = onRows([grass(0)]);
    expect(start).toMatchObject({ x: C.startCol, row: 0 });
    expect(hopped(start, "up")).toMatchObject({ x: C.startCol, row: 1, facing: "up" });
    expect(hopped(start, "down")).toMatchObject({ x: C.startCol, row: -1 });
    expect(hopped(start, "left")).toMatchObject({ x: C.startCol - 1, row: 0 });
    expect(hopped(start, "right")).toMatchObject({ x: C.startCol + 1, row: 0, facing: "right" });
  });

  test("a hop takes a moment, and you're part way there meanwhile", () => {
    const mid = run(press(onRows([grass(0)]), "right"), C.hopSeconds / 2 - DT);
    expect(mid.hop).not.toBeNull();
    expect(whereAt(mid).x).toBeGreaterThan(C.startCol);
    expect(whereAt(mid).x).toBeLessThan(C.startCol + 1);
    expect(whereAt(mid).row).toBe(0);
    expect(run(mid, C.hopSeconds).hop).toBeNull();
  });

  test("a tree, rock or planter blocks its square, and so do the board's sides", () => {
    // Ahead and both diagonals blocked: forward goes nowhere.
    const start = onRows([grass(0, [C.startCol + 1]), grass(1, [C.startCol - 1, C.startCol, C.startCol + 1])]);
    for (const move of ["up", "right"] as const) {
      const refused = press(start, move);
      expect(refused.hop).toBeNull();
      expect(refused.bumpedAt).toBe(start.time);
      expect(refused.facing).toBe(move);
    }
    expect(press({ ...start, x: 0 }, "left").hop).toBeNull();
    expect(press({ ...start, x: C.cols - 1 }, "right").hop).toBeNull();
    expect(press({ ...start, x: 0 }, "right").hop).not.toBeNull();
  });

  test("quick presses queue at most one hop: the latest", () => {
    const start = onRows([grass(0)]);
    const mashed = press(press(press(press(start, "up"), "up"), "left"), "right");
    expect(mashed.queued).toBe("right");
    const settled = run(mashed, 1);
    // The first hop, and the one that waited: two hops from four presses.
    expect(settled).toMatchObject({ row: 1, x: C.startCol + 1, hop: null, queued: null });
  });

  test("nothing moves you once the run has ended", () => {
    const ended = run(onRows([grass(0)]), C.idleSeconds + 0.1);
    expect(ended.end?.kind).toBe("idle");
    expect(press(ended, "up")).toBe(ended);
  });
});

describe("forward round what's in the way", () => {
  const ahead = (blocked: number[], patch: Partial<CrossingState> = {}) => onRows([grass(0), grass(1, blocked)], patch);

  test("a tree ahead: forward hops diagonally to the clear square beside it", () => {
    // Only one side clear: that side.
    expect(hopped(ahead([C.startCol, C.startCol + 1]), "up")).toMatchObject({ row: 1, x: C.startCol - 1, facing: "up" });
    expect(hopped(ahead([C.startCol - 1, C.startCol]), "up")).toMatchObject({ row: 1, x: C.startCol + 1 });
    // At the board's side, the only way is in.
    expect(hopped(ahead([0], { x: 0 }), "up")).toMatchObject({ row: 1, x: 1 });
    expect(hopped(ahead([C.cols - 1], { x: C.cols - 1 }), "up")).toMatchObject({ row: 1, x: C.cols - 2 });
    expect(press(ahead([C.startCol]), "up").hop?.diagonal).toBe(true);
    expect(press(onRows([grass(0)]), "up").hop?.diagonal).toBeUndefined();
  });

  test("with both sides clear it goes toward the middle; from the middle, the way you last hopped sideways", () => {
    expect(hopped(ahead([2], { x: 2 }), "up").x).toBe(3);
    expect(hopped(ahead([6], { x: 6 }), "up").x).toBe(5);
    // From the middle: right to begin with, then whichever way you last went sideways.
    expect(C.startCol).toBe((C.cols - 1) / 2);
    expect(hopped(ahead([C.startCol]), "up").x).toBe(C.startCol + 1);
    const wentLeft = hopped(hopped(ahead([C.startCol], { x: C.startCol + 1 }), "left"), "up");
    expect(wentLeft).toMatchObject({ row: 1, x: C.startCol - 1 });
    const wentRight = hopped(hopped(ahead([C.startCol], { x: C.startCol - 1, side: -1 }), "right"), "up");
    expect(wentRight).toMatchObject({ row: 1, x: C.startCol + 1 });
  });

  test("ahead and both diagonals blocked: no move, just the bump", () => {
    const start = ahead([C.startCol - 1, C.startCol, C.startCol + 1]);
    const refused = press(start, "up");
    expect(refused.hop).toBeNull();
    expect(refused.bumpedAt).toBe(start.time);
  });

  test("a diagonal hop is progress: a new row, a point, and the seven-second clock starts again", () => {
    const start = ahead([C.startCol], { progressAt: 5 });
    const hop = hopped(start, "up");
    expect(hop).toMatchObject({ row: 1, maxRow: 1, score: 1 });
    expect(hop.progressAt).toBeGreaterThan(start.time);
  });

  test("trees and rocks never end a run, however often you hop at them", () => {
    let state = ahead([C.startCol - 1, C.startCol, C.startCol + 1]);
    for (let i = 0; i < 40; i++) state = run(press(state, "up"), 0.1);
    expect(state.end).toBeNull();
    expect(state.row).toBe(0);
  });

  test("open water ahead and a lily pad on a diagonal: forward hops onto the pad", () => {
    const pad = (pads: number[], patch: Partial<CrossingState> = {}) => onRows([grass(0), lilies(1, pads)], patch);
    expect(hopped(pad([C.startCol - 1]), "up")).toMatchObject({ row: 1, x: C.startCol - 1, end: null, maxRow: 1 });
    expect(hopped(pad([C.startCol + 1]), "up")).toMatchObject({ row: 1, x: C.startCol + 1, end: null });
    // Pads on both: the same rule as round a tree.
    expect(hopped(pad([1, 3], { x: 2 }), "up").x).toBe(3);
    expect(hopped(pad([C.startCol - 1, C.startCol + 1]), "up").x).toBe(C.startCol + 1);
    // A pad straight ahead: straight on.
    expect(hopped(pad([C.startCol - 1, C.startCol, C.startCol + 1]), "up").x).toBe(C.startCol);
    // No pad ahead or beside it: into the water, as before.
    expect(hopped(pad([0, C.cols - 1]), "up").end?.kind).toBe("splash");
  });

  test("a plank lane's gap is no reason to hop diagonally: a miss is a splash", () => {
    // A plank beside the square ahead, but not on it.
    const lane = planks(1, C.startCol + 1, 3, 0.5);
    expect(hopped(onRows([grass(0), lane]), "up").end?.kind).toBe("splash");
  });
});

describe("rows ahead", () => {
  test("the start is clear grass, and rows are always made well ahead of the camera", () => {
    const state = newCrossing(7);
    expect(rowAt(state, 0)).toMatchObject({ kind: "grass", coin: null });
    expect((rowAt(state, 0) as GrassRow).props.every((prop) => prop === null)).toBe(true);
    // The way ahead is clear for the first two hops, on every garden; then a row of grass and the first path.
    for (let seed = 1; seed <= 40; seed++) {
      const fresh = newCrossing(seed);
      for (const index of [1, 2]) {
        const row = rowAt(fresh, index) as GrassRow;
        expect(row.kind).toBe("grass");
        for (const col of [C.startCol - 1, C.startCol, C.startCol + 1]) expect(row.props[col]).toBeNull();
      }
      expect(rowAt(fresh, 3)?.kind).toBe("grass");
      expect(rowAt(fresh, 4)?.kind).toBe("road");
    }
    const far = run(state, 60, autoStepTo(Infinity));
    expect(far.end).toBeNull();
    expect(far.gen.next).toBeGreaterThan(far.camRow + C.ahead);
    expect(far.firstRow).toBeLessThanOrEqual(Math.floor(far.camRow) - C.behind + 3);
    expect(far.firstRow).toBeGreaterThan(0);
    far.rows.forEach((row, i) => expect(row.index).toBe(far.firstRow + i));
  });

  /** Every row of a long garden, in order. */
  const garden = (seed: number, upTo: number) => {
    let state = newCrossing(seed);
    const rows = new Map<number, Row>();
    for (;;) {
      for (const row of state.rows) if (row.index < upTo) rows.set(row.index, row);
      if (state.gen.next >= upTo) break;
      // Standing past the last row made (so on nothing), with the camera just behind.
      const row = state.gen.next + 2;
      state = stepCrossing({ ...state, row, maxRow: row, camRow: row - C.camera.back, progressAt: state.time }, DT);
    }
    return [...rows.values()].sort((a, b) => a.index - b.index);
  };

  test("it gets harder with distance: more lanes in a strip, faster and closer traffic, shorter planks, less grass", () => {
    /** Water rows in a row, for each river. */
    const rivers = (rows: Row[]) => {
      const found: number[] = [];
      let length = 0;
      for (const row of rows) {
        if (row.kind === "planks" || row.kind === "lilies") length++;
        else {
          if (length > 0) found.push(length);
          length = 0;
        }
      }
      return found;
    };
    /** Grass away from water, where trees can stand anywhere (a bank keeps its middle clear). */
    const inland = new Set<Row>();
    const isInland = (row: Row): row is GrassRow => row.kind === "grass" && inland.has(row);
    const water = (row: Row | undefined) => row?.kind === "planks" || row?.kind === "lilies";
    const stats = (rows: Row[]) => {
      const strips: number[] = [];
      let lanes = 0;
      for (const row of rows) {
        if (row.kind === "grass") {
          if (lanes > 0) strips.push(lanes);
          lanes = 0;
        } else lanes++;
      }
      const roads = rows.filter((row): row is RoadRow => row.kind === "road");
      const plankRows = rows.filter((row): row is PlankRow => row.kind === "planks");
      const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
      return {
        strip: mean(strips),
        grass: rows.filter((row) => row.kind === "grass").length / rows.length,
        speed: mean(roads.map((row) => row.speed)),
        spacing: mean(roads.map((row) => row.period / row.movers.length)),
        plank: mean(plankRows.flatMap((row) => row.movers.map((mover) => mover.length))),
        plankSpeed: mean(plankRows.map((row) => row.speed)),
        river: mean(rivers(rows)),
        longest: Math.max(...rivers(rows)),
        props: mean(rows.flatMap((row) => (isInland(row) ? [row.props.filter((prop) => prop !== null).length] : []))),
      };
    };
    const early: Row[] = [];
    const late: Row[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const rows = garden(seed, C.hardBy + 160);
      rows.forEach((row, i) => row.kind === "grass" && !water(rows[i - 1]) && !water(rows[i + 1]) && inland.add(row));
      early.push(...rows.filter((row) => row.index >= 2 && row.index < 60));
      late.push(...rows.filter((row) => row.index >= C.hardBy));
    }
    const a = stats(early);
    const b = stats(late);
    expect(b.strip).toBeGreaterThan(a.strip * 1.5);
    expect(b.grass).toBeLessThan(a.grass * 0.75);
    expect(b.speed).toBeGreaterThan(a.speed * 1.2);
    expect(b.spacing).toBeLessThan(a.spacing);
    expect(b.plank).toBeLessThan(a.plank - 0.5);
    expect(b.plankSpeed).toBeGreaterThan(a.plankSpeed * 1.4);
    expect(b.river).toBeGreaterThan(a.river * 1.5);
    expect(b.longest).toBe(6);
    expect(b.props).toBeGreaterThan(a.props * 1.5);
    expect(creepAt(C.hardBy)).toBeGreaterThan(creepAt(0));
  });

  test("the difficulty curve: gentle at the start, a clear step up by row 20, then a steep climb to the hardest", () => {
    expect(RAMP_ROWS[RAMP_ROWS.length - 1]).toBe(C.hardBy);
    // Where each setting gets harder as it goes up, and where as it goes down.
    const easier = new Set(["carGap", "plankLength", "lilyPads", "grass", "railWarn"]);
    const keys = Object.keys(RAMP) as (keyof typeof RAMP)[];
    for (const key of keys) {
      const harder = (row: number) => (easier.has(key) ? -1 : 1) * levelAt(row)[key];
      expect(levelAt(0)[key], key).toBe(RAMP[key][0]);
      expect(levelAt(5)[key], key).toBe(RAMP[key][0]);
      expect(levelAt(C.hardBy)[key], key).toBe(RAMP[key][RAMP_ROWS.length - 1]);
      expect(levelAt(C.hardBy * 4)[key], key).toBe(RAMP[key][RAMP_ROWS.length - 1]);
      for (let row = 0; row < C.hardBy + 20; row++) expect(harder(row + 1), `${key} at ${row}`).toBeGreaterThanOrEqual(harder(row) - 1e-9);
    }
    // By row 20 the traffic, the logs, the rivers and the trees have all stepped up.
    const at20 = levelAt(20);
    const at0 = levelAt(0);
    expect(at20.carSpeed).toBeGreaterThanOrEqual(at0.carSpeed * 1.25);
    expect(at20.plankSpeed).toBeGreaterThanOrEqual(at0.plankSpeed * 1.25);
    expect(at20.riverLanes).toBeGreaterThan(at0.riverLanes + 1.2);
    expect(at20.props).toBeGreaterThan(at0.props + 1.5);
    // And it's as hard as it gets by row 160.
    expect(C.hardBy).toBe(160);
  });

  test("every lane is laid so it can be crossed: gaps in traffic, loops longer than the board, pads you can reach", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rows = garden(seed, C.hardBy + 200);
      let hazards = 0;
      rows.forEach((row, i) => {
        const below = rows[i - 1];
        hazards = row.kind === "grass" ? 0 : hazards + 1;
        expect(hazards).toBeLessThanOrEqual(C.maxHazards);
        if (row.kind === "road" || row.kind === "planks" || row.kind === "rail") {
          // Each mover is off one side before it comes back at the other.
          expect(row.period).toBeGreaterThanOrEqual(C.cols + row.pad);
          for (const mover of row.movers) expect(mover.length).toBeLessThanOrEqual(row.pad);
          const starts = row.movers.map((mover) => ((mover.offset % row.period) + row.period) % row.period).sort((x, y) => x - y);
          const length = row.movers[0].length;
          starts.forEach((start, k) => {
            const next = k + 1 < starts.length ? starts[k + 1] : starts[0] + row.period;
            if (row.kind === "road") expect(next - start - length).toBeGreaterThanOrEqual(minGap(row.speed) - 1e-6);
          });
        }
        if (row.kind === "road") expect(row.movers[0].length).toBe(VEHICLES[row.vehicle].length);
        // Lanes side by side slide past each other: opposite ways, or at clearly different speeds.
        if ((row.kind === "road" || row.kind === "planks") && (below?.kind === "road" || below?.kind === "planks")) {
          expect(row.dir !== below.dir || Math.abs(row.speed - below.speed) >= C.lanesApart).toBe(true);
        }
        if (row.kind === "lilies") {
          expect(row.pads.length).toBeGreaterThanOrEqual(3);
          if (below?.kind === "lilies") expect(row.pads.filter((pad) => below.pads.includes(pad)).length).toBeGreaterThanOrEqual(2);
          // The grass either side of pads is clear at every pad.
          for (const beside of [below, rows[i + 1]]) {
            if (beside?.kind === "grass") for (const pad of row.pads) expect(beside.props[pad]).toBeNull();
          }
        }
        // A bank (grass beside water) is clear in one stretch, so no half of it is cut off from the planks.
        if (row.kind === "planks" || row.kind === "lilies") {
          for (const beside of [below, rows[i + 1]]) {
            if (beside?.kind !== "grass") continue;
            const open = beside.props.flatMap((prop, col) => (prop === null ? [col] : []));
            expect(open.length).toBeGreaterThanOrEqual(3);
            expect(open[open.length - 1] - open[0]).toBe(open.length - 1);
          }
        }
        if (row.kind === "grass") {
          expect(row.props.some((prop) => prop === null)).toBe(true);
          if (row.coin !== null) expect(row.props[row.coin]).toBeNull();
          // No dead ends: each clear stretch of the grass below has a clear square above it.
          if (below?.kind === "grass") {
            let stretch: number[] = [];
            const check = () => {
              if (stretch.length > 0) expect(stretch.some((col) => row.props[col] === null)).toBe(true);
              stretch = [];
            };
            below.props.forEach((prop, col) => (prop === null ? stretch.push(col) : check()));
            check();
          }
        }
        if (row.kind === "lilies" && row.coin !== null) expect(row.pads).toContain(row.coin);
      });
      expect(rows.some((row) => row.kind === "planks") && rows.some((row) => row.kind === "lilies") && rows.some((row) => row.kind === "rail")).toBe(true);
    }
  });
});

describe("always passable", () => {
  test("the solver crosses 60 gardens, each well past where it's as hard as it gets, long fast rivers and all", () => {
    /** Rivers of five or six rows crossed at the hardest, and the quickest log on one. */
    let longRivers = 0;
    let longest = 0;
    let quickest = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let state = newCrossing(seed);
      let plans = 0;
      while (state.row < C.hardBy + 60) {
        // What's between here and the next grass.
        let water = 0;
        for (let index = state.row + 1; rowAt(state, index) && rowAt(state, index)!.kind !== "grass"; index++) {
          const row = rowAt(state, index)!;
          if (row.kind === "planks" || row.kind === "lilies") water++;
          else water = 0;
          if (row.kind === "planks" && state.row >= C.hardBy) quickest = Math.max(quickest, row.speed);
          if (state.row >= C.hardBy && water >= 5 && (row.kind === "planks" || row.kind === "lilies") && rowAt(state, index + 1)?.kind !== "planks" && rowAt(state, index + 1)?.kind !== "lilies") longRivers++;
          longest = Math.max(longest, water);
        }
        // Plain hops only (no garden needs a hop round something to be crossed), 0.05 s clear of everything.
        const plan = planAhead(state, 0.05, { diagonals: false });
        // A way to the next grass row, from every grass row on the way.
        expect(plan, `seed ${seed}, row ${state.row}`).not.toBeNull();
        for (const move of plan!) {
          if (move) state = press(state, move);
          expect(state.hop?.diagonal).toBeUndefined();
          state = run(state, PLAN_TICK, stepCrossing, PLAN_TICK / 8);
        }
        expect(state.end, `seed ${seed}, row ${state.row}`).toBeNull();
        expect(rowAt(state, state.row)?.kind).toBe("grass");
        plans++;
      }
      expect(plans).toBeGreaterThan(20);
    }
    expect(longest).toBe(6);
    expect(longRivers).toBeGreaterThan(30);
    // As quick as plank lanes get: the base's top speed at the hardest stretch's pace.
    expect(quickest).toBeGreaterThan(C.planks.speed[1] * levelAt(C.hardBy).plankSpeed * 0.97);
  }, 240_000);

  test("a run that plays itself gets there at any frame rate", () => {
    const rates = [1 / 60, 1 / 45, 1 / 90, 1 / 30, 1 / 52, 1 / 120];
    for (let seed = 1; seed <= 18; seed++) {
      const state = run(newCrossing(seed), 120, autoStepTo(150), rates[seed % rates.length]);
      // Stopped at the hardest stretch, the camera can leave it behind before seven seconds: Josh either way.
      expect(["idle", "behind"], `seed ${seed}`).toContain(state.end?.kind);
      expect(state.score).toBeGreaterThanOrEqual(150);
    }
  }, 60_000);

  test("past its target a self-playing run stops on the next grass, and Josh ends it; the next run plays again", () => {
    const step = autoStepTo(20);
    for (const seed of [9, 10, 11]) {
      const state = run(newCrossing(seed), 60, step);
      expect(state.over).toBe(true);
      expect(state.end?.kind, `seed ${seed}`).toBe("idle");
      expect(rowAt(state, state.row)?.kind).toBe("grass");
      expect(state.score).toBeGreaterThanOrEqual(20);
      expect(state.score).toBeLessThan(45);
    }
  });

  test("the solver won't plan from mid-air or after the end, and says when there's no way", () => {
    const start = onRows([grass(0)]);
    expect(planAhead(press(start, "up"))).toBeNull();
    expect(planAhead(run(start, C.idleSeconds + 0.1))).toBeNull();
    // Walled in on every side.
    const walled = onRows([grass(0, [C.startCol - 1, C.startCol + 1]), grass(1, [C.startCol - 1, C.startCol, C.startCol + 1])]);
    const boxed = { ...walled, rows: walled.rows.map((row) => (row.index === -1 ? grass(-1, [C.startCol]) : row)) };
    expect(planAhead(boxed)).toBeNull();
    expect(planAhead(start)).toEqual(["up"]);
  });
});

describe("paths", () => {
  test("a vehicle on your square ends the run, and stays where it bumped you", () => {
    const hit = hopped(onRows([grass(0), road(1, C.startCol - 1)]), "up");
    expect(hit.end).toMatchObject({ kind: "hit", row: 1 });
    expect(press(hit, "up")).toBe(hit);
    const later = run(hit, 0.5);
    expect(worldTime(later)).toBe(hit.end!.at);
    expect(later.over).toBe(false);
    expect(run(hit, C.endSeconds.hit + 0.1).over).toBe(true);
  });

  test("a clear square in the lane is safe, and its vehicles come on at their speed", () => {
    // The tractor's back end is two squares short of you: clear now, and for a while.
    const lane = road(1, C.startCol - 5.2, 1);
    const safe = hopped(onRows([grass(0), lane]), "up");
    expect(safe.end).toBeNull();
    expect(safe.row).toBe(1);
    const before = moverLeft(lane, lane.movers[0], 10);
    expect(moverLeft(lane, lane.movers[0], 11)).toBeCloseTo(before + 1);
    // Stand there and it arrives.
    const waited = run(safe, 3);
    expect(waited.end?.kind).toBe("hit");
    // A lane going the other way moves the other way.
    const back = road(1, 2, 2, 10, -1);
    expect(moverLeft(back, back.movers[0], 10.5)).toBeCloseTo(1);
  });

  test("each kind of vehicle has its length and pace: tractors and excavators slow, mowers quick", () => {
    expect(VEHICLES.tractor.length).toBeGreaterThan(VEHICLES.ute.length - 1);
    expect(VEHICLES.mower.speed[0]).toBeGreaterThan(VEHICLES.tractor.speed[1]);
    expect(VEHICLES.mower.speed[0]).toBeGreaterThan(VEHICLES.excavator.speed[1]);
    expect(VEHICLES.mower.length).toBe(1);
  });

  test("hop forward while a vehicle is in front and you hop into it, even if it would be past by half way", () => {
    // A fast tractor on the square ahead, going away quickly: by half way it would be clear.
    const lane = road(1, C.startCol - 2.6, 20, 10, -1);
    const state = onRows([grass(0), lane]);
    expect(press(state, "up").hop?.into).toBe("hit");
    const hit = run(press(state, "up"), C.hopSeconds);
    expect(hit.end).toMatchObject({ kind: "hit", row: 1 });
    // No dodging round it.
    expect(press(state, "up").hop).toMatchObject({ toX: C.startCol });
    expect(press(state, "up").hop).not.toHaveProperty("diagonal");
    // The same with the train going through.
    // Part way through the board, across the square ahead.
    const train = rail(1, -0.3);
    expect(run(press(onRows([grass(0), train]), "up"), C.hopSeconds).end?.kind).toBe("train");
    // A clear square ahead is an ordinary hop.
    expect(press(onRows([grass(0), road(1, C.startCol - 6, 1)]), "up").hop?.into).toBeUndefined();
  });

  test("a hop out of a lane can still be caught in it before half way", () => {
    // A tractor arriving on your square just as you leave it.
    const lane = road(0, C.startCol - 3.3, 6);
    const state = run(press(onRows([lane, grass(1)]), "up"), C.hopSeconds);
    expect(state.end?.kind).toBe("hit");
  });
});

describe("water", () => {
  test("landing in the water ends the run with a splash", () => {
    const wet = hopped(onRows([grass(0), planks(1, 0, 2, 0)]), "up");
    expect(wet.end).toMatchObject({ kind: "splash", row: 1 });
    expect(hopped(onRows([grass(0), lilies(1, [0, 1])]), "up").end?.kind).toBe("splash");
  });

  test("a plank carries you along with its lane", () => {
    const on = hopped(onRows([grass(0), planks(1, C.startCol - 1, 3, 1)]), "up");
    expect(on.end).toBeNull();
    const rode = run(on, 1);
    expect(rode.end).toBeNull();
    expect(rode.x).toBeCloseTo(on.x + 1, 1);
    expect(rode.row).toBe(1);
    // The other way.
    const other = run(hopped(onRows([grass(0), planks(1, C.startCol - 1, 3, 1.5, -1)]), "up"), 1);
    expect(other.x).toBeLessThan(C.startCol - 1.2);
  });

  test("along a plank a hop is one square from where you are; off its end is a splash", () => {
    const on = run(hopped(onRows([grass(0), planks(1, C.startCol - 0.5, 3, 1)]), "up"), 0.3);
    const along = hopped(on, "right");
    expect(along.end).toBeNull();
    expect(along.x - on.x).toBeGreaterThan(1);
    expect(along.x - on.x).toBeLessThan(1.3);
    expect(hopped(on, "left").end?.kind).toBe("splash");
  });

  test("a plank's very end holds you as it moves on: you and it move together", () => {
    // Its left end is just right of your middle when you land, within the grace, and moving away.
    const on = hopped(onRows([grass(0), planks(1, C.startCol + 0.08 - 1.5 * (C.hopSeconds + DT), 2, 1.5)]), "up");
    expect(on.end).toBeNull();
    const rode = run(on, 1);
    expect(rode.end).toBeNull();
    expect(rode.x).toBeGreaterThan(C.startCol + 1.3);
  });

  test("ride a plank off the side of the board and the run ends", () => {
    const swept = run(hopped(onRows([grass(0), planks(1, C.startCol - 1, 3, 2)]), "up"), 4);
    expect(swept.end?.kind).toBe("swept");
    expect(swept.end!.x).toBeGreaterThan(C.cols - 0.6);
  });

  test("from a plank you land square on a column of the next row", () => {
    const on = run(hopped(onRows([grass(0), planks(1, C.startCol - 1, 3, 1), grass(2)]), "up"), 0.4);
    expect(Number.isInteger(on.x)).toBe(false);
    const off = hopped(on, "up");
    expect(off.row).toBe(2);
    expect(off.x).toBe(Math.round(on.x));
  });

  test("lily pads stay put, and hold you as long as you like", () => {
    const row = lilies(1, [C.startCol, C.startCol + 1]);
    const on = run(hopped(onRows([grass(0), row]), "up"), 3);
    expect(on).toMatchObject({ end: null, x: C.startCol, row: 1 });
    expect(hopped(on, "right").end).toBeNull();
    expect(hopped(on, "left").end?.kind).toBe("splash");
    expect(afloat(row, C.startCol, 0)).toBe(true);
    expect(afloat(row, C.startCol - 1, 99)).toBe(false);
  });
});

describe("the fast lane", () => {
  test("the bell rings before the train, and while it goes through", () => {
    const row = rail(1, 3);
    expect(trainDue(row, 10)).toBeCloseTo(3);
    expect(warning(row, 10)).toBe(false);
    expect(warning(row, 10 + 3 - row.warn + 0.01)).toBe(true);
    expect(trainDue(row, 13.2)).toBe(0);
    expect(warning(row, 13.2)).toBe(true);
    // Gone: quiet again until the next one.
    const gone = 13 + (C.cols + C.rail.length) / row.speed + 0.1;
    expect(warning(row, gone)).toBe(false);
    expect(trainDue(row, gone)).toBeCloseTo(row.period / row.speed - (gone - 13), 1);
    // From the other side too.
    expect(trainDue(rail(1, 2, -1), 10)).toBeCloseTo(2);
  });

  test("crossing with the train far off is safe; standing on the track as it comes is not", () => {
    const row = rail(1, 0.6);
    const across = hopped(hopped(onRows([grass(0), row, grass(2)]), "up"), "up");
    expect(across).toMatchObject({ end: null, row: 2 });
    const stood = run(hopped(onRows([grass(0), row, grass(2)]), "up"), 1);
    expect(stood.end).toMatchObject({ kind: "train", row: 1 });
  });

  test("the train is through in under a second", () => {
    const row = rail(1, 0);
    expect((C.cols + C.rail.length) / row.speed).toBeLessThan(1);
  });
});

describe("keep moving", () => {
  test("the camera follows you forward, creeps on its own, and never goes back", () => {
    const start = onRows([grass(0)]);
    const waited = run(start, 2);
    expect(waited.camRow).toBeCloseTo(start.camRow + 2 * creepAt(0), 1);
    let state = start;
    for (let i = 0; i < 10; i++) state = hopped(state, "up");
    state = run(state, 1.5);
    expect(state.camRow).toBeGreaterThan(10 - C.camera.back - 0.2);
    const back = run(hopped(hopped(state, "down"), "down"), 0.5);
    expect(back.camRow).toBeGreaterThan(state.camRow);
  });

  test("seven seconds without a new point and Josh comes: a warning first, then the run ends", () => {
    expect(C.idleSeconds).toBe(7);
    expect(C.idleSeconds - C.idleWarn).toBeGreaterThanOrEqual(2);
    expect(C.idleSeconds - C.idleWarn).toBeLessThanOrEqual(3);
    const start = onRows([grass(0)]);
    expect(dawdling(run(start, C.idleWarn - 0.2))).toBe(false);
    expect(joshPeek(run(start, C.idleWarn - 0.2))).toBeNull();
    const warned = run(start, C.idleWarn + 0.2);
    expect(dawdling(warned)).toBe(true);
    expect(warned.end).toBeNull();
    // A new furthest row buys more time.
    const onward = hopped(warned, "up");
    expect(onward.score).toBe(1);
    expect(dawdling(onward)).toBe(false);
    expect(run(onward, C.idleSeconds - 0.3).end).toBeNull();
    expect(run(onward, C.idleSeconds + 0.1).end).toMatchObject({ kind: "idle", row: 1 });
    // A hop sideways doesn't.
    expect(dawdling(hopped(warned, "left"))).toBe(true);
    const caught = run(start, C.idleSeconds + 0.1);
    expect(caught.end).toMatchObject({ kind: "idle", row: 0 });
    expect(dawdling(caught)).toBe(false);
  });

  test("hopping side to side, or back and forth, gets you nowhere: Josh comes at seven seconds all the same", () => {
    // Side to side, a hop every 0.3 s.
    let state = onRows([grass(0), grass(1), grass(2)]);
    const shuffle = (s: CrossingState, dt: number) => stepCrossing(s.hop || Math.round((s.time - 10) * 60) % 18 ? s : press(s, Math.round((s.time - 10) / 0.3) % 2 ? "left" : "right"), dt);
    state = run(state, C.idleSeconds - 0.2, shuffle);
    expect(state.end).toBeNull();
    expect(state.time - state.progressAt).toBeGreaterThan(C.idleWarn);
    state = run(state, 0.4, shuffle);
    expect(state.end).toMatchObject({ kind: "idle", row: 0 });
    // Up to a new row, then back and up again over rows already reached.
    let rocking = hopped(onRows([grass(0), grass(1), grass(2)]), "up");
    const reachedAt = rocking.progressAt;
    for (let i = 0; i < 80 && !rocking.end; i++) rocking = hopped(rocking, i % 2 ? "up" : "down");
    expect(rocking.end).toMatchObject({ kind: "idle" });
    expect(rocking.end!.at - reachedAt).toBeCloseTo(C.idleSeconds, 1);
    expect(rocking.score).toBe(1);
  });

  test("Josh's mower noses in at the edge in the last seconds, on your row, from the side he rides in from", () => {
    const start = onRows([grass(0)], { x: 1 });
    const early = joshPeek(run(start, C.idleWarn + 0.1))!;
    const late = joshPeek(run(start, C.idleSeconds - 0.05))!;
    expect(early).toMatchObject({ row: 0, from: 1 });
    // From out of sight on the right, moving in, and no further than the end square.
    expect(early.joshX).toBeGreaterThan(C.cols - 0.5);
    expect(late.joshX).toBeLessThan(early.joshX);
    expect(late.joshX).toBeGreaterThanOrEqual(C.cols - 1);
    // He carries on from there when the run ends.
    const caught = run(start, C.idleSeconds + 0.02);
    expect(joshPeek(caught)).toBeNull();
    expect(joshVisit(caught)!.joshX).toBeCloseTo(late.joshX, 0);
    expect(joshPeek(onRows([grass(0)], { x: 7 }, ))).toBeNull();
    expect(joshPeek(run(onRows([grass(0)], { x: 7 }), C.idleWarn + 0.5))).toMatchObject({ from: -1 });
  });

  test("the clock only runs during a run: not on the start card, and not after it's over", () => {
    // The start card shows a fresh garden that isn't stepped; the run starts at 0 with its clock.
    const fresh = newCrossing(3);
    expect(fresh).toMatchObject({ time: 0, progressAt: 0, end: null });
    expect(dawdling(fresh)).toBe(false);
    expect(joshPeek(fresh)).toBeNull();
    // Once a run is over, no amount of stepping moves anything or brings Josh back.
    const over = run(onRows([grass(0)]), C.idleSeconds + C.endSeconds.idle + 0.5);
    expect(over.over).toBe(true);
    expect(stepCrossing(over, 5)).toBe(over);
    expect(joshPeek(over)).toBeNull();
    expect(dawdling(over)).toBe(false);
  });

  test("a hop that's refused doesn't count as moving", () => {
    let state = onRows([grass(0), grass(1, [C.startCol - 1, C.startCol, C.startCol + 1])]);
    for (let i = 0; i < 80 && !state.end; i++) state = run(press(state, "up"), 0.1);
    expect(state.end?.kind).toBe("idle");
    expect(state.row).toBe(0);
  });

  test("fall off the back of the screen and Josh comes, and the camera goes back for you", () => {
    // Shuffling sideways with the camera close behind: it leaves you behind before seven seconds are up.
    let state = onRows([grass(0)], { camRow: 0 });
    for (let i = 0; i < 6000 && !state.end; i++) state = stepCrossing(i % 12 ? state : press(state, i % 24 ? "left" : "right"), DT);
    expect(state.end).toMatchObject({ kind: "behind", row: 0 });
    expect(state.camRow).toBeGreaterThan(0.5);
    const shown = run(state, 1.5);
    expect(shown.camRow).toBeLessThan(-1);
    expect(dawdling({ ...state, end: null, camRow: -0.5 })).toBe(true);
  });

  test("Josh rides in from the far side, stops beside you, tells you off and sees you out", () => {
    const caught = run(onRows([grass(0)], { x: 6 }), C.idleSeconds + 0.01);
    const arriving = joshVisit(caught)!;
    expect(arriving).toMatchObject({ row: 0, from: -1, shooing: false, leaving: false });
    // From the board's edge, where his mower was nosing in.
    expect(arriving.joshX).toBeLessThan(0.5);
    const beside = joshVisit(run(caught, C.josh.ride + 0.2))!;
    expect(beside.shooing).toBe(true);
    expect(beside.leaving).toBe(false);
    expect(beside.joshX).toBeCloseTo(6 - 1.25);
    expect(beside.playerX).toBe(6);
    const out = joshVisit(run(caught, C.endSeconds.idle - 0.05))!;
    expect(out.leaving).toBe(true);
    expect(out.playerX).toBeGreaterThan(C.cols);
    expect(out.joshX).toBeGreaterThan(beside.joshX);
    expect(run(caught, C.endSeconds.idle + 0.1).over).toBe(true);
    // From the right when you're on the left.
    const left = joshVisit(run(onRows([grass(0)], { x: 1 }), C.idleSeconds + C.josh.ride + 0.3))!;
    expect(left.from).toBe(1);
    expect(left.joshX).toBeCloseTo(2.25);
    // He only comes for dawdlers.
    expect(joshVisit(onRows([grass(0)]))).toBeNull();
    expect(joshVisit(hopped(onRows([grass(0), road(1, C.startCol - 1)]), "up"))).toBeNull();
  });
});

describe("score", () => {
  test("a point for each new row: the furthest you've reached", () => {
    let state = onRows([grass(0)]);
    for (let i = 0; i < 5; i++) state = hopped(state, "up");
    expect(state).toMatchObject({ maxRow: 5, score: 5 });
    state = hopped(hopped(state, "down"), "down");
    expect(state).toMatchObject({ row: 3, maxRow: 5, score: 5 });
    state = hopped(hopped(hopped(hopped(state, "left"), "up"), "up"), "up");
    expect(state).toMatchObject({ row: 6, score: 6 });
  });

  test("a coin is picked up by landing on its square, once, and adds its points", () => {
    const start = onRows([grass(0), grass(1, [], C.startCol), road(2, -20, 0, 10, 1, C.startCol + 1), lilies(3, [C.startCol + 1], C.startCol + 1)]);
    let state = hopped(start, "up");
    expect(state).toMatchObject({ coins: 1, score: 1 + C.coinPoints });
    // Back and on again: it's gone.
    state = hopped(hopped(state, "down"), "up");
    expect(state.coins).toBe(1);
    // Beside a coin isn't on it.
    state = hopped(state, "up");
    expect(state.coins).toBe(1);
    state = hopped(state, "right");
    expect(state.coins).toBe(2);
    state = hopped(state, "up");
    expect(state).toMatchObject({ coins: 3, row: 3, score: scoreOf(3, 3) });
    expect(scoreOf(10, 2)).toBe(10 + 2 * C.coinPoints);
  });

  test("a landing that ends the run still counts its row, and the score always matches the rows and coins", () => {
    // Into the water: you got to the row.
    const wet = hopped(onRows([grass(0), lilies(1, [0])]), "up");
    expect(wet.end?.kind).toBe("splash");
    expect(wet).toMatchObject({ maxRow: 1, score: 1 });
    // A ute arriving on your square, and its coin, as you land there: however the frames fall, the three agree.
    for (let lead = 0; lead < 1.2; lead += 0.05) {
      const hit = run(press(onRows([grass(0), road(1, C.startCol - 3.4 - lead, 8, 10, 1, C.startCol)]), "up"), 0.5);
      expect(hit.end?.kind).toBe("hit");
      expect(hit.score).toBe(scoreOf(hit.maxRow, hit.coins));
    }
  });

  test("no run can score faster than the server's limit, or past its cap", () => {
    const limit = SCORE_LIMITS[CURRENT_GAME_VERSION.crossing].crossing;
    expect(maxPointsPerSecond()).toBeLessThanOrEqual(limit.perSecond);
    expect((maxPointsPerSecond() * MAX_RUN_MS) / 1000).toBeLessThanOrEqual(limit.max);
    // Mashing forward on open grass: the fastest there is.
    let state = onRows([grass(0)]);
    for (let i = 0; i < 240; i++) state = stepCrossing(press(state, "up"), DT);
    expect(state.score / (state.time - 10)).toBeLessThanOrEqual(maxPointsPerSecond());
    expect(state.score).toBeGreaterThan(25);
    const played = run(newCrossing(11), 40, autoStepTo(Infinity));
    expect(scoreProblem({ runId: "run-crossing-1", game: "crossing", version: CURRENT_GAME_VERSION.crossing, score: played.score, durationMs: played.time * 1000, playedAt: 1 }, 2)).toBeNull();
  });
});

describe("one touch, one hop", () => {
  test("a tap is a hop forward, when the finger lifts", () => {
    const touch = touchDown();
    expect(touchMoved(touch, 3, -4)).toBeNull();
    expect(touchUp(touch)).toBe("up");
    expect(touchUp(touch)).toBeNull();
  });

  test("a swipe is a hop that way, as soon as it's gone far enough, and the only one from that touch", () => {
    expect(touchMoved(touchDown(), -SWIPE_MIN, 2)).toBe("left");
    expect(touchMoved(touchDown(), SWIPE_MIN + 5, -6)).toBe("right");
    expect(touchMoved(touchDown(), 4, SWIPE_MIN)).toBe("down");
    expect(touchMoved(touchDown(), 4, -SWIPE_MIN)).toBe("up");
    const touch = touchDown();
    expect(touchMoved(touch, SWIPE_MIN - 1, 0)).toBeNull();
    expect(touchMoved(touch, SWIPE_MIN, 0)).toBe("right");
    // Still down, still moving, then lifted: nothing more.
    expect(touchMoved(touch, SWIPE_MIN * 3, 0)).toBeNull();
    expect(touchMoved(touch, 0, -SWIPE_MIN * 3)).toBeNull();
    expect(touchUp(touch)).toBeNull();
  });

  test("ten touches are ten hops at most", () => {
    let state = onRows([grass(0)]);
    for (let i = 0; i < 10; i++) {
      const touch = touchDown();
      const moves = [touchMoved(touch, 0, -30), touchMoved(touch, 0, -60), touchUp(touch)].filter((move) => move !== null);
      expect(moves).toEqual(["up"]);
      state = run(press(state, moves[0]), 0.2);
    }
    expect(state.row).toBe(10);
  });
});

describe("previews and the original", () => {
  test("each preview is the moment it names", () => {
    expect(isCrossingPreview("water")).toBe(true);
    expect(isCrossingPreview("lava")).toBe(false);
    expect(CROSSING_PREVIEWS).toEqual(["start", "road", "water", "warning", "coming", "far", "caught", "over"]);
    expect(previewCrossing("start")).toMatchObject({ row: 0, time: 0, end: null });
    const atRoad = previewCrossing("road");
    expect(rowAt(atRoad, atRoad.row + 1)?.kind).toBe("road");
    expect(atRoad.end).toBeNull();
    const onWater = previewCrossing("water");
    expect(rowAt(onWater, onWater.row)?.kind).toBe("planks");
    expect(onWater.end).toBeNull();
    const waiting = previewCrossing("warning");
    const track = rowAt(waiting, waiting.row + 1) as RailRow;
    expect(track.kind).toBe("rail");
    expect(warning(track, worldTime(waiting))).toBe(true);
    expect(trainDue(track, worldTime(waiting))).toBeGreaterThan(0);
    expect(dawdling(waiting)).toBe(false);
    const coming = previewCrossing("coming");
    expect(coming.end).toBeNull();
    expect(dawdling(coming)).toBe(true);
    expect(joshPeek(coming)).toMatchObject({ row: coming.row });
    expect(coming.maxRow).toBe(coming.row);
    const far = previewCrossing("far");
    expect(far.end).toBeNull();
    expect(far.row).toBeGreaterThanOrEqual(90);
    expect(rowAt(far, far.row)?.kind).toBe("grass");
    const caught = previewCrossing("caught");
    expect(joshVisit(caught)).toMatchObject({ shooing: true, leaving: false });
    expect(caught.over).toBe(false);
    const over = previewCrossing("over");
    expect(over.over).toBe(true);
    expect(["hit", "train", "splash", "swept"]).toContain(over.end?.kind);
    expect(over.score).toBeGreaterThan(0);
  });

  test("the Original gardener is a look the World can draw", () => {
    expect(isValidLook(ORIGINAL_GARDENER)).toBe(true);
  });
});

describe("rampAt", () => {
  test("is levelAt's setting, to the bit, without the rest", () => {
    for (let row = -3; row <= 220; row += 0.5) {
      const level = levelAt(row);
      for (const key of Object.keys(RAMP) as (keyof typeof RAMP)[]) expect(rampAt(key, row)).toBe(level[key]);
    }
  });
});
