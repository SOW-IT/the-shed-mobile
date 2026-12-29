#!/usr/bin/env node
// The lit maps on the bench's test page (/e2e-plains-dark), each fight held at one moment: The Plains 1 to 3 are drawn
// lit as day, with names and levels dressed as on an unlit map, and The Mountains 3 as dusk, with a plate behind them.
// Spells light the ground on all four, and something drifts behind and in front of the fight.
// A phone that falls behind gives up the near air and then the spells' light, or that light first where nothing drifts.
// A mini boss is lit as its monster is, standing, hit and dying, and the longest name fits its plate at dusk.
// The scenes are scripted, so nothing here depends on a room.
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
const OUT = arg("out") ?? "check-plains-light";
const TIMEOUT_MS = 60_000;
const FIRST_LOAD_MS = 180_000;
/** A moment with a Fireball's light on the ground. */
const HELD_AT = 3700;
/** Slower than the 24 ms a frame that counts as falling behind (BEHIND_GAP_MS in moodLight.ts). */
const SLOW_FRAME_MS = 45;
/** Longer than the fight ever goes between two spells that light the ground. */
const GONE_MS = 1200;
const NO_PLATE = "rgba(0, 0, 0, 0)";
const MAPS = [
  { map: "plains1", field: "field-plains-1", dusk: false },
  { map: "plains2", field: "field-plains-2", dusk: false },
  { map: "plains3", field: "field-plains-3", dusk: false },
  { map: "mountains3", field: "field-mountains-3", dusk: true },
  { map: "forest1", field: "field-forest-1", dusk: false },
  { map: "forest2", field: "field-forest-2", dusk: false },
  { map: "forest3", field: "field-forest-3", dusk: false },
  { map: "beach1", field: "field-beach-1", dusk: false },
  { map: "beach2", field: "field-beach-2", dusk: false },
  { map: "highlands1", field: "field-highlands-1", dusk: false },
  { map: "highlands2", field: "field-highlands-2", dusk: false },
  { map: "highlands3", field: "field-highlands-3", dusk: false },
  { map: "ruins1", field: "field-ruins-1", dusk: false },
  { map: "ruins2", field: "field-ruins-2", dusk: false },
  { map: "ruins3", field: "field-ruins-3", dusk: false },
  { map: "mountains1", field: "field-mountains-1", dusk: false },
  { map: "mountains2", field: "field-mountains-2", dusk: false },
  { map: "desert1", field: "field-desert-1", dusk: false },
  { map: "desert2", field: "field-desert-2", dusk: false },
  { map: "desert3", field: "field-desert-3", dusk: true },
  { map: "outpost", field: "field-outpost", dusk: true },
  { map: "cloudtop", field: "field-cloudtop", dusk: false },
  { map: "cloudtop2", field: "field-cloudtop-2", dusk: false },
  { map: "cloudtop3", field: "field-cloudtop-3", dusk: false },
];

const UNDERGROUND = [
  { map: "caverns1", field: "field-caverns-1" },
  { map: "caverns2", field: "field-caverns-2", hides: true },
  { map: "caverns3", field: "field-caverns-3", hides: true },
  { map: "caverns4", field: "field-caverns-4" },
  { map: "cavecamp", field: "field-cave-camp", dark: false },
  { map: "metro1", field: "field-metro-1", dark: false },
  { map: "metro2", field: "field-metro-2", dark: false },
  { map: "metro3", field: "field-metro-3", dark: false },
  { map: "metro4", field: "field-metro-4", dark: false },
  { map: "temple", field: "field-temple", dark: false },
  { map: "cellar", field: "field-cellar", dark: false },
  { map: "quarry", field: "field-quarry", dark: false },
];

/** Each lit map's mini boss, by its monster's pictures: The Plains 3 and The Mountains 3 have none. */
const MINIS = [
  { map: "plains1", name: "Big Green Snail", look: "golden", picture: "green-snail" },
  { map: "plains2", name: "Big Blue Snail", look: "golden", picture: "blue-snail" },
  { map: "forest1", name: "Big Slime", look: "forest", picture: "slime" },
  { map: "forest2", name: "Big Horned Mushroom", look: "forest", picture: "horned-mushroom" },
  { map: "beach1", name: "Big Pig", look: "beach1", picture: "pig" },
  { map: "beach2", name: "Big Lobster", look: "beach2", picture: "lobster" },
  { map: "highlands1", name: "Big Deer", look: "highlands", picture: "deer" },
  { map: "highlands2", name: "Big Boar", look: "highlands", picture: "boar" },
  { map: "ruins1", name: "Big Skeleton", look: "ruins", picture: "skeleton" },
  { map: "ruins2", name: "Big Mummy", look: "ruins", picture: "mummy" },
  { map: "mountains1", name: "Big Mountain Goat", look: "alpine", picture: "mountain-goat" },
  { map: "mountains2", name: "Big Wolf", look: "alpine", picture: "wolf" },
  { map: "desert1", name: "Big Scorpion", look: "desert", picture: "scorpion" },
  { map: "desert2", name: "Big Vulture", look: "desert", picture: "vulture" },
  { map: "cloudtop", name: "Big Cloud Lamb", look: "cloudtop", picture: "cloud-lamb" },
  { map: "cloudtop2", name: "Big Sky Ray", look: "cloudtop", picture: "sky-ray" },
  { map: "cloudtop3", name: "Big Thunderhead", look: "cloudtop", picture: "thunderhead" },
];
const PAINED = ["green-snail", "blue-snail", "slime", "horned-mushroom", "cloud-lamb"];
/** Shown on a dusk map that has no mini boss of its own (`miniView` in crowdBench.ts). */
const LONGEST = "Big Horned Mushroom";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};

const look = async ({ map, field, dusk }) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 844, height: 390 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-plains-dark?unlit=1&scene=bench-spells-${map}&at=${HELD_AT}`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-me").waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-mood-pool").first().waitFor({ state: "attached" });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="plains-world"] img')].every((image) => image.complete && image.naturalWidth > 0));
  await page.screenshot({ path: `${OUT}/${map}.png` });
  const seen = await page.evaluate(() => ({
    depths: ["plains-mood-pool", "plains-air-far"].map((id) => {
      let node = document.querySelector(`[data-testid="${id}"]`);
      while (node && getComputedStyle(node).zIndex.match(/^(auto|0)$/)) node = node.parentElement;
      return node && Number(getComputedStyle(node).zIndex);
    }),
    field: document.querySelector('[data-testid="plains-field-art"] img').src,
    plates: [...document.querySelectorAll('[data-testid="plains-world"] *')].filter((node) => node.childElementCount === 0 && /^Lv\. \d+$/.test(node.textContent)).map((node) => getComputedStyle(node).backgroundColor),
    air: ["near", "far"].map((layer) => document.querySelectorAll(`[data-testid="plains-air-${layer}"]`).length),
  }));
  expect(`${map} is drawn on its lit ground (${seen.field})`, seen.field.includes(field) && seen.field.includes(".webp"));
  expect(`${map} shows its monsters' levels`, seen.plates.length > 0);
  expect(`${map}'s levels have ${dusk ? "a plate" : "no plate"} behind them (${[...new Set(seen.plates)]})`, seen.plates.every((plate) => (plate !== NO_PLATE) === dusk));
  expect(`${map} has something in its air behind and in front of the fight (${seen.air})`, seen.air.every((layers) => layers === 1));
  expect(`${map}'s far air is as deep as the light on its ground, under the attack warnings (${seen.depths})`, seen.depths[0] < 0 && seen.depths[0] === seen.depths[1]);
  await context.close();
};

const hiddenOn = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="plains-dark-eyes"]')].filter((eyes) => Number(getComputedStyle(eyes).opacity) > 0.5).length);

const glowOnly = async ({ map, field, dark = true, hides = false }) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 844, height: 390 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-plains-dark?unlit=1&scene=bench-spells-${map}&at=${HELD_AT}`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-me").waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-mood-pool").first().waitFor({ state: "attached" });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="plains-world"] img')].every((image) => image.complete && image.naturalWidth > 0));
  await page.screenshot({ path: `${OUT}/${map}.png` });
  const seen = await page.evaluate(() => ({
    pictures: [...document.querySelectorAll('[data-testid="plains-world"] img')].map((image) => decodeURIComponent(image.src)),
    air: document.querySelectorAll('[data-testid^="plains-air-"]').length,
    shining: [...document.querySelectorAll('[data-testid="plains-light-spell"]')].filter((light) => Number(getComputedStyle(light).opacity) > 0).length,
  }));
  const grounds = seen.pictures.filter((src) => src.includes(field));
  expect(`${map} keeps its own ground (${grounds})`, grounds.length > 0 && grounds.every((src) => !src.includes("/mood/")));
  expect(`${map}'s spells light the dark round them, or none where it is not dark (${seen.shining})`, dark ? seen.shining > 0 : seen.shining === 0);
  expect(`${map} has nothing drifting (${seen.air})`, seen.air === 0);
  if (hides) {
    const shown = await hiddenOn(page);
    await page.goto(`${BASE}/e2e-plains-dark?unlit=1&scene=bench-spells-${map}&at=${HELD_AT}&mood=off`, { timeout: FIRST_LOAD_MS });
    await page.getByTestId("plains-dark-eyes").first().waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
    await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="plains-world"] img')].every((image) => image.complete && image.naturalWidth > 0));
    const unlit = await hiddenOn(page);
    expect(`${map}'s spells show monsters the dark hides (${unlit} hidden without their light, ${shown} with it)`, shown < unlit);
  }
  await context.close();
};

const watchEdge = () => {
  globalThis.isRed = (paint) => {
    const [red, green, blue, alpha = 1] = (/rgba?\(([^)]*)\)/.exec(paint)?.[1] ?? "0, 0, 0, 0").split(",").map(Number);
    return alpha > 0.3 && red > 150 && red > 2 * green && red > 2 * blue;
  };
  globalThis.brightestEdge = 0;
  const look = () => {
    const edge = document.querySelector('[data-testid="plains-hurt-edge"]');
    const style = edge && getComputedStyle(edge);
    if (style && style.boxShadow.includes("inset") && globalThis.isRed(style.boxShadow)) globalThis.brightestEdge = Math.max(globalThis.brightestEdge, Number(style.opacity));
    requestAnimationFrame(look);
  };
  look();
};

/** The mini-boss scene of a map, its pictures loaded: what each picture of a monster there is, and the mini bosses' names. */
const minisOn = async (map, name) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 844, height: 390 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.addInitScript(`globalThis.readLitSheets = ${readLitSheets}`);
  await page.addInitScript(watchEdge);
  await page.goto(`${BASE}/e2e-plains-dark?unlit=1&scene=bench-mini-${map}&at=${HELD_AT}`, { timeout: FIRST_LOAD_MS });
  await page.getByText(name).first().waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="plains-world"] img')].every((image) => image.complete && image.naturalWidth > 0));
  await page.waitForFunction(() => globalThis.brightestEdge > 0.9);
  await page.screenshot({ path: `${OUT}/mini-${map}.png` });
  const seen = await page.evaluate((called) => ({
    pictures: [...document.querySelectorAll('[data-testid="plains-world"] img')].map((image) => decodeURIComponent(image.src)),
    sheets: globalThis.readLitSheets().map(({ picture, cell }) => ({ picture, cell })),
    hurt: [...document.querySelectorAll('[data-testid="plains-monster-hurt"]')].map((flush) => getComputedStyle(flush)).filter((style) => globalThis.isRed(style.backgroundColor) && Number(style.opacity) > 0.3 && (style.maskImage || style.webkitMaskImage).startsWith("url(")).length,
    edge: globalThis.brightestEdge,
    names: [...document.querySelectorAll('[data-testid="plains-world"] *')].filter((node) => node.childElementCount === 0 && node.textContent.startsWith(called)).map((node) => ({ text: node.textContent, cut: node.scrollWidth > node.clientWidth })),
  }), name);
  await context.close();
  return seen;
};

const litMinis = async ({ map, name, look, picture }) => {
  const { pictures, sheets, names, hurt, edge } = await minisOn(map, name);
  const drawn = pictures.filter((src) => src.includes(picture));
  const lit = (of) => sheets.filter((sheet) => sheet.picture.includes(`${look}-${picture}-body`) && CELLS[sheet.cell].startsWith(of)).length;
  expect(`${map} shows ${name} standing and hit, by name (${names.map(({ text }) => text)})`, names.length === 2);
  const beaten = PAINED.includes(picture) ? 2 : 1;
  expect(`${map}'s mini bosses and their small one are lit (${lit("sun")} standing, ${lit("dying")} pained or dying, ${beaten} wanted)`, lit("sun") === 4 - beaten && lit("dying") === beaten);
  expect(`${map} flushes only the one that was just hit (${hurt})`, hurt === 1);
  expect(`${map}'s edge glows red for your own hurt (${edge})`, edge > 0.9);
  expect(`${map} draws none of them unlit (${drawn.filter((src) => !src.includes(`${look}-`))})`, drawn.every((src) => src.includes(`${look}-`)));
};

/**
 * A phone that draws a frame every `SLOW_FRAME_MS`, and what is left of The Plains 1's light at the first moment `gone`
 * has been missing for `GONE_MS`. Slowed by its frames alone, so a busy machine changes nothing. The fight runs: held at
 * one moment, nothing works the light on the ground out again.
 */
const afterFallingBehind = async (air, gone, map = "plains1") => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 844, height: 390 }, reducedMotion: "no-preference" });
  await context.addInitScript((every) => {
    window.requestAnimationFrame = (draw) => window.setTimeout(() => draw(performance.now()), every);
    window.cancelAnimationFrame = (id) => window.clearTimeout(id);
  }, SLOW_FRAME_MS);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-plains-dark?unlit=1&watch=1&air=${air}&scene=bench-spells-${map}`, { timeout: FIRST_LOAD_MS });
  await page.getByTestId("plains-mood-pool").first().waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
  if (gone === "plains-light-spell") await page.getByTestId(gone).first().waitFor({ state: "attached" });
  const left = await page.waitForFunction(({ id, goneMs }) => {
    const count = (testId) => document.querySelectorAll(`[data-testid="${testId}"]`).length;
    const seen = { pools: count("plains-mood-pool"), near: count("plains-air-near"), far: count("plains-air-far") };
    if (count(id) > 0) window.wentAt = undefined;
    else window.wentAt ??= { at: performance.now(), pools: seen.pools };
    // What was there with it as it went: the spells' light goes a second and a half after the near air.
    return window.wentAt && performance.now() - window.wentAt.at > goneMs && { ...seen, pools: window.wentAt.pools };
  }, { id: gone, goneMs: GONE_MS }, { polling: 50 });
  const seen = await left.jsonValue();
  await context.close();
  return seen;
};

const EAGLE_CIRCLES = [
  { map: "mountains1", bold: false },
  { map: "mountains2", bold: true },
  { map: "mountains3", bold: true },
];

const eagleCircle = async ({ map, bold }) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 844, height: 390 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-plains-dark?unlit=1&scene=bench-dive-${map}&at=3600`, { timeout: FIRST_LOAD_MS });
  const circle = page.getByTestId("plains-move-mark-3");
  await circle.waitFor({ state: "attached", timeout: FIRST_LOAD_MS });
  const drawn = await circle.evaluate((ring) => ({ rim: parseFloat(getComputedStyle(ring).borderTopWidth), inside: getComputedStyle(ring).backgroundColor }));
  await page.screenshot({ path: `${OUT}/eagle-${map}.png` });
  expect(`the eagle's circle on ${map} has ${bold ? "a thick rim on a filled inside" : "a thin rim and no filling"} (${JSON.stringify(drawn)})`, (bold ? drawn.rim === 4 : drawn.rim < 3) && (drawn.inside !== NO_PLATE) === bold);
  await context.close();
};

try {
  const looks = [...MAPS.map((lit) => () => look(lit)), ...UNDERGROUND.map((lit) => () => glowOnly(lit))];
  const lookOn = async () => {
    for (let next = looks.shift(); next; next = looks.shift()) await next();
  };
  await Promise.all([lookOn(), lookOn(), lookOn()]);
  await Promise.all(EAGLE_CIRCLES.map(eagleCircle));
  for (const mini of MINIS) await litMinis(mini);
  const { names } = await minisOn("mountains3", LONGEST);
  expect(`the longest name is whole on its plate at dusk (${JSON.stringify(names)})`, names.length === 2 && names.every(({ cut }) => !cut));
  const airy = await afterFallingBehind("on", "plains-air-near");
  expect(`a slow phone gives up the near air before the spells' light (${JSON.stringify(airy)})`, airy.pools > 0 && airy.far === 1);
  const airless = await afterFallingBehind("off", "plains-mood-pool");
  expect(`where nothing drifts, a slow phone gives up the spells' light (${JSON.stringify(airless)})`, airless.near === 0 && airless.far === 0);
  const underground = await afterFallingBehind("on", "plains-light-spell", "caverns2");
  expect(`in the dark, a slow phone gives up the light spells cast on it (${JSON.stringify(underground)})`, underground.near === 0 && underground.far === 0);
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}

if (failures.length > 0) {
  for (const failure of failures) console.log(`FAIL ${failure}`);
  process.exit(1);
}
console.log("PASS each lit map has its own ground, its air, its spells' light, and names dressed for day or dusk, and its mini boss lit");
