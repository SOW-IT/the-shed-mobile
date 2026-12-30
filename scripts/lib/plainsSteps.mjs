import { teleport } from "./plainsBossCheck.mjs";
import { PINNED } from "./pinnedBrowser.mjs";
import { BASE, signInAs } from "./webCheck.mjs";

const TIMEOUT_MS = 60_000;
const VIEWPORT = { width: 900, height: 430 };
const SMALL_PHONE = { width: 667, height: 375 };
const MAP_SPAN = 24;
const CLEAR_OF_GATE = 4;
const MAX_STEPS = 600;
const SETTLE_FRAMES = 18;
const DEAD_ZONE_PX = 2;
const STEP_TIMEOUT_MS = 8_000;
const ARRIVE_MS = 12_000;
const MAX_WALK_TRIES = 3;

export const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};

export const signIntoWorld = async (browser, email, trace) => {
  const context = await browser.newContext({ ...PINNED, viewport: VIEWPORT, deviceScaleFactor: 2 });
  await context.addInitScript(trace);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await signInAs(page, email);
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);
  return page;
};

export const arriveIn = async (page, title) => {
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
};

export const centreOf = (page, testId) =>
  page.evaluate((id) => {
    const box = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
    return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
  }, testId);

export const insideWindow = (page) =>
  page.evaluate(({ width, height }) => {
    const box = document.querySelector('[data-testid="world-map-window"]')?.getBoundingClientRect();
    return !!box && box.top >= 0 && box.left >= 0 && box.bottom <= height && box.right <= width;
  }, SMALL_PHONE);

/** The key of the ring that holds `name`, once it is ready. */
export const ringKey = (page, name) =>
  page.waitForFunction((label) => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === label);
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }, `${name}, ready`, { timeout: 30_000 }).then((handle) => handle.jsonValue());

export const zoneOf = (page, skill) => page.waitForFunction((skill) => window.seen.zones.find((zone) => zone.skill === skill) ?? null, skill, { timeout: 10_000 }).then((zone) => zone.jsonValue(), () => null);

export const drew = (page, id) => page.waitForFunction((id) => window.seen.ids[id] === true, id, { timeout: 10_000 }).then(() => true, () => false);

export const gateCleared = ({ span, clear }) => {
  const me = document.querySelector('[data-testid="plains-minimap-me"]');
  const gate = document.querySelector('[data-testid="plains-minimap-portal-garden"]')?.getBoundingClientRect();
  const board = me?.parentElement?.getBoundingClientRect();
  const dot = me?.getBoundingClientRect();
  if (!gate || !board || !dot) return false;
  return ((dot.x + dot.width / 2 - (gate.x + gate.width / 2)) / board.width) * span >= clear;
};

export const walkClearOfGate = async (page) => {
  await page.getByTestId("plains-minimap-me").waitFor({ state: "attached" });
  if (await page.evaluate(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE })) return;
  await page.keyboard.down("d");
  await page.waitForFunction(gateCleared, { span: MAP_SPAN, clear: CLEAR_OF_GATE });
  await page.keyboard.up("d");
};

export const hpText = () => {
  const bars = document.querySelector('[data-testid="plains-bars"]');
  const label = [...(bars?.querySelectorAll("*") ?? [])].find((el) => /^\d+ \/ \d+$/.test(el.textContent ?? ""));
  const match = /^(\d+) \/ (\d+)$/.exec(label?.textContent ?? "");
  return match ? { hp: Number(match[1]), top: Number(match[2]) } : null;
};

export const openSkills = async (page) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
};

export const labelOf = async (page, skill) => {
  const node = page.getByTestId(`plains-skill-row-${skill}`);
  return (await node.waitFor({ timeout: 10_000 }).then(() => true, () => false)) ? node.getAttribute("aria-label") : null;
};

export const intoPlains = async (page) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};

/**
 * Into The Highlands 1: its deer and boars take a Lv. 45 Archer several arrows, where The Plains 1's snails fall to one
 * and leave the hawk nothing alive to peck.
 */
export const intoHighlands = async (page) => {
  await teleport(page, "highlands1", "The Highlands 1");
  await page.waitForFunction(() => window.seen.me !== null);
  // The world's veil fades out as the map comes in: wait it out, so the pictures are of the field.
  await page.waitForFunction(() => {
    const veil = document.querySelector('[data-testid="world-veil"]');
    return veil === null || Number(getComputedStyle(veil).opacity) === 0;
  }, undefined, { timeout: 10_000, polling: 50 });
};

/** Walks east, away from the map's west edge where the Garden's portal lets you in, far enough that a roll back (2.5 units) stays well clear of its pad, and stops facing east. */
export const walkEast = async (page) => {
  const from = await page.evaluate(() => window.seen.me.x);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction((from) => window.seen.me.x - from > 7, from, { timeout: 12_000 });
  await page.keyboard.up("ArrowRight");
  // Standing still: two frames in the same place.
  await page.waitForFunction(() => {
    const was = window.stoodAt;
    window.stoodAt = { ...window.seen.me };
    return was !== undefined && was.x === window.seen.me.x && was.z === window.seen.me.z;
  }, undefined, { polling: 100 });
};

/** Holds `key` for `ms` on the room's clock, takes a screenshot of the aim, and lets go. */
export const holdAndLetGo = async (page, key, ms, shot) => {
  await page.keyboard.down(key);
  await page.waitForFunction((ms) => window.seen.charging !== null && window.seen.now - window.seen.charging >= ms, ms);
  await page.screenshot({ path: shot });
  await page.keyboard.up(key);
};

const walkOnto = async (page, dotId, arrived) => {
  const held = new Set();
  const hold = async (want) => {
    for (const key of [...held])
      if (!want.has(key)) {
        await page.keyboard.up(key);
        held.delete(key);
      }
    for (const key of want)
      if (!held.has(key)) {
        await page.keyboard.down(key);
        held.add(key);
      }
  };
  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      if ((await page.getByTestId(arrived).count()) > 0) {
        await hold(new Set());
        const stayed = await page.evaluate(
          ([done, frames]) =>
            new Promise((resolve) => {
              let seen = 0;
              const tick = () => {
                if (!document.querySelector(`[data-testid="${done}"]`)) return resolve(false);
                if (++seen >= frames) return resolve(true);
                requestAnimationFrame(tick);
              };
              requestAnimationFrame(tick);
            }),
          [arrived, SETTLE_FRAMES],
        );
        if (stayed || (await page.getByTestId(dotId).count()) === 0) return true;
        continue;
      }
      const me = await centreOf(page, "plains-minimap-me");
      const portal = await centreOf(page, dotId);
      if (!me || !portal) return false;
      const want = new Set();
      if (portal.x - me.x > DEAD_ZONE_PX) want.add("ArrowRight");
      if (me.x - portal.x > DEAD_ZONE_PX) want.add("ArrowLeft");
      if (portal.y - me.y > DEAD_ZONE_PX) want.add("ArrowDown");
      if (me.y - portal.y > DEAD_ZONE_PX) want.add("ArrowUp");
      await hold(want);
      if (want.size === 0) {
        await page.getByTestId(arrived).waitFor({ timeout: STEP_TIMEOUT_MS });
        return true;
      }
      await page.waitForFunction(
        ([from, near, done]) => {
          if (document.querySelector(`[data-testid="${done}"]`)) return true;
          const box = document.querySelector('[data-testid="plains-minimap-me"]')?.getBoundingClientRect();
          return !!box && Math.hypot(box.left + box.width / 2 - from.x, box.top + box.height / 2 - from.y) > near;
        },
        [me, DEAD_ZONE_PX / 2, arrived],
        { timeout: STEP_TIMEOUT_MS },
      );
    }
    return false;
  } finally {
    await hold(new Set());
  }
};

export const walkThrough = async (page, dotId, title) => {
  for (let attempt = 1; ; attempt++) {
    try {
      await walkOnto(page, dotId, "plains-portal-timer");
      await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor({ timeout: ARRIVE_MS });
      return true;
    } catch (error) {
      if (attempt === MAX_WALK_TRIES) throw error;
    }
  }
};
