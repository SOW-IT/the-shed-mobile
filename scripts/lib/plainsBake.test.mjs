import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { fieldHashes } from "./plainsBake.mjs";

test("lit fields match their paintings and map data (refresh with node scripts/plains-light.mjs)", async () => {
  const baked = JSON.parse(readFileSync(new URL("./plainsBake.json", import.meta.url), "utf8"));
  expect(await fieldHashes()).toEqual(baked);
});
