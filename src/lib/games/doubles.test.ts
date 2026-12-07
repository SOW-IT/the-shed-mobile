import { describe, expect, test } from "vitest";
import { SCORE_LIMITS } from "../../../shared/games";
import {
  canMove,
  DOUBLES_DRILLS,
  drillDoubles,
  endRun,
  gridOf,
  isDoublesDrill,
  keepGoing,
  move,
  moveGrid,
  newDoubles,
  parseSavedDoubles,
  saveDoubles,
  slideLine,
  spawn,
  stateFromGrid,
  type Dir,
  type DoublesState,
} from "./doubles";
import { CELLS, DOUBLES, maxDoublesPerSecond, maxDoublesScore, scoreBoundForSum, sumBoundAfter } from "./doublesTuning";

const g = (rows: string) => rows.trim().split(/\s+/).map(Number);
const always = (value: number) => () => value;
const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};
const found = <T,>(value: T | undefined): T => {
  if (value === undefined) throw new Error("not found");
  return value;
};
const DIRS: readonly Dir[] = ["left", "right", "up", "down"];

describe("sliding a line toward its start", () => {
  test.each([
    [[2, 2, 2, 2], [4, 4, 0, 0], 8],
    [[2, 2, 4, 0], [4, 4, 0, 0], 4],
    [[4, 2, 2, 0], [4, 4, 0, 0], 4],
    [[2, 0, 2, 0], [4, 0, 0, 0], 4],
    [[0, 0, 0, 2], [2, 0, 0, 0], 0],
    [[2, 4, 8, 16], [2, 4, 8, 16], 0],
    [[4, 4, 8, 8], [8, 16, 0, 0], 24],
    [[8, 0, 8, 8], [16, 8, 0, 0], 16],
    [[2, 2, 0, 4], [4, 4, 0, 0], 4],
    [[0, 0, 0, 0], [0, 0, 0, 0], 0],
  ])("%j becomes %j and scores %i", (line, after, score) => {
    expect(slideLine(line)).toEqual({ line: after, score });
  });

  test("a tile made by a merge doesn't merge again in the same move", () => {
    expect(slideLine([4, 4, 8, 0]).line).toEqual([8, 8, 0, 0]);
    expect(slideLine([2, 2, 4, 8]).line).toEqual([4, 4, 8, 0]);
  });
});

describe("moving the whole board", () => {
  const board = g(`
    2 0 2 4
    0 4 0 4
    2 0 0 0
    2 2 2 2
  `);

  test("left, right, up and down slide every row or column that way", () => {
    expect(moveGrid(board, "left").grid).toEqual(g(`4 4 0 0  8 0 0 0  2 0 0 0  4 4 0 0`));
    expect(moveGrid(board, "right").grid).toEqual(g(`0 0 4 4  0 0 0 8  0 0 0 2  0 0 4 4`));
    expect(moveGrid(board, "up").grid).toEqual(g(`4 4 4 8  2 2 0 2  0 0 0 0  0 0 0 0`));
    expect(moveGrid(board, "down").grid).toEqual(g(`0 0 0 0  0 0 0 0  2 4 0 8  4 2 4 2`));
  });

  test("the score is the sum of the tiles merges made", () => {
    expect(moveGrid(board, "left").score).toBe(4 + 8 + 4 + 4);
    expect(moveGrid(board, "up").score).toBe(4 + 4 + 8);
  });

  test("a move that changes nothing says so", () => {
    const packed = g(`2 4 0 0  4 2 0 0  0 0 0 0  0 0 0 0`);
    expect(moveGrid(packed, "left").moved).toBe(false);
    expect(moveGrid(packed, "up").moved).toBe(false);
    expect(moveGrid(packed, "right").moved).toBe(true);
  });
});

describe("a new tile after a move", () => {
  const board = g(`2 0 0 0  0 0 0 0  0 0 0 0  0 0 0 4`);

  test("lands on an empty square the random source picks, a 2 most of the time", () => {
    expect(spawn(board, always(0))).toEqual(g(`2 2 0 0  0 0 0 0  0 0 0 0  0 0 0 4`));
    expect(spawn(board, sequence(0.999, 0.5))).toEqual(g(`2 0 0 0  0 0 0 0  0 0 0 0  0 0 2 4`));
  });

  test("and a 4 now and then", () => {
    expect(spawn(board, sequence(0, 1 - DOUBLES.fourChance))).toEqual(g(`2 4 0 0  0 0 0 0  0 0 0 0  0 0 0 4`));
    expect(spawn(board, sequence(0, 1 - DOUBLES.fourChance - 0.001))).toEqual(g(`2 2 0 0  0 0 0 0  0 0 0 0  0 0 0 4`));
  });

  test("never on a full board", () => {
    const full = g(`2 4 2 4  4 2 4 2  2 4 2 4  4 2 4 2`);
    expect(spawn(full, always(0))).toEqual(full);
  });

  test("a move that changed the board brings exactly one new tile", () => {
    const s = stateFromGrid(g(`2 2 0 0  0 0 0 0  0 0 0 0  0 0 0 0`), 7);
    const after = move(s, "left", 1);
    expect(gridOf(after).filter((v) => v > 0)).toHaveLength(2);
    expect(after.tiles.filter((t) => t.born === "spawn")).toHaveLength(1);
    expect(after.moves).toBe(1);
  });

  test("a move that changed nothing brings none, and isn't a move at all", () => {
    const s = stateFromGrid(g(`2 4 0 0  0 0 0 0  0 0 0 0  0 0 0 0`), 7);
    const same = move(s, "left", 1);
    expect(same).toBe(s);
    expect(move(s, "up", 1)).toBe(s);
  });

  test("the same seed brings the same tiles", () => {
    const s = stateFromGrid(g(`2 2 0 0  0 0 0 0  0 0 0 0  0 0 0 0`), 99);
    expect(gridOf(move(s, "left", 1))).toEqual(gridOf(move(s, "left", 1)));
  });
});

describe("a new game", () => {
  test("starts with two tiles, the same for the same seed", () => {
    const a = newDoubles(5);
    expect(a.tiles).toHaveLength(DOUBLES.startTiles);
    expect(a.tiles.every((t) => t.value === 2 || t.value === 4)).toBe(true);
    expect(newDoubles(5)).toEqual(a);
    expect(a.score).toBe(0);
    expect(a.over).toBe(false);
  });

  test("different seeds deal different boards", () => {
    const boards = new Set(Array.from({ length: 20 }, (_, seed) => gridOf(newDoubles(seed + 1)).join(",")));
    expect(boards.size).toBeGreaterThan(10);
  });
});

describe("tiles keep who they are, for drawing them sliding", () => {
  test("a tile that slides keeps its id, and a merge makes a new one where the pair met", () => {
    const s = stateFromGrid(g(`0 2 0 2  0 0 0 0  0 0 0 0  0 0 0 8`), 3);
    const [a, b] = s.tiles.filter((t) => t.value === 2);
    const eight = found(s.tiles.find((t) => t.value === 8));
    const after = move(s, "left", 1);
    const merged = found(after.tiles.find((t) => t.born === "merge"));
    expect(merged).toMatchObject({ value: 4, cell: 0 });
    expect(merged.id).not.toBe(a.id);
    expect(merged.id).not.toBe(b.id);
    expect(after.gone.map((t) => [t.id, t.cell])).toEqual([
      [a.id, 0],
      [b.id, 0],
    ]);
    expect(after.tiles.find((t) => t.id === eight.id)).toMatchObject({ cell: 12, born: null });
  });

  test("ids are never reused", () => {
    let s = newDoubles(11);
    const seen = new Set(s.tiles.map((t) => t.id));
    for (let i = 0; i < 200 && !s.over; i++) {
      const next = move(s, DIRS[i % 4], 1);
      if (next === s) continue;
      s = next;
      for (const t of s.tiles) if (t.born) {
        expect(seen.has(t.id)).toBe(false);
        seen.add(t.id);
      }
    }
  });
});

describe("the score", () => {
  test("is the sum of every merge's new tile, across moves", () => {
    let s = stateFromGrid(g(`2 2 4 0  0 0 0 0  0 0 0 0  0 0 0 0`), 1);
    s = move(s, "left", 1);
    expect(s.score).toBe(4);
    const before = s.score;
    const grid = gridOf(s);
    const next = move(s, "left", 1);
    expect(next.score - before).toBe(moveGrid(grid, "left").score);
  });
});

describe("making 2048", () => {
  const nearly = () => stateFromGrid(g(`1024 1024 0 0  0 0 0 0  0 0 0 0  0 0 0 2`), 4);

  test("the move that makes it wins, and asks whether to keep going", () => {
    const s = move(nearly(), "left", 1);
    expect(s.won).toBe(true);
    expect(s.asking).toBe(true);
    expect(s.over).toBe(false);
  });

  test("while it asks, a swipe does nothing", () => {
    const s = move(nearly(), "left", 1);
    expect(move(s, "right", 1)).toBe(s);
  });

  test("keep going: play on, and a bigger tile later doesn't ask again", () => {
    let s = keepGoing(move(nearly(), "left", 1));
    expect(s.asking).toBe(false);
    expect(s.won).toBe(true);
    s = { ...s, ...stateFromGrid(g(`2048 2048 0 0  0 0 0 0  0 0 0 0  0 0 0 0`), 4), won: true, asking: false };
    s = move(s, "left", 1);
    expect(gridOf(s)).toContain(4096);
    expect(s.asking).toBe(false);
  });

  test("or stop there: the run ends with its score", () => {
    const s = endRun(move(nearly(), "left", 1));
    expect(s.over).toBe(true);
    expect(s.end).toBe("ended");
    expect(s.score).toBe(2048);
  });

  test("a board that's stuck as it makes 2048 is still over", () => {
    const s = move(stateFromGrid(g(`1024 1024 4 8  4 8 16 32  8 16 32 64  16 32 64 128`), 1), "left", 1);
    expect(s.won).toBe(true);
    expect(s.over).toBe(true);
    expect(s.end).toBe("stuck");
  });
});

describe("game over", () => {
  test("a full board with no two equal neighbours can't move", () => {
    expect(canMove(g(`2 4 2 4  4 2 4 2  2 4 2 4  4 2 4 2`))).toBe(false);
  });

  test("a full board with a pair side by side or one above the other can", () => {
    expect(canMove(g(`2 2 4 8  4 8 16 32  8 16 32 64  16 32 64 128`))).toBe(true);
    expect(canMove(g(`2 4 8 16  2 8 16 32  8 16 32 64  16 32 64 128`))).toBe(true);
    expect(canMove(g(`2 4 8 16  4 8 16 32  8 16 32 64  16 32 64 0`))).toBe(true);
  });

  test("the move that leaves nothing to do ends the run", () => {
    const s = drillDoubles("last");
    expect(s.over).toBe(false);
    const after = move(s, "left", 1);
    expect(after.over).toBe(true);
    expect(after.end).toBe("stuck");
    for (const dir of DIRS) expect(moveGrid(gridOf(after), dir).moved).toBe(false);
    expect(move(after, "right", 1)).toBe(after);
  });

  test("ending a run by hand keeps its score", () => {
    const s = endRun(stateFromGrid(g(`2 2 0 0  0 0 0 0  0 0 0 0  0 0 0 0`), 1));
    expect(s).toMatchObject({ over: true, end: "ended", score: 0 });
  });
});

describe("a run's length, for the leaderboard", () => {
  test("each move adds the time since the last, at least a sliver and at most half a minute", () => {
    const s = stateFromGrid(g(`2 2 0 0  0 0 0 0  0 0 0 0  0 0 0 0`), 1);
    expect(move(s, "left", 2).time).toBe(2);
    expect(move(s, "left", 0).time).toBe(DOUBLES.move.shortestSeconds);
    expect(move(s, "left", 600).time).toBe(DOUBLES.move.longestSeconds);
  });

  test("never past the longest run the server takes", () => {
    const s = { ...stateFromGrid(g(`2 2 0 0  0 0 0 0  0 0 0 0  0 0 0 0`), 1), time: DOUBLES.longestRunSeconds };
    expect(move(s, "left", 10).time).toBe(DOUBLES.longestRunSeconds);
  });
});

describe("the leaderboard's limits", () => {
  test("cover the best board the rules allow", () => {
    const limit = SCORE_LIMITS[2].doubles;
    expect(maxDoublesScore()).toBeLessThanOrEqual(limit.max);
    expect(maxDoublesPerSecond()).toBeLessThanOrEqual(limit.perSecond);
    expect(SCORE_LIMITS[1].doubles).toEqual({ perSecond: 0, max: 0 });
    expect(SCORE_LIMITS[3].doubles).toEqual({ perSecond: 0, max: 0 });
  });

  test("and real runs stay inside the bounds they're derived from", () => {
    for (let seed = 1; seed <= 6; seed++) {
      let s = newDoubles(seed);
      let i = 0;
      while (!s.over && i < 3000) {
        const next = move(s, DIRS[(i * 7 + seed) % 4], 0);
        s = next.asking ? keepGoing(next) : next;
        i++;
        const sum = gridOf(s).reduce((a, b) => a + b, 0);
        expect(sum).toBeLessThanOrEqual(sumBoundAfter(s.moves));
        expect(s.score).toBeLessThanOrEqual(scoreBoundForSum(sum));
        expect(s.score).toBeLessThanOrEqual(100 + SCORE_LIMITS[2].doubles.perSecond * s.time);
      }
      expect(s.over).toBe(true);
    }
  });
});

describe("saving a game in progress", () => {
  test("a saved game comes back as it was, without the last move's animation", () => {
    const s = move(stateFromGrid(g(`2 2 0 0  0 0 0 0  0 0 0 0  0 0 0 0`), 1), "left", 3);
    const back = found(parseSavedDoubles(saveDoubles(s)) ?? undefined);
    expect(gridOf(back)).toEqual(gridOf(s));
    expect(back).toMatchObject({ score: s.score, moves: s.moves, time: s.time, seed: s.seed, nextId: s.nextId, gone: [] });
    expect(back.tiles.every((t) => t.born === null)).toBe(true);
    expect(gridOf(move(back, "left", 1))).toEqual(gridOf(move(s, "left", 1)));
  });

  test("the 2048 question is still waiting after a save", () => {
    const s = move(stateFromGrid(g(`1024 1024 0 0  0 0 0 0  0 0 0 0  0 0 0 2`), 4), "left", 1);
    expect(parseSavedDoubles(saveDoubles(s))).toMatchObject({ won: true, asking: true });
  });

  test("a finished game, or anything that isn't a game, doesn't come back", () => {
    expect(parseSavedDoubles(saveDoubles(endRun(newDoubles(1))))).toBeNull();
    expect(parseSavedDoubles("")).toBeNull();
    expect(parseSavedDoubles("{nope")).toBeNull();
    expect(parseSavedDoubles("null")).toBeNull();
    const good = JSON.parse(saveDoubles(newDoubles(1))) as Record<string, unknown>;
    expect(parseSavedDoubles(JSON.stringify({ ...good, tiles: [{ id: 1, value: 3, cell: 0 }] }))).toBeNull();
    expect(parseSavedDoubles(JSON.stringify({ ...good, tiles: [{ id: 1, value: 2, cell: CELLS }] }))).toBeNull();
    expect(parseSavedDoubles(JSON.stringify({ ...good, tiles: [{ id: 1, value: 2, cell: 0 }, { id: 2, value: 2, cell: 0 }] }))).toBeNull();
    expect(parseSavedDoubles(JSON.stringify({ ...good, tiles: [] }))).toBeNull();
    expect(parseSavedDoubles(JSON.stringify({ ...good, score: -1 }))).toBeNull();
    expect(parseSavedDoubles(JSON.stringify({ ...good, nextId: 0 }))).toBeNull();
  });
});

describe("drills for the checks", () => {
  test.each(Object.keys(DOUBLES_DRILLS))("%s is the same every time", (name) => {
    expect(isDoublesDrill(name)).toBe(true);
    expect(drillDoubles(name as keyof typeof DOUBLES_DRILLS)).toEqual(drillDoubles(name as keyof typeof DOUBLES_DRILLS));
  });

  test("merge: up changes nothing, and left merges the pair of 2s into a 4", () => {
    const drill = drillDoubles("merge");
    expect(move(drill, "up", 1)).toBe(drill);
    const s: DoublesState = move(drillDoubles("merge"), "left", 1);
    expect(s.score).toBe(4);
    expect(s.tiles.find((t) => t.born === "merge")).toMatchObject({ value: 4, cell: 0 });
  });

  test("milestone: left makes 2048", () => {
    expect(move(drillDoubles("milestone"), "left", 1).asking).toBe(true);
  });

  test("tiles: every tile from 2 to 65536, to see them all", () => {
    expect(new Set(gridOf(drillDoubles("tiles")))).toEqual(new Set(Array.from({ length: 16 }, (_, i) => 2 ** (i + 1))));
  });

  test("a name that isn't a drill", () => {
    expect(isDoublesDrill("nope")).toBe(false);
  });
});
