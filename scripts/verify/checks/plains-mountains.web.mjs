#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { monsterInView } from "../../lib/plainsFighter.mjs";
import { traceWalker } from "../../lib/plainsWalkToGate.mjs";
import { MOUNTAINS_PERSON, person } from "../../lib/sweepSeedData.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";
import { panInto, quiet, teleport, toGarden } from "../../lib/plainsBossCheck.mjs";
import { arriveIn, insideWindow, walkThrough } from "../../lib/plainsSteps.mjs";

const OUT = outFolder("check-plains-mountains");
const TIMEOUT_MS = 60_000;
const SMALL_PHONE = { width: 667, height: 375 };
const ROOMY = { width: 900, height: 700 };

const email = person(MOUNTAINS_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

const snowSeen = { near: {}, far: {} };
// The lit map's snow is one repeated picture a layer. Each slides by up to two of its tiles, so it must cover the screen from wherever it is.
const snowBlows = async (page, map, layer) => {
  const snow = page.getByTestId("plains-air-" + layer);
  const { covered, moved } = await snow.evaluate(async (tiles) => {
    const places = new Set();
    for (let frame = 0; frame < 90; frame++) {
      const box = tiles.getBoundingClientRect();
      const screen = document.querySelector('[data-testid="plains"], [data-testid="plains-dark-test"]').getBoundingClientRect();
      if (box.left > screen.left || box.top > screen.top || box.right < screen.right || box.bottom < screen.bottom) return { covered: false, moved: places.size > 1 };
      places.add(`${box.left},${box.top}`);
      await new Promise((next) => requestAnimationFrame(next));
    }
    return { covered: true, moved: places.size > 1 };
  });
  await expect(page, `${layer} snow covers the whole screen of ${map}`, covered);
  await expect(page, `${layer} snow blows across ${map}`, moved);
  snowSeen[layer][map] = await snow.evaluate((tiles) => Number(getComputedStyle(tiles).opacity));
};

const nearSnowBlowsOnTestPageAtAnySpeed = async () => {
  const page = await (await browser.newContext({ ...PINNED, viewport: ROOMY, reducedMotion: "no-preference" })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  for (const map of ["mountains1", "mountains2", "mountains3"]) {
    await page.goto(`${BASE}/e2e-plains-dark?unlit=1&scene=bench-walk-${map}`);
    await snowBlows(page, map, "near");
  }
  await page.context().close();
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.addInitScript(traceWalker);
  await signInAs(page, email);
  await page.goto(`${BASE}/world`);
  await toGarden(page);

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await expect(page, "the World map's window fits a 667x375 phone held sideways", insideWindow(page));
  await panInto(page, "world-map-spot-mountains2");
  await expect(page, 'the World map shows "The Mountains" region', page.getByTestId("world-map-board").getByText("The Mountains", { exact: true }).isVisible());
  await expect(page, "The Mountains 1 to 3 are open to a Lv. 43 player", (await page.getByTestId("world-map-locked-mountains1").count()) + (await page.getByTestId("world-map-locked-mountains2").count()) + (await page.getByTestId("world-map-locked-mountains3").count()) === 0);
  await expect(page, "The Mountains 2 reads Lv. 39-43", page.getByTestId("world-map-spot-mountains2").getByText("Lv. 39-43", { exact: true }).isVisible());
  await expect(page, "no spot on the World map is shut any more", (await page.getByTestId("world-map-spot-mountains").count()) === 0);
  await page.screenshot({ path: `${OUT}/plains-mountains-world-map-667.png` });
  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  await page.setViewportSize(ROOMY);
  await teleport(page, "mountains2", "The Mountains 2");
  await page.getByTestId("plains-minimap-portal-mountains3").waitFor({ state: "attached" });
  await snowBlows(page, "mountains2", "far");
  await expect(page, "a monster of The Mountains 2 comes into view", monsterInView(page, "mountains2"));
  await page.screenshot({ path: `${OUT}/plains-mountains-2.png` });

  await toGarden(page);
  await teleport(page, "mountains3", "The Mountains 3");
  await page.getByTestId("plains-minimap-portal-mountains2").waitFor({ state: "attached" });
  // The Mountains lead on to The Desert (Daniel, 10 Dec).
  await page.getByTestId("plains-minimap-portal-desert1").waitFor({ state: "attached" });
  await expect(page, "The Mountains 3 has no shut gate", (await page.getByTestId("plains-minimap-shut").count()) === 0);
  // Sample both drifts in the actual field image. The summit shelf runs from (-15.1,-12) to (15.1,10.3).
  const drifts = await page.getByTestId("plains-field-art").locator("img").evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const red = (x, z) => ctx.getImageData((x + 15.1) * canvas.width / 30.2, (z + 12) * canvas.height / 22.3, 1, 1).data[0];
    return [[5.9, -5.5], [8.9, 5.6]].map(([x, z]) => red(x, z - 0.8) - red(x, z + 1.35));
  });
  await expect(page, "both Great Yeti shelf drifts have a bright crest above their blue lip", drifts.every((contrast) => contrast > 35));
  await snowBlows(page, "mountains3", "far");
  await expect(page, "a monster of The Mountains 3 comes into view", monsterInView(page, "mountains3"));
  await page.screenshot({ path: `${OUT}/plains-mountains-3.png` });

  await toGarden(page);
  await teleport(page, "outpost", "The Outpost");
  await expect(page, "walked through The Outpost's far gate into The Mountains 1", walkThrough(page, "plains-minimap-portal-mountains1", "The Mountains 1"));
  await arriveIn(page, "The Mountains 1");
  await page.getByTestId("plains-minimap-portal-outpost").waitFor({ state: "attached" });
  await expect(page, "The Mountains 1 has no gate back to The Ruins 3", (await page.getByTestId("plains-minimap-portal-ruins3").count()) === 0);
  await expect(page, "The Mountains 1 has no gate up to The Cloudtop", (await page.getByTestId("plains-minimap-portal-cloudtop").count()) === 0);
  await snowBlows(page, "mountains1", "far");
  await expect(page, "a monster of The Mountains 1 comes into view", monsterInView(page, "mountains1"));
  await page.screenshot({ path: `${OUT}/plains-mountains-1.png` });
  await page.setViewportSize(SMALL_PHONE);
  await quiet(page);
  await page.screenshot({ path: `${OUT}/plains-mountains-1-667.png` });
  await toGarden(page);
  await nearSnowBlowsOnTestPageAtAnySpeed();
  await expect(page, `the snow is thicker the higher the map (${JSON.stringify(snowSeen)})`, Object.values(snowSeen).every((layer) => layer.mountains1 < layer.mountains2 && layer.mountains2 < layer.mountains3 && layer.mountains3 === 1));
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-mountains-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains mountains: the World map shows The Mountains with nothing shut, The Mountains 2 and 3 teleport in, The Outpost's far gate walks into The Mountains 1, and The Mountains 3 leads on to The Desert 1.");
