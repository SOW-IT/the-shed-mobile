import { describe, expect, test } from "vitest";
import { applyMove, CAFE_GAME_ORDER, CAFE_GAMES, cafeScore, newBoard, timeOut, type CafeBoard, type Side } from "./cafeGames";
import { cafeBotMove, hasCafeBot } from "./cafeBots";
import {
  carriesOf,
  carryBoard,
  carrySquares,
  dropOn,
  finishCarry,
  flatsOnTop,
  mostCarried,
  moveEnds,
  ownerOf,
  packStack,
  packStoneMove,
  pickUp,
  playStones,
  readStoneMove,
  stackOf,
  stoneColour,
  stepFrom,
  stoneMoves,
  stonePath,
  STONES_EACH,
  STONES_QUIET_LIMIT,
  STONES_SQUARES,
  stonesBotMove,
  stonesLeft,
  stonesOpening,
  stonePlacedFor,
  stonesRefusal,
  stonesWhy,
  type StoneDirection,
  type StoneKind,
  type StoneMark,
} from "./cafeStones";

const seeded = (seed: number) => {
  let state = seed % 2147483647 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
};

const [AWAY, RIGHT, NEARER, LEFT] = [0, 1, 2, 3] as const;

/**
 * A stack in letters, bottom first: "a" and "b" are the two players' flat
 * stones, and the top one can be "A" or "B" (standing), or "x" or "y" (a's
 * or b's capstone).
 */
const stack = (letters: string) => {
  const owners = [...letters].map((letter): StoneMark => ("aAx".includes(letter) ? 1 : 2));
  const last = letters.at(-1) ?? "";
  return packStack({ owners, top: "AB".includes(last) && last !== "" ? "standing" : "xy".includes(last) && last !== "" ? "cap" : "flat" });
};
const letters = (cell: number) => {
  const { owners, top } = stackOf(cell);
  return owners.map((owner, i) => (i < owners.length - 1 || top === "flat" ? "ab" : top === "standing" ? "AB" : "xy")[owner - 1]).join("");
};
/** A board with these stacks on it, by square. */
const board = (stacks: Record<number, string>) => Array.from({ length: STONES_SQUARES }, (_, square) => stack(stacks[square] ?? ""));
const place = (square: number, kind: StoneKind = "flat") => packStoneMove({ type: "place", square, kind });
const slide = (from: number, direction: StoneDirection, ...drops: number[]) => packStoneMove({ type: "slide", from, direction, drops });
const after = (cells: readonly number[], move: number, mark: StoneMark = 1, quiet = 0) => playStones(cells, quiet, move, mark);
const at = (cells: readonly number[] | undefined, ...squares: number[]) => squares.map((square) => letters(cells?.[square] ?? -1));
/** A stone each, out of the way. */
const BEGUN = { 20: "b", 24: "a" };

describe("the board", () => {
  test("is called Tac, is offered at the tables and against Bot, and shows no running score", () => {
    expect(CAFE_GAMES.stones.label).toBe("Tac");
    expect(CAFE_GAME_ORDER).toContain("stones");
    expect(hasCafeBot("stones")).toBe(true);
    expect(newBoard("stones").cells).toEqual(board({}));
    expect(cafeScore("stones", newBoard("stones"), "a")).toBeNull();
  });

  test("a square's number holds its whole stack, up to the tallest there can be", () => {
    for (const each of ["", "a", "b", "A", "B", "x", "y", "ab", "bbaA", "aby"]) expect(letters(stack(each))).toBe(each);
    const tallest = `${"ab".repeat(STONES_EACH)}x`;
    expect(Number.isSafeInteger(stack(tallest))).toBe(true);
    expect(letters(stack(tallest))).toBe(tallest);
    expect(ownerOf(stackOf(0))).toBeUndefined();
  });

  test("the first player's stones are clay and the second's slate", () => {
    expect((["a", "b"] as const).map(stoneColour)).toEqual(["clay", "slate"]);
  });

  test("every move has its own number, and nothing else reads as one", () => {
    const cells = board({ ...BEGUN, 12: "abbaax" });
    const moves = stoneMoves(cells, 1);
    expect(new Set(moves).size).toBe(moves.length);
    for (const move of moves) {
      const read = readStoneMove(move);
      expect(read && packStoneMove(read)).toBe(move);
    }
    for (const bad of [-1, 0.5, Number.NaN, 75, slide(12, RIGHT, 0, 1), slide(12, RIGHT, 1, 1, 1, 1, 1)]) expect(readStoneMove(bad)).toBeNull();
    expect(moveEnds(place(7, "cap"))).toBe(7);
    expect(moveEnds(slide(12, AWAY, 2, 1))).toBe(2);
    expect(moveEnds(-1)).toBeUndefined();
  });

  test("squares meet along their edges and stop at the side", () => {
    expect([AWAY, RIGHT, NEARER, LEFT].map((way) => stepFrom(0, way))).toEqual([null, 1, 5, null]);
    expect([AWAY, RIGHT, NEARER, LEFT].map((way) => stepFrom(24, way))).toEqual([19, null, null, 23]);
  });
});

describe("placing", () => {
  test("each player's first go places a flat stone of the other's, whoever goes first", () => {
    const empty = board({});
    for (const [mark, other] of [[1, "b"], [2, "a"]] as const) {
      expect(stonesOpening(empty, mark)).toBe(true);
      expect(stonePlacedFor(empty, mark)).toBe(mark === 1 ? 2 : 1);
      expect(at(after(empty, place(3), mark)?.cells, 3)).toEqual([other]);
      expect(after(empty, place(3, "standing"), mark)).toBeNull();
      expect(after(empty, place(3, "cap"), mark)).toBeNull();
      expect(stoneMoves(empty, mark)).toEqual(Array.from({ length: STONES_SQUARES }, (_, square) => place(square)));
    }
    // Player 1 has put down one of 2's: 2 now puts down one of 1's, and can't move "their" stone yet.
    const one = after(empty, place(3))?.cells ?? [];
    expect(stonesOpening(one, 2)).toBe(true);
    expect(after(one, slide(3, RIGHT, 1), 2)).toBeNull();
    expect(after(one, place(4, "standing"), 2)).toBeNull();
    expect(after(one, place(3), 2)).toBeNull();
    expect(stoneMoves(one, 2)).toHaveLength(STONES_SQUARES - 1);
    const two = after(one, place(4), 2)?.cells ?? [];
    expect(at(two, 3, 4)).toEqual(["b", "a"]);
    // The stones came out of their owners' supplies.
    expect(stonesLeft(two, 1)).toEqual({ stones: STONES_EACH - 1, cap: 1 });
    expect(stonesLeft(two, 2)).toEqual({ stones: STONES_EACH - 1, cap: 1 });
  });

  test("from the third go, your own piece in any of the three ways, and you can move it", () => {
    const two = board({ 3: "b", 4: "a" });
    for (const mark of [1, 2] as const) expect(stonesOpening(two, mark)).toBe(false);
    for (const [mark, pieces] of [[1, ["a", "A", "x"]], [2, ["b", "B", "y"]]] as const) {
      (["flat", "standing", "cap"] as const).forEach((kind, i) => expect(at(after(two, place(12, kind), mark)?.cells, 12)).toEqual([pieces[i]]));
    }
    expect(at(after(two, slide(4, LEFT, 1))?.cells, 3, 4)).toEqual(["ba", ""]);
    expect(stonePlacedFor(two, 1)).toBe(1);
  });

  test("a game begun before the opening, with the first player's own stone down, carries on as it was", () => {
    const old = board({ 3: "a" });
    expect(stonesOpening(old, 2)).toBe(false);
    expect(at(after(old, place(4, "standing"), 2)?.cells, 4)).toEqual(["B"]);
  });

  test("a game begun when first goes placed the other player's stone can still be played out", () => {
    // One go in, the only stone is the second player's; two in, they have one each.
    for (const [cells, turn] of [[board({ 3: "b" }), "b"], [board({ 3: "b", 4: "a" }), "a"]] as const) {
      const random = seeded(7);
      let now: CafeBoard = { ...newBoard("stones"), cells, turn, last: place(3) };
      let ended = false;
      for (let moves = 0; moves < 1500 && !ended; moves++) {
        const result = applyMove("stones", now, now.turn, cafeBotMove("stones", now, now.turn, random) ?? -1);
        if (!result.ok) throw new Error(result.reason);
        ended = result.winner !== undefined;
        now = result.board;
      }
      expect(ended).toBe(true);
    }
  });

  test("on an empty square only, whatever the piece", () => {
    const cells = board(BEGUN);
    expect(at(after(cells, place(0, "flat"))?.cells, 0)).toEqual(["a"]);
    expect(at(after(cells, place(0, "standing"), 2)?.cells, 0)).toEqual(["B"]);
    expect(at(after(cells, place(0, "cap"))?.cells, 0)).toEqual(["x"]);
    for (const kind of ["flat", "standing", "cap"] as const) for (const square of [20, 24]) expect(after(cells, place(square, kind))).toBeNull();
  });

  test("21 stones and one capstone each", () => {
    expect(stonesLeft(board({}), 1)).toEqual({ stones: 21, cap: 1 });
    const cells = board({ 0: "aaaaabA", 1: "x", 2: "bby" });
    expect(stonesLeft(cells, 1)).toEqual({ stones: 15, cap: 0 });
    expect(stonesLeft(cells, 2)).toEqual({ stones: 18, cap: 0 });
    expect(after(cells, place(9, "cap"))).toBeNull();
    const out = board({ 0: "a".repeat(21), 4: "b" });
    expect(after(out, place(9))).toBeNull();
    expect(after(out, place(9, "standing"))).toBeNull();
    // The capstone is the last piece, so it ends the game too.
    expect(after(out, place(9, "cap"))?.winner).toBe(0);
  });
});

describe("moving a stack", () => {
  test("the bottom pieces drop first, at least one on each square, and the rest stay behind", () => {
    const cells = board({ ...BEGUN, 10: "baabba", 11: "b" });
    const played = after(cells, slide(10, RIGHT, 2, 1, 1));
    expect(at(played?.cells, 10, 11, 12, 13)).toEqual(["ba", "bab", "b", "a"]);
    expect(at(after(cells, slide(10, RIGHT, 5))?.cells, 10, 11)).toEqual(["b", "baabba"]);
  });

  test("five pieces at most, however tall it is", () => {
    const cells = board({ ...BEGUN, 12: "aaaaaaa" });
    expect(mostCarried(stackOf(cells[12]))).toBe(5);
    expect(after(cells, slide(12, RIGHT, 5))).not.toBeNull();
    expect(after(cells, slide(12, RIGHT, 3, 3))).toBeNull();
    expect(after(board({ ...BEGUN, 12: "aa" }), slide(12, RIGHT, 3))).toBeNull();
  });

  test("only a stack with your piece on top, and never off the board", () => {
    const cells = board({ ...BEGUN, 12: "aab", 4: "aa" });
    expect(after(cells, slide(12, RIGHT, 1))).toBeNull();
    expect(after(cells, slide(12, RIGHT, 1), 2)).not.toBeNull();
    expect(after(cells, slide(0, RIGHT, 1))).toBeNull();
    expect(after(cells, slide(4, RIGHT, 1))).toBeNull();
    expect(after(cells, slide(4, AWAY, 1))).toBeNull();
  });

  test("nothing goes onto a standing stone or a capstone", () => {
    for (const blocker of ["A", "B", "x", "y", "aB", "by"]) {
      const cells = board({ ...BEGUN, 10: "aa", 11: "b", 12: blocker });
      expect(after(cells, slide(10, RIGHT, 1, 1))).toBeNull();
      expect(after(cells, slide(10, RIGHT, 2))).not.toBeNull();
    }
    expect(after(board({ ...BEGUN, 10: "A", 11: "B" }), slide(10, RIGHT, 1))).toBeNull();
  });

  test("a standing stone or capstone moves like any other, and stays as it is", () => {
    const cells = board({ ...BEGUN, 10: "bA", 15: "bbx" });
    expect(at(after(cells, slide(10, RIGHT, 1, 1))?.cells, 10, 11, 12)).toEqual(["", "b", "A"]);
    expect(at(after(cells, slide(15, RIGHT, 1, 1, 1))?.cells, 16, 17, 18)).toEqual(["b", "b", "x"]);
  });

  test("a capstone by itself flattens a standing stone, either player's, as the last step", () => {
    for (const [wall, flat] of [["B", "b"], ["A", "a"], ["bA", "ba"]]) {
      const cells = board({ ...BEGUN, 10: "abx", 12: wall });
      expect(at(after(cells, slide(10, RIGHT, 2, 1))?.cells, 11, 12)).toEqual(["ab", `${flat}x`]);
      expect(after(cells, slide(10, RIGHT, 1, 2))).toBeNull();
      expect(after(cells, slide(10, RIGHT, 1, 1, 1))).toBeNull();
    }
    expect(at(after(board({ ...BEGUN, 10: "x", 11: "B" }), slide(10, RIGHT, 1))?.cells, 11)).toEqual(["bx"]);
    expect(after(board({ ...BEGUN, 10: "x", 11: "y" }), slide(10, RIGHT, 1))).toBeNull();
  });
});

describe("the winning path", () => {
  const ROW = { ...BEGUN, 5: "a", 6: "ba", 7: "x", 8: "a" };

  test("flat stones and the capstone, on top, from one side to the other", () => {
    const won = after(board(ROW), place(9));
    expect(won).toMatchObject({ winner: 1, path: [5, 6, 7, 8, 9] });
    expect(stonesWhy(won?.cells ?? [], won?.path)).toBe("path");
    expect(after(board({ 2: "b", 7: "b", 12: "b", 17: "b", 0: "a" }), place(22), 2)).toMatchObject({ winner: 2, path: [2, 7, 12, 17, 22] });
  });

  test("it can bend, but not join at corners", () => {
    const bent = { 0: "a", 1: "a", 6: "a", 11: "a", 12: "a", 13: "a", 8: "a", 24: "b" };
    expect(after(board(bent), place(9))).toMatchObject({ winner: 1, path: [0, 1, 6, 11, 12, 13, 8, 9] });
    expect(after(board({ 0: "a", 6: "a", 12: "a", 18: "a", 4: "b" }), place(24))?.winner).toBeUndefined();
  });

  test("a standing stone isn't part of one, nor is a stone under the other player's", () => {
    expect(after(board(ROW), place(9, "standing"))?.winner).toBeUndefined();
    expect(after(board(ROW), place(9, "cap"))).toBeNull();
    expect(after(board({ ...ROW, 6: "ab" }), place(9))?.winner).toBeUndefined();
  });

  test("moving a stack can finish one", () => {
    expect(after(board({ ...BEGUN, 0: "a", 1: "a", 9: "bbaaa" }), slide(9, AWAY, 1))?.winner).toBeUndefined();
    expect(after(board({ 0: "a", 1: "a", 24: "b", 4: "baaa" }), slide(4, LEFT, 1, 1))).toMatchObject({ winner: 1, path: [0, 1, 2, 3, 4] });
  });

  test("a move that finishes one for each is the mover's win, and one that only finishes theirs is theirs", () => {
    // Moving a's stone off 12 uncovers b's, which joins b's row; it lands on 7 and joins a's.
    const both = { 10: "b", 11: "b", 12: "ba", 13: "b", 14: "b", 5: "a", 6: "a", 8: "a", 9: "a" };
    expect(after(board(both), slide(12, AWAY, 1))).toMatchObject({ winner: 1, path: [5, 6, 7, 8, 9] });
    expect(after(board({ ...both, 9: "" }), slide(12, AWAY, 1))).toMatchObject({ winner: 2, path: [10, 11, 12, 13, 14] });
    expect(stonePath(board(both), 1)).toBeNull();
  });
});

describe("a game with no path", () => {
  /** Every square but the last, with no path for either. */
  const nearlyFull = (corner: string) => {
    const rows = ["abAba", "bAbab", "AbaBb", "babaB", "bBab"];
    return board(Object.fromEntries([...rows.join("")].map((each, square) => [square, square === 0 ? corner : each])));
  };

  test("a full board goes to whoever has more flat stones on top", () => {
    const cells = nearlyFull("a");
    expect([flatsOnTop(cells, 1), flatsOnTop(cells, 2)]).toEqual([7, 11]);
    expect(after(cells, place(23))).toBeNull();
    const filled = after(cells, place(24, "standing"), 2);
    expect(filled?.path).toBeUndefined();
    expect(stonesWhy(filled?.cells ?? [], undefined)).toBe("full");
    expect(filled?.winner).toBe(2);
    // Standing stones, capstones and buried stones don't count.
    expect(flatsOnTop(board({ 0: "aaB", 1: "A", 2: "x", 3: "bba", 4: "a" }), 1)).toBe(2);
  });

  test("the same number each is a draw", () => {
    const counts = (cells: readonly number[]) => flatsOnTop(cells, 1) - flatsOnTop(cells, 2);
    const cells = nearlyFull("a").map((cell, square) => ([1, 3, 5, 7].includes(square) ? stack("A") : cell));
    expect(counts(cells)).toBe(0);
    expect(after(cells, place(24, "standing"), 2)?.winner).toBe(0);
  });

  test("placing your last piece ends it as well, for either player", () => {
    const cells = board({ 0: `${"b".repeat(20)}a`, 2: "y" });
    const last = after(cells, place(9, "standing"), 1);
    expect(last?.winner).toBeUndefined();
    const out = board({ 0: "b".repeat(20), 2: "y", 4: "a", 9: "a" });
    const played = after(out, place(12), 2);
    expect(stonesLeft(played?.cells ?? [], 2)).toEqual({ stones: 0, cap: 0 });
    expect(played?.winner).toBe(0);
    expect(stonesWhy(played?.cells ?? [], undefined)).toBe("placed");
    expect(after(board({ 0: "a".repeat(20), 2: "x", 4: "b" }), place(12))).toMatchObject({ winner: 1 });
  });

  test(`${STONES_QUIET_LIMIT} moves in a row with nothing placed ends it, and placing starts the count again`, () => {
    const cells = board({ ...BEGUN, 12: "a" });
    const nearly = after(cells, slide(12, AWAY, 1), 1, STONES_QUIET_LIMIT - 2);
    expect(nearly).toMatchObject({ quiet: STONES_QUIET_LIMIT - 1 });
    expect(nearly?.winner).toBeUndefined();
    const ended = after(cells, slide(12, AWAY, 1), 1, STONES_QUIET_LIMIT - 1);
    expect(ended).toMatchObject({ quiet: STONES_QUIET_LIMIT, winner: 1 });
    expect(stonesWhy(ended?.cells ?? [], undefined, ended?.quiet)).toBe("quiet");
    expect(after(cells, place(0), 1, STONES_QUIET_LIMIT - 1)).toMatchObject({ quiet: 0 });
    expect(stonesWhy(cells, undefined)).toBeNull();
  });
});

describe("at the table", () => {
  const play = (from: CafeBoard, ...moves: number[]) =>
    moves.reduce((now, move) => {
      const result = applyMove("stones", now, now.turn, move);
      if (!result.ok) throw new Error(result.reason);
      return result.board;
    }, from);

  test("turns alternate, and the board remembers the last move and the board before it", () => {
    const one = play(newBoard("stones"), place(0));
    expect(one).toMatchObject({ turn: "b", last: place(0), quiet: 0, before: board({}) });
    expect(applyMove("stones", one, "a", place(5))).toEqual({ ok: false, reason: "It's not your turn." });
    // a's first go put down b's stone on 0, and b's put down a's on 24.
    const moved = play(one, place(24), place(12), slide(0, RIGHT, 1));
    expect(moved).toMatchObject({ turn: "a", quiet: 1, last: slide(0, RIGHT, 1) });
  });

  test("a path ends the game, with its squares in `line`; a count can be a draw", () => {
    const start = { ...newBoard("stones"), cells: board({ ...BEGUN, 0: "a", 1: "a", 2: "a", 3: "a" }) };
    expect(applyMove("stones", start, "a", place(4))).toMatchObject({ ok: true, winner: "a", board: { line: [0, 1, 2, 3, 4] } });
    const even = { ...newBoard("stones"), cells: board({ 0: "a", 24: "b" }), quiet: STONES_QUIET_LIMIT - 1 };
    expect(applyMove("stones", even, "a", slide(0, RIGHT, 1))).toMatchObject({ ok: true, winner: "draw" });
  });

  test("a refused move says why", () => {
    const why = (cells: number[], move: number, mark: StoneMark = 1) => stonesRefusal(cells, move, mark);
    const cells = board({ ...BEGUN, 10: "a", 11: "B", 15: "x" });
    expect(why(board({ 0: "b", 1: "a" }), slide(0, RIGHT, 1))).toBe("That stack isn't yours.");
    expect(why(board({}), slide(0, RIGHT, 1))).toBe("First, place a flat stone for the other player.");
    expect(why(board({}), place(0, "cap"))).toBe("Your first stone is the other player's, and it lies flat.");
    expect(why(board({ 0: "b" }), place(0), 2)).toBe("You can't go there.");
    expect(why(board({ 0: "b" }), slide(0, RIGHT, 1), 2)).toBe("First, place a flat stone for the other player.");
    expect(applyMove("stones", newBoard("stones"), "a", place(0, "standing"))).toEqual({ ok: false, reason: "Your first stone is the other player's, and it lies flat." });
    expect(why(cells, 75)).toBe("You can't go there.");
    expect(why(cells, place(10))).toBe("You can't go there.");
    expect(why(cells, place(0, "cap"))).toBe("You have none of those left.");
    expect(why(cells, slide(10, RIGHT, 1))).toBe("That stack can't go there.");
    expect(why(cells, slide(11, RIGHT, 1))).toBe("That stack isn't yours.");
    expect(applyMove("stones", { ...newBoard("stones"), cells }, "a", slide(10, RIGHT, 1))).toEqual({ ok: false, reason: "That stack can't go there." });
    expect(playStones([], 0, place(0), 1)).toBeNull();
  });

  test("when the clock runs out it makes a random move that the rules allow, and can end the game", () => {
    const random = seeded(12);
    let now = newBoard("stones");
    for (let turn = 0; turn < 60; turn++) {
      const side = now.turn;
      const timed = timeOut("stones", now, random);
      expect(timed.why).toBe("played");
      expect(applyMove("stones", now, side, timed.board.last ?? -1)).toMatchObject({ ok: true, board: { cells: timed.board.cells } });
      expect(timed.board.missed[side]).toBe(now.missed[side] + 1);
      if (timed.winner !== undefined) break;
      now = timed.board;
    }
    // The clock keeps the opening too: each player's first go puts down a flat stone of the other's.
    for (let seed = 1; seed < 10; seed++) {
      const first = timeOut("stones", newBoard("stones"), seeded(seed)).board;
      expect(first.cells.filter((cell) => cell !== 0)).toEqual([stack("b")]);
      const second = timeOut("stones", first, seeded(seed + 1)).board;
      expect(second.cells.filter((cell) => cell !== 0 && cell !== stack("b"))).toEqual([stack("a")]);
    }
    const last = { ...newBoard("stones"), cells: board({ 0: "a", 24: "b" }), quiet: STONES_QUIET_LIMIT - 1 };
    expect(timeOut("stones", last, () => 0.9999).winner).toBeDefined();
    const full = { ...newBoard("stones"), cells: board(Object.fromEntries(Array.from({ length: 25 }, (_, square) => [square, "B"]))) };
    expect(timeOut("stones", full)).toEqual({ board: full, winner: "draw", why: "played" });
  });
});

describe("picking up a stack and dropping it a tap at a time", () => {
  const cells = board({ ...BEGUN, 12: "babx", 13: "b", 14: "B", 7: "y" });
  const carry = (held: number, ...taps: number[]) =>
    taps.reduce<ReturnType<typeof pickUp>>((now, square) => now && dropOn(cells, now, square), pickUp(cells, 12, held));

  test("as many as there are, up to five", () => {
    expect(pickUp(cells, 12, 4)).toEqual({ from: 12, held: 4, drops: [] });
    for (const held of [0, 5]) expect(pickUp(cells, 12, held)).toBeNull();
    expect(pickUp(cells, 0, 1)).toBeNull();
  });

  test("only the squares it can go to are offered: then the one it's over, and the next along", () => {
    const squares = (held: number, ...taps: number[]) => {
      const now = carry(held, ...taps);
      return now && carrySquares(cells, now);
    };
    expect(squares(3)).toEqual([13, 17, 11]);
    expect(squares(3, 13)).toEqual([13]);
    // Down to the capstone by itself, so it can go on and flatten the standing stone.
    expect(squares(3, 13, 13)).toEqual([13, 14]);
    expect(squares(3, 13, 13, 14)).toEqual([]);
    expect(squares(2, 11)).toEqual([11, 10]);
    expect(carry(3, 7)).toBeNull();
    expect(carry(3, 13, 12)).toBeNull();
  });

  test("the move it makes is the one that was tapped out, and what's still held drops where it is", () => {
    const finished = (held: number, ...taps: number[]) => {
      const now = carry(held, ...taps);
      return now && finishCarry(now);
    };
    expect(finished(3)).toBeNull();
    expect(finished(3, 13)).toBe(slide(12, RIGHT, 3));
    expect(finished(3, 13, 13, 14)).toBe(slide(12, RIGHT, 2, 1));
    expect(finished(3, 11, 10)).toBe(slide(12, LEFT, 1, 2));
  });

  test("it shows what has been dropped and what's still up", () => {
    const shown = (held: number, ...taps: number[]) => {
      const now = carry(held, ...taps);
      const { cells: on, held: up, at: over } = carryBoard(cells, now ?? { from: 0, held: 0, drops: [] });
      return { on: at(on, 12, 13, 14), up: letters(packStack(up)), over };
    };
    expect(shown(3)).toEqual({ on: ["b", "b", "B"], up: "abx", over: 12 });
    expect(shown(3, 13)).toEqual({ on: ["b", "ba", "B"], up: "bx", over: 13 });
    expect(shown(3, 13, 13, 14)).toEqual({ on: ["b", "bab", "bx"], up: "", over: 14 });
  });

  test("a move already made can be shown again a square at a time, and ends as the rules have it", () => {
    expect(carriesOf(place(4))).toEqual([]);
    const steps = carriesOf(slide(12, RIGHT, 2, 1));
    expect(steps).toEqual([
      { from: 12, held: 3, drops: [] },
      { from: 12, held: 1, direction: RIGHT, drops: [2] },
    ]);
    for (const move of stoneMoves(cells, 1)) {
      const read = readStoneMove(move);
      if (read?.type !== "slide") continue;
      const whole = { from: read.from, held: 0, direction: read.direction, drops: read.drops };
      expect(carryBoard(cells, whole).cells).toEqual(after(cells, move)?.cells);
    }
  });
});

describe("Bot", () => {
  const bot = (cells: readonly number[], mark: StoneMark, random: () => number) => {
    const move = stonesBotMove(cells, mark, random);
    if (move === null) throw new Error("no move");
    const played = after(cells, move, mark);
    if (!played) throw new Error(`refused ${move}`);
    return { move, played };
  };

  test("opens with a flat stone of the other player's, whoever goes first", () => {
    for (let seed = 1; seed < 20; seed++) {
      expect(at(bot(board({}), 1, seeded(seed)).played.cells, ...Array.from({ length: STONES_SQUARES }, (_, square) => square)).filter(Boolean)).toEqual(["b"]);
      expect(at(bot(board({}), 2, seeded(seed)).played.cells, ...Array.from({ length: STONES_SQUARES }, (_, square) => square)).filter(Boolean)).toEqual(["a"]);
      const second = bot(board({ 12: "b" }), 2, seeded(seed)).played.cells;
      expect(second.filter((cell) => cell === stack("a"))).toHaveLength(1);
      expect(second[12]).toBe(stack("b"));
    }
  });

  test("always takes a path in one, by placing or by moving a stack", () => {
    for (let seed = 1; seed <= 40; seed++) {
      expect(bot(board({ ...BEGUN, 10: "b", 11: "b", 12: "b", 13: "b" }), 2, seeded(seed)).played).toMatchObject({ winner: 2 });
      expect(bot(board({ 0: "a", 10: "b", 11: "b", 14: "aabbb" }), 2, seeded(seed)).played).toMatchObject({ winner: 2 });
    }
  });

  test("always blocks a path you could finish by placing one stone", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { played } = bot(board({ 20: "b", 22: "b", 5: "a", 6: "a", 7: "a", 8: "a" }), 2, seeded(seed));
      const wins = stoneMoves(played.cells, 1).filter((move) => readStoneMove(move)?.type === "place" && after(played.cells, move)?.winner === 1);
      expect(wins).toEqual([]);
    }
  });

  test("usually, but not always, sees that a stack could be moved to finish one", () => {
    const cells = board({ 22: "b", 23: "b", 20: "b", 0: "a", 1: "a", 4: "baaaa" });
    let missed = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { played } = bot(cells, 2, seeded(seed * 7919));
      if (stoneMoves(played.cells, 1).some((move) => after(played.cells, move)?.winner === 1)) missed++;
    }
    expect(missed).toBeGreaterThan(0);
    expect(missed).toBeLessThan(100);
  });

  test("makes its best of a board where every move loses, and has none on a full one", () => {
    // a can finish the top row from either end of it or down the left side.
    const lost = board({ 24: "b", 1: "a", 2: "a", 3: "a", 5: "a", 10: "a", 15: "a", 9: "a", 14: "a", 19: "a" });
    expect(bot(lost, 2, () => 0.99).move).toBeGreaterThanOrEqual(0);
    expect(stonesBotMove(board(Object.fromEntries(Array.from({ length: 25 }, (_, square) => [square, "A"]))), 2)).toBeNull();
  });

  // Whole games: 300 in all. Bot's every move has to be one the rules take.
  const playOut = (players: Record<Side, "bot" | "random">, random: () => number, seen: CafeBoard[] = []) => {
    let now = newBoard("stones");
    for (let moves = 0; moves < 1500; moves++) {
      if (players[now.turn] === "bot") seen.push(now);
      const open = stoneMoves(now.cells, now.turn === "a" ? 1 : 2);
      const move = players[now.turn] === "bot" ? cafeBotMove("stones", now, now.turn, random) : open[Math.floor(random() * open.length)];
      const result = applyMove("stones", now, now.turn, move ?? -1);
      if (!result.ok) throw new Error(`${move} was refused: ${result.reason}`);
      if (result.winner !== undefined) return result.winner;
      now = result.board;
    }
    throw new Error("the game didn't end");
  };

  test("beats someone playing at random, and never makes an illegal move", { timeout: 120_000, tags: ["simulation"] }, () => {
    const random = seeded(4242);
    let wins = 0;
    for (let game = 0; game < 200; game++) {
      const side: Side = game % 2 === 0 ? "a" : "b";
      if (playOut(side === "a" ? { a: "bot", b: "random" } : { a: "random", b: "bot" }, random) === side) wins++;
    }
    expect(wins).toBeGreaterThan(180);
  });

  test("finishes every game against itself, and thinks quickly", { timeout: 120_000, tags: ["simulation"] }, () => {
    const random = seeded(99);
    const seen: CafeBoard[] = [];
    for (let game = 0; game < 100; game++) playOut({ a: "bot", b: "bot" }, random, seen);
    // The positions with most to look through, timed at their best of five so a busy machine doesn't count.
    const busiest = seen
      .map((now) => ({ now, moves: stoneMoves(now.cells, now.turn === "a" ? 1 : 2).length }))
      .sort((p, q) => q.moves - p.moves)
      .slice(0, 10);
    for (const { now } of busiest) {
      const times = Array.from({ length: 5 }, () => {
        const start = performance.now();
        cafeBotMove("stones", now, now.turn, () => 0.5);
        return performance.now() - start;
      });
      expect(Math.min(...times)).toBeLessThan(50);
    }
  });

  test("random games finish too", () => {
    const random = seeded(31);
    for (let game = 0; game < 50; game++) expect(["a", "b", "draw"]).toContain(playOut({ a: "random", b: "random" }, random));
  });
});
