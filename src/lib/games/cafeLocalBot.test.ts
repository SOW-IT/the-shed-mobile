import { describe, expect, test } from "vitest";
import { alikeOwner, alikePlace } from "../../../shared/cafeAlike";
import { CAFE_BOT_NAME } from "../../../shared/cafeBots";
import { newBoard } from "../../../shared/cafeGames";
import { lastSowing } from "../../../shared/cafeMancala";
import { packStoneMove, stackOf } from "../../../shared/cafeStones";
import { BOT_THINK_MS, botsTurn, botWaitMs, CAFE_PREVIEWS, DEFAULT_NAMES, localPassWords, localSowWords, localTurnWords, playBot, playLocal, previewGame, rematchLocal, shownNames, startLocal } from "./cafeLocal";

describe("playing the bot offline", () => {
  test("a bot game knows whose go is the bot's, and the bot plays a legal move then", () => {
    const game = startLocal("reversi", "a", "b");
    expect(botsTurn(game)).toBe(false);
    expect(playBot(game)).toBe(game);
    const mine = playLocal(game, 19);
    expect(botsTurn(mine)).toBe(true);
    const theirs = playBot(mine, () => 0.99);
    expect(theirs.board.turn).toBe("a");
    expect(theirs.board.cells.filter((cell) => cell === 2).length).toBeGreaterThan(1);
    expect(botsTurn(startLocal("reversi"))).toBe(false);
  });

  test("Bot plays every game offline, and replies on its go", () => {
    for (const [kind, first] of [
      ["fourInARow", 3],
      ["ticTacToe", 4],
      ["dotsAndBoxes", 0],
      ["fiveInARow", 84],
    ] as const) {
      const mine = playLocal(startLocal(kind, "a", "b"), first);
      expect(botsTurn(mine)).toBe(true);
      const theirs = playBot(mine);
      expect(theirs.board.cells.filter((cell) => cell === 2)).toHaveLength(1);
      expect(botsTurn(theirs)).toBe(false);
    }
  });

  test("a rematch keeps the bot, and the other side starts, so the bot can open", () => {
    const rematch = rematchLocal(startLocal("reversi", "a", "b"));
    expect(rematch).toMatchObject({ bot: "b", starter: "b" });
    expect(botsTurn(rematch)).toBe(true);
    expect(rematchLocal(startLocal("reversi")).bot).toBeUndefined();
  });

  test("the bot's side shows the bot's name, and your turn says so", () => {
    expect(shownNames({ bot: "b" }, DEFAULT_NAMES)).toEqual({ a: DEFAULT_NAMES.a, b: CAFE_BOT_NAME });
    expect(shownNames(null, DEFAULT_NAMES)).toBe(DEFAULT_NAMES);
    const game = startLocal("reversi", "a", "b");
    const names = shownNames(game, DEFAULT_NAMES);
    expect(localTurnWords(game, names)).toBe("Your turn");
    expect(localTurnWords(playLocal(game, 19), names)).toBe(`${CAFE_BOT_NAME}'s turn`);
    expect(localTurnWords(startLocal("reversi"), DEFAULT_NAMES)).toBe("Player 1's turn");
  });
});

describe("passing offline", () => {
  test("says who had no move and who goes again, and nothing otherwise", () => {
    const game = previewGame("reversi-pass")!;
    const passed = game.board.passed!;
    expect(passed).toBeDefined();
    const other = passed === "a" ? "b" : "a";
    expect(localPassWords(game, DEFAULT_NAMES)).toBe(`${DEFAULT_NAMES[passed]} has no move, so ${DEFAULT_NAMES[other]} goes again.`);
    expect(localPassWords({ ...game, bot: passed }, { ...DEFAULT_NAMES, [passed]: CAFE_BOT_NAME })).toBe(`${CAFE_BOT_NAME} has no move, so you go again.`);
    expect(localPassWords({ ...game, bot: other }, { ...DEFAULT_NAMES, [other]: CAFE_BOT_NAME })).toBe(`You have no move, so ${CAFE_BOT_NAME} goes again.`);
    expect(localPassWords(startLocal("reversi"), DEFAULT_NAMES)).toBeNull();
    expect(localPassWords({ ...game, winner: "a" }, DEFAULT_NAMES)).toBeNull();
  });
});

describe("previews", () => {
  test("each seeded game opens on a reachable board", () => {
    expect(CAFE_PREVIEWS).toEqual([
      "reversi",
      "reversi-bot",
      "reversi-pass",
      "reversi-end",
      "mancala",
      "mancala-again",
      "mancala-capture",
      "mancala-end",
      "fourInARow-bot",
      "ticTacToe-bot",
      "dotsAndBoxes-bot",
      "fiveInARow-bot",
      "memory",
      "memory-pair",
      "memory-miss",
      "memory-end",
      "alike",
      "alike-last",
      "alike-end",
      "alike-draw",
      "stones-opening",
      "stones",
      "stones-stacks",
      "stones-last",
      "stones-end",
      "stones-count",
    ]);
    expect(previewGame("reversi")).toMatchObject({ kind: "reversi", winner: null });
    expect(previewGame("reversi")?.board.flipped?.length).toBeGreaterThan(0);
    expect(previewGame("reversi-bot")).toMatchObject({ bot: "b", winner: null, board: { turn: "a" } });
    expect(previewGame("reversi-end")).toMatchObject({ bot: "b", winner: "a" });
    for (const kind of ["fourInARow", "ticTacToe", "dotsAndBoxes", "fiveInARow"] as const) {
      const game = previewGame(`${kind}-bot`)!;
      expect(game).toMatchObject({ kind, bot: "b", winner: null, board: { turn: "a" } });
      expect(game.board.last).toBeDefined();
    }
    expect(previewGame("chess")).toBeNull();
    expect(previewGame(undefined)).toBeNull();
    expect(previewGame("toString")).toBeNull();
  });
});

describe("Quarti offline", () => {
  test("each preview opens on a reachable board, on your go", () => {
    expect(previewGame("alike")).toMatchObject({ kind: "alike", bot: "b", winner: null, board: { turn: "a" } });
    const last = previewGame("alike-last");
    expect(last).toMatchObject({ winner: null, board: { turn: "a" } });
    if (last) expect(playLocal(last, alikePlace(11, 5)).winner).toBe("a");
    expect(previewGame("alike-end")).toMatchObject({ winner: "a", board: { line: [0, 5, 10, 15] } });
    expect(previewGame("alike-draw")).toMatchObject({ winner: "draw" });
  });

  test("you and Bot place one each, each of your own colour, whoever starts", () => {
    const placed = playLocal(startLocal("alike", "a", "b"), alikePlace(1, 0));
    expect(botsTurn(placed)).toBe(true);
    const replied = playBot(placed, () => 0.5);
    expect(botsTurn(replied)).toBe(false);
    const down = replied.board.cells.filter((piece) => piece !== 0);
    expect(down.map(alikeOwner).sort()).toEqual(["a", "b"]);
    const first = playBot(startLocal("alike", "b", "b"), () => 0.5);
    expect(first.board.cells.filter((piece) => piece !== 0).map(alikeOwner)).toEqual(["b"]);
    expect(botsTurn(first)).toBe(false);
  });
});

describe("Tac offline", () => {
  const heights = (name: string) => previewGame(name)?.board.cells.map((cell) => stackOf(cell).owners.length) ?? [];

  test("each preview opens on a reachable board, on your go", () => {
    for (const name of ["stones", "stones-stacks", "stones-last"]) expect(previewGame(name)).toMatchObject({ kind: "stones", bot: "b", winner: null, board: { turn: "a" } });
    expect(Math.max(...heights("stones-stacks"))).toBe(8);
    const last = previewGame("stones-last");
    const move = packStoneMove({ type: "slide", from: 13, direction: 3, drops: [1, 1, 1] });
    if (last) expect(playLocal(last, move)).toMatchObject({ winner: "a", board: { line: [10, 11, 12, 13, 14] } });
    expect(previewGame("stones-end")).toMatchObject({ winner: "a", board: { line: [10, 11, 12, 13, 14] } });
    const count = previewGame("stones-count");
    expect(count).toMatchObject({ winner: "a" });
    expect(count?.board.line).toBeUndefined();
  });

  test("Bot answers a placed stone, and a rematch starts empty with the other player first", () => {
    expect(previewGame("stones-opening")).toMatchObject({ kind: "stones", bot: "b", winner: null, board: { turn: "a", cells: newBoard("stones").cells } });
    const placed = playLocal(startLocal("stones", "a", "b"), 12);
    expect(stackOf(placed.board.cells[12]).owners).toEqual([2]);
    expect(botsTurn(placed)).toBe(true);
    const answered = playBot(placed, () => 0.5);
    expect(botsTurn(answered)).toBe(false);
    // Each first go put down the other player's stone.
    expect(answered.board.cells.filter((cell) => cell !== 0).map((cell) => stackOf(cell).owners)).toEqual(expect.arrayContaining([[1], [2]]));
    expect(answered.board.cells.filter((cell) => cell !== 0)).toHaveLength(2);
    const ended = previewGame("stones-end");
    if (ended) expect(rematchLocal(ended)).toMatchObject({ winner: null, starter: "b", board: { turn: "b", cells: newBoard("stones").cells } });
  });
});

describe("Mancala offline", () => {
  test("each Mancala preview opens on a reachable board, with nobody waiting on Bot", () => {
    expect(previewGame("mancala")).toMatchObject({ kind: "mancala", winner: null });
    expect(lastSowing(previewGame("mancala-again")!.board)?.again).toBe(true);
    expect(lastSowing(previewGame("mancala-capture")!.board)?.captured).toBeGreaterThan(0);
    expect(previewGame("mancala-end")).toMatchObject({ kind: "mancala", bot: "b", winner: "a", board: { cells: expect.arrayContaining([29, 19]) } });
    for (const name of ["mancala", "mancala-again", "mancala-capture", "mancala-end"]) expect(botsTurn(previewGame(name)!)).toBe(false);
  });

  test("says when the last stone landed in the store, or captured, and nothing otherwise", () => {
    const again = previewGame("mancala-again")!;
    const mover = again.board.turn;
    expect(localSowWords(again, DEFAULT_NAMES)).toBe(`Last stone in ${DEFAULT_NAMES[mover]}'s store: ${DEFAULT_NAMES[mover]} goes again.`);
    expect(localSowWords({ ...again, bot: mover === "a" ? "b" : "a" }, DEFAULT_NAMES)).toBe("Last stone in your store: you go again.");
    expect(localSowWords(previewGame("mancala-capture")!, DEFAULT_NAMES)).toMatch(/^Player [12] captured \d+ stones\.$/);
    expect(localSowWords(previewGame("mancala")!, DEFAULT_NAMES)).toBeNull();
    expect(localSowWords(startLocal("mancala"), DEFAULT_NAMES)).toBeNull();
    expect(localSowWords(previewGame("mancala-end")!, DEFAULT_NAMES)).toBeNull();
    expect(localSowWords(previewGame("reversi")!, DEFAULT_NAMES)).toBeNull();
  });

  test("Bot waits for the stones to finish falling before its go, unless motion is reduced", () => {
    const game = playLocal(startLocal("mancala", "a", "b"), 3);
    expect(botsTurn(game)).toBe(true);
    expect(botWaitMs(game, false)).toBeGreaterThan(BOT_THINK_MS);
    expect(botWaitMs(game, true)).toBe(BOT_THINK_MS);
    expect(botWaitMs(startLocal("reversi", "a", "b"), false)).toBe(BOT_THINK_MS);
    const replied = playBot(game, () => 0.99);
    expect(replied.board.cells.reduce((sum, n) => sum + n, 0)).toBe(48);
    expect(replied.board.last).toBeGreaterThanOrEqual(7);
  });
});
