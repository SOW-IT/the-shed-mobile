import { describe, expect, test } from "vitest";
import { cafeBotMove, hasCafeBot } from "./cafeBots";
import { applyMove, cafeScore, newBoard, timeOut, type CafeBoard, type MoveResult } from "./cafeGames";
import { lastSowing, legalPits, MANCALA_BOT_SLIP, mancalaBotMove, mancalaStart, opposite, playMancala, storeOf } from "./cafeMancala";

const A_STORE = 6;
const B_STORE = 13;
const empty = () => Array.from({ length: 14 }, () => 0);
const boardOf = (cells: number[], turn: "a" | "b" = "a"): CafeBoard => ({ ...newBoard("mancala"), cells, turn });
const total = (cells: readonly number[]) => cells.reduce((sum, n) => sum + n, 0);

const ok = (result: MoveResult) => {
  if (!result.ok) throw new Error(result.reason);
  return result;
};

describe("the start", () => {
  test("six pits a side with four stones each, both stores empty, the first player to move", () => {
    const board = newBoard("mancala");
    expect(board.cells).toEqual(mancalaStart());
    expect(board.cells).toEqual([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    expect(board.turn).toBe("a");
    expect([storeOf(1), storeOf(2)]).toEqual([A_STORE, B_STORE]);
    expect(legalPits(board.cells, 1)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(legalPits(board.cells, 2)).toEqual([7, 8, 9, 10, 11, 12]);
    expect([opposite(0), opposite(5), opposite(7), opposite(12)]).toEqual([12, 7, 5, 0]);
  });

  test("the score beside each name is the stones in their store", () => {
    const { board } = ok(applyMove("mancala", newBoard("mancala"), "a", 2));
    expect([cafeScore("mancala", board, "a"), cafeScore("mancala", board, "b")]).toEqual([1, 0]);
  });
});

describe("sowing", () => {
  test("drops one stone in each pit along, counter-clockwise, and hands the turn over", () => {
    const { board, winner } = ok(applyMove("mancala", newBoard("mancala"), "a", 4));
    expect(winner).toBeUndefined();
    expect(board.cells).toEqual([4, 4, 4, 4, 0, 5, 1, 5, 5, 4, 4, 4, 4, 0]);
    expect(board.turn).toBe("b");
    expect(board.last).toBe(4);
    expect(board.before).toEqual(mancalaStart());
  });

  test("wraps round the board and skips the other player's store", () => {
    const cells = empty();
    cells[5] = 10;
    cells[8] = 1;
    const play = playMancala(cells, 5, 1)!;
    expect(play.path).toEqual([6, 7, 8, 9, 10, 11, 12, 0, 1, 2]);
    expect(play.cells[B_STORE]).toBe(0);
    expect(total(play.cells)).toBe(total(cells));
    const forB = empty();
    forB[12] = 9;
    forB[2] = 1;
    expect(playMancala(forB, 12, 2)!.path).toEqual([13, 0, 1, 2, 3, 4, 5, 7, 8]);
  });

  test("a lap of thirteen or more comes back round past the pit it started from", () => {
    const cells = empty();
    cells[0] = 14;
    cells[9] = 1;
    const play = playMancala(cells, 0, 1)!;
    expect(play.path).toHaveLength(14);
    expect(play.path.includes(B_STORE)).toBe(false);
    expect(play.path.slice(-2)).toEqual([0, 1]);
    expect(play.cells[0]).toBe(1);
  });

  test("shows the board after every stone, ending on the board that's played", () => {
    const play = playMancala(mancalaStart(), 2, 1)!;
    expect(play.frames).toHaveLength(4);
    expect(play.frames[0][3]).toBe(5);
    expect(play.frames[0][4]).toBe(4);
    expect(play.frames.at(-1)).toEqual(play.cells);
  });
});

describe("another turn", () => {
  test("the last stone in your own store is another turn", () => {
    const { board } = ok(applyMove("mancala", newBoard("mancala"), "a", 2));
    expect(board.cells[A_STORE]).toBe(1);
    expect(board.turn).toBe("a");
    expect(playMancala(mancalaStart(), 2, 1)!.again).toBe(true);
    const { board: forB } = ok(applyMove("mancala", boardOf(mancalaStart(), "b"), "b", 9));
    expect(forB.turn).toBe("b");
  });
});

describe("capturing", () => {
  test("the last stone in an empty pit of yours takes it and the pit across into your store", () => {
    const cells = empty();
    cells[1] = 2;
    cells[3] = 0;
    cells[opposite(3)] = 5;
    cells[10] = 1;
    const play = playMancala(cells, 1, 1)!;
    expect(play.captured).toBe(6);
    expect(play.cells[3]).toBe(0);
    expect(play.cells[opposite(3)]).toBe(0);
    expect(play.cells[A_STORE]).toBe(6);
    expect(play.next).toBe(2);
    expect(play.frames).toHaveLength(3);
    expect(play.frames[1][3]).toBe(1);
  });

  test("no capture when the pit across is empty, or the empty pit is the other player's", () => {
    const cells = empty();
    cells[1] = 2;
    cells[10] = 1;
    cells[11] = 1;
    const play = playMancala(cells, 1, 1)!;
    expect(play.captured).toBe(0);
    expect(play.cells[3]).toBe(1);
    const theirs = empty();
    theirs[5] = 3;
    theirs[0] = 1;
    theirs[11] = 2;
    const across = playMancala(theirs, 5, 1)!;
    expect(across.path.at(-1)).toBe(8);
    expect(across.captured).toBe(0);
  });
});

describe("the end", () => {
  test("when one side is empty, the other player takes what's left on theirs, and most in the store wins", () => {
    const cells = empty();
    cells[5] = 1;
    cells[A_STORE] = 20;
    cells[8] = 3;
    cells[12] = 2;
    cells[B_STORE] = 22;
    const result = ok(applyMove("mancala", boardOf(cells), "a", 5));
    expect(result.board.cells).toEqual([0, 0, 0, 0, 0, 0, 21, 0, 0, 0, 0, 0, 0, 27]);
    expect(result.winner).toBe("b");
    expect(playMancala(cells, 5, 1)!.swept).toBe(true);
  });

  test("emptying the other side ends it too, and the mover's leftovers are theirs", () => {
    const cells = empty();
    cells[0] = 3;
    cells[4] = 1;
    cells[12] = 1;
    cells[A_STORE] = 20;
    cells[B_STORE] = 23;
    // a sows pit 4: its stone lands in 5 (empty), across is 7 (empty): no capture; b still has 12.
    expect(ok(applyMove("mancala", boardOf(cells), "a", 4)).winner).toBeUndefined();
    const last = empty();
    last[0] = 5;
    last[1] = 3;
    last[12] = 0;
    last[A_STORE] = 20;
    last[B_STORE] = 20;
    last[7] = 0;
    // a sows pit 1 into 2, 3, 4: b's side is already empty, so a takes the rest.
    const ended = ok(applyMove("mancala", boardOf(last), "a", 1));
    expect(ended.board.cells[A_STORE]).toBe(28);
    expect(ended.winner).toBe("a");
  });

  test("level stores are a draw", () => {
    const cells = empty();
    cells[5] = 1;
    cells[A_STORE] = 23;
    cells[12] = 1;
    cells[B_STORE] = 23;
    expect(ok(applyMove("mancala", boardOf(cells), "a", 5)).winner).toBe("draw");
  });
});

describe("refusals", () => {
  test("an empty pit, a pit that isn't yours, a store, or off the board is refused", () => {
    const board = boardOf([4, 0, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    expect(applyMove("mancala", board, "a", 1)).toEqual({ ok: false, reason: "That pit's empty." });
    expect(applyMove("mancala", board, "a", 8)).toEqual({ ok: false, reason: "That isn't your pit." });
    expect(applyMove("mancala", board, "a", A_STORE)).toEqual({ ok: false, reason: "That isn't your pit." });
    expect(applyMove("mancala", board, "a", 14)).toEqual({ ok: false, reason: "That isn't your pit." });
    expect(applyMove("mancala", board, "a", 2.5)).toEqual({ ok: false, reason: "You can't go there." });
    expect(applyMove("mancala", board, "b", 8)).toEqual({ ok: false, reason: "It's not your turn." });
    expect(playMancala([1, 2, 3], 0, 1)).toBeNull();
  });
});

describe("the clock", () => {
  test("sows a random pit with stones for whoever's turn it is, and counts the miss", () => {
    const cells = [0, 0, 3, 0, 1, 0, 10, 4, 4, 4, 4, 4, 4, 10];
    const timed = timeOut("mancala", boardOf(cells), () => 0.99);
    expect(timed).toMatchObject({ why: "played", winner: undefined });
    expect(timed.board.last).toBe(4);
    expect(timed.board.missed).toEqual({ a: 1, b: 0 });
    expect(timeOut("mancala", boardOf(cells), () => 0).board.last).toBe(2);
  });

  test("its move can end the game", () => {
    const cells = empty();
    cells[5] = 1;
    cells[A_STORE] = 30;
    cells[12] = 1;
    cells[B_STORE] = 16;
    expect(timeOut("mancala", boardOf(cells), () => 0)).toMatchObject({ winner: "a", why: "played" });
    const stuck = empty();
    stuck[A_STORE] = 10;
    stuck[B_STORE] = 10;
    stuck[9] = 1;
    expect(timeOut("mancala", boardOf(stuck), () => 0)).toMatchObject({ winner: "draw", why: "played" });
    expect(timeOut("mancala", boardOf(stuck.map((n, i) => (i === B_STORE ? 4 : n))), () => 0).winner).toBe("a");
    expect(timeOut("mancala", boardOf(stuck.map((n, i) => (i === A_STORE ? 4 : n))), () => 0).winner).toBe("b");
  });
});

describe("Bot", () => {
  const noSlip = () => 0.99;

  test("plays Mancala", () => {
    expect(hasCafeBot("mancala")).toBe(true);
    expect(cafeBotMove("mancala", newBoard("mancala"), "a", noSlip)).not.toBeNull();
  });

  test("always sows a legal pit, and none when there isn't one", () => {
    let board = newBoard("mancala");
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    let winner: string | undefined;
    for (let turn = 0; turn < 200 && winner === undefined; turn++) {
      const move = cafeBotMove("mancala", board, board.turn, random);
      expect(move).not.toBeNull();
      const result = ok(applyMove("mancala", board, board.turn, move!));
      board = result.board;
      winner = result.winner;
    }
    expect(winner).toBeDefined();
    expect(total(board.cells)).toBe(48);
    expect(mancalaBotMove(empty(), 1)).toBeNull();
  });

  test("takes an extra turn when it can", () => {
    expect(mancalaBotMove(mancalaStart(), 1, noSlip)).toBe(2);
  });

  test("takes a capture over a plain move", () => {
    const cells = empty();
    cells[0] = 1;
    cells[4] = 3;
    cells[opposite(1)] = 6;
    cells[9] = 1;
    expect(mancalaBotMove(cells, 1, noSlip)).toBe(0);
  });

  test("now and then takes its second choice, so it can be beaten", () => {
    // One tie-break roll per pit, then the roll for a slip.
    const rolls = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, MANCALA_BOT_SLIP / 2];
    expect(mancalaBotMove(mancalaStart(), 1, () => rolls.shift() ?? 0.5)).not.toBe(2);
  });
});

describe("the last sowing", () => {
  test("is played again from the board before it, and only when it leads to the board shown", () => {
    const { board } = ok(applyMove("mancala", newBoard("mancala"), "a", 2));
    expect(lastSowing(board)).toMatchObject({ mover: 1, again: true, path: [3, 4, 5, 6] });
    const { board: theirs } = ok(applyMove("mancala", board, "a", 5));
    const { board: next } = ok(applyMove("mancala", theirs, "b", 7));
    expect(lastSowing(next)?.mover).toBe(2);
    expect(lastSowing(newBoard("mancala"))).toBeNull();
    expect(lastSowing({ ...board, cells: mancalaStart() })).toBeNull();
  });
});
