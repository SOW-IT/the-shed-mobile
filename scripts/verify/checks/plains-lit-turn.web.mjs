#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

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
const CELL_STEP = 1.125;
const SUN_SIDES = ["left", "right", "either", "left", "right"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
try {
  const context = await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2, reducedMotion: "no-preference" });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-plains-dark?scene=bench-spells-mountains3`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-me").waitFor({ state: "attached", timeout: FIRST_LOAD_MS });

  const seen = await page.evaluate(
    ({ settled, wanted, limit, step, sunSides }) =>
      new Promise((done) => {
        const read = (body) => {
          const style = getComputedStyle(body);
          const picture = /url\("(.+)"\)/.exec(style.backgroundImage)?.[1] ?? "";
          if (!/-body\b/.test(decodeURIComponent(picture))) return null;
          const frame = body.parentElement;
          const cell = -new DOMMatrix(style.transform === "none" ? undefined : style.transform).e / (frame.clientWidth * step);
          return { picture, cell: Math.round(cell), offCell: Math.abs(cell - Math.round(cell)), clipped: getComputedStyle(frame).overflowX === "hidden", mirrored: new DOMMatrix(getComputedStyle(frame).transform).a < 0 };
        };
        const watched = new Map();
        const turned = new Set();
        const begin = performance.now();
        const look = () => {
          for (const body of document.querySelectorAll('[data-testid="plains-world"] div')) {
            const now = read(body);
            if (!now) continue;
            const was = watched.get(body) ?? { ...now, frames: 0, turning: false };
            watched.set(body, was);
            if (!now.clipped) return done({ wrong: "the rest of a sheet shows beside its monster" });
            if (now.offCell > 0.02) return done({ wrong: `a sheet lies between two pictures, ${now.offCell.toFixed(3)} of one out` });
            if (now.picture !== was.picture) return done({ wrong: "a turning monster changed to another file" });
            if (now.mirrored !== was.mirrored) Object.assign(was, { mirrored: now.mirrored, frames: 0, turning: true });
            was.frames += 1;
            if (was.frames < settled) continue;
            const side = sunSides[now.cell];
            if (side !== "either" && side !== (now.mirrored ? "right" : "left")) return done({ wrong: `a monster facing ${now.mirrored ? "right" : "left"} has the sun on the ${side} of its picture` });
            if (was.turning) turned.add(body);
          }
          if (turned.size >= wanted) return done({ turns: turned.size });
          if (performance.now() - begin > limit) return done({ wrong: `${watched.size} lit monsters seen and ${turned.size} turned in ${limit / 1000} s, ${wanted} wanted` });
          requestAnimationFrame(look);
        };
        look();
      }),
    { settled: SETTLED_FRAMES, wanted: TURNS_WANTED, limit: WATCH_MS, step: CELL_STEP, sunSides: SUN_SIDES }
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
