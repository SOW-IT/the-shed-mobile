#!/usr/bin/env node
// The sideways games on web, where a page can't turn the phone. On a phone
// browser held upright, Mystic Man, Swoop and Slicer are still drawn turned a
// quarter turn (the iOS app turns the phone instead): the game's top-left
// corner, its Back button, is at the screen's top right. In a wide window
// they're drawn as they are, Back at the top left.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-games-landscape";
const TIMEOUT_MS = 60_000;
const GAMES = ["runner", "glider", "slicer"];
const DEVICES = [
  // A coarse pointer and a tall window: drawn turned.
  { name: "upright-phone", turned: true, options: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  { name: "landscape-phone", turned: false, options: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true } },
  { name: "desktop", turned: false, options: { viewport: { width: 1280, height: 800 } } },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

try {
  for (const device of DEVICES) {
    const context = await browser.newContext({ ...PINNED, ...device.options });
    // A browser with touch looks like an iPad, so the page's first load tries to open the app and then goes to
    // the App Store (src/app/+html.tsx). Record that it has already tried.
    await context.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    const { width, height } = device.options.viewport;
    for (const game of GAMES) {
      const label = `${game} ${device.name}`;
      try {
        await page.goto(`${BASE}/games/${game}`);
        await page.getByTestId("game-play-area").first().waitFor();
        await page.getByText(/to start/).first().waitFor({ timeout: 120_000 });
        await page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))));
        await page.screenshot({ path: `${OUT}/${game}-${device.name}.png` });
        const back = await page.getByRole("button", { name: "Back to the games" }).first().boundingBox();
        if (!back) {
          failures.push(`${label}: no Back button`);
          continue;
        }
        const x = back.x + back.width / 2;
        const y = back.y + back.height / 2;
        const top = y < height / 2;
        const right = x > width / 2;
        if (device.turned && !(top && right)) failures.push(`${label}: expected drawn turned (Back at the top right), Back is at ${Math.round(x)},${Math.round(y)}`);
        if (!device.turned && !(top && !right)) failures.push(`${label}: expected drawn as it is (Back at the top left), Back is at ${Math.round(x)},${Math.round(y)}`);
      } catch (error) {
        failures.push(`${label}: ${failureLine(error)}`);
        await page.screenshot({ path: `${OUT}/failed-${game}-${device.name}.png` }).catch(() => {});
      }
    }
    await context.close();
  }
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Sideways games on web: drawn turned on a phone held upright, as they are in a wide window."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
