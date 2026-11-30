import { describe, expect, test } from "vitest";
import { CAFE_BOT_NAME } from "../../../shared/cafeGames";
import { botsTurn, CAFE_PREVIEWS, DEFAULT_NAMES, localPassWords, localTurnWords, playBot, playLocal, previewGame, rematchLocal, shownNames, startLocal } from "./cafeLocal";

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
    expect(CAFE_PREVIEWS).toEqual(["reversi", "reversi-bot", "reversi-pass", "reversi-end"]);
    expect(previewGame("reversi")).toMatchObject({ kind: "reversi", winner: null });
    expect(previewGame("reversi")?.board.flipped?.length).toBeGreaterThan(0);
    expect(previewGame("reversi-bot")).toMatchObject({ bot: "b", winner: null, board: { turn: "a" } });
    expect(previewGame("reversi-end")).toMatchObject({ bot: "b", winner: "a" });
    expect(previewGame("chess")).toBeNull();
    expect(previewGame(undefined)).toBeNull();
    expect(previewGame("toString")).toBeNull();
  });
});
