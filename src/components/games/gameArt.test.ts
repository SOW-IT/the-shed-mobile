// Offline on the web, a game can only be drawn with what was fetched before the connection went.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const HERE = join(__dirname);
const artIn = (file: string) => [...readFileSync(join(HERE, file), "utf8").matchAll(/(?<!typeof )import\("(@\/world\/\w+)"\)/g)].map((match) => match[1]);

test("everything a game fetches from the World when it opens comes with the offline games", () => {
  const games = readdirSync(HERE).filter((file) => /\.tsx?$/.test(file) && !/\.test\.|\.native\.|^gameArt\.ts$/.test(file));
  const wanted = new Set(games.flatMap(artIn));
  // Only phones draw Chase with Skia, and they have all of it in the app.
  wanted.delete("@/world/ChaseSkiaStage");
  expect(wanted.size).toBeGreaterThan(3);
  expect(artIn("gameArt.ts").sort()).toEqual([...wanted].sort());
});
