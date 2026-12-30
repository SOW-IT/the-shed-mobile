#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person } from "../../lib/sweepSeedData.mjs";
import { settledTop } from "../../lib/settledTop.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-teleport";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const LEVEL_SEVEN_PERSON = 8;

mkdirSync(OUT, { recursive: true });
const email = person(LEVEL_SEVEN_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await expect(page, "The Forest 1 (Lv. 9) is locked for a Lv. 7 player", (await page.getByTestId("world-map-locked-forest1").count()) === 1);
  await expect(page, "The Plains 3 (Lv. 6) is open to a Lv. 7 player", (await page.getByTestId("world-map-locked-plains3").count()) === 0);
  const mapTop = await settledTop(page, "world-map-window");
  await panInto(page, "world-map-spot-forest1");
  await page.getByTestId("world-map-spot-forest1").click();
  const notice = page.getByTestId("world-map-notice");
  await notice.waitFor();
  const mapTopAfter = await settledTop(page, "world-map-window");
  await expect(page, `the notice moves nothing: the map stays put (its top was at ${mapTop} px, now ${mapTopAfter})`, mapTopAfter === mapTop);
  const [noticeBox, mapBox] = [await notice.boundingBox(), await page.getByTestId("world-map-window").boundingBox()];
  await expect(page, "the notice is drawn whole over the top of the map, not under it or off its side", noticeBox !== null && mapBox !== null && noticeBox.y >= mapBox.y && noticeBox.y + noticeBox.height <= mapBox.y + mapBox.height / 2 && noticeBox.x >= mapBox.x && noticeBox.x + noticeBox.width <= mapBox.x + mapBox.width);
  const said = (await notice.textContent()) ?? "";
  await expect(page, `tapping The Forest 1 says "Reach Lv. 9 to go to The Forest 1." (got "${said}")`, said.includes("Reach Lv. 9 to go to The Forest 1."));
  await page.screenshot({ path: `${OUT}/plains-teleport-locked.png` });

  // A place reached with Tab comes into view by moving the map, and the zoom buttons stay in their corner.
  const outside = await page.evaluate(() => {
    const window = document.querySelector('[data-testid="world-map-window"]').getBoundingClientRect();
    // Only a place that can take focus: the one you're on is disabled.
    const out = [...document.querySelectorAll('[data-testid^="world-map-spot-"]')].filter((spot) => spot.getAttribute("aria-disabled") !== "true" && spot.tabIndex >= 0).find((spot) => {
      const box = spot.getBoundingClientRect();
      return box.left < window.left || box.right > window.right || box.top < window.top || box.bottom > window.bottom;
    });
    return out?.dataset.testid ?? null;
  });
  await expect(page, "some place starts outside the map window, so focusing it tests something", outside !== null);
  if (outside) {
    await page.getByTestId(outside).focus();
    const shown = await page
      .waitForFunction((id) => {
        const window = document.querySelector('[data-testid="world-map-window"]').getBoundingClientRect();
        const box = document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect();
        return box.left >= window.left - 1 && box.right <= window.right + 1 && box.top >= window.top - 1 && box.bottom <= window.bottom + 1;
      }, outside, { timeout: 5_000 })
      .then(() => true, () => false);
    await expect(page, `focusing ${outside} brings it into the map window`, shown);
    const [zoomBox, windowBox] = [await page.getByTestId("world-map-zoom-in").boundingBox(), await page.getByTestId("world-map-window").boundingBox()];
    await expect(page, "after the focus the zoom buttons are still in the window's right half", zoomBox !== null && windowBox !== null && zoomBox.x >= windowBox.x + windowBox.width / 2 && zoomBox.x + zoomBox.width <= windowBox.x + windowBox.width);
    await page.screenshot({ path: `${OUT}/plains-teleport-focused.png` });
  }

  await panInto(page, "world-map-spot-plains3");
  await page.getByTestId("world-map-spot-plains3").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("world-me").waitFor({ state: "detached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.getByTestId("plains-minimap").getByText("The Plains 3", { exact: true }).waitFor();
  await page.getByTestId("plains-minimap-portal-forest1").waitFor({ state: "attached" });
  await page.screenshot({ path: `${OUT}/plains-teleport-plains3.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-teleport-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains teleport: the World map locks The Forest 1 at Lv. 7 and takes you from the Garden to The Plains 3, which no pad joins." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
