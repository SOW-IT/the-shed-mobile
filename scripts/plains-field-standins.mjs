#!/usr/bin/env node
// Draws stand-in painted fields for redrawn maps from their layouts (scripts/lib/plainsFieldStandIn.mjs), at their
// guides' size, until agy paints them (Daniel, 14 Dec 2026: "Ship stand-ins now"):
//   node scripts/plains-field-standins.mjs forest1 forest2 forest3 beach1 beach2 ruins1 ruins2 ruins3 outpost
// writes assets/images/plains/field-<map>.jpg (forest1 is field-forest-1.jpg). Run it again if a layout changes;
// once a map's field is painted, take it off docs/plains/art/guides/README.md's stand-in list.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LAYOUTS } from "../docs/plains/plans/map-layouts/layouts.mjs";
import { STAND_IN_LOOKS, standInSvg } from "./lib/plainsFieldStandIn.mjs";
import { PINNED } from "./lib/pinnedBrowser.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "assets/images/plains");
const maps = process.argv.slice(2);
if (maps.length === 0) throw new Error(`name the maps to draw, from ${Object.keys(STAND_IN_LOOKS).join(", ")}`);

const { runnerImport } = await import("vite");
const { PLAINS } = (await runnerImport(join(ROOT, "shared/plains.ts"), { configFile: false, logLevel: "silent" })).module;
const { HEALING_SPOTS } = (await runnerImport(join(ROOT, "shared/plainsFountain.ts"), { configFile: false, logLevel: "silent" })).module;
const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  for (const map of maps) {
    const drawing = LAYOUTS.find((layout) => layout.id === map);
    const look = STAND_IN_LOOKS[map];
    if (!PLAINS[map] || !drawing || !look) throw new Error(`${map} has no drawing or no stand-in look`);
    const { svg, width, height } = standInSvg(PLAINS[map], drawing, look, { bonfire: HEALING_SPOTS.find((spot) => spot.place === map) });
    const page = await browser.newPage({ ...PINNED, viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    const file = join(OUT, `field-${map.replace(/(\d+)$/, "-$1")}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 82 });
    await page.close();
    console.log(`${map}: ${width} by ${height} → ${file}`);
  }
} finally {
  await browser.close();
}
