// The checks that go offline wait for every file of the offline games: one left out, and they fail when it is the last in.
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { OFFLINE_GAMES_FILES, offlineGamesLoaded } from "./offlineGames.mjs";

const read = (path) => readFileSync(new URL(`../../src/components/games/${path}`, import.meta.url), "utf8");

/** A page whose scripts load when told to: `start` one, then `end` it with its status, or with none for a failed one. */
const fakePage = () => {
  const page = new EventEmitter();
  return {
    page,
    start: (file) => {
      const state = { status: null };
      const request = {
        url: () => `http://localhost/_expo/static/js/web/${file}-0123abcd.js`,
        resourceType: () => "script",
        response: async () => (state.status === null ? null : { status: () => state.status }),
      };
      page.emit("request", request);
      return (status = null) => {
        state.status = status;
        page.emit(status === null ? "requestfailed" : "requestfinished", request);
      };
    },
  };
};

const settledYet = async (promise) => {
  await new Promise((resolve) => setImmediate(resolve));
  return (await Promise.race([promise.then(() => "loaded"), Promise.resolve("waiting")]));
};

describe("the offline games' files", () => {
  test("are the ones the app loads for playing offline", () => {
    // LazyOfflineGames loads the menu and preloadGames(), whose games these three files import.
    const imported = ["LazyOfflineGames.tsx", "gameLoads.tsx", "LazyGolf.tsx"].flatMap((path) => [...read(path).matchAll(/(?<!typeof )import\("([^"]+)"\)/g)].map((m) => m[1].split("/").pop()));
    expect([...new Set(imported)].sort()).toEqual([...OFFLINE_GAMES_FILES].sort());
  });

  test("are waited for until the last is in, and any other script with it", async () => {
    const { page, start } = fakePage();
    const loaded = offlineGamesLoaded(page);
    const [first, ...rest] = OFFLINE_GAMES_FILES.map(start);
    const shared = start("__shared-1");
    for (const end of rest) end(200);
    expect(await settledYet(loaded)).toBe("waiting");
    first(200);
    expect(await settledYet(loaded)).toBe("waiting");
    shared(200);
    await loaded;
    expect(page.eventNames()).toEqual([]);
  });

  test("still count when an earlier page's request for one was cut off, or it hadn't changed", async () => {
    const { page, start } = fakePage();
    const loaded = offlineGamesLoaded(page);
    start("OfflineGames")();
    for (const end of OFFLINE_GAMES_FILES.slice(1).map(start)) end(304);
    expect(await settledYet(loaded)).toBe("waiting");
    start("OfflineGames")(200);
    await loaded;
  });

  test("fail the check when one doesn't download", async () => {
    const { page, start } = fakePage();
    const loaded = offlineGamesLoaded(page);
    start("GolfGame")(500);
    await expect(loaded).rejects.toThrow("the offline games' GolfGame didn't download (500)");
  });

  test("are named when they never come", async () => {
    const { page, start } = fakePage();
    const loaded = offlineGamesLoaded(page, 20);
    for (const end of OFFLINE_GAMES_FILES.slice(1).map(start)) end(200);
    await expect(loaded).rejects.toThrow("no OfflineGames after 0.02 s");
  });
});
