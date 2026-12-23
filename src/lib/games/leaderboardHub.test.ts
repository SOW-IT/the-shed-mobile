import { describe, expect, test } from "vitest";
import { GAME_IDS } from "../../../shared/games";
import { bestFigures, coinsWaiting, logoScrollX, placeFor, placeLine } from "./leaderboardHub";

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

test("Beat's row shows your best place on any song, and its card the place of your highest score", () => {
  const songs = [
    { game: "beat-garden" as const, score: 9_000, rank: 4 },
    { game: "beat-metro" as const, score: 7_000, rank: 1 },
    { game: "beat-beach" as const, score: 9_000, rank: 2 },
  ];
  expect(placeLine(songs, "beat", 100)).toBe("You: 1st");
  expect(bestFigures(9_000, songs, "beat")).toEqual({ best: "9,000", place: "2nd" });
});

describe("a game's best on the Games list", () => {
  test("carries your place when the best shown is the one on the board", () => {
    expect(bestFigures(4_210, places, "runner")).toEqual({ best: (4_210).toLocaleString(), place: "3rd" });
    expect(bestFigures(4_000, places, "runner")).toEqual({ best: (4_000).toLocaleString(), place: "3rd" });
  });

  test("leaves the place off for a better run not on the board yet, an uncounted place, or no place", () => {
    expect(bestFigures(5_000, places, "runner")).toEqual({ best: (5_000).toLocaleString(), place: null });
    expect(bestFigures(90, places, "hop")).toEqual({ best: "90", place: null });
    expect(bestFigures(70, places, "shooter")).toEqual({ best: "70", place: null });
    expect(bestFigures(70, undefined, "runner")).toEqual({ best: "70", place: null });
    expect(bestFigures(70, null, "runner")).toEqual({ best: "70", place: null });
  });

  test("is nothing before you've a best", () => {
    expect(bestFigures(0, places, "runner")).toBeNull();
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

describe("the row of game logos", () => {
  const [size, gap, pad] = [44, 4, 8];
  const content = pad * 2 + GAME_IDS.length * size + (GAME_IDS.length - 1) * gap;
  test("doesn't scroll when every logo fits", () => {
    for (const game of GAME_IDS) expect(logoScrollX(game, content + 100, size, gap, pad)).toBe(0);
  });
  test("keeps the first at the start and the last at the end when they don't fit", () => {
    expect(logoScrollX(GAME_IDS[0], 100, size, gap, pad)).toBe(0);
    expect(logoScrollX(GAME_IDS[GAME_IDS.length - 1], 100, size, gap, pad)).toBe(content - 100);
  });
  test("puts a middle game's logo in the middle of the row", () => {
    const game = GAME_IDS[2];
    const x = logoScrollX(game, 100, size, gap, pad);
    expect(x + 50).toBe(pad + 2 * (size + gap) + size / 2);
  });
});
