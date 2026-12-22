import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PNG } from "pngjs";
import { PLAINS } from "../../shared/plains";
import { HEALING_SPOTS } from "../../shared/plainsFountain";
import { isBlocked } from "../../shared/plainsGround";
import { trailSites } from "./trailArt.mjs";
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

test.each(["forest1", "forest2", "forest3", "beach1", "beach2"])("%s spreads ground details across clear, walkable sites", (map) => {
  const field = PLAINS[map];
  const fire = HEALING_SPOTS.find((spot) => spot.place === map);
  const { sites, edges } = trailSites(map, field, fire);
  expect(sites.length).toBeGreaterThan(14);
  for (const site of sites) {
    const distance = (p) => Math.hypot(site.x - p.x, site.z - p.z);
    expect(field.portals.every((gate) => distance(gate) > 1.6)).toBe(true);
    if (field.keeper) expect(distance(field.keeper)).toBeGreaterThan(1.6);
    if (fire) expect(distance(fire)).toBeGreaterThan(fire.reach);
    for (const dx of [-1, 0, 1]) {
      for (const dz of [-0.7, 0, 0.7]) {
        const x = site.x + dx;
        const z = site.z + dz;
        expect(x >= edges.minX && x <= edges.maxX && z >= edges.minZ && z <= edges.maxZ).toBe(true);
        expect(isBlocked(field.layout, { x, z })).toBe(false);
      }
    }
  }
});
