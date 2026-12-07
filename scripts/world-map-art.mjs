#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PINNED } from "./lib/pinnedBrowser.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SVG = join(ROOT, "docs/plains/art/world-map.svg");
const PNG = join(ROOT, "assets/images/plains/world-map.png");
const SCALE = Number(process.argv[process.argv.indexOf("--scale") + 1]) || 3;

const { runnerImport } = await import("vite");
const { worldMapSvg } = (await runnerImport(join(ROOT, "src/world/plains/worldMapArt.ts"), { configFile: false, logLevel: "silent" })).module;
const { WIDTH, HEIGHT } = (await runnerImport(join(ROOT, "src/world/plains/worldMapLayout.ts"), { configFile: false, logLevel: "silent" })).module;
const svg = worldMapSvg();
writeFileSync(SVG, `${svg}\n`);

const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ ...PINNED, viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: SCALE });
  await page.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`);
  await page.locator("svg").screenshot({ path: PNG, omitBackground: false });
} finally {
  await browser.close();
}
console.log(`World map art: ${SVG} and ${PNG} (${WIDTH * SCALE}x${HEIGHT * SCALE})`);
