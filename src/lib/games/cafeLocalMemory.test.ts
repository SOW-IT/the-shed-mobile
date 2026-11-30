import { describe, expect, test } from "vitest";
import { CAFE_BOT_NAME } from "../../../shared/cafeGames";
import { MEMORY_CARDS } from "../../../shared/cafeMemory";
import { BOT_THINK_MS, botsTurn, botWaitMs, DEFAULT_NAMES, localMemoryWords, localTurnWords, MEMORY_BOT_NAME, playBot, playLocal, previewGame, rematchLocal, shownNames, startLocal } from "./cafeLocal";
import { MEMORY_PEEK_MS, mismatchShown } from "./cafePick";

// Pairs side by side: cards 0 and 1 are picture 1, 2 and 3 picture 2, and so on.
const PAIRED = Array.from({ length: MEMORY_CARDS }, (_, i) => Math.floor(i / 2) + 1);

describe("Memory Match offline", () => {
  test("a game deals its own cards, face down, and a rematch deals again", () => {
    const game = startLocal("memoryMatch");
    expect(game.layout).toHaveLength(MEMORY_CARDS);
    expect(game.board.cells.every((card) => card === 0)).toBe(true);
    expect(game.seen?.every((card) => card === 0)).toBe(true);
    expect(rematchLocal(startLocal("memoryMatch", "a", "b", PAIRED)).layout).not.toEqual(PAIRED);
    expect(startLocal("reversi").layout).toBeUndefined();
  });

  test("turning cards over plays on the deal and remembers what was shown", () => {
    const game = startLocal("memoryMatch", "a", undefined, PAIRED);
    const first = playLocal(game, 0);
    expect(first.board.cells[0]).toBe(1);
    expect(first.board.turn).toBe("a");
    const pair = playLocal(first, 1);
    expect(pair.board).toMatchObject({ turn: "a", flipped: [0, 1], faces: [1, 1] });
    const missed = playLocal(playLocal(pair, 2), 4);
    expect(missed.board.turn).toBe("b");
    expect(mismatchShown(missed.board)).toBe(true);
    expect(mismatchShown(pair.board)).toBe(false);
    expect([missed.seen?.[2], missed.seen?.[4]]).toEqual([2, 3]);
    expect(playLocal(missed, 0)).toBe(missed);
  });

  test("says when a pair was found, or two didn't match, and nothing otherwise", () => {
    const pair = previewGame("memory-pair")!;
    expect(localMemoryWords(pair, shownNames(pair, DEFAULT_NAMES))).toBe("You found a pair: go again.");
    expect(localMemoryWords({ ...pair, bot: undefined }, DEFAULT_NAMES)).toBe("Player 1 found a pair and goes again.");
    const miss = previewGame("memory-miss")!;
    expect(localMemoryWords(miss, DEFAULT_NAMES)).toBe("Player 1: no match.");
    expect(localMemoryWords({ ...miss, bot: "b" }, DEFAULT_NAMES)).toBe("No match.");
    expect(localMemoryWords(previewGame("memory")!, DEFAULT_NAMES)).toBeNull();
    expect(localMemoryWords(previewGame("memory-end")!, DEFAULT_NAMES)).toBeNull();
    expect(localMemoryWords(previewGame("mancala")!, DEFAULT_NAMES)).toBeNull();
  });

  test("each preview opens on a reachable board, with nobody waiting on the Bot", () => {
    expect(previewGame("memory")).toMatchObject({ kind: "memoryMatch", winner: null, board: { turn: "a" } });
    expect(previewGame("memory")!.board.cells.filter((card, i) => card !== 0 && previewGame("memory")!.board.boxes[i] === 0)).toHaveLength(1);
    expect(previewGame("memory-end")).toMatchObject({ bot: "b", winner: "b" });
    for (const name of ["memory", "memory-pair", "memory-miss", "memory-end"]) expect(botsTurn(previewGame(name)!)).toBe(false);
  });

  test("the opponent is called Bot, and it waits for two that didn't match to turn back", () => {
    const game = startLocal("memoryMatch", "a", "b", PAIRED);
    const names = shownNames(game, DEFAULT_NAMES);
    expect(names.b).toBe(MEMORY_BOT_NAME);
    expect(shownNames({ bot: "b", kind: "reversi" }, DEFAULT_NAMES).b).toBe(CAFE_BOT_NAME);
    const missed = playLocal(playLocal(game, 0), 2);
    expect(localTurnWords(missed, names)).toBe("Bot's turn");
    expect(botWaitMs(missed, false)).toBe(BOT_THINK_MS + MEMORY_PEEK_MS);
    expect(botWaitMs(missed, true)).toBe(BOT_THINK_MS + MEMORY_PEEK_MS);
    expect(botWaitMs(playLocal(missed, 3), false)).toBe(BOT_THINK_MS);
  });

  test("the Bot plays a whole game to the end against itself", () => {
    let game = startLocal("memoryMatch", "a", "b");
    let random = 7;
    const next = () => {
      random = (random * 9301 + 49297) % 233280;
      return random / 233280;
    };
    for (let turns = 0; turns < 400 && game.winner === null; turns++) {
      game = botsTurn(game) ? playBot(game, next) : { ...playBot({ ...game, bot: game.board.turn }, next), bot: "b" };
    }
    expect(game.winner).not.toBeNull();
    expect(game.board.cells.every((card) => card !== 0)).toBe(true);
  });
});
