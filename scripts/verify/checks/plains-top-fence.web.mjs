#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { curveShape } from "../../lib/curveShape.mjs";
import { FENCE_PERSON, person } from "../../lib/sweepSeedData.mjs";
import { panInto } from "../../lib/plainsBossCheck.mjs";
import { arrowKeys, headFor, pathTo, standable } from "../../lib/plainsWalk.mjs";
import { BASE, finish, outFolder, signInAs, stepExpect } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-plains-top-fence");
const TIMEOUT_MS = 60_000;
const STILL_FRAMES = 60;
const MOST_FRAMES = 2400;
const NEAREST_PX = 4;
const MOVED_PX = 8;
const FARTHEST_PX = 90;
const ROOMY = { width: 900, height: 700 };
const SMALL_PHONE = { width: 667, height: 375 };
const MAPS = [
  { map: "plains1", title: "The Plains 1" },
  { map: "forest3", title: "The Forest 3" },
  { map: "beach2", title: "The Beach 2" },
];

const email = person(FENCE_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = stepExpect(failures, OUT);

// The fighter is Lv. 15, like The Beach 2's monsters, and one can beat them on the walk up: #931's CI met a pig on the
// path and stopped 524 px short of the fence, defeated. So a map whose walk ends in defeat is walked again, from the
// Garden, up to WALK_TRIES times.
const WALK_TRIES = 3;
const defeated = (page) => page.getByTestId("plains-defeated").count().then((n) => n > 0);
const backFromDefeat = async (page) => {
  await page.getByTestId("plains-defeated").getByText("Back to the Garden", { exact: true }).click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};

const toGarden = async (page) => {
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-defeated").count()) > 0) await backFromDefeat(page);
  if ((await page.getByTestId("plains-me").count()) > 0) {
    await page.getByTestId("plains-leave").click();
    await page.getByTestId("plains-leave-garden").click();
    await page.getByTestId("world-me").waitFor({ state: "attached" });
    await page.goto(`${BASE}/world`);
    await page.getByTestId("world-me").waitFor({ state: "attached" });
  }
};

const teleportFromGarden = async (page, map, title) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map").waitFor();
  await panInto(page, `world-map-spot-${map}`);
  await page.getByTestId(`world-map-spot-${map}`).click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("world-me").waitFor({ state: "detached" });
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
};

const settle = (page, testId) =>
  page.evaluate(
    ([still, most, id]) =>
      new Promise((done) => {
        let last = null;
        let same = 0;
        let frames = 0;
        const look = () => {
          const box = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
          const at = box ? `${Math.round(box.left)},${Math.round(box.top)}` : null;
          same = at !== null && at === last ? same + 1 : 0;
          last = at;
          frames += 1;
          if (same >= still) done(true);
          else if (frames >= most) done(false);
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
    [STILL_FRAMES, MOST_FRAMES, testId],
  );

/**
 * A map that changed shape can have a block or a trunk between where you arrive and the fence (The Forest 3's Great
 * Tree), so the walk up starts under open sky (map-layouts.md, "Checks that hard-code today's spots"): the nearest
 * column with nothing above you, read from the room's own ground (a dev build's `plainsTrace`).
 */
const curves = curveShape();
const CLEAR = 0.7;
const TRUNK = 0.45;
const openAbove = (ground, x, z) =>
  ground.blocks.every((b) => (curves.isCurve(b) ? Array.from({ length: Math.ceil((z - ground.edges.minZ) / 0.25) }, (_, i) => z - i * 0.25).every((up) => !curves.inside(b, x, up, CLEAR)) : b.shape === "box" ? x <= b.minX - CLEAR || x >= b.maxX + CLEAR || b.minZ >= z : Math.abs(x - b.x) >= b.rx + CLEAR || b.z - b.rz >= z)) &&
  ground.trees.every((t) => Math.abs(t.x - x) >= TRUNK + CLEAR || t.z >= z);
const openColumn = (ground, me) => {
  const { minX, maxX } = ground.edges;
  for (let off = 0; off < maxX - minX; off += 0.25) for (const x of [me.x - off, me.x + off]) if (x > minX + 1 && x < maxX - 1 && standable(ground, x, me.z) && openAbove(ground, x, me.z)) return x;
  return null;
};
const nearestOpen = (ground, me) => {
  for (let { z } = me; z > ground.edges.minZ + 1; z -= 0.5) {
    const x = openColumn(ground, { x: me.x, z });
    if (x !== null) return { x, z };
  }
  throw new Error(`no open column to the fence from ${me.x.toFixed(1)}, ${me.z.toFixed(1)}`);
};
const WALK_STEP_MS = 120;
const WALK_MS = 40_000;
const walkTo = async (page, ground, to) => {
  for (const until = Date.now() + WALK_MS; Date.now() < until && !(await defeated(page)); ) {
    const me = await page.evaluate(() => window.seen.me);
    const way = pathTo(ground, me, to, { near: 0.5 });
    if (!way) throw new Error(`no way from ${me.x.toFixed(1)}, ${me.z.toFixed(1)} to open sky`);
    if (way.length === 1) return;
    const head = headFor(ground, way);
    const keys = arrowKeys(head.x - me.x, head.z - me.z, true);
    for (const key of keys) await page.keyboard.down(key);
    await page.evaluate((ms) => new Promise((done) => setTimeout(done, ms)), WALK_STEP_MS);
    for (const key of keys) await page.keyboard.up(key);
  }
};
const underOpenSky = async (page) => {
  await page.waitForFunction(() => window.seen?.me && window.seen.ground);
  const { me: arrived, ground } = await page.evaluate(() => window.seen);
  const open = nearestOpen(ground, arrived);
  if (open.z < arrived.z) await walkTo(page, ground, open);
  const { me } = await page.evaluate(() => window.seen);
  const x = openColumn(ground, me) ?? open.x;
  if (Math.abs(x - me.x) < 0.2) return;
  const key = x > me.x ? "ArrowRight" : "ArrowLeft";
  await page.keyboard.down(key);
  try {
    await page.waitForFunction((to) => document.querySelector('[data-testid="plains-defeated"]') || Math.abs(window.seen.me.x - to) < 0.2 || (to > window.seen.me.x) !== (to > window.seen.was), x, { polling: "raf" });
  } finally {
    await page.keyboard.up(key);
  }
};

const dotTop = (page) => page.evaluate(() => document.querySelector('[data-testid="plains-minimap-me"]')?.getBoundingClientRect().top ?? null);

const walkUpToTheFence = async (page) => {
  const from = await dotTop(page);
  await page.keyboard.down("ArrowUp");
  try {
    await page.waitForFunction(
      ([was, far]) => {
        const top = document.querySelector('[data-testid="plains-minimap-me"]')?.getBoundingClientRect().top;
        return document.querySelector('[data-testid="plains-defeated"]') !== null || (top !== undefined && was !== null && was - top > far);
      },
      [from, MOVED_PX],
      { polling: "raf" },
    );
    return !(await defeated(page)) && (await settle(page, "plains-minimap-me"));
  } finally {
    await page.keyboard.up("ArrowUp");
  }
};

const fieldTops = (page) =>
  page.evaluate(() => {
    const tops = (selector) => [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect().top);
    const strips = [...document.querySelectorAll('[data-testid="plains-fence-section"]')].map((el) => el.getBoundingClientRect().bottom);
    return {
      line: strips.length > 0 ? Math.max(...strips) : null,
      strips: strips.length,
      me: tops('[data-testid="plains-me"]')[0] ?? null,
      trees: tops('[data-testid="plains-tree"]'),
      monsters: tops('[data-testid="plains-monster"], [data-testid="plains-monster-locked"]'),
    };
  });

try {
  const context = await browser.newContext({ ...PINNED, viewport: ROOMY, deviceScaleFactor: 2 });
  await context.addInitScript(() => {
    window.seen = { me: null, ground: null, was: null };
    window.plainsTrace = (frame, ground) => {
      window.seen.was = window.seen.me?.x ?? null;
      window.seen.me = frame.me ? { x: frame.me.x, z: frame.me.z } : null;
      window.seen.ground = ground;
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await signInAs(page, email);

  for (const { map, title } of MAPS) {
    await page.setViewportSize(ROOMY);
    let stopped = false;
    for (let tries = 1; tries <= WALK_TRIES; tries++) {
      await toGarden(page);
      await teleportFromGarden(page, map, title);
      await page.getByTestId("plains-fence").waitFor({ state: "attached" });
      await underOpenSky(page);
      stopped = await walkUpToTheFence(page);
      if (!(await defeated(page))) break;
      console.log(`${title}: try ${tries}: a monster beat the fighter on the walk up`);
      await backFromDefeat(page);
      stopped = false;
    }
    await expect(page, `${title}: walking up comes to a stop`, stopped);
    const seen = await fieldTops(page);
    await page.screenshot({ path: `${OUT}/plains-top-fence-${map}-900.png` });
    await expect(page, `${title}: the fence is drawn along the top (${seen.strips} painted strips)`, seen.strips >= 5 && seen.line !== null);
    const gap = seen.me !== null && seen.line !== null ? seen.me - seen.line : null;
    await expect(page, `${title}: you stop just in front of the fence, not in the sky (${gap} px below its foot)`, gap !== null && gap >= NEAREST_PX && gap <= FARTHEST_PX);
    await expect(page, `${title}: no tree stands on the fence line or above it`, seen.line !== null && seen.trees.every((top) => top > seen.line + NEAREST_PX));
    await expect(page, `${title}: no monster stands above the fence`, seen.line !== null && seen.monsters.every((top) => top > seen.line));

    await page.setViewportSize(SMALL_PHONE);
    await expect(page, `${title}: the field settles at 667x375`, settle(page, "plains-me"));
    const small = await fieldTops(page);
    await page.screenshot({ path: `${OUT}/plains-top-fence-${map}-667.png` });
    await expect(page, `${title}: at 667x375 you still stand in front of the fence`, small.me !== null && small.line !== null && small.me - small.line >= NEAREST_PX);
  }
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-top-fence-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Plains top fence: The Plains 1, The Forest 3 and The Beach 2 have a fence along the top instead of trees, and walking up stops you just in front of it, out of the sky, at 900x700 and 667x375.");
