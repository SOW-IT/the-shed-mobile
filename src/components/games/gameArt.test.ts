// Offline on the web, a game can only be drawn with what was fetched before the connection went.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const HERE = join(__dirname);
const lazyIn = (file: string) => [...readFileSync(join(HERE, file), "utf8").matchAll(/(?<!typeof )\bimport\(\s*["']([^"']+)["']/g)].map((match) => match[1]);

test("everything a game fetches when it opens comes with the offline games", () => {
  // Not the offline games themselves (offlineGames.test.mjs has those), nor what only phones have.
  const elsewhere = /\.test\.|\.native\.|^(gameArt|gameLoads|LazyOfflineGames|LazyGolf|useTilt)\.tsx?$/;
  const games = readdirSync(HERE, { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file) && !elsewhere.test(file));
  const wanted = new Set(games.flatMap(lazyIn));
  // Only phones draw Dash with Skia, and they have all of it in the app.
  wanted.delete("@/world/ChaseSkiaStage");
  expect(wanted.size).toBeGreaterThan(3);
  expect(lazyIn("gameArt.ts").sort()).toEqual([...wanted].sort());
});
