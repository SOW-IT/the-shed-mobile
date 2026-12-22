import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PNG } from "pngjs";
import { bakeHashes, mountainAndRuinsPoses } from "./plainsBake.mjs";

test("lit fields and scenery match the bake recipe, paintings and map data (refresh with node scripts/plains-light.mjs)", async () => {
  const baked = JSON.parse(readFileSync(new URL("./plainsBake.json", import.meta.url), "utf8"));
  expect(await bakeHashes()).toEqual(baked);
});

test.each(mountainAndRuinsPoses)("%s keeps the original size and silhouette", (pose) => {
  const read = (folder) => PNG.sync.read(readFileSync(new URL("../../assets/images/plains/" + folder + pose + ".png", import.meta.url)));
  const before = read("");
  const after = read("lit/");
  expect([after.width, after.height]).toEqual([before.width, before.height]);
  const alpha = (image) => image.data.filter((_, index) => index % 4 === 3);
  expect(alpha(after).equals(alpha(before))).toBe(true);
  expect(after.data.equals(before.data)).toBe(false);
});
