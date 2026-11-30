import { describe, expect, test } from "vitest";
import { cafeBotMove, hasCafeBot } from "./cafeBots";
import { applyMove, CAFE_GAME_ORDER, CAFE_GAMES, cafeScore, halfTurn, isCafeGameKind, newBoard, timeOut, type CafeBoard, type MoveResult, type Winner } from "./cafeGames";
import { dealMemory, faceDown, flipMemory, isLayout, MEMORY_BOT_RECALL, MEMORY_CARDS, MEMORY_PICTURES, memoryBotMove, memoryStart, openCard, pairsOf, rememberFlip } from "./cafeMemory";

// Pairs side by side: cards 0 and 1 are picture 1, 2 and 3 picture 2, and so on.
const PAIRED = Array.from({ length: MEMORY_CARDS }, (_, i) => Math.floor(i / 2) + 1);

const ok = (result: MoveResult) => {
  if (!result.ok) throw new Error(result.reason);
  return result;
};

const flips = (moves: number[], layout: readonly number[] = PAIRED, board: CafeBoard = newBoard("memoryMatch")) => {
  let current: { board: CafeBoard; winner?: Winner } = { board };
  for (const move of moves) current = ok(applyMove("memoryMatch", current.board, current.board.turn, move, layout));
  return current;
};

/** Takes every pair in order, `a` taking the first `aPairs` and then missing once so `b` takes the rest. */
const playOut = (aPairs: number) => {
  const moves: number[] = [];
  for (let pair = 0; pair < aPairs; pair++) moves.push(pair * 2, pair * 2 + 1);
  if (aPairs < MEMORY_CARDS / 2) moves.push(aPairs * 2, MEMORY_CARDS - 1);
  for (let pair = aPairs; pair < MEMORY_CARDS / 2; pair++) moves.push(pair * 2, pair * 2 + 1);
  return flips(moves);
};

describe("the deal", () => {
  test("twelve pictures, each on exactly two of the 24 cards, shuffled", () => {
    expect(MEMORY_PICTURES).toHaveLength(MEMORY_CARDS / 2);
    expect(new Set(MEMORY_PICTURES.map((p) => p.emoji)).size).toBe(MEMORY_CARDS / 2);
    const layout = dealMemory();
    expect(isLayout(layout)).toBe(true);
    for (let picture = 1; picture <= MEMORY_CARDS / 2; picture++) expect(layout.filter((card) => card === picture)).toHaveLength(2);
    expect(dealMemory(() => 0)).not.toEqual(dealMemory(() => 0.99));
  });

  test("the board starts all face down, nobody's pairs, and shows nothing of the deal", () => {
    const board = newBoard("memoryMatch");
    expect(board.cells).toEqual(memoryStart());
    expect(board.boxes).toEqual(memoryStart());
    expect(faceDown(board.cells)).toHaveLength(MEMORY_CARDS);
    expect(board.turn).toBe("a");
    expect(isCafeGameKind("memoryMatch")).toBe(true);
    expect(CAFE_GAMES.memoryMatch.label).toBe("Memory Match");
  });

  test("is offered at the tables, last, and against the bot", () => {
    expect(CAFE_GAME_ORDER.at(-1)).toBe("memoryMatch");
    expect(hasCafeBot("memoryMatch")).toBe(true);
  });

  test("a layout must be 24 cards of pictures 1 to 12", () => {
    expect(isLayout(undefined)).toBe(false);
    expect(isLayout(PAIRED.slice(1))).toBe(false);
    expect(isLayout(PAIRED.map((card) => card - 1))).toBe(false);
    expect(flipMemory(memoryStart(), memoryStart(), [1, 2], 0, 1)).toBeNull();
  });
});

describe("a turn", () => {
  test("the first card turns face up and waits, the clock still running, and it's still your go", () => {
    const { board, winner } = flips([5]);
    expect(winner).toBeUndefined();
    expect(board.cells[5]).toBe(PAIRED[5]);
    expect(faceDown(board.cells)).toHaveLength(MEMORY_CARDS - 1);
    expect(openCard(board.cells, board.boxes)).toBe(5);
    expect(halfTurn("memoryMatch", board)).toBe(true);
    expect(halfTurn("reversi", board)).toBe(false);
    expect(board).toMatchObject({ turn: "a", last: 5 });
    expect(board.flipped).toBeUndefined();
  });

  test("a match stays face up, scores a pair, and keeps the turn", () => {
    const { board } = flips([2, 3]);
    expect(board.cells[2]).toBe(2);
    expect(board.cells[3]).toBe(2);
    expect(board.boxes[2]).toBe(1);
    expect(board.boxes[3]).toBe(1);
    expect(board).toMatchObject({ turn: "a", flipped: [2, 3], faces: [2, 2] });
    expect(openCard(board.cells, board.boxes)).toBeNull();
    expect(halfTurn("memoryMatch", board)).toBe(false);
    expect([cafeScore("memoryMatch", board, "a"), cafeScore("memoryMatch", board, "b")]).toEqual([1, 0]);
  });

  test("a mismatch turns both back, says what they were, and passes the turn", () => {
    const { board } = flips([0, 2]);
    expect(board.cells).toEqual(memoryStart());
    expect(board.boxes).toEqual(memoryStart());
    expect(board).toMatchObject({ turn: "b", last: 2, flipped: [0, 2], faces: [1, 2] });
  });

  test("the next turn's first card clears the last pair's note", () => {
    const { board } = flips([0, 2, 4]);
    expect(board.flipped).toBeUndefined();
    expect(board.faces).toBeUndefined();
    expect(board.turn).toBe("b");
  });

  test("a face-up card, a card off the grid, the wrong player and a missing deal are turned away", () => {
    const { board } = flips([0, 1]);
    expect(applyMove("memoryMatch", board, "a", 0, PAIRED)).toEqual({ ok: false, reason: "That card's face up already." });
    const open = flips([4]).board;
    expect(applyMove("memoryMatch", open, "a", 4, PAIRED)).toEqual({ ok: false, reason: "That card's face up already." });
    expect(applyMove("memoryMatch", board, "a", MEMORY_CARDS, PAIRED)).toEqual({ ok: false, reason: "You can't go there." });
    expect(applyMove("memoryMatch", board, "a", -1, PAIRED)).toEqual({ ok: false, reason: "You can't go there." });
    expect(applyMove("memoryMatch", board, "a", 2.5, PAIRED)).toEqual({ ok: false, reason: "You can't go there." });
    expect(applyMove("memoryMatch", board, "b", 2, PAIRED)).toEqual({ ok: false, reason: "It's not your turn." });
    expect(applyMove("memoryMatch", board, "a", 2)).toEqual({ ok: false, reason: "Those cards aren't dealt." });
    expect(applyMove("memoryMatch", board, "a", 2, [1, 1])).toEqual({ ok: false, reason: "Those cards aren't dealt." });
  });
});

describe("the end", () => {
  test("taking the last pair ends it, and most pairs wins", () => {
    const won = playOut(7);
    expect(won.winner).toBe("a");
    expect([pairsOf(won.board.boxes, 1), pairsOf(won.board.boxes, 2)]).toEqual([7, 5]);
    expect(faceDown(won.board.cells)).toEqual([]);
    expect(playOut(3).winner).toBe("b");
  });

  test("six pairs each is a draw", () => {
    const drawn = playOut(6);
    expect(drawn.winner).toBe("draw");
    expect([cafeScore("memoryMatch", drawn.board, "a"), cafeScore("memoryMatch", drawn.board, "b")]).toEqual([6, 6]);
  });
});

describe("running out of time", () => {
  test("turns over two random face-down cards and scores them as played", () => {
    const picks = [0, 0.99];
    let i = 0;
    const timed = timeOut("memoryMatch", newBoard("memoryMatch"), () => picks[i++ % picks.length], PAIRED);
    expect(timed.why).toBe("played");
    expect(timed.winner).toBeUndefined();
    expect(timed.board).toMatchObject({ turn: "b", flipped: [0, MEMORY_CARDS - 1], missed: { a: 1, b: 0 } });
    expect(timed.board.cells).toEqual(memoryStart());
  });

  test("turns over only the second card when the first is already up, and a match keeps the turn", () => {
    const open = flips([0]).board;
    const timed = timeOut("memoryMatch", open, () => 0, PAIRED);
    expect(timed.board).toMatchObject({ turn: "a", flipped: [0, 1], faces: [1, 1], missed: { a: 1, b: 0 } });
    expect(pairsOf(timed.board.boxes, 1)).toBe(1);
  });

  test("the last pair by the clock ends the game on pairs", () => {
    const moves: number[] = [];
    for (let pair = 0; pair < MEMORY_CARDS / 2 - 1; pair++) moves.push(pair * 2, pair * 2 + 1);
    const timed = timeOut("memoryMatch", flips(moves).board, () => 0, PAIRED);
    expect(timed.winner).toBe("a");
    expect(faceDown(timed.board.cells)).toEqual([]);
  });

  test("a missing deal or a board with nothing face down settles on pairs instead of breaking", () => {
    expect(timeOut("memoryMatch", newBoard("memoryMatch"), () => 0)).toMatchObject({ winner: "draw", why: "played" });
    const done = playOut(6).board;
    expect(timeOut("memoryMatch", done, () => 0, PAIRED)).toMatchObject({ winner: "draw", why: "played" });
  });
});

describe("what's been seen", () => {
  test("remembers each card turned over, including two that turned back", () => {
    const first = flips([4]).board;
    const seen = rememberFlip(undefined, first);
    expect(seen[4]).toBe(PAIRED[4]);
    expect(seen.filter((card) => card !== 0)).toHaveLength(1);
    const missed = flips([4, 7]).board;
    const after = rememberFlip(seen, missed);
    expect([after[4], after[7]]).toEqual([PAIRED[4], PAIRED[7]]);
    expect(rememberFlip(after, newBoard("memoryMatch"))).toEqual(after);
  });
});

describe("the bot", () => {
  const remembers = () => 0;
  const forgets = () => 0.99;

  test("takes a pair it remembers both halves of, then its partner", () => {
    const seen = memoryStart();
    seen[0] = 1;
    seen[1] = 1;
    seen[5] = 3;
    const board = newBoard("memoryMatch");
    expect(memoryBotMove(board.cells, board.boxes, seen, remembers)).toBe(0);
    expect(cafeBotMove("memoryMatch", board, "b", remembers, seen)).toBe(0);
    const open = flips([0], PAIRED, { ...board, turn: "b" }).board;
    expect(memoryBotMove(open.cells, open.boxes, seen, remembers)).toBe(1);
  });

  test("turns over a card nobody has seen when it remembers nothing useful", () => {
    const seen = memoryStart();
    seen[0] = 1;
    seen[5] = 3;
    const board = newBoard("memoryMatch");
    const pick = memoryBotMove(board.cells, board.boxes, seen, remembers)!;
    expect([0, 5]).not.toContain(pick);
    const open = flips([2]).board;
    expect(memoryBotMove(open.cells, open.boxes, seen, remembers)).not.toBe(2);
  });

  test("its memory slips: forgetting, it misses a pair it once saw", () => {
    expect(MEMORY_BOT_RECALL).toBeGreaterThan(0);
    expect(MEMORY_BOT_RECALL).toBeLessThan(1);
    const seen = memoryStart();
    seen[0] = 1;
    seen[1] = 1;
    const board = newBoard("memoryMatch");
    expect([0, 1]).not.toContain(memoryBotMove(board.cells, board.boxes, seen, forgets));
  });

  test("with every card seen and forgotten it still picks a face-down card; with none down it has no move", () => {
    const board = flips([0, 1]).board;
    const pick = memoryBotMove(board.cells, board.boxes, PAIRED, forgets)!;
    expect(board.cells[pick]).toBe(0);
    expect(memoryBotMove(board.cells, board.boxes, undefined, forgets)).not.toBeNull();
    const done = playOut(6).board;
    expect(memoryBotMove(done.cells, done.boxes, PAIRED, remembers)).toBeNull();
  });
});
