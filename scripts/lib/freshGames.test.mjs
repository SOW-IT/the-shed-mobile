import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test } from "vitest";
import { KEPT_PREFIX, freshGamesEachLoad } from "./freshGames.mjs";

/** localStorage's own methods, over a Map. */
const storage = (entries) => {
  const store = new Map(entries);
  return { store, get length() { return store.size; }, key: (n) => [...store.keys()][n] ?? null, removeItem: (key) => store.delete(key) };
};

describe("freshGamesEachLoad", () => {
  afterEach(() => {
    delete globalThis.localStorage;
  });

  test("forgets every kept game, and nothing else, as a page loads", async () => {
    const calls = [];
    await freshGamesEachLoad({ addInitScript: async (script, arg) => calls.push([script, arg]) });
    expect(calls).toHaveLength(1);
    const local = storage([["games.kept.stack", "{}"], ["theme", "dark"], ["games.kept.cafe", "{}"], ["games.kept.reopened", "x"], ["games.bestScores", "1"]]);
    globalThis.localStorage = local;
    calls[0][0](calls[0][1]);
    expect([...local.store.keys()]).toEqual(["theme", "games.bestScores"]);
  });

  test("names the keys the app keeps games under", () => {
    const store = readFileSync(new URL("../../src/lib/games/keptGameStore.ts", import.meta.url), "utf8");
    expect(store).toContain(`const keyFor = (slot: Slot) => \`${KEPT_PREFIX}\${slot}\`;`);
  });
});
