import { describe, expect, test } from "vitest";
import { GAME_IDS } from "../../../shared/games";
import { bestLine, coinsWaiting, gameBeside, placeFor, placeLine, positionLabel } from "./leaderboardHub";

const places = [
  { game: "runner" as const, score: 4_210, rank: 3 },
  { game: "hop" as const, score: 90, rank: null },
  { game: "flappy" as const, score: 12, rank: 11 },
];

describe("your place on the hub", () => {
  test("is your place in words, or that you've no score yet", () => {
    expect(placeLine(places, "runner", 100)).toBe("You: 3rd");
    expect(placeLine(places, "flappy", 100)).toBe("You: 11th");
    expect(placeLine(places, "shooter", 100)).toBe("No score yet");
  });

  test("past the last place counted, says so rather than a number", () => {
    expect(placeLine(places, "hop", 100)).toBe("You: 100+");
  });

  test("is a placeholder while it loads and nothing signed out", () => {
    expect(placeLine(undefined, "runner", 100)).toBe("…");
    expect(placeLine(null, "runner", 100)).toBeNull();
    expect(placeFor(null, "runner")).toBeNull();
  });
});

describe("a game's best on the Games list", () => {
  test("carries your place when the best shown is the one on the board", () => {
    expect(bestLine(4_210, places, "runner")).toBe(`Best ${(4_210).toLocaleString()} · 3rd`);
    expect(bestLine(4_000, places, "runner")).toBe(`Best ${(4_000).toLocaleString()} · 3rd`);
  });

  test("leaves the place off for a better run not on the board yet, an uncounted place, or no place", () => {
    expect(bestLine(5_000, places, "runner")).toBe(`Best ${(5_000).toLocaleString()}`);
    expect(bestLine(90, places, "hop")).toBe("Best 90");
    expect(bestLine(70, places, "shooter")).toBe("Best 70");
    expect(bestLine(70, undefined, "runner")).toBe("Best 70");
    expect(bestLine(70, null, "runner")).toBe("Best 70");
  });

  test("is nothing before you've a best", () => {
    expect(bestLine(0, places, "runner")).toBeUndefined();
  });
});

describe("a board's coins", () => {
  test("wait for enough players, and say how many there are", () => {
    expect(coinsWaiting(7, 10)).toBe("7 of 10 players");
    expect(coinsWaiting(0, 10)).toBe("0 of 10 players");
  });

  test("say nothing once they pay, or on a board that pays from the first score", () => {
    expect(coinsWaiting(10, 10)).toBeNull();
    expect(coinsWaiting(1, 0)).toBeNull();
  });
});

describe("moving between boards", () => {
  test("steps to the game either side, stopping at the ends, for however many games there are", () => {
    const first = GAME_IDS[0];
    const last = GAME_IDS[GAME_IDS.length - 1];
    expect(gameBeside(first, -1)).toBeNull();
    expect(gameBeside(first, 1)).toBe(GAME_IDS[1]);
    expect(gameBeside(last, 1)).toBeNull();
    expect(gameBeside(last, -1)).toBe(GAME_IDS[GAME_IDS.length - 2]);
  });

  test("says where a board sits among them", () => {
    expect(positionLabel(GAME_IDS[0])).toBe(`1 of ${GAME_IDS.length}`);
    expect(positionLabel(GAME_IDS[2])).toBe(`3 of ${GAME_IDS.length}`);
  });
});
