import { describe, expect, test } from "vitest";
import { applyMove, cafeBotMove, cafeScore, hasCafeBot, newBoard, timeOut, type CafeBoard, type MoveResult } from "./cafeGames";
import { discCount, flipsFor, legalMoves, REVERSI_BOT_SLIP, reversiBotMove, reversiStart } from "./cafeReversi";

const N = 8;
const at = (col: number, row: number) => row * N + col;
const empty = () => Array.from({ length: N * N }, () => 0);
const boardOf = (cells: number[], turn: "a" | "b" = "a"): CafeBoard => ({ ...newBoard("reversi"), cells, turn });

const ok = (result: MoveResult) => {
  if (!result.ok) throw new Error(result.reason);
  return result;
};

const replay = (moves: readonly number[]) => {
  let board = newBoard("reversi");
  let last: ReturnType<typeof ok> | null = null;
  for (const move of moves) {
    last = ok(applyMove("reversi", board, board.turn, move));
    board = last.board;
  }
  return last!;
};

// Real games, found by playing random legal moves: one that ends level, and
// one where a move leaves the other colour with nowhere to go.
const DRAWN = [19, 34, 44, 21, 29, 11, 18, 37, 41, 51, 30, 22, 3, 23, 14, 7, 38, 45, 20, 9, 6, 15, 25, 47, 0, 5, 12, 10, 53, 43, 46, 17, 50, 42, 26, 31, 16, 33, 49, 2, 32, 48, 13, 1, 59, 40, 39, 4, 54, 61, 24, 58, 55, 60, 56, 63, 62, 57, 52, 8];
const PASSING = [26, 18, 44, 25, 24, 45, 46, 32, 9, 16];

describe("the start", () => {
  test("8x8 with the usual four in the middle, the first player to move", () => {
    const board = newBoard("reversi");
    expect(board.cells).toHaveLength(64);
    expect(board.cells).toEqual(reversiStart());
    expect([board.cells[at(3, 3)], board.cells[at(4, 3)], board.cells[at(3, 4)], board.cells[at(4, 4)]]).toEqual([2, 1, 1, 2]);
    expect(discCount(board.cells, 1)).toBe(2);
    expect(discCount(board.cells, 2)).toBe(2);
    expect(board.turn).toBe("a");
    expect(legalMoves(board.cells, 1)).toEqual([at(3, 2), at(2, 3), at(5, 4), at(4, 5)]);
  });

  test("the score beside each name is the disc count", () => {
    const board = newBoard("reversi");
    expect(cafeScore("reversi", board, "a")).toBe(2);
    const { board: after } = ok(applyMove("reversi", board, "a", at(3, 2)));
    expect([cafeScore("reversi", after, "a"), cafeScore("reversi", after, "b")]).toEqual([4, 1]);
    expect(cafeScore("ticTacToe", newBoard("ticTacToe"), "a")).toBeNull();
  });
});

describe("flipping", () => {
  test("a move flips every line it closes, in all eight directions", () => {
    const cells = empty();
    const centre = at(3, 3);
    const steps = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy])).filter(([dx, dy]) => dx !== 0 || dy !== 0);
    for (const [dx, dy] of steps) {
      cells[at(3 + dx, 3 + dy)] = 2;
      cells[at(3 + dx * 2, 3 + dy * 2)] = 1;
    }
    const expected = steps.map(([dx, dy]) => at(3 + dx, 3 + dy)).sort((p, q) => p - q);
    expect([...flipsFor(cells, centre, 1)].sort((p, q) => p - q)).toEqual(expected);
    const { board } = ok(applyMove("reversi", boardOf(cells), "a", centre));
    expect([...(board.flipped ?? [])].sort((p, q) => p - q)).toEqual(expected);
    for (const spot of expected) expect(board.cells[spot]).toBe(1);
    expect(board.last).toBe(centre);
  });

  test("a long run flips whole, and a run left open at the end or the edge flips nothing", () => {
    const cells = empty();
    cells[at(1, 0)] = 2;
    cells[at(2, 0)] = 2;
    cells[at(3, 0)] = 2;
    cells[at(4, 0)] = 1;
    expect(flipsFor(cells, at(0, 0), 1)).toEqual([at(1, 0), at(2, 0), at(3, 0)]);
    const open = empty();
    open[at(1, 0)] = 2;
    open[at(2, 0)] = 2;
    expect(flipsFor(open, at(0, 0), 1)).toEqual([]);
    const wrap = empty();
    wrap[at(7, 0)] = 2;
    wrap[at(0, 1)] = 1;
    expect(flipsFor(wrap, at(6, 0), 1)).toEqual([]);
  });

  test("a move that flips nothing, or lands on a disc or off the board, is refused", () => {
    const board = newBoard("reversi");
    expect(applyMove("reversi", board, "a", at(0, 0))).toEqual({ ok: false, reason: "That doesn't turn any over." });
    expect(applyMove("reversi", board, "a", at(3, 3))).toEqual({ ok: false, reason: "You can't go there." });
    expect(applyMove("reversi", board, "a", 64)).toEqual({ ok: false, reason: "You can't go there." });
    expect(applyMove("reversi", board, "a", 2.5)).toEqual({ ok: false, reason: "You can't go there." });
    expect(applyMove("reversi", board, "b", at(3, 2))).toEqual({ ok: false, reason: "It's not your turn." });
  });

  test("a move hands the turn over, and clears the last move's flips and pass", () => {
    const { board, winner } = ok(applyMove("reversi", newBoard("reversi"), "a", at(3, 2)));
    expect(winner).toBeUndefined();
    expect(board.turn).toBe("b");
    expect(board.passed).toBeUndefined();
    expect(board.flipped).toEqual([at(3, 3)]);
    expect(Object.hasOwn(board, "passed")).toBe(false);
  });
});

describe("passing and the end", () => {
  test("someone with no move is passed over, and the same player goes again", () => {
    const before = replay(PASSING.slice(0, -1)).board;
    const mover = before.turn;
    const { board, winner } = replay(PASSING);
    expect(winner).toBeUndefined();
    expect(board.passed).toBe(mover === "a" ? "b" : "a");
    expect(board.turn).toBe(mover);
    expect(legalMoves(board.cells, mover === "a" ? 2 : 1)).toEqual([]);
    expect(legalMoves(board.cells, mover === "a" ? 1 : 2).length).toBeGreaterThan(0);
  });

  test("the game ends when neither can move, even with squares left; most discs wins", () => {
    const cells = empty();
    cells[at(0, 0)] = 1;
    cells[at(1, 0)] = 2;
    const { board, winner } = ok(applyMove("reversi", boardOf(cells), "a", at(2, 0)));
    expect(winner).toBe("a");
    expect(discCount(board.cells, 1)).toBe(3);
    expect(board.cells.filter((cell) => cell === 0)).toHaveLength(61);
  });

  test("a full board with the discs level is a draw", () => {
    const { board, winner } = replay(DRAWN);
    expect(winner).toBe("draw");
    expect(discCount(board.cells, 1)).toBe(32);
    expect(discCount(board.cells, 2)).toBe(32);
  });

  test("the clock plays a random legal square for whoever's turn it is, and counts the miss", () => {
    const board = newBoard("reversi");
    const timed = timeOut("reversi", board, () => 0.99);
    expect(timed.why).toBe("played");
    expect(timed.winner).toBeUndefined();
    expect(timed.board.last).toBe(at(4, 5));
    expect(timed.board.turn).toBe("b");
    expect(timed.board.missed).toEqual({ a: 1, b: 0 });
    expect(timeOut("reversi", board, () => 0).board.last).toBe(at(3, 2));
  });

  test("the clock's move can end the game", () => {
    const cells = empty();
    cells[at(0, 0)] = 1;
    cells[at(1, 0)] = 2;
    expect(timeOut("reversi", boardOf(cells), () => 0)).toMatchObject({ winner: "a", why: "played" });
    const stuck = empty();
    stuck[0] = 1;
    expect(timeOut("reversi", boardOf(stuck), () => 0)).toMatchObject({ winner: "a", why: "played" });
  });
});

describe("Cinna, the bot", () => {
  const noSlip = () => 0.99;

  test("plays Reversi and nothing else yet", () => {
    expect(hasCafeBot("reversi")).toBe(true);
    expect(hasCafeBot("fourInARow")).toBe(false);
    expect(cafeBotMove("fourInARow", newBoard("fourInARow"), "a")).toBeNull();
  });

  test("always plays a legal move, and none when there isn't one", () => {
    let board = newBoard("reversi");
    let seed = 3;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let turn = 0; turn < 80; turn++) {
      const move = cafeBotMove("reversi", board, board.turn, random);
      if (move === null) break;
      const result = ok(applyMove("reversi", board, board.turn, move));
      board = result.board;
      if (result.winner) break;
    }
    expect(legalMoves(board.cells, 1).length + legalMoves(board.cells, 2).length).toBe(0);
    expect(reversiBotMove(board.cells, 1)).toBeNull();
  });

  test("takes a corner when it can", () => {
    const cells = empty();
    cells[at(1, 1)] = 2;
    cells[at(2, 2)] = 1;
    cells[at(4, 3)] = 2;
    cells[at(5, 3)] = 2;
    cells[at(6, 3)] = 2;
    cells[at(7, 3)] = 1;
    expect(reversiBotMove(cells, 1, noSlip)).toBe(at(0, 0));
  });

  test("won't hand over a corner by playing beside it when there's something else", () => {
    const cells = empty();
    cells[at(2, 2)] = 2;
    cells[at(3, 3)] = 1;
    cells[at(5, 4)] = 2;
    cells[at(6, 4)] = 1;
    expect(legalMoves(cells, 1).sort((p, q) => p - q)).toEqual([at(1, 1), at(4, 4)]);
    expect(reversiBotMove(cells, 1, noSlip)).toBe(at(4, 4));
  });

  test("now and then takes its second choice, so it can be beaten", () => {
    const cells = empty();
    cells[at(1, 1)] = 2;
    cells[at(2, 2)] = 1;
    cells[at(4, 3)] = 2;
    cells[at(5, 3)] = 2;
    cells[at(6, 3)] = 2;
    cells[at(7, 3)] = 1;
    // Two tie-breaks, then the roll for a slip.
    const rolls = [0.5, 0.5, REVERSI_BOT_SLIP / 2];
    expect(reversiBotMove(cells, 1, () => rolls.shift() ?? 0.5)).toBe(at(3, 3));
  });
});
