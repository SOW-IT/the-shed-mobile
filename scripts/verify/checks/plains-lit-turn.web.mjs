#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CELLS, readLitSheets } from "../../lib/litSheetsOnPage.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-lit-turn";
const TIMEOUT_MS = 60_000;
const FIRST_LOAD_MS = 180_000;
const SMALL_PHONE = { width: 667, height: 375 };
const SETTLED_FRAMES = 12;
const TURNS_WANTED = 3;
const WATCH_MS = 45_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
try {
  const context = await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2, reducedMotion: "no-preference" });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.addInitScript(`globalThis.readLitSheets = ${readLitSheets}`);
  await page.goto(`${BASE}/e2e-plains-dark?scene=bench-spells-mountains3`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-me").waitFor({ state: "attached", timeout: FIRST_LOAD_MS });

  const seen = await page.evaluate(
    ({ settled, wanted, limit, cells }) =>
      new Promise((done) => {
        const watched = new Map();
        const turned = new Set();
        const begin = performance.now();
        const look = () => {
          for (const now of globalThis.readLitSheets()) {
            const was = watched.get(now.frame) ?? { ...now, wrongFor: 0 };
            watched.set(now.frame, was);
            if (!now.clipped) return done({ wrong: "the rest of a sheet shows beside its monster" });
            if (now.offCell > 0.02) return done({ wrong: `a sheet lies between two pictures, ${now.offCell.toFixed(3)} of one out` });
            if (now.picture !== was.picture) return done({ wrong: "a turning monster changed to another file" });
            const right = cells[now.cell] === "dying" || cells[now.cell] === (now.mirrored ? "sun-right" : "sun-left");
            was.wrongFor = right ? 0 : was.wrongFor + 1;
            if (was.wrongFor >= settled) return done({ wrong: `a monster facing ${now.mirrored ? "right" : "left"} keeps its ${cells[now.cell]} picture` });
            if (right && cells[now.cell] !== "dying" && now.mirrored !== was.mirrored) turned.add(now.frame);
          }
          if (turned.size >= wanted) return done({ turns: turned.size });
          if (performance.now() - begin > limit) return done({ wrong: `${watched.size} lit monsters seen and ${turned.size} turned in ${limit / 1000} s, ${wanted} wanted` });
          requestAnimationFrame(look);
        };
        look();
      }),
    { settled: SETTLED_FRAMES, wanted: TURNS_WANTED, limit: WATCH_MS, cells: CELLS }
  );
  await page.screenshot({ path: `${OUT}/turned.png` });
  if (seen.wrong) failures.push(seen.wrong);
  else console.log(`${seen.turns} lit monsters turned`);
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}
if (failures.length > 0) {
  for (const failure of failures) console.log(`FAIL ${failure}`);
  process.exit(1);
}
console.log("PASS a lit monster keeps the sun on its left whichever way it turns");
