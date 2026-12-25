// The checks that go offline wait for every file of the offline games: one left out, and they fail when it is the last in.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { OFFLINE_GAMES_FILES, offlineGamesLoaded } from "./offlineGames.mjs";

const read = (path) => readFileSync(new URL(`../../src/components/games/${path}`, import.meta.url), "utf8");

/** A page whose requests finish when told to. */
const fakePage = () => {
  const waiting = [];
  return {
    waitForEvent: (_event, { predicate }) => new Promise((resolve) => waiting.push({ predicate, resolve })),
    finish: (file, ok = true) => {
      const request = { url: () => `http://localhost/_expo/static/js/web/${file}-0123abcd.js`, response: async () => ({ ok: () => ok, status: () => (ok ? 200 : 500) }) };
      for (const { predicate, resolve } of waiting) if (predicate(request)) resolve(request);
    },
  };
};

describe("the offline games' files", () => {
  test("are the ones the app loads for playing offline", () => {
    // LazyOfflineGames loads the menu and preloadGames(), whose games these three files import.
    const imported = ["LazyOfflineGames.tsx", "gameLoads.tsx", "LazyGolf.tsx"].flatMap((path) => [...read(path).matchAll(/(?<!typeof )import\("([^"]+)"\)/g)].map((m) => m[1].split("/").pop()));
    expect([...new Set(imported)].sort()).toEqual([...OFFLINE_GAMES_FILES].sort());
  });

  test("are waited for until the last is in", async () => {
    const page = fakePage();
    let done = false;
    const loaded = offlineGamesLoaded(page).then(() => (done = true));
    for (const file of OFFLINE_GAMES_FILES.slice(1)) page.finish(file);
    await new Promise((resolve) => setImmediate(resolve));
    expect(done).toBe(false);
    page.finish(OFFLINE_GAMES_FILES[0]);
    await loaded;
    expect(done).toBe(true);
  });

  test("fail the check when one doesn't download", async () => {
    const page = fakePage();
    const loaded = offlineGamesLoaded(page);
    for (const file of OFFLINE_GAMES_FILES) page.finish(file, file !== "GolfGame");
    await expect(loaded).rejects.toThrow("the offline games' GolfGame didn't download (500)");
  });
});
