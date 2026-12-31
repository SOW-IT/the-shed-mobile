#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BASE, outFolder } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-plains-packed-art");
const TIMEOUT_MS = 60_000;
const FIRST_LOAD_MS = 180_000;
const SMALL_PHONE = { width: 667, height: 375 };
const SHEET_WIDE = 736;
const MONSTER_CELL = 256;
const SPOIL_CELL = 160;
const TOLERANCE = 0.03;

const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};

const open = async (query) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: SMALL_PHONE, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-plains-dark?${query}`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-me").waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="plains-world"] img')].every((image) => image.complete && image.naturalWidth > 0));
  return page;
};

const cutsFrom = (page, sheet) =>
  page.evaluate((name) => {
    const cut = (image) => {
      const frame = image.parentElement?.parentElement;
      const [inner, outer] = [image.parentElement, frame].map((node) => node?.getBoundingClientRect().width ?? 0);
      return { scale: outer > 0 ? inner / outer : 0, clips: frame ? getComputedStyle(frame).overflow === "hidden" : false };
    };
    return [...document.querySelectorAll("img")].filter((image) => image.src.includes(name)).map(cut);
  }, sheet);
const near = (value, wanted) => Math.abs(value / wanted - 1) <= TOLERANCE;

try {
  const unlit = await open("scene=bench-spells-highlands1&mood=off");
  const bagpipes = await cutsFrom(unlit, "bagpipe-sheet");
  expect(`unlit, the bagpipes are drawn from their sheet, one cell wide and clipped (${JSON.stringify(bagpipes)})`, bagpipes.length > 0 && bagpipes.every(({ scale, clips }) => clips && near(scale, SHEET_WIDE / MONSTER_CELL)));
  const flushed = await unlit
    .waitForFunction(() => [...document.querySelectorAll('[data-testid="plains-monster-hurt"]')].map((node) => getComputedStyle(node)).find((style) => (style.maskImage || style.webkitMaskImage || "").includes("bagpipe-sheet")), null, { timeout: 30_000 })
    .then((found) => found.evaluate((style) => style.maskSize || style.webkitMaskSize))
    .catch(() => null);
  await unlit.screenshot({ path: `${OUT}/1-bagpipes-unlit.png` });
  expect(`a hit bagpipe flushes in the shape of its own cell (${flushed})`, flushed !== null && flushed.startsWith(`${(100 * SHEET_WIDE) / MONSTER_CELL}%`));

  const lit = await open("scene=bench-spells-ruins3");
  await lit.screenshot({ path: `${OUT}/2-jackals-lit.png` });
  expect("lit, the jackals are drawn from their lit body, not the plain sheet", (await cutsFrom(lit, "jackal-sheet")).length === 0 && (await lit.locator('img[src*="ruins-jackal-body"]').count()) > 0);

  const drop = await open("scene=bench-pickups-ruins3&at=3200");
  const collars = await cutsFrom(drop, "jackal-sheet");
  await drop.screenshot({ path: `${OUT}/3-gold-collar-dropped.png` });
  expect(`a dropped gold collar is the spoil cell of the jackal's sheet (${JSON.stringify(collars)})`, collars.length === 1 && collars[0].clips && near(collars[0].scale, SHEET_WIDE / SPOIL_CELL));
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

if (failures.length > 0) {
  for (const failure of failures) console.log(`FAIL ${failure}`);
  process.exit(1);
}
console.log("PASS packed monsters and spoils are cut from their sheets, unlit, flushed and dropped");
