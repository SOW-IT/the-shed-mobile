import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { bakeHashes } from "./plainsBake.mjs";

test("lit fields and scenery match the bake recipe, paintings and map data (refresh with node scripts/plains-light.mjs)", async () => {
  const baked = JSON.parse(readFileSync(new URL("./plainsBake.json", import.meta.url), "utf8"));
  expect(await bakeHashes()).toEqual(baked);
});
