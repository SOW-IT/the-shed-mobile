#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { settledTop } from "../../lib/settledTop.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { MAP_ZOOM_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-world-map-zoom";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
// HEIGHT in src/world/plains/worldMapLayout.ts.
const BOARD_HEIGHT = 895;
const LEAST_LABEL_PX = 10;
// The areas of more than one place (REGIONS in src/world/plains/worldMapLayout.ts), as the whole map names them.
const AREAS = ["Plains", "Forest", "Beach", "Highlands", "Ruins", "Mountains", "Desert", "Caverns", "Metro", "Terraces", "Cloudtop"];
const QUIET_FRAMES = 6;

mkdirSync(OUT, { recursive: true });
const fighter = person(MAP_ZOOM_PERSON);
console.log(`${fighter.email} zooms the World map out and in, pans it, and taps its places`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const boxOf = (page, id) => page.getByTestId(id).boundingBox();
const inside = (inner, outer) => inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.width <= outer.x + outer.width + 1 && inner.y + inner.height <= outer.y + outer.height + 1;
const scaleOf = async (page) => (await boxOf(page, "world-map-board")).height / BOARD_HEIGHT;
const scaleBecomes = (page, test) =>
  page.waitForFunction(
    ({ height, test }) => {
      const board = document.querySelector('[data-testid="world-map-board"]')?.getBoundingClientRect();
      const window = document.querySelector('[data-testid="world-map-window"]')?.getBoundingClientRect();
      if (!board || !window) return false;
      if (test === "fit") return board.width <= window.width + 1 && board.height <= window.height + 1;
      const scale = board.height / height;
      return scale > test.above || scale < test.below;
    },
    { height: BOARD_HEIGHT, test }
  );
const quiet = (page) => page.evaluate((frames) => new Promise((done) => { let left = frames; const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick)); requestAnimationFrame(tick); }), QUIET_FRAMES);
const smallestLabel = async (page) => {
  const spots = await page.locator('[data-testid^="world-map-spot-"]').count();
  if (spots === 0) return 0;
  return labelSizes(page);
};
const labelSizes = (page) =>
  page.evaluate(() => {
    const spots = [...document.querySelectorAll('[data-testid^="world-map-spot-"], [data-testid^="world-map-region-"]')];
    const sizes = spots.flatMap((spot) => [...spot.querySelectorAll("div")].filter((node) => node.children.length === 0 && node.textContent.trim() && !/ionicons/i.test(getComputedStyle(node).fontFamily)).map((node) => parseFloat(getComputedStyle(node).fontSize)));
    return sizes.length === 0 ? 0 : Math.min(...sizes);
  });
const asks = async (page, spot, title) => {
  await page.getByTestId(`world-map-spot-${spot}`).click();
  const dialog = page.getByTestId("teleport-dialog");
  await dialog.waitFor();
  const said = (await dialog.textContent()) ?? "";
  await page.getByTestId("teleport-no").click();
  await dialog.waitFor({ state: "detached" });
  return said.includes(`Teleport to ${title}?`);
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 667, height: 375 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(fighter.email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await page.getByTestId("world-map-locked-forest1").waitFor();

  // A full-screen map (Daniel, 14 Dec): edge to edge with no card, border or title, and one X at the top right, a
  // whole 44-point tap on screen. It only fades in, so it is in place from its first frame.
  const window = await boxOf(page, "world-map-window");
  await expect(page, `the map fills the whole 667x375 screen (window ${window.x},${window.y} ${window.width}x${window.height})`, window.x === 0 && window.y === 0 && window.width === 667 && window.height === 375);
  await expect(page, "no 'World map' title over the map", (await page.getByTestId("world-map").getByText("World map", { exact: true }).count()) === 0);
  const close = await boxOf(page, "world-map-close");
  await expect(page, `the X is a 44-point tap at the top right, on screen (${close.x},${close.y} ${close.width}x${close.height})`, close.width >= 44 && close.height >= 44 && close.x + close.width <= 667 && close.y >= 0 && close.x > 667 / 2 && close.y < 375 / 4);
  const opening = await scaleOf(page);
  await expect(page, `the map opens at today's framing, scale 1 on a 375 high screen (got ${opening.toFixed(2)})`, Math.abs(opening - 1) < 0.01);
  await expect(page, "it opens with 'You are here' on the Garden, inside the window", inside(await boxOf(page, "world-map-here"), window));
  const hereText = page.getByTestId("world-map-here").getByText("You are here", { exact: true });
  const line = await hereText.evaluate((node) => ({ tall: node.getBoundingClientRect().height, size: parseFloat(getComputedStyle(node).fontSize), cut: node.scrollWidth > node.clientWidth + 1 }));
  await expect(page, `'You are here' is on one line, whole (${line.tall} px tall at ${line.size} px${line.cut ? ", cut short" : ""})`, line.tall < line.size * 2 && !line.cut);
  // The card fades in: photograph it once it has.
  await settledTop(page, "world-map-window");
  await page.screenshot({ path: `${OUT}/world-map-zoom-0-opening.png` });

  await page.getByTestId("world-map-fit").click();
  await scaleBecomes(page, "fit");
  const fit = await scaleOf(page);
  await expect(page, `Show the whole map zooms out (scale ${fit.toFixed(2)})`, fit < opening);
  await expect(page, "the whole board fits in the window", inside(await boxOf(page, "world-map-board"), await boxOf(page, "world-map-window")));
  await expect(page, "zoomed all the way out, Zoom out and Show the whole map are off", (await page.getByTestId("world-map-zoom-out").isDisabled()) && (await page.getByTestId("world-map-fit").isDisabled()));
  const named = (await page.getByTestId(/^world-map-region-/).allTextContents()).map((text) => text.trim());
  await expect(page, `zoomed out, every area is named (got ${named.join(", ")})`, named.length === AREAS.length && AREAS.every((area) => named.includes(area)));
  const least = await smallestLabel(page);
  await expect(page, `zoomed out, no place's or region's name is smaller than ${LEAST_LABEL_PX} px (smallest ${least})`, least >= LEAST_LABEL_PX);
  await expect(page, "zoomed out, the Garden's player count still shows", (await page.getByTestId("world-map-count-garden").count()) === 1);
  await expect(page, "zoomed out, The Forest 1 still shows its lock", (await page.getByTestId("world-map-locked-forest1").count()) === 1);
  await page.screenshot({ path: `${OUT}/world-map-zoom-1-whole-map.png` });
  await expect(page, "zoomed out, tapping The Plains 3 asks to teleport there", asks(page, "plains3", "The Plains 3"));
  await page.getByTestId("world-map-spot-forest1").click();
  const notice = page.getByTestId("world-map-notice");
  await notice.waitFor();
  await expect(page, "zoomed out, tapping the locked Forest 1 says what level it needs", ((await notice.textContent()) ?? "").includes("Reach Lv. 9 to go to The Forest 1."));
  // The Metro has spots since its panel (Daniel, 16 Dec 2026), with the usual level rule. From the whole map again: on a
  // loaded Mac the taps before it once zoomed the map in, as a double tap, and panned its panel off screen (16 Dec).
  if (await page.getByTestId("world-map-fit").isEnabled()) {
    await page.getByTestId("world-map-fit").click();
    await scaleBecomes(page, "fit");
  }
  await page.getByTestId("world-map-spot-metro1").click();
  const metroNotice = page.getByTestId("world-map-notice").filter({ hasText: "Reach Lv. 65 to go to The Metro 1." });
  await expect(page, "zoomed out, tapping The Metro 1 in its panel says it needs Lv. 65", metroNotice.waitFor({ timeout: 5_000 }).then(() => true, () => false));
  // Two places tapped one right after the other are two taps, not a double tap: on the web the second zoomed the map
  // in round it, and this check then found 'You are here' off screen (16 Dec).
  if (await page.getByTestId("world-map-fit").isEnabled()) {
    await page.getByTestId("world-map-fit").click();
    await scaleBecomes(page, "fit");
  }
  // On main before the fix, The Forest 1 tapped just after the Metro's zoomed in round it, and the Metro went off screen:
  // each tap is a short try, and the zoom is read after each.
  const twoTapsFrom = await scaleOf(page);
  const twoTapsScales = [];
  for (const spot of ["forest1", "metro1"]) {
    await page.getByTestId(`world-map-spot-${spot}`).click({ timeout: 5_000 }).catch(() => {});
    await quiet(page);
    twoTapsScales.push(await scaleOf(page));
  }
  const twoTapsAsked = await metroNotice.isVisible();
  await expect(page, `two places tapped one right after the other leave the zoom alone, and the second says what it needs (scale ${twoTapsFrom.toFixed(2)}, then ${twoTapsScales.map((scale) => scale.toFixed(2)).join(", ")}; Metro notice ${twoTapsAsked ? "shown" : "not shown"})`, twoTapsAsked && twoTapsScales.every((scale) => Math.abs(scale - twoTapsFrom) < 0.01));

  // Zoom in from the whole map, a tap at a time, until closer than it opened: how many taps that takes depends on the
  // fit, which the board's height sets (from 0.42 at 895 high, three: 0.63, 0.94, 1.41). Each tap must zoom in, and it
  // stops once past the opening, at most one tap after 1.5 a tap should have got there (a fourth tap past 1.41 found
  // Zoom in off, 16 Dec).
  const taps = Math.ceil(Math.log(opening / fit) / Math.log(1.5)) + 1;
  const scales = [fit];
  for (let tap = 0, at = fit; tap < taps && at <= opening; tap++, at = await scaleOf(page)) {
    await page.getByTestId("world-map-zoom-in").click();
    await scaleBecomes(page, { above: at + 0.01, below: 0 });
    scales.push(await scaleOf(page));
  }
  console.log(`zoom in: ${scales.map((scale) => scale.toFixed(3)).join(" > ")}`);
  const closer = await scaleOf(page);
  await expect(page, `Zoom in goes past the opening scale (${closer.toFixed(2)})`, closer > opening);
  await expect(page, "zoomed in round where you are, 'You are here' stays in the window", inside(await boxOf(page, "world-map-here"), await boxOf(page, "world-map-window")));
  await page.screenshot({ path: `${OUT}/world-map-zoom-2-zoomed-in.png` });

  const start = await boxOf(page, "world-map-spot-plains1");
  const grab = { x: start.x + start.width / 2, y: start.y + start.height / 2, width: 1, height: 1 };
  await expect(page, "zoomed in round the Garden, The Plains 1 is still in the window", inside(grab, await boxOf(page, "world-map-window")));
  await expect(page, "zoomed in, tapping The Plains 1 still asks to teleport there", asks(page, "plains1", "The Plains 1"));

  const before = await boxOf(page, "world-map-board");
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x - 120, grab.y - 40, { steps: 10 });
  await page.mouse.up();
  await quiet(page);
  const after = await boxOf(page, "world-map-board");
  await expect(page, `a drag pans the board (moved ${Math.round(after.x - before.x)}, ${Math.round(after.y - before.y)})`, Math.abs(after.x - before.x) > 20 || Math.abs(after.y - before.y) > 20);
  await expect(page, "a drag that starts on a place doesn't ask to teleport", (await page.getByTestId("teleport-dialog").count()) === 0);
  await page.screenshot({ path: `${OUT}/world-map-zoom-3-panned.png` });

  if (await page.getByTestId("world-map-fit").isEnabled()) await page.getByTestId("world-map-fit").click();
  await scaleBecomes(page, "fit");
  const wheelAt = await boxOf(page, "world-map-window");
  const zoomedBy = await scaleOf(page);
  await page.mouse.move(wheelAt.x + wheelAt.width / 2, wheelAt.y + wheelAt.height / 2);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -120);
  await page.keyboard.up("Control");
  await scaleBecomes(page, { above: zoomedBy + 0.01, below: 0 });
  await expect(page, "a trackpad pinch (ctrl + wheel) zooms in", (await scaleOf(page)) > zoomedBy);

  await page.getByTestId("world-map-close").click();
  await page.getByTestId("world-map").waitFor({ state: "detached" });

  // A 402-point phone held sideways (an iPhone 16 Pro) as well as the 375 one: the whole map fits it too, The Metro's
  // panel with it (Daniel, 16 Dec 2026).
  await page.setViewportSize({ width: 874, height: 402 });
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await page.getByTestId("world-map-fit").click();
  await scaleBecomes(page, "fit");
  await expect(page, "on a 402-high screen the whole board fits in the window", inside(await boxOf(page, "world-map-board"), await boxOf(page, "world-map-window")));
  await expect(page, "on a 402-high screen The Metro 3's spot shows", inside(await boxOf(page, "world-map-spot-metro3"), await boxOf(page, "world-map-window")));
  await settledTop(page, "world-map-window");
  await page.screenshot({ path: `${OUT}/world-map-zoom-3-whole-map-402.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/world-map-zoom-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "World map zoom: opens at today's framing, zooms out to the whole map and back in round you, pans by dragging, and its places still answer taps at every zoom." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
