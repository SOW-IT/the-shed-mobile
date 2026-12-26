#!/usr/bin/env node
// A monster on a lit map has a picture for each side it faces. The first time one turns round, the other side's picture
// may still be loading: here it is held back, and the monster must keep the side it has, not vanish, then change once
// the picture comes. On the test page's scripted fight with The Mountains 3's own yetis and eagles (`bench-fight` has
// monsters with no lit pictures), so nothing here depends on a room.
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
// The turn and the new picture can reach the screen a few frames apart.
const TURNED_FRAMES = 12;
// The ring of monsters goes round in seconds. `evaluate` has no limit of its own.
const TURN_MS = 45_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
try {
  const context = await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2, reducedMotion: "no-preference" });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  let letGo = () => {};
  const held = new Promise((done) => (letGo = done));
  await page.route((url) => /-sun-right/.test(decodeURIComponent(url.href)), async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`${BASE}/e2e-plains-dark?scene=bench-spells-mountains3`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-me").waitFor({ state: "attached", timeout: FIRST_LOAD_MS });

  const turned = await page.evaluate(
    ({ frames, limit }) =>
      new Promise((done) => {
        const sideOf = (body) => /-sun-(left|right)/.exec(decodeURIComponent(getComputedStyle(body).backgroundImage))?.[1];
        const mirrored = (node) => {
          for (let at = node; at; at = at.parentElement) {
            const { transform } = getComputedStyle(at);
            if (transform !== "none") return new DOMMatrix(transform).a < 0;
          }
          return false;
        };
        const facing = new Map();
        const asked = new Set();
        const begin = performance.now();
        // Followed once its first side is there to be kept.
        const follow = async (body) => {
          asked.add(body);
          const image = new Image();
          image.src = /url\("(.+)"\)/.exec(getComputedStyle(body).backgroundImage)[1];
          await image.decode();
          if (sideOf(body) === "left") facing.set(body, { mirrored: mirrored(body), since: 0 });
          else asked.delete(body);
        };
        const look = () => {
          for (const body of document.querySelectorAll('[data-testid="plains-world"] div')) {
            const side = sideOf(body);
            const was = facing.get(body);
            if (side === "left" && !asked.has(body)) void follow(body);
            if (!was) continue;
            if (side === "right") return done("vanished");
            was.since = mirrored(body) === was.mirrored ? 0 : was.since + 1;
            if (was.since >= frames) return done("kept");
          }
          if (performance.now() - begin > limit) return done(asked.size === 0 ? "no lit monster" : "no turn");
          requestAnimationFrame(look);
        };
        look();
      }),
    { frames: TURNED_FRAMES, limit: TURN_MS }
  );
  await page.screenshot({ path: `${OUT}/turned-while-loading.png` });
  if (turned === "vanished") failures.push("a lit monster vanished as it turned round, its other side's picture still loading");
  else if (turned !== "kept") failures.push(`nothing to judge in ${TURN_MS / 1000} s: ${turned}`);

  letGo();
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="plains-world"] div')].some((body) => /-sun-right/.test(decodeURIComponent(getComputedStyle(body).backgroundImage))));
  await page.screenshot({ path: `${OUT}/turned.png` });
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}
if (failures.length > 0) {
  for (const failure of failures) console.log(`FAIL ${failure}`);
  process.exit(1);
}
console.log("PASS a lit monster keeps its side until the other has loaded");
