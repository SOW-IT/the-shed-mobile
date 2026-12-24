#!/usr/bin/env node
// Mini bosses (docs/plains/DESIGN.md, "Mini bosses"): on each map visited one comes about 20 s after the room opens, big,
// with its name over it and no banner, and is photographed beside an ordinary one of its kind at the same scale. CI visits
// MAPS; `--maps all` visits every map that has one, for a PR's pictures. shared/plainsMinis.test.ts tests the rules.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { runnerImport } from "vite";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { MINI_BOSS_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-minis";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
/** One from the first area, one that leaps, one with its own move grown. */
const MAPS = ["plains1", "forest1", "mountains1"];
/** As in plains-map-layouts: the whole of most maps on screen. */
const WHOLE_MAP = { width: 3200, height: 1300 };
/** It comes 20 s after the room opens (MINI_FIRST_MS), or up to 35 s after a kill (MINI_RESPAWN_MAX_MS). */
const COMES_WITHIN_MS = 45_000;
/** How big a picture of each is cut from the screen, in units across and up. */
const CUT = { across: 6, up: 5 };

mkdirSync(OUT, { recursive: true });
const { PLAINS, PLAINS_MAPS, MONSTERS, miniOn, plainKind } = (await runnerImport(join(import.meta.dirname, "../../../shared/plains.ts"), { configFile: false, logLevel: "silent" })).module;
const asked = arg("maps");
const maps = asked === "all" ? PLAINS_MAPS.filter((map) => miniOn(map)) : (asked?.split(",") ?? MAPS);
const email = person(MINI_BOSS_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const toGarden = async (page) => {
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
};

const teleportTo = async (page, map, title) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await page.getByTestId(`world-map-spot-${map}`).scrollIntoViewIfNeeded();
  await page.getByTestId(`world-map-spot-${map}`).click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("world-me").waitFor({ state: "detached" });
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  // The trip's veil fades out over the field: wait until it has gone, or the screenshots are dark.
  await page.waitForFunction(() => {
    const veil = document.querySelector('[data-testid="world-veil"]');
    return !veil || Number(getComputedStyle(veil).opacity) === 0;
  });
};

// RN Web paints Image as a background and keeps a transparent img for accessibility.
// Check the painted layer as well as the download, including on slow connections.
const waitForPicture = (page, id) =>
  page.waitForFunction((key) => {
    const nodes = [...document.querySelectorAll(`[data-testid="${key}"]`)];
    return nodes.length > 0 && nodes.every((node) => {
      const img = node.querySelector("img");
      if (!img?.complete || !img.naturalWidth) return false;
      return [...node.children].some((layer) => {
        const box = layer.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && layer.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(layer).backgroundImage !== "none";
      });
    });
  }, id);

/** Where monster `id` stands on the screen, by the field picture's own box, and how many pixels a unit is. */
const onScreen = (page, id) =>
  page.evaluate((wanted) => {
    const { ground, monsters } = window.seen;
    const m = monsters.find((one) => one.id === wanted);
    const field = document.querySelector('[data-testid="plains-field-art"]')?.getBoundingClientRect();
    if (!m || !field) return null;
    const { art } = ground;
    const unit = field.width / (art.maxX - art.minX);
    return { x: field.left + (m.x - art.minX) * unit, y: field.top + ((m.z - art.minZ) / (art.maxZ - art.minZ)) * field.height, unit };
  }, id);

/** A picture of monster `id` and the ground round it, cut inside the screen; false if it isn't on it. */
const cutOut = async (page, id, path) => {
  const at = await onScreen(page, id);
  if (!at || at.x < 0 || at.x > WHOLE_MAP.width || at.y < 0 || at.y > WHOLE_MAP.height) return false;
  const width = Math.min(WHOLE_MAP.width, CUT.across * at.unit);
  const height = Math.min(WHOLE_MAP.height, CUT.up * at.unit);
  const within = (start, size, most) => Math.max(0, Math.min(most - size, start));
  await page.screenshot({ path, clip: { x: within(at.x - width / 2, width, WHOLE_MAP.width), y: within(at.y - height * 0.8, height, WHOLE_MAP.height), width, height } });
  return true;
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: WHOLE_MAP, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    window.seen = { ground: null, monsters: [] };
    window.plainsTrace = (frame, ground) => {
      window.seen.ground = ground;
      window.seen.monsters = frame.monsters.map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z }));
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  for (const map of maps) {
    const { title } = PLAINS[map];
    const kind = miniOn(map);
    const spec = MONSTERS[kind];
    await toGarden(page);
    await teleportTo(page, map, title);
    await waitForPicture(page, "plains-field-art");
    const came = await page
      .waitForFunction((big) => window.seen.monsters.some((m) => m.kind === big), kind, { timeout: COMES_WITHIN_MS })
      .then(() => true)
      .catch(() => false);
    await expect(page, `${title}: ${spec.name} came within ${COMES_WITHIN_MS / 1000} s`, came);
    if (!came) continue;
    const { monsters } = await page.evaluate(() => window.seen);
    const minis = monsters.filter((m) => m.kind.startsWith("big-"));
    await expect(page, `${title}: one mini boss, not ${minis.length}`, minis.length === 1);
    await expect(page, `${title}: ordinary ones of its kind live beside it`, monsters.some((m) => m.kind === plainKind(kind)));
    await expect(page, `${title}: no banner for a mini boss`, (await page.getByTestId("plains-boss-banner").count()) === 0);
    // It fades in as every monster does, and its name shows over it.
    await page.getByText(`${spec.name} Lv. ${spec.level}`, { exact: true }).first().waitFor({ state: "attached" });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/plains-minis-${map}.png` });
    await cutOut(page, minis[0].id, `${OUT}/plains-minis-${map}-big.png`);
    const plain = (await page.evaluate(() => window.seen)).monsters.filter((m) => m.kind === plainKind(kind));
    for (const one of plain) if (await cutOut(page, one.id, `${OUT}/plains-minis-${map}-ordinary.png`)) break;
  }
  await toGarden(page);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-minis-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? `Plains mini bosses: one came, named and without a banner, on ${maps.map((map) => PLAINS[map].title).join(", ")}.` : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
