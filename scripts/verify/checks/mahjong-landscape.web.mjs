#!/usr/bin/env node
// The mahjong table on a phone held on its side, from the made-up tables at
// `/world?preview=mahjong-…` (src/world/mahjong/preview.ts): your turn with
// a tile just drawn, a discard you can pung, your turn with two melds shown,
// and watching. In a phone-shaped landscape window the whole hand is one row
// along the bottom with your plate and melds beside it, nothing else on the
// table covers a tile, B sits in the top bar with the clock, and the World's
// chat bar waits behind the table's chat button. Upright, and in a big
// desktop window, the table is laid out as before (no chat button).
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-mahjong-landscape";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PREVIEWS = ["turn", "pung", "melds", "watch"];
// An iPhone 15 Pro on its side, and an iPhone SE.
const SIDEWAYS = [
  { name: "15pro", viewport: { width: 852, height: 393 } },
  { name: "se", viewport: { width: 667, height: 375 } },
];
const CHAT_BOX = "Talk to everyone in the World…";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const open = async (viewport) => {
  const context = await browser.newContext({ ...PINNED, viewport, isMobile: true, hasTouch: true });
  // A browser with touch looks like an iPad, so the page's first load tries to open the app (src/app/+html.tsx).
  await context.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.staff)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  return { context, page };
};

/** The table has stopped moving: every tile on it was where it is for five polls running (the drawn tile and the last discard fly in). */
const still = (page) =>
  page.waitForFunction(
    () => {
      const now = [...document.querySelectorAll('[data-testid^="mahjong-"]')].map((e) => {
        const r = e.getBoundingClientRect();
        return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}`;
      }).join("|");
      const last = window.__tableStill;
      window.__tableStill = { now, count: last?.now === now ? last.count + 1 : 0 };
      return window.__tableStill.count >= 5;
    },
    null,
    { polling: 100, timeout: 15_000 }
  );

const atTable = async (page, preview) => {
  await page.goto(`${BASE}/world?preview=mahjong-${preview}`);
  await page.locator('[data-testid="mahjong-table"], [data-testid="mahjong-watching"]').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await still(page);
};

const boxes = (page, selector) => page.locator(selector).evaluateAll((els) => els.map((e) => ({ id: e.getAttribute("data-testid"), ...e.getBoundingClientRect().toJSON() })).filter((b) => b.width > 0));
const overlaps = (a, b) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;

const sideways = async (device, preview) => {
  const label = `${preview} ${device.name}`;
  const { context, page } = await open(device.viewport);
  try {
    await atTable(page, preview);
    await page.screenshot({ path: `${OUT}/mahjong-landscape-${preview}-${device.name}.png` });
    const { width, height } = device.viewport;
    const tiles = await boxes(page, '[data-testid^="mahjong-tile-"]');
    if (preview === "watch") {
      if (tiles.length > 0) failures.push(`${label}: watching shows ${tiles.length} face-up hand tiles`);
    } else {
      if (tiles.length < 8) failures.push(`${label}: only ${tiles.length} hand tiles`);
      const bottoms = tiles.map((t) => Math.round(t.y + t.height));
      if (Math.max(...bottoms) - Math.min(...bottoms) > 2) failures.push(`${label}: the hand is more than one row (tile bottoms ${Math.min(...bottoms)} to ${Math.max(...bottoms)})`);
      for (const t of tiles) if (t.x < 0 || t.x + t.width > width || t.y + t.height > height) failures.push(`${label}: ${t.id} is off the screen`);
      const others = await boxes(page, '[data-testid="mahjong-compass"], [data-testid^="mahjong-player-"], [data-testid^="mahjong-plate-"], [data-testid^="mahjong-river-"], [data-testid="mahjong-leave"], [data-testid="mahjong-options"], [data-testid="mahjong-chat"], [data-testid="mahjong-timer"], [data-testid^="mahjong-claim-"], [data-testid="mahjong-melds-bottom"]');
      for (const t of tiles) for (const o of others) if (overlaps(t, o)) failures.push(`${label}: ${t.id} is under ${o.id}`);
      if (Math.min(...tiles.map((t) => t.width)) < 34) failures.push(`${label}: hand tiles are ${Math.min(...tiles.map((t) => t.width))} wide, under 34`);
      console.log(`${label}: hand tiles ${Math.round(tiles[0].width)} wide`);
      // Your melds sit in the row beside the hand, not above it.
      const mine = (await boxes(page, '[data-testid="mahjong-melds-bottom"]'))[0];
      if (preview === "melds") {
        if (!mine) failures.push(`${label}: no melds of yours`);
        else if (mine.y + mine.height < Math.min(...tiles.map((t) => t.y))) failures.push(`${label}: your melds are above the hand, not beside it`);
      }
    }
    if (!(await page.getByTestId("mahjong-round").isVisible())) failures.push(`${label}: no table name and round in the top bar`);
    if (preview === "pung" && !(await page.getByTestId("mahjong-claim-pong").isVisible())) failures.push(`${label}: no Pong chip`);
    if (await page.getByPlaceholder(CHAT_BOX).isVisible()) failures.push(`${label}: the World's chat bar shows over the table`);
    if (preview === "turn") {
      // A tap picks a tile, and the chat button brings back the chat bar (over the table) with the chat log.
      await page.locator('[data-testid^="mahjong-tile-"]').nth(2).click();
      if ((await page.locator('[data-testid^="mahjong-tile-"][aria-selected="true"]').count()) !== 1) failures.push(`${label}: a tap didn't pick the tile`);
      await page.screenshot({ path: `${OUT}/mahjong-landscape-picked-${device.name}.png` });
      await page.getByTestId("mahjong-chat").click();
      if (!(await page.getByPlaceholder(CHAT_BOX).isVisible())) failures.push(`${label}: the chat button didn't bring the chat bar`);
      if (!(await page.getByTestId("mahjong-chat-log").isVisible())) failures.push(`${label}: no chat log while chatting`);
      await page.screenshot({ path: `${OUT}/mahjong-landscape-chat-${device.name}.png` });
      await page.getByTestId("mahjong-chat-close").click({ position: { x: 20, y: height / 2 } });
      if (await page.getByPlaceholder(CHAT_BOX).isVisible()) failures.push(`${label}: the chat bar stayed after closing`);
      if ((await page.locator('[data-testid^="mahjong-tile-"][aria-selected="true"]').count()) !== 1) failures.push(`${label}: chatting lost the picked tile`);
    }
  } catch (error) {
    failures.push(`${label}: ${String(error).split("\n")[0]}`);
    await page.screenshot({ path: `${OUT}/failed-mahjong-landscape-${preview}-${device.name}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

/** Upright and on a desktop the table is the one it was: no chat button, and the World's chat bar below. */
const asBefore = async (name, viewport) => {
  const { context, page } = await open(viewport);
  try {
    await atTable(page, "turn");
    await page.screenshot({ path: `${OUT}/mahjong-landscape-turn-${name}.png` });
    if (await page.getByTestId("mahjong-chat").count()) failures.push(`${name}: a chat button upright`);
    if (!(await page.getByPlaceholder(CHAT_BOX).isVisible())) failures.push(`${name}: no chat bar upright`);
    // Turning the window: the same table, one row, the picked tile still picked.
    await page.locator('[data-testid^="mahjong-tile-"]').nth(1).click();
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
    await still(page);
    const turned = viewport.height > viewport.width;
    if (turned) {
      await page.screenshot({ path: `${OUT}/mahjong-landscape-turned-from-${name}.png` });
      if ((await page.locator('[data-testid^="mahjong-tile-"][aria-selected="true"]').count()) !== 1) failures.push(`${name}: turning lost the picked tile`);
      if (!(await page.getByTestId("mahjong-chat").isVisible())) failures.push(`${name}: turned sideways, no chat button`);
    }
  } catch (error) {
    failures.push(`${name}: ${String(error).split("\n")[0]}`);
    await page.screenshot({ path: `${OUT}/failed-mahjong-landscape-${name}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

try {
  for (const device of SIDEWAYS) for (const preview of PREVIEWS) await sideways(device, preview);
  await asBefore("upright", { width: 390, height: 844 });
  await asBefore("desktop", { width: 1280, height: 800 });
} catch (error) {
  failures.push(String(error).split("\n")[0]);
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Mahjong on its side: one row of hand tiles, nothing over them, chat behind its button; upright and desktop as before." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
