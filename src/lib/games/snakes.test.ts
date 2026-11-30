import { describe, expect, test } from "vitest";
import { SCORE_LIMITS } from "../../../shared/games";
import {
  advanceTo,
  autoTick,
  cellAt,
  cellX,
  cellY,
  fieldConnected,
  freeSquareForFood,
  isSnakesPreview,
  newSnakes,
  nextStepAt,
  paceStep,
  previewSnakes,
  previewTrail,
  reachable,
  SNAKES_PREVIEWS,
  squareForObstacle,
  stepFrom,
  stepSeconds,
  tick,
  turn,
  type SnakesState,
} from "./snakes";
import { CELLS, maxSnakesPerSecond, maxSnakesScore, SNAKES } from "./snakesTuning";

const { cols: COLS, rows: ROWS } = SNAKES;
const MID = Math.floor(ROWS / 2);

/** A state with the food out of the way, so a test's moves don't eat it by chance. */
const quiet = (seed = 1): SnakesState => ({ ...newSnakes(seed), food: { cell: cellAt(0, 0), kind: "lettuce", until: Infinity } });

const steps = (state: SnakesState, n: number) => {
  let s = state;
  for (let i = 0; i < n; i++) s = tick(s);
  return s;
};

const head = (state: SnakesState) => [cellX(state.body[0]), cellY(state.body[0])];

describe("moving on the grid", () => {
  test("starts three long on the middle row, heading right, and moves a square a step", () => {
    const start = quiet();
    expect(start.body.map((c) => [cellX(c), cellY(c)])).toEqual([
      [3, MID],
      [2, MID],
      [1, MID],
    ]);
    const one = tick(start);
    expect(head(one)).toEqual([4, MID]);
    expect(one.body).toHaveLength(3);
    expect(one.from).toEqual({ head: start.body[0], tail: start.body[2] });
    expect(one.time).toBeCloseTo(SNAKES.pace.first);
  });

  test("never stops: a step falls due every step's length, however long nothing is pressed", () => {
    const start = quiet();
    expect(advanceTo(start, SNAKES.pace.first * 0.99)).toBe(start);
    const later = advanceTo(start, SNAKES.pace.first * 4 + 1e-6);
    expect(later.steps).toBe(4);
    expect(head(later)).toEqual([7, MID]);
  });

  test("a turn waits for the next step, and two can wait in order", () => {
    let s = turn(quiet(), "up");
    expect(s.dir).toBe("right");
    s = turn(s, "left");
    expect(s.turns).toEqual(["up", "left"]);
    s = tick(s);
    expect(head(s)).toEqual([3, MID - 1]);
    s = tick(s);
    expect(head(s)).toEqual([2, MID - 1]);
    expect(s.turns).toEqual([]);
  });

  test("no more than two turns wait: a third quick swipe is dropped", () => {
    const s = turn(turn(turn(quiet(), "up"), "left"), "down");
    expect(s.turns).toEqual(["up", "left"]);
  });

  test("a swipe back into your own neck, or the way you're already going, does nothing", () => {
    const start = quiet();
    expect(turn(start, "left")).toBe(start);
    expect(turn(start, "right")).toBe(start);
    // Checked against the turn already waiting: up then down would be a U into the neck.
    const up = turn(start, "up");
    expect(turn(up, "down")).toBe(up);
    expect(turn(up, "up")).toBe(up);
  });

  test("a quick up-then-left at the last moment still makes both turns", () => {
    let s = turn(turn(quiet(), "down"), "left");
    s = steps(s, 2);
    expect(head(s)).toEqual([2, MID + 1]);
    expect(s.dir).toBe("left");
  });
});

describe("eating and growing", () => {
  test("produce ahead is eaten: a square longer, its points, and new produce somewhere free", () => {
    const start = { ...quiet(), food: { cell: cellAt(4, MID), kind: "carrot" as const, until: Infinity } };
    const s = tick(start);
    expect(s.body).toHaveLength(4);
    expect(s.score).toBe(SNAKES.food.points);
    expect(s.bites).toBe(1);
    // The tail stayed put this step: that's the new square.
    expect(s.body.at(-1)).toBe(start.body.at(-1));
    expect(s.food.cell).toBeGreaterThanOrEqual(0);
    expect(s.body).not.toContain(s.food.cell);
  });

  test("the first produce is ahead on the middle row", () => {
    const s = newSnakes(42);
    expect(cellY(s.food.cell)).toBe(MID);
    expect(cellX(s.food.cell)).toBeGreaterThan(cellX(s.body[0]));
    const eaten = advanceTo(s, 10);
    expect(eaten.bites).toBe(1);
  });

  test("a golden pumpkin is worth a lot, says Nice!, and goes when its time is up", () => {
    const base = quiet();
    const golden = { ...base, golden: { cell: cellAt(4, MID), until: 3 } };
    const ate = tick(golden);
    expect(ate.score).toBe(SNAKES.golden.points);
    expect(ate.golden).toBeNull();
    expect(ate.nice).toEqual({ cell: cellAt(4, MID), step: 1 });
    const missed = tick({ ...base, golden: { cell: cellAt(10, 2), until: 0.1 } });
    expect(missed.golden).toBeNull();
  });

  test("a snail slows the pace for a while, then it's back", () => {
    const base = { ...quiet(), bites: 8 };
    const ate = tick({ ...base, snail: { cell: cellAt(4, MID), until: 9 } });
    const normal = stepSeconds({ ...ate, slowUntil: -Infinity });
    expect(stepSeconds(ate)).toBeCloseTo(normal * SNAKES.snail.slowBy);
    expect(stepSeconds({ ...ate, time: ate.slowUntil })).toBeCloseTo(normal);
  });

  test("food never lands on the snake, an obstacle or other food", () => {
    for (let seed = 1; seed <= 15; seed++) {
      let s = newSnakes(seed);
      const steer = autoTick(Infinity);
      for (let i = 0; i < 600 && !s.over; i++) {
        s = steer(s);
        const items = [s.food.cell, s.golden?.cell, s.snail?.cell].filter((c): c is number => c !== undefined);
        for (const cell of items) {
          expect(s.body.slice(s.over ? 0 : 1)).not.toContain(cell);
          expect(s.obstacles.map((o) => o.cell)).not.toContain(cell);
        }
        expect(new Set(items).size).toBe(items.length);
      }
    }
  });
});

describe("a nearly full garden", () => {
  /** The head at the top left heading right into produce, and the snake on every other square but `open`. */
  const packed = (open: number[]): SnakesState => {
    const head = cellAt(0, 0);
    const food = cellAt(1, 0);
    const body = [head];
    for (let cell = 0; cell < COLS * ROWS; cell++) if (cell !== head && cell !== food && !open.includes(cell)) body.push(cell);
    return { ...quiet(), body, dir: "right", food: { cell: food, kind: "tomato", until: Infinity } };
  };

  test("with nowhere left for produce, the run ends: the garden is full", () => {
    const s = tick(packed([]));
    expect(s.over).toBe(true);
    expect(s.end).toEqual({ kind: "full" });
  });

  test("but not while a golden pumpkin is still out: it can be eaten, or it goes and frees its square", () => {
    // The only open square is just past the produce, where a golden pumpkin is about to go.
    const golden = cellAt(2, 0);
    const s = tick({ ...packed([golden]), golden: { cell: golden, until: SNAKES.pace.first * 1.5 } });
    expect(s.over).toBe(false);
    expect(s.food.cell).toBe(-1);
    // It goes before the next step, the head moves into its square without eating, and the
    // tail moves on: the produce that had nowhere to go now does.
    const next = tick(s);
    expect(next.golden).toBeNull();
    expect(next.over).toBe(false);
    expect(next.food.cell).toBeGreaterThanOrEqual(0);
    expect(next.body).not.toContain(next.food.cell);
  });

  test("a bite is remembered with where it was and what it was, for drawing it until the head arrives", () => {
    const s = tick({ ...quiet(), food: { cell: cellAt(4, MID), kind: "carrot", until: Infinity } });
    expect(s.ate).toEqual({ cell: cellAt(4, MID), kind: "carrot", step: 1 });
    const golden = tick({ ...quiet(), golden: { cell: cellAt(4, MID), until: 9 } });
    expect(golden.ate).toEqual({ cell: cellAt(4, MID), kind: "golden", step: 1 });
  });
});

describe("what ends the run", () => {
  test("the hedge: running off the field ends it, the snake where it was", () => {
    const s = advanceTo(quiet(), 60);
    expect(s.over).toBe(true);
    expect(s.end).toEqual({ kind: "wall" });
    expect(head(s)).toEqual([COLS - 1, MID]);
    expect(s.from.head).toBe(s.body[0]);
    // And nothing more happens.
    expect(tick(s)).toBe(s);
    expect(turn(s, "up")).toBe(s);
  });

  test.each(["up", "down"] as const)("the hedge going %s", (dir) => {
    const s = advanceTo(turn(quiet(), dir), 60);
    expect(s.end).toEqual({ kind: "wall" });
    expect(cellY(s.body[0])).toBe(dir === "up" ? 0 : ROWS - 1);
  });

  test("your own body: a loop back into it ends the run", () => {
    // Five long, then round in a tight square into its own side.
    let s: SnakesState = { ...quiet(), body: [cellAt(6, MID), cellAt(5, MID), cellAt(4, MID), cellAt(3, MID), cellAt(2, MID)] };
    s = turn(s, "up");
    s = tick(s);
    s = turn(s, "left");
    s = tick(s);
    s = turn(s, "down");
    s = tick(s);
    expect(s.over).toBe(true);
    expect(s.end).toEqual({ kind: "self" });
  });

  test("chasing your own tail is fine: its square is free as it moves on", () => {
    // A ring of four: the head steps where the tail just was.
    let s: SnakesState = { ...quiet(), body: [cellAt(5, 5), cellAt(5, 6), cellAt(6, 6), cellAt(6, 5)], dir: "up" };
    s = turn(s, "right");
    s = tick(s);
    expect(s.over).toBe(false);
    expect(s.body[0]).toBe(cellAt(6, 5));
  });

  test("but not when it's growing that step: the tail stays", () => {
    let s: SnakesState = {
      ...quiet(),
      body: [cellAt(5, 5), cellAt(5, 6), cellAt(6, 6), cellAt(6, 5)],
      dir: "up",
      golden: { cell: cellAt(6, 5), until: 99 },
    };
    s = tick(turn(s, "right"));
    // The golden pumpkin sits under the tail: eating it grows the snake, so the tail is still there.
    expect(s.end).toEqual({ kind: "self" });
  });

  test("an obstacle ends it, and says which", () => {
    const s = advanceTo({ ...quiet(), obstacles: [{ cell: cellAt(6, MID), kind: "scarecrow", at: 0 }] }, 60);
    expect(s.end).toEqual({ kind: "obstacle", obstacle: "scarecrow" });
    expect(head(s)).toEqual([5, MID]);
  });
});

describe("harder as you go", () => {
  test("the pace quickens in steps you can feel, every few bites, to a top speed", () => {
    const at = (bites: number) => stepSeconds({ bites, time: 0, slowUntil: -Infinity });
    expect(at(0)).toBeCloseTo(SNAKES.pace.first);
    expect(at(SNAKES.pace.every - 1)).toBe(at(0));
    expect(at(SNAKES.pace.every)).toBeCloseTo(SNAKES.pace.first - SNAKES.pace.faster);
    // Each step is at least 9% quicker than the one before until the top speed.
    for (let step = 1; at(step * SNAKES.pace.every) > SNAKES.pace.fastest; step++) {
      expect(at(step * SNAKES.pace.every) / at((step - 1) * SNAKES.pace.every)).toBeLessThan(0.92);
    }
    expect(at(1000)).toBe(SNAKES.pace.fastest);
    expect(paceStep(0)).toBe(0);
    expect(paceStep(1000)).toBe(paceStep(10_000));
  });

  test("obstacles come later on, never next to the head or in its path, and leave the garden all one piece", () => {
    for (let seed = 1; seed <= 12; seed++) {
      let s = newSnakes(seed);
      const steer = autoTick(Infinity);
      let seen = 0;
      for (let i = 0; i < 1500 && !s.over; i++) {
        const before = s;
        s = steer(s);
        if (s.bites < SNAKES.obstacles.first) expect(s.obstacles).toEqual([]);
        if (s.obstacles.length > seen) {
          seen = s.obstacles.length;
          const added = s.obstacles.at(-1)!;
          const [hx, hy] = head(s);
          const far = Math.max(Math.abs(cellX(added.cell) - hx), Math.abs(cellY(added.cell) - hy));
          expect(far).toBeGreaterThanOrEqual(SNAKES.obstacles.clear);
          expect(s.body).not.toContain(added.cell);
          // Not where the next steps go.
          let at = s.body[0];
          for (let k = 0; k < SNAKES.obstacles.ahead; k++) {
            at = stepFrom(at, s.turns[0] ?? s.dir);
            if (at < 0) break;
            expect(at).not.toBe(added.cell);
          }
          expect(before.obstacles.length).toBe(seen - 1);
          expect(fieldConnected(s.obstacles)).toBe(true);
        }
        expect(s.obstacles.length).toBeLessThanOrEqual(SNAKES.obstacles.most);
      }
    }
  });

  test("the spawner proves it: however full the garden gets, every open square still reaches every other", () => {
    // Fill a board with as many obstacles as the spawner will place, from many seeds.
    for (let seed = 1; seed <= 150; seed++) {
      const s: SnakesState = { ...newSnakes(seed), obstacles: [] };
      for (let n = 0; n < 40; n++) {
        const cell = squareForObstacle(s);
        if (cell < 0) break;
        s.obstacles = [...s.obstacles, { cell, kind: "rock", at: 0 }];
        expect(fieldConnected(s.obstacles)).toBe(true);
      }
      // So food is never somewhere the head can't get to.
      const food = freeSquareForFood(s);
      expect(reachable(s)[food]).toBe(1);
    }
  });

  test("food always lands where the head can reach, going round the body", () => {
    // A snake curled across the field: only the side the head is on is open to it.
    const wall = Array.from({ length: ROWS }, (_, y) => cellAt(6, y));
    const body = [cellAt(5, 0), ...wall.reverse(), cellAt(7, ROWS - 1)];
    const s: SnakesState = { ...quiet(), body };
    for (let i = 0; i < 200; i++) {
      s.seed = i;
      const cell = freeSquareForFood(s);
      expect(cellX(cell)).toBeLessThan(6);
    }
  });
});

describe("scoring and the leaderboard's limits", () => {
  test("a run's score is its bites' points", () => {
    let s = newSnakes(7);
    const steer = autoTick(Infinity);
    for (let i = 0; i < 2000 && !s.over; i++) s = steer(s);
    expect(s.bites).toBeGreaterThan(20);
    expect(s.score).toBeGreaterThanOrEqual(s.bites * SNAKES.food.points);
    expect(s.body.length).toBe(SNAKES.start.length + s.bites);
  });

  test("the server's limits cover the best run the rules allow", () => {
    const limit = SCORE_LIMITS[2].snakes;
    expect(maxSnakesScore()).toBeLessThanOrEqual(limit.max);
    expect(maxSnakesPerSecond()).toBeLessThanOrEqual(limit.perSecond);
    expect(maxSnakesScore()).toBe((CELLS - SNAKES.start.length) * SNAKES.golden.points);
  });

  test("and runs that play themselves never go past them", () => {
    for (let seed = 1; seed <= 12; seed++) {
      let s = newSnakes(seed);
      const steer = autoTick(Infinity);
      for (let i = 0; i < 3000 && !s.over; i++) s = steer(s);
      expect(s.score).toBeLessThanOrEqual(100 + limitFor(s.time));
    }
  });

  test("a run that plays itself steers until its target, then runs into the hedge", () => {
    let s = newSnakes(3);
    const steer = autoTick(60);
    for (let i = 0; i < 3000 && !s.over; i++) s = steer(s);
    expect(s.over).toBe(true);
    expect(s.score).toBeGreaterThanOrEqual(60);
    expect(s.score).toBeLessThan(200);
  });
});

const limitFor = (seconds: number) => SCORE_LIMITS[2].snakes.perSecond * seconds;

describe("previews", () => {
  test.each(SNAKES_PREVIEWS)("%s is the same every time and fits its name", (kind) => {
    const a = previewSnakes(kind);
    expect(previewSnakes(kind)).toEqual(a);
    expect(isSnakesPreview(kind)).toBe(true);
    if (kind === "start") expect(a.steps).toBe(0);
    if (kind === "long") expect(a.body.length).toBeGreaterThanOrEqual(30);
    if (kind === "obstacles") expect(a.obstacles.length).toBeGreaterThanOrEqual(3);
    if (kind === "golden") expect(a.golden).not.toBeNull();
    expect(a.over).toBe(kind === "over");
  });

  test("only the beads preview draws the other trail", () => {
    expect(previewTrail("beads")).toBe("beads");
    expect(previewTrail("long")).toBe("tube");
    expect(previewTrail(undefined)).toBe("tube");
    expect(isSnakesPreview("nope")).toBe(false);
  });

  test("the next step is due a step's length after the last", () => {
    const s = previewSnakes("mid");
    expect(nextStepAt(s)).toBeCloseTo(s.time + stepSeconds(s));
  });
});
