import { describe, expect, test } from "vitest";
import { applyMove, CAFE_GAME_ORDER, cafeScore, halfTurn, newBoard, timeOut, type CafeBoard, type Side } from "./cafeGames";
import { hasCafeBot } from "./cafeBots";
import { ALIKE_PIECES, ALIKE_SQUARES, alikeBotMove, alikeColour, alikeLeft, alikeMoves, alikeName, alikeOwner, alikePlace, alikeSafe, alikeTraits, alikeWins, alikeWinWords, playAlike, sharedTraits } from "./cafeAlike";

const pieces = Array.from({ length: ALIKE_PIECES }, (_, i) => i + 1);
const find = (wood: "light" | "dark", height: "short" | "tall", shape: "round" | "square", top: "filled" | "hollow") =>
  1 + (wood === "dark" ? 1 : 0) + (height === "tall" ? 2 : 0) + (shape === "square" ? 4 : 0) + (top === "hollow" ? 8 : 0);

// Four pieces that share one trait and no other, for each of the eight.
const ONLY = {
  light: [1, 3, 5, 15],
  dark: [2, 4, 6, 16],
  short: [1, 2, 5, 14],
  tall: [3, 4, 7, 16],
  round: [1, 2, 3, 12],
  square: [5, 6, 7, 16],
  filled: [1, 2, 3, 8],
  hollow: [9, 10, 11, 16],
};
/** Four that share nothing: each trait is split. */
const NOTHING = [1, 16, 2, 15];

const LINES = [
  [0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15],
  [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15],
  [0, 5, 10, 15], [3, 6, 9, 12],
];

/** A board with a piece on each of `line`'s squares but the last, whose owner is to place the fourth. */
const almost = (line: readonly number[], four: readonly number[]) => {
  const cells = Array.from({ length: ALIKE_SQUARES }, () => 0);
  line.slice(0, 3).forEach((square, i) => (cells[square] = four[i]));
  return { cells, side: alikeOwner(four[3]), move: alikePlace(four[3], line[3]), square: line[3] };
};

describe("the pieces", () => {
  test("sixteen, one for each mix of the four traits", () => {
    expect(new Set(pieces.map(alikeName)).size).toBe(16);
    expect(alikeName(find("dark", "tall", "round", "hollow"))).toBe("Tall dark round piece, hollow");
    expect(alikeName(1)).toBe("Short light round piece, filled");
    expect(alikeTraits(find("light", "tall", "square", "filled"))).toEqual({ dark: false, tall: true, square: true, hollow: false });
  });

  test("the game is offered at the tables and against the bot, with no running score", () => {
    expect(CAFE_GAME_ORDER).toContain("alike");
    expect(hasCafeBot("alike")).toBe(true);
    expect(cafeScore("alike", newBoard("alike"), "a")).toBeNull();
  });
});

describe("a winning line", () => {
  test("every row, column and diagonal wins, on each trait, whichever square completes it", () => {
    for (const line of LINES) {
      for (const [trait, four] of Object.entries(ONLY)) {
        expect(sharedTraits(four)).toEqual([trait]);
        for (let turn = 0; turn < 4; turn++) {
          const { cells, side, move } = almost([...line.slice(turn), ...line.slice(0, turn)], four);
          const played = playAlike(cells, side, move);
          expect([...(played?.line ?? [])].sort((p, q) => p - q)).toEqual(line);
          expect(alikeWinWords(played?.cells ?? [], played?.line ?? [])).toBe(`All four are ${trait}.`);
        }
      }
    }
  });

  test("a full line that shares nothing doesn't win, nor does a line with a gap, nor one round the edge", () => {
    for (const line of LINES) {
      const { cells, side, move } = almost(line, NOTHING);
      expect(playAlike(cells, side, move)).toMatchObject({ square: line[3] });
      expect(playAlike(cells, side, move)?.line).toBeUndefined();
    }
    const gap = Array.from({ length: 16 }, (_, i) => ([0, 1].includes(i) ? i + 1 : 0));
    expect(playAlike(gap, "a", alikePlace(3, 2))).not.toBeNull();
    expect(playAlike(gap, "a", alikePlace(3, 2))?.line).toBeUndefined();
    const edge = Array.from({ length: 16 }, (_, i) => ([2, 3, 4].includes(i) ? i : 0));
    expect(playAlike(edge, "a", alikePlace(1, 5))).not.toBeNull();
    expect(playAlike(edge, "a", alikePlace(1, 5))?.line).toBeUndefined();
    expect(sharedTraits([0, 1, 2, 3])).toEqual([]);
    expect(sharedTraits([])).toEqual([]);
  });

  test("one piece can complete two lines, and several traits are all named", () => {
    const cells = Array.from({ length: 16 }, () => 0);
    [1, 3, 5].forEach((piece, i) => (cells[i + 1] = piece));
    [7, 9, 11].forEach((piece, i) => (cells[(i + 1) * 4] = piece));
    expect(playAlike(cells, "a", alikePlace(13, 0))?.line).toEqual([0, 1, 2, 3, 0, 4, 8, 12]);
    expect(alikeWinWords([1, 3, 9, 11], [0, 1, 2, 3])).toBe("All four are light and round.");
    expect(alikeWinWords([1, 2, 9, 10], [0, 1, 2, 3])).toBe("All four are short and round.");
    expect(alikeWinWords(NOTHING, [0, 1, 2, 3])).toBeNull();
  });
});

describe("turns", () => {
  const go = (board: CafeBoard, move: number) => {
    const result = applyMove("alike", board, board.turn, move);
    if (!result.ok) throw new Error(result.reason);
    return result;
  };
  const NOT_THERE = { ok: false, reason: "That piece can't go there." };

  test("each player has the eight pieces of one colour, the first the light ones", () => {
    const empty = newBoard("alike").cells;
    expect(alikeLeft(empty, "a")).toEqual(pieces.filter((piece) => !alikeTraits(piece).dark));
    expect(alikeLeft(empty, "b")).toEqual(pieces.filter((piece) => alikeTraits(piece).dark));
    for (const side of ["a", "b"] as const) {
      expect(alikeLeft(empty, side)).toHaveLength(8);
      for (const piece of alikeLeft(empty, side)) expect(alikeName(piece)).toContain(alikeColour(side));
    }
  });

  test("one piece a turn, turn about, on one clock each", () => {
    let { board } = go(newBoard("alike"), alikePlace(5, 6));
    expect(board).toMatchObject({ turn: "b", last: 6 });
    expect(board.cells[6]).toBe(5);
    expect(halfTurn("alike", board)).toBe(false);
    ({ board } = go(board, alikePlace(2, 0)));
    expect(board).toMatchObject({ turn: "a", last: 0 });
    expect(alikeLeft(board.cells, "a")).toEqual([1, 3, 7, 9, 11, 13, 15]);
    expect(alikeLeft(board.cells, "b")).toEqual([4, 6, 8, 10, 12, 14, 16]);
    expect(alikeMoves(board.cells, "a")).toHaveLength(7 * 14);
  });

  test("refuses the other player's piece, a used piece, a taken square, the wrong player and nonsense", () => {
    const start = newBoard("alike");
    for (const piece of alikeLeft(start.cells, "b")) expect(applyMove("alike", start, "a", alikePlace(piece, 3))).toEqual(NOT_THERE);
    const one = go(start, alikePlace(5, 6)).board;
    for (const piece of alikeLeft(start.cells, "a")) expect(applyMove("alike", one, "b", alikePlace(piece, 3))).toEqual(NOT_THERE);
    expect(applyMove("alike", one, "b", alikePlace(2, 6))).toEqual(NOT_THERE);
    expect(applyMove("alike", one, "a", alikePlace(1, 3)).ok).toBe(false);
    const two = go(one, alikePlace(2, 0)).board;
    expect(applyMove("alike", two, "a", alikePlace(5, 3))).toEqual(NOT_THERE);
    for (const move of [-1, 1.5, 256, NaN, Infinity]) expect(applyMove("alike", two, "a", move).ok).toBe(false);
    expect(playAlike([], "a", 0)).toBeNull();
  });

  test("whoever completes the line wins, whoever placed the rest", () => {
    for (const [side, four] of [["a", [4, 8, 7, 3]], ["b", [3, 7, 8, 4]]] as const) {
      const { cells, move } = almost(LINES[0], four);
      const result = go({ ...newBoard("alike"), cells, turn: side }, move);
      expect(result.winner).toBe(side);
      expect(result.board.line).toEqual([0, 1, 2, 3]);
    }
  });

  test("all sixteen placed with no line is a draw", () => {
    // Found by playing the bot against itself.
    const game = [73, 53, 135, 223, 12, 88, 98, 186, 160, 123, 228, 145, 45, 30, 195, 246];
    let board = newBoard("alike");
    game.forEach((move, i) => {
      const result = go(board, move);
      expect(result.winner).toBe(i === game.length - 1 ? "draw" : undefined);
      board = result.board;
    });
    expect(alikeMoves(board.cells, "a")).toEqual([]);
    expect(board.line).toBeUndefined();
  });

  // The first build, only ever on dev, had players place pieces the other picked: a board can have more of one colour down.
  test("a board left by the first build still plays to an end", () => {
    const board: CafeBoard = { ...newBoard("alike"), cells: [1, 3, 0, 0, 0, 0, 5, 7, 9, 0, 0, 0, 0, 0, 0, 0], turn: "b" };
    let timed = timeOut("alike", { ...board, hand: 12 } as CafeBoard, () => 0);
    expect(timed.board.turn).toBe("a");
    for (let turn = 0; turn < 16 && timed.winner === undefined; turn++) timed = timeOut("alike", timed.board, () => 0);
    expect(timed.winner).toBeDefined();
    // Nothing left to place with squares still open: called a draw rather than stuck.
    const stuck = [1, 3, 5, 7, 9, 11, 13, 15, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(timeOut("alike", { ...newBoard("alike"), cells: stuck }, () => 0)).toMatchObject({ winner: "draw" });
    expect(alikeBotMove(stuck, "a")).toBeNull();
  });
});

describe("the clock", () => {
  test("places one of that player's own pieces at random, and counts the miss", () => {
    const first = timeOut("alike", newBoard("alike"), () => 0);
    expect(first).toMatchObject({ why: "played", board: { turn: "b", last: 0, missed: { a: 1, b: 0 } } });
    expect(first.board.cells[0]).toBe(1);
    const second = timeOut("alike", first.board, () => 0.999);
    expect(second.board).toMatchObject({ turn: "a", last: 15, missed: { a: 1, b: 1 } });
    expect(second.board.cells[15]).toBe(16);
  });

  test("its move can win the game", () => {
    // The first move in the list is the lowest piece on the first open square: piece 1 beside three more short ones.
    const cells = [0, 2, 5, 6, ...Array.from({ length: 12 }, () => 0)];
    expect(timeOut("alike", { ...newBoard("alike"), cells }, () => 0)).toMatchObject({ winner: "a", why: "played", board: { line: [0, 1, 2, 3] } });
  });

  test("always leaves a board the rules could reach", () => {
    let state = 7;
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
    for (let game = 0; game < 50; game++) {
      let board = newBoard("alike");
      let winner;
      let turns = 0;
      while (winner === undefined && turns < 20) {
        const timed = timeOut("alike", board, random);
        board = timed.board;
        winner = timed.winner;
        turns++;
        const down = board.cells.filter((piece) => piece !== 0);
        expect(new Set(down).size).toBe(turns);
        expect(down.filter((piece) => alikeOwner(piece) === "a")).toHaveLength(Math.ceil(turns / 2));
      }
      expect(winner).toBeDefined();
    }
  });
});

describe("Bot", () => {
  test("takes a win, wherever it is, with a piece of its own", () => {
    for (const line of LINES) {
      const { cells, square } = almost(line, ONLY.hollow);
      for (const side of ["a", "b"] as const satisfies readonly Side[]) {
        const move = alikeBotMove(cells, side, () => 0);
        expect((move ?? -1) % ALIKE_SQUARES).toBe(square);
        expect(playAlike(cells, side, move ?? -1)?.line).toBeDefined();
      }
    }
  });

  test("doesn't leave the other player a win while it can help it, unless it slips", () => {
    // Two dark tall pieces and a gap each side: a third in the row would hand over a win.
    const cells = [4, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const safe = alikeSafe(cells, "b");
    expect(safe.length).toBeGreaterThan(0);
    expect(safe.length).toBeLessThan(alikeMoves(cells, "b").length);
    for (const roll of [0.2, 0.5, 0.99]) {
      const move = alikeBotMove(cells, "b", () => roll) ?? -1;
      expect(safe).toContain(move);
      expect(alikeWins(playAlike(cells, "b", move)?.cells ?? [], "a")).toEqual([]);
    }
    // A low enough roll and it doesn't look: the first piece on the first open square, beside the other two.
    expect(alikeBotMove(cells, "b", () => 0)).toBe(alikePlace(2, 2));
    expect(safe).not.toContain(alikePlace(2, 2));
  });

  test("still plays when every move leaves a win, and has no move on a full board", () => {
    // Found by playing careful moves against each other.
    const cells = [0, 0, 0, 8, 0, 4, 0, 0, 0, 0, 11, 14, 15, 13, 1, 0];
    expect(alikeWins(cells, "b")).toEqual([]);
    expect(alikeSafe(cells, "b")).toEqual([]);
    expect(alikeMoves(cells, "b")).toContain(alikeBotMove(cells, "b", () => 0.5));
    expect(alikeBotMove(pieces, "a")).toBeNull();
  });
});
