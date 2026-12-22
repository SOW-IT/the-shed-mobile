import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PNG } from "pngjs";
import { bakeHashes, mountainAndRuinsPoses } from "./plainsBake.mjs";

test("lit fields and scenery match the bake recipe, paintings and map data (refresh with node scripts/plains-light.mjs)", async () => {
  const baked = JSON.parse(readFileSync(new URL("./plainsBake.json", import.meta.url), "utf8"));
  expect(await bakeHashes()).toEqual(baked);
});

test.each(mountainAndRuinsPoses)("%s keeps the original size and silhouette", (pose) => {
  const read = (folder) => PNG.sync.read(readFileSync(new URL("../../" + folder + pose + ".png", import.meta.url)));
  const before = read("docs/plains/art/");
  const after = read("assets/images/plains/");
  expect([after.width, after.height]).toEqual([before.width, before.height]);
  // The unpainted references retain every antialiased edge, including holes
  // between limbs. Keep the visible ink there as well as the alpha mask.
  const row = 4 * before.width;
  const offsets = [-4, 4, -row, row];
  let changedEdges = 0;
  let changedAlpha = 0;
  for (let i = 3; i < before.data.length; i += 4) {
    if (before.data[i] !== after.data[i]) changedAlpha++;
    if (!before.data[i]) continue;
    if (before.data[i] < 255 || offsets.some((d) => !before.data[i + d])) {
      if (!before.data.subarray(i - 3, i).equals(after.data.subarray(i - 3, i))) changedEdges++;
    }
  }
  expect({ changedAlpha, changedEdges }).toEqual({ changedAlpha: 0, changedEdges: 0 });
});
