import { describe, expect, test } from "vitest";
import { boardOf, coinCount, coinDay, coinsForPlace, ordinal, PLACE_COINS, placePayout } from "./coins";
import { SCORES_RESET_AT } from "./games";

describe("a count of coins", () => {
  test("says coin for 1 and coins otherwise", () => {
    expect(coinCount(1)).toBe("1 coin");
    expect(coinCount(2)).toBe("2 coins");
    expect(coinCount(0)).toBe("0 coins");
  });
});

describe("coins for a place", () => {
  test.each([
    [1, 30],
    [2, 20],
    [3, 10],
    [4, 0],
    [500, 0],
  ])("place %i pays %i", (place, coins) => {
    expect(coinsForPlace(place)).toBe(coins);
  });

  test("climbing pays the difference, and a place pays once", () => {
    expect(placePayout(3, 0)).toBe(10);
    expect(placePayout(2, 10)).toBe(10);
    expect(placePayout(1, 20)).toBe(10);
    expect(placePayout(1, 10)).toBe(20);
    expect(placePayout(3, 10)).toBe(0);
    expect(placePayout(2, 30)).toBe(0);
    expect(placePayout(1, 30)).toBe(0);
    expect(placePayout(4, 0)).toBe(0);
  });

  test("a new board pays 10, 20 and 30 in all as you climb from 3rd to 1st", () => {
    let paid = 0;
    const totals = [3, 2, 1].map((place) => (paid += placePayout(place, paid)));
    expect(totals).toEqual([10, 20, 30]);
  });

  // 1st, 2nd and 3rd paid 50, 25 and 10 before 30, 20 and 10. What a board paid
  // then still counts, and nothing is taken back.
  test("paid 50 for 1st under the old amounts: nothing more, and nothing below zero", () => {
    expect(placePayout(1, 50)).toBe(0);
    expect(placePayout(2, 50)).toBe(0);
  });

  test("paid 25 for 2nd under the old amounts: 1st pays 30 less 25", () => {
    expect(placePayout(2, 25)).toBe(0);
    expect(placePayout(1, 25)).toBe(5);
  });

  test("paid 10 for 3rd under the old amounts: 2nd pays 10 more, then 1st 10 more", () => {
    expect(placePayout(2, 10)).toBe(10);
    expect(placePayout(1, 20)).toBe(10);
  });

  test("a board never pays more than 1st place's coins in all", () => {
    let paid = 0;
    for (const place of [3, 2, 3, 1, 2, 1]) paid += placePayout(place, paid);
    expect(paid).toBe(PLACE_COINS[0]);
  });

  test("a game's board is named by its last reset", () => {
    expect(boardOf("flappy")).toBe("flappy:0");
    expect(boardOf("runner")).toBe(`runner:${SCORES_RESET_AT.runner}`);
    expect(boardOf("flappy", 1)).toBe("flappy:0");
    expect(boardOf("flappy", 2)).toBe("flappy:v2:0");
    expect(boardOf("runner", 2)).toBe(`runner:v2:${SCORES_RESET_AT.runner}`);
  });

  test.each([
    [1, "1st"],
    [2, "2nd"],
    [3, "3rd"],
    [4, "4th"],
    [11, "11th"],
    [12, "12th"],
    [21, "21st"],
  ])("place %i is %s", (place, text) => {
    expect(ordinal(place)).toBe(text);
  });

  test("days are Sydney days", () => {
    expect(coinDay(Date.UTC(2026, 10, 24, 12, 59))).toBe("2026-11-24");
    expect(coinDay(Date.UTC(2026, 10, 24, 13, 1))).toBe("2026-11-25");
  });
});
