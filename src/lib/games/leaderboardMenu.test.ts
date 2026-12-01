import { describe, expect, test } from "vitest";
import { inGamePlay, menuBack } from "./leaderboardMenu";

describe("the leaderboard menu's back arrow", () => {
  test("from a board goes back to the hub", () => {
    expect(menuBack("hop")).toBe("hub");
  });

  test("from the hub goes out of the leaderboard, to the games", () => {
    expect(menuBack("hub")).toBe("out");
  });
});

describe("Play on a board shown over a game", () => {
  test("for the game you're in starts a new run of it", () => {
    expect(inGamePlay("hop", "hop")).toBe("again");
  });

  test("for another game goes to that game", () => {
    expect(inGamePlay("hop", "runner")).toBe("switch");
    expect(inGamePlay(null, "runner")).toBe("switch");
  });
});
