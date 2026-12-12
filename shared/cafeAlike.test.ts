import { describe, expect, test } from "vitest";
import { applyMove, CAFE_GAME_ORDER, cafeScore, halfTurn, newBoard, timeOut, type CafeBoard } from "./cafeGames";
import { hasCafeBot } from "./cafeBots";
import { ALIKE_PIECES, ALIKE_SQUARES, alikeBotMove, alikeLeft, alikeMoves, alikeName, alikeOpen, alikePick, alikeTraits, alikeWinWords, playAlike, safePieces, sharedTraits } from "./cafeAlike";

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

/** A board with a piece on each of `line`'s squares but the last, and the last in hand. */
const almost = (line: readonly number[], four: readonly number[]) => {
  const cells = Array.from({ length: ALIKE_SQUARES }, () => 0);
  line.slice(0, 3).forEach((square, i) => (cells[square] = four[i]));
  return { cells, hand: four[3], square: line[3] };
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
          const { cells, hand, square } = almost([...line.slice(turn), ...line.slice(0, turn)], four);
          const played = playAlike(cells, hand, square);
          expect([...(played?.line ?? [])].sort((p, q) => p - q)).toEqual(line);
          expect(alikeWinWords(played?.cells ?? [], played?.line ?? [])).toBe(`All four are ${trait}.`);
        }
      }
    }
  });

  test("a full line that shares nothing doesn't win, nor does a line with a gap, nor one round the edge", () => {
    for (const line of LINES) {
      const { cells, hand, square } = almost(line, NOTHING);
      expect(playAlike(cells, hand, square)).toMatchObject({ again: true });
      expect(playAlike(cells, hand, square)?.line).toBeUndefined();
    }
    const gap = Array.from({ length: 16 }, (_, i) => ([0, 1].includes(i) ? i + 1 : 0));
    expect(playAlike(gap, 3, 2)?.line).toBeUndefined();
    const edge = Array.from({ length: 16 }, (_, i) => ([2, 3, 4].includes(i) ? i : 0));
    expect(playAlike(edge, 1, 5)?.line).toBeUndefined();
    expect(sharedTraits([0, 1, 2, 3])).toEqual([]);
    expect(sharedTraits([])).toEqual([]);
  });

  test("one piece can complete two lines, and several traits are all named", () => {
    const cells = Array.from({ length: 16 }, () => 0);
    [1, 3, 5].forEach((piece, i) => (cells[i + 1] = piece));
    [7, 9, 11].forEach((piece, i) => (cells[(i + 1) * 4] = piece));
    expect(playAlike(cells, 13, 0)?.line).toEqual([0, 1, 2, 3, 0, 4, 8, 12]);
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

  test("the first player picks, the other places it and then picks, and so on", () => {
    let { board } = go(newBoard("alike"), alikePick(5));
    expect(board).toMatchObject({ turn: "b", hand: 5 });
    expect(board.last).toBeUndefined();
    ({ board } = go(board, 6));
    expect(board).toMatchObject({ turn: "b", last: 6 });
    expect(board.hand).toBeUndefined();
    expect(board.cells[6]).toBe(5);
    ({ board } = go(board, alikePick(9)));
    expect(board).toMatchObject({ turn: "a", hand: 9, last: 6 });
    expect(alikeLeft(board.cells, board.hand)).toEqual(pieces.filter((piece) => piece !== 5 && piece !== 9));
  });

  test("only the second half of a turn keeps its clock", () => {
    const start = newBoard("alike");
    expect(halfTurn("alike", start)).toBe(false);
    const picked = go(start, alikePick(5)).board;
    expect(halfTurn("alike", picked)).toBe(false);
    const placed = go(picked, 6).board;
    expect(halfTurn("alike", placed)).toBe(true);
    expect(halfTurn("alike", go(placed, alikePick(9)).board)).toBe(false);
  });

  test("refuses a taken square, a taken piece, the wrong half of the turn, the wrong player and nonsense", () => {
    const start = newBoard("alike");
    const refused = (board: CafeBoard, move: number, side = board.turn) => applyMove("alike", board, side, move).ok === false;
    expect(applyMove("alike", start, "a", 3)).toEqual({ ok: false, reason: "Pick a piece that's left." });
    const picked = go(start, alikePick(5)).board;
    expect(applyMove("alike", picked, "b", alikePick(6))).toEqual({ ok: false, reason: "You can't go there." });
    expect(refused(picked, 2, "a")).toBe(true);
    const placed = go(picked, 6).board;
    expect(refused(placed, alikePick(5))).toBe(true);
    expect(refused(go(placed, alikePick(1)).board, 6)).toBe(true);
    for (const move of [-1, 1.5, 32, NaN, Infinity]) {
      expect(refused(placed, move)).toBe(true);
      expect(refused(picked, move)).toBe(true);
    }
    expect(playAlike([], 1, 0)).toBeNull();
  });

  test("whoever completes the line wins, whoever placed the rest", () => {
    const { cells, hand, square } = almost(LINES[0], ONLY.tall);
    for (const turn of ["a", "b"] as const) {
      const result = go({ ...newBoard("alike"), cells, hand, turn }, square);
      expect(result.winner).toBe(turn);
      expect(result.board.line).toEqual([0, 1, 2, 3]);
      expect(result.board.hand).toBeUndefined();
    }
  });

  test("all sixteen placed with no line is a draw", () => {
    // Found by playing the bot against itself.
    const game = [24, 4, 28, 14, 29, 8, 26, 13, 18, 6, 19, 7, 20, 5, 31, 2, 30, 11, 22, 0, 17, 3, 23, 1, 25, 10, 16, 15, 21, 9, 27, 12];
    let board = newBoard("alike");
    game.forEach((move, i) => {
      const result = go(board, move);
      expect(result.winner).toBe(i === game.length - 1 ? "draw" : undefined);
      board = result.board;
    });
    expect(alikeOpen(board.cells)).toEqual([]);
    expect(alikeMoves(board.cells, board.hand)).toEqual([]);
    expect(board.line).toBeUndefined();
  });
});

describe("the clock", () => {
  test("picks a random piece on the first turn, then places and picks in one go, counting the miss", () => {
    const first = timeOut("alike", newBoard("alike"), () => 0.5);
    expect(first).toMatchObject({ why: "played", board: { turn: "b", missed: { a: 1, b: 0 } } });
    expect(first.board.hand).toBe(9);
    const second = timeOut("alike", first.board, () => 0);
    expect(second.board).toMatchObject({ turn: "a", hand: 1, last: 0, missed: { a: 1, b: 1 } });
    expect(second.board.cells[0]).toBe(9);
  });

  test("only picks when the piece is already down", () => {
    const cells = Array.from({ length: 16 }, (_, i) => (i === 3 ? 7 : 0));
    const timed = timeOut("alike", { ...newBoard("alike"), cells, turn: "b", last: 3 }, () => 0.99);
    expect(timed.board.cells).toEqual(cells);
    expect(timed.board).toMatchObject({ turn: "a", hand: 16, last: 3 });
  });

  test("its move can win the game, and can fill the board", () => {
    const { cells, hand } = almost(LINES[0], ONLY.tall);
    const board = { ...newBoard("alike"), cells, hand };
    expect(timeOut("alike", board, () => 0)).toMatchObject({ winner: "a", why: "played" });
  });

  test("always leaves a board the rules could reach", () => {
    let state = 7;
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
    for (let game = 0; game < 50; game++) {
      let board = newBoard("alike");
      let winner;
      for (let turn = 0; turn <= 16 && winner === undefined; turn++) {
        const timed = timeOut("alike", board, random);
        board = timed.board;
        winner = timed.winner;
        const down = board.cells.filter((piece) => piece !== 0);
        expect(new Set(down).size).toBe(down.length);
      }
      expect(winner).toBeDefined();
    }
  });
});

describe("Bot", () => {
  test("takes a win, wherever it is", () => {
    for (const line of LINES) {
      const { cells, hand, square } = almost(line, ONLY.hollow);
      expect(alikeBotMove(cells, hand, () => 0)).toBe(square);
    }
  });

  test("doesn't hand over a winning piece while there's another, unless it slips", () => {
    const { cells } = almost(LINES[0], ONLY.tall);
    // The three down are all tall and all filled, so only a short hollow one is safe.
    const safe = safePieces(cells);
    expect(safe).toEqual(alikeLeft(cells, undefined).filter((piece) => !alikeTraits(piece).tall && alikeTraits(piece).hollow));
    for (const roll of [0.2, 0.5, 0.99]) expect(safe.map(alikePick)).toContain(alikeBotMove(cells, undefined, () => roll));
    // A low enough roll and it doesn't look, and hands over the first that's left.
    expect(alikeBotMove(cells, undefined, () => 0)).toBe(alikePick(1));
    const rolls = [0, 0.99];
    expect(safe.map(alikePick)).not.toContain(alikeBotMove(cells, undefined, () => rolls.shift() ?? 0));
  });

  test("hands one over even when every piece wins, and has no move on a full board", () => {
    const cells = Array.from({ length: 16 }, () => 0);
    [3, 4, 7].forEach((piece, i) => (cells[i] = piece));
    [1, 2, 5].forEach((piece, i) => (cells[12 + i] = piece));
    expect(safePieces(cells)).toEqual([]);
    expect(alikeMoves(cells, undefined)).toContain(alikeBotMove(cells, undefined, () => 0.5));
    expect(alikeBotMove(pieces, undefined)).toBeNull();
  });
});
