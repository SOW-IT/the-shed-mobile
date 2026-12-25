import { describe, expect, test } from "vitest";
import { applyMove, CAFE_GAME_ORDER, newBoard, type CafeBoard, type CafeGameKind, type Side } from "../cafeGames";
import { CAFE_BOT_NAME, cafeBotMove, hasCafeBot } from ".";
import { bestOrSlip, pickOf } from "./common";
import { boxesClosedBy } from "./dotsAndBoxes";
import { FIVE_BOT_SLIP, fiveWinAt } from "./fiveInARow";
import { FOUR_BOT_DEPTH, FOUR_BOT_SLIP, fourColumnScores, fourWinAt } from "./fourInARow";
import { TIC_TAC_TOE_BOT_SLIP, ticTacToeWinAt } from "./ticTacToe";

const seeded = (seed: number) => {
  let state = seed % 2147483647 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
};

type Player = "bot" | "random";

/** Any move the rules take, picked at random. */
const randomMove = (kind: CafeGameKind, board: CafeBoard, random: () => number) => {
  // A Quarti move is one of sixteen pieces on one of the squares.
  const tries = Array.from({ length: board.cells.length * (kind === "alike" ? 16 : 1) }, (_, i) => i).sort(() => random() - 0.5);
  return tries.find((move) => applyMove(kind, board, board.turn, move).ok) ?? null;
};

// One whole game; fails the test on any move the rules refuse, or a game
// that doesn't end. Returns the winner, and adds each position the bot moved
// from, with how long it took (in ms), to `times`.
type Timed = { board: CafeBoard; ms: number };
const playOut = (kind: CafeGameKind, players: Record<Side, Player>, random: () => number, times: Timed[] = []) => {
  const turn: Side = random() < 0.5 ? "a" : "b";
  let board: CafeBoard = { ...newBoard(kind), turn };
  // No game here lasts longer than this many moves.
  const limit = kind === "mancala" ? 400 : board.cells.length + 1;
  for (let moves = 0; moves < limit; moves++) {
    const side = board.turn;
    let move: number | null;
    if (players[side] === "bot") {
      const start = performance.now();
      move = cafeBotMove(kind, board, side, random);
      times.push({ board, ms: performance.now() - start });
    } else move = randomMove(kind, board, random);
    if (move === null) throw new Error(`${kind}: ${side} had no move on a live board`);
    const result = applyMove(kind, board, side, move);
    if (!result.ok) throw new Error(`${kind}: the bot's ${move} was refused (${result.reason})`);
    board = result.board;
    if (result.winner !== undefined) return result.winner;
  }
  throw new Error(`${kind}: the game didn't end in ${limit} moves`);
};

// Bot seems to think for 0.7 s (BOT_THINK_MS), then works out its move, so
// that must be quick on a slow phone too, which runs this about ten times
// slower than a laptop. Its slowest moves (Tic-tac-toe's second, Four in a
// Row's middle game) take about 2 ms on a laptop, so 20 to 40 ms on a slow
// phone. Coverage slows them about fivefold, hence the room: 50 ms here. CI
// runs them without it, by their tag (vitest.config.ts). The slowest positions
// met are timed again, the best of five, so a test runner busy with other
// files doesn't count.
const BUDGET_MS = 50;
const timeAgain = (kind: CafeGameKind, board: CafeBoard) =>
  Math.min(
    ...Array.from({ length: 5 }, () => {
      const start = performance.now();
      cafeBotMove(kind, board, board.turn, () => 0.5);
      return performance.now() - start;
    })
  );

// Games against a random player, and against itself: fewer for the big
// boards, which take longer each. A long timeout, as a busy machine running
// the whole suite with coverage can take several times as long.
// The games played out here, and how many of each. Memory Match isn't one:
// its moves need the hidden deal, so its bot is tested in cafeMemory.test.ts.
const GAMES = { fourInARow: 150, ticTacToe: 300, dotsAndBoxes: 200, fiveInARow: 100, reversi: 100, mancala: 200, alike: 200 } satisfies Partial<Record<CafeGameKind, number>>;
const PLAYED = Object.keys(GAMES) as (keyof typeof GAMES)[];
const LONG_MS = 120_000;

const slowestMove = (kind: CafeGameKind, times: Timed[]) =>
  Math.max(
    ...times
      .sort((p, q) => q.ms - p.ms)
      .slice(0, 10)
      .map(({ board }) => timeAgain(kind, board))
  );

describe("Bot", () => {
  test("is called Bot, and plays every Café table game", () => {
    expect(CAFE_BOT_NAME).toBe("Bot");
    for (const kind of CAFE_GAME_ORDER) expect(hasCafeBot(kind)).toBe(true);
  });

  test.each(PLAYED)("%s: a game against a random player ends, with no move refused", (kind) => {
    expect(() => playOut(kind, { a: "bot", b: "random" }, seeded(7))).not.toThrow();
  });

  for (const kind of PLAYED) {
    describe(kind, () => {
      test(
        "against a random player: always moves legally, finishes, wins most games, inside the time budget",
        { timeout: LONG_MS, tags: ["simulation"] },
        () => {
          const random = seeded(kind.length * 7919);
          let botWins = 0;
          const times: Timed[] = [];
          for (let game = 0; game < GAMES[kind]; game++) {
            const botSide: Side = game % 2 === 0 ? "a" : "b";
            const players: Record<Side, Player> = botSide === "a" ? { a: "bot", b: "random" } : { a: "random", b: "bot" };
            if (playOut(kind, players, random, times) === botSide) botWins++;
          }
          // Worth beating: it wins most games against someone playing at random.
          expect(botWins / GAMES[kind]).toBeGreaterThan(kind === "ticTacToe" ? 0.6 : 0.8);
          expect(slowestMove(kind, times)).toBeLessThan(BUDGET_MS);
        }
      );

      test(
        "against itself: always moves legally and finishes, inside the time budget",
        { timeout: LONG_MS, tags: ["simulation"] },
        () => {
          const random = seeded(kind.length * 104729);
          const times: Timed[] = [];
          for (let game = 0; game < GAMES[kind] / 2; game++) playOut(kind, { a: "bot", b: "bot" }, random, times);
          expect(slowestMove(kind, times)).toBeLessThan(BUDGET_MS);
        }
      );
    });
  }

  test("has no move on a finished board", () => {
    for (const kind of ["fourInARow", "ticTacToe", "dotsAndBoxes", "fiveInARow"] as const) {
      const board = newBoard(kind);
      expect(cafeBotMove(kind, { ...board, cells: board.cells.map((_, i) => 1 + (i % 2)) }, "a")).toBeNull();
    }
  });
});

describe("picking among moves", () => {
  test("takes the best, now and then the second, but never one that loses at once", () => {
    const moves = [
      { move: 1, score: 5 },
      { move: 2, score: 9 },
      { move: 3, score: -100 },
    ];
    expect(bestOrSlip(moves, 0.2, () => 0.5)).toBe(2);
    expect(bestOrSlip(moves, 0.2, () => 0.1)).toBe(1);
    expect(bestOrSlip(moves.slice(1), 0.2, () => 0.1, -50)).toBe(2);
    expect(bestOrSlip([], 0.2, () => 0.1)).toBeNull();
    expect(pickOf([1, 2, 3], () => 0.9999)).toBe(3);
  });
});

const noSlip = () => 0.99;
const boardOf = (kind: CafeGameKind, marks: Record<number, 1 | 2>, turn: Side): CafeBoard => {
  const board = newBoard(kind);
  const cells = [...board.cells];
  for (const [index, mark] of Object.entries(marks)) cells[Number(index)] = mark;
  return { ...board, cells, turn };
};

describe("Tic-tac-toe", () => {
  const board = (marks: Record<number, 1 | 2>, turn: Side) => boardOf("ticTacToe", marks, turn);

  test("takes a win, before blocking one", () => {
    const both = { 0: 1, 1: 1, 3: 2, 4: 2 } as const;
    expect(cafeBotMove("ticTacToe", board(both, "a"), "a", noSlip)).toBe(2);
    expect(cafeBotMove("ticTacToe", board(both, "b"), "b", noSlip)).toBe(5);
    expect(ticTacToeWinAt(newBoard("ticTacToe").cells, 1)).toBeNull();
  });

  test("blocks a win, even when it would otherwise slip", () => {
    expect(cafeBotMove("ticTacToe", board({ 0: 1, 1: 1, 4: 2 }, "b"), "b", () => 0)).toBe(2);
  });

  test("answers a corner with the centre, the only reply that doesn't lose", () => {
    expect(cafeBotMove("ticTacToe", board({ 0: 1 }, "b"), "b", noSlip)).toBe(4);
  });

  test("opens in the centre or a corner, and now and then plays any square instead of the best", () => {
    expect([0, 2, 4, 6, 8]).toContain(cafeBotMove("ticTacToe", newBoard("ticTacToe"), "a", noSlip));
    const rolls = [TIC_TAC_TOE_BOT_SLIP / 2, 0];
    expect(cafeBotMove("ticTacToe", board({ 0: 1 }, "b"), "b", () => rolls.shift() ?? 0)).toBe(1);
  });
});

describe("Four in a Row", () => {
  // Row 5 is the bottom.
  const at = (col: number, row: number) => row * 7 + col;
  const board = (marks: Record<number, 1 | 2>, turn: Side) => boardOf("fourInARow", marks, turn);
  const three = { [at(0, 5)]: 1, [at(1, 5)]: 1, [at(2, 5)]: 1, [at(0, 4)]: 2, [at(1, 4)]: 2 } as const;

  test("takes a win, and blocks one", () => {
    expect(cafeBotMove("fourInARow", board(three, "a"), "a", noSlip)).toBe(3);
    expect(cafeBotMove("fourInARow", board(three, "b"), "b", () => 0)).toBe(3);
    expect(fourWinAt(newBoard("fourInARow").cells, 1)).toBeNull();
  });

  test("won't drop a disc under the other player's winning square", () => {
    // Red has three across row 4, open at both ends; columns 0 and 4 are
    // empty below them, so a yellow disc there lets red win on top of it.
    const marks = { [at(1, 5)]: 2, [at(2, 5)]: 1, [at(3, 5)]: 2, [at(1, 4)]: 1, [at(2, 4)]: 1, [at(3, 4)]: 1, [at(6, 5)]: 2, [at(6, 4)]: 2, [at(6, 3)]: 1 } as const;
    for (let seed = 1; seed <= 20; seed++) expect([0, 4]).not.toContain(cafeBotMove("fourInARow", board(marks, "b"), "b", seeded(seed)));
  });

  test("looks a few discs ahead, and now and then takes its second-best column", () => {
    expect(FOUR_BOT_DEPTH).toBeGreaterThanOrEqual(4);
    const best = cafeBotMove("fourInARow", newBoard("fourInARow"), "a", noSlip);
    expect(best).toBe(3);
    // Every roll under FOUR_BOT_SLIP, so it slips.
    expect(cafeBotMove("fourInARow", newBoard("fourInARow"), "a", () => FOUR_BOT_SLIP / 2)).not.toBe(3);
  });

  test("its best and second-best columns are the best two of a full search", () => {
    // The search cuts columns short once they can't beat the second best;
    // what it picks must still be what searching every column in full gives.
    let checked = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const random = seeded(seed);
      let position = newBoard("fourInARow");
      for (let moves = 4 + (seed % 17); moves > 0; moves--) {
        const result = applyMove("fourInARow", position, position.turn, randomMove("fourInARow", position, random) ?? 0);
        if (!result.ok || result.winner !== undefined) break;
        position = result.board;
      }
      const mark = position.turn === "a" ? 1 : 2;
      if (fourWinAt(position.cells, 1) !== null || fourWinAt(position.cells, 2) !== null) continue;
      const scores = fourColumnScores(position.cells, mark);
      const ranked = scores.filter((score): score is number => score !== null).sort((p, q) => q - p);
      if (ranked.length < 2) continue;
      const scoreOf = (column: number | null) => (column === null ? null : scores[column]);
      expect(scoreOf(cafeBotMove("fourInARow", position, position.turn, noSlip))).toBe(ranked[0]);
      // A slip takes the second best, unless that loses at once.
      const slipped = scoreOf(cafeBotMove("fourInARow", position, position.turn, seeded(seed * 31)));
      const slipTo = cafeBotMove("fourInARow", position, position.turn, () => 0);
      expect([ranked[0], ranked[1]]).toContain(slipped);
      expect(scoreOf(slipTo)).toBe(ranked[1] > -50_000 ? ranked[1] : ranked[0]);
      checked++;
    }
    expect(checked).toBeGreaterThan(50);
  });
});

describe("Five in a Row", () => {
  const at = (col: number, row: number) => row * 13 + col;
  const board = (marks: Record<number, 1 | 2>, turn: Side) => boardOf("fiveInARow", marks, turn);
  const four = { [at(2, 3)]: 1, [at(3, 3)]: 1, [at(4, 3)]: 1, [at(5, 3)]: 1, [at(9, 9)]: 2, [at(10, 9)]: 2, [at(9, 10)]: 2 } as const;

  test("starts in the middle", () => {
    expect(cafeBotMove("fiveInARow", newBoard("fiveInARow"), "a", noSlip)).toBe(at(6, 6));
  });

  test("takes a win, and blocks one", () => {
    expect([at(1, 3), at(6, 3)]).toContain(cafeBotMove("fiveInARow", board(four, "a"), "a", noSlip));
    expect([at(1, 3), at(6, 3)]).toContain(cafeBotMove("fiveInARow", board(four, "b"), "b", () => 0));
    expect(fiveWinAt(board({ [at(6, 6)]: 1 }, "a").cells, 1)).toBeNull();
  });

  test("blocks an open three", () => {
    const marks = { [at(4, 6)]: 1, [at(5, 6)]: 1, [at(6, 6)]: 1, [at(0, 0)]: 2 } as const;
    expect([at(3, 6), at(7, 6)]).toContain(cafeBotMove("fiveInARow", board(marks, "b"), "b", noSlip));
  });

  test("now and then takes its second-best square", () => {
    const marks = { [at(4, 6)]: 1, [at(5, 6)]: 1, [at(6, 6)]: 1, [at(0, 0)]: 2 } as const;
    let slipped = 0;
    for (let seed = 1; seed <= 200; seed++) if (![at(3, 6), at(7, 6)].includes(cafeBotMove("fiveInARow", board(marks, "b"), "b", seeded(seed))!)) slipped++;
    expect(FIVE_BOT_SLIP).toBeGreaterThan(0);
    expect(slipped).toBeLessThan(200 * FIVE_BOT_SLIP * 2);
  });
});

describe("Dots and Boxes", () => {
  // Box 0's sides are lines 0 (top), 4 (bottom), 20 (left) and 21 (right).
  const board = (lines: number[]) => boardOf("dotsAndBoxes", Object.fromEntries(lines.map((line) => [line, 1])), "b");

  test("closes a box when it can", () => {
    expect(cafeBotMove("dotsAndBoxes", board([0, 4, 20]), "b", noSlip)).toBe(21);
    expect(boxesClosedBy(board([0, 4, 20]).cells, 21)).toBe(1);
  });

  test("won't draw a box's third side while there's another line", () => {
    for (let seed = 1; seed <= 50; seed++) expect([20, 21]).not.toContain(cafeBotMove("dotsAndBoxes", board([0, 4]), "b", seeded(seed)));
  });

  test("when every line gives boxes away, gives the fewest", () => {
    // Every top and bottom drawn: each row is a corridor of four boxes, and
    // any line hands over its row, but only its row.
    const corridors = board(Array.from({ length: 20 }, (_, i) => i));
    const move = cafeBotMove("dotsAndBoxes", corridors, "b", noSlip)!;
    let next = applyMove("dotsAndBoxes", corridors, "b", move);
    let taken = 0;
    while (next.ok && next.board.turn === "a" && taken < 16) {
      const close = next.board.cells.findIndex((cell, line) => cell === 0 && boxesClosedBy(next.ok ? next.board.cells : [], line) > 0);
      if (close === -1) break;
      next = applyMove("dotsAndBoxes", next.board, "a", close);
      taken++;
    }
    expect(taken).toBe(4);
  });
});
