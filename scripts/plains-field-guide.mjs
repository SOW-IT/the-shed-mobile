#!/usr/bin/env node
// Draws the guide a map's painted field is made over (docs/plains/plans/map-layouts.md, "The art"), from the map's
// layout in shared/plains.ts and its road in the plan's drawings, at the field picture's real size:
//   node scripts/plains-field-guide.mjs plains2 plains3
// writes docs/plains/art/guides/<map>.png and each guide's fingerprint to guides.json, which
// scripts/lib/plainsFieldGuide.test.mjs holds the layouts to. Paint over the PNG with agy (the note says how).
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LAYOUTS } from "../docs/plains/plans/map-layouts/layouts.mjs";
import { guidePrint, guideSvg } from "./lib/plainsFieldGuide.mjs";
import { PINNED } from "./lib/pinnedBrowser.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "docs/plains/art/guides");
const PRINTS = join(OUT, "guides.json");
const maps = process.argv.slice(2);
if (maps.length === 0) throw new Error("name the maps to draw, e.g. plains2 plains3");

const { runnerImport } = await import("vite");
const { PLAINS } = (await runnerImport(join(ROOT, "shared/plains.ts"), { configFile: false, logLevel: "silent" })).module;
mkdirSync(OUT, { recursive: true });
const prints = existsSync(PRINTS) ? JSON.parse(readFileSync(PRINTS, "utf8")) : {};
const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  for (const map of maps) {
    const drawing = LAYOUTS.find((layout) => layout.id === map);
    if (!PLAINS[map] || !drawing) throw new Error(`${map} is not a map with a drawing`);
    const { svg, width, height } = guideSvg(PLAINS[map], drawing);
    const page = await browser.newPage({ ...PINNED, viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    await page.screenshot({ path: join(OUT, `${map}.png`) });
    await page.close();
    prints[map] = guidePrint(svg);
    console.log(`${map}: ${width} by ${height}`);
  }
} finally {
  await browser.close();
}
writeFileSync(PRINTS, `${JSON.stringify(Object.fromEntries(Object.entries(prints).sort()), null, 2)}\n`);
