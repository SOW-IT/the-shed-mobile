#!/usr/bin/env node
// The mahjong table on a phone held on its side, from the made-up tables at
// `/world?preview=mahjong-…` (src/world/mahjong/preview.ts): your turn with
// a tile just drawn, a discard you can pung, your turn with two melds shown,
// and watching. In a phone-shaped landscape window the whole hand is one row
// along the bottom with your plate and melds beside it, nothing else on the
// table covers a tile, B sits in the top bar with the clock, and the World's
// chat bar waits behind the table's chat button. Upright, and in a big
// desktop window, the table is laid out as before (no chat button).
//
// Either way up: a tap picks a tile and brings the Discard button (44 or
// more, on screen, clear of the hand), a second tap puts the tile back, and
// the middle of the table is a small wall (no count), bigger on a desktop,
// with the stakes up in the top bar.
//
// Status: the tiles left, the round's wind and the stakes are chips in the
// top bar beside ✕. The turn's countdown is a ring inside the wall. The Discard button is big (56 or more tall).
//
// The "On its side" option: on a phone browser held upright it draws the
// table a quarter turn round (as on a build that can't turn the app), with
// the hand one row up the screen's long side, and a tap, a nudge (towards the
// screen's right, up the turned table) and a slide back all work turned. On a
// desktop window it lays the table out sideways. Off again, it's upright.
// It's on by default: a browser that never set it gets the table turned. The
// other checks here start with it off (set before the page loads, unless the
// browser has its own value already), and turn it on where they mean to.
//
// A player's tiles pop up when you tap their plate or pile: sideways and
// turned, the pop-up is on screen whole (its ✕ too), its tiles scroll
// inside it, and it's on top: nothing on the table (the wall in the middle,
// the top bar, the piles) draws over it.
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

const open = async (viewport, touch = true, { landscape = "off" } = {}) => {
  const context = await browser.newContext({ ...PINNED, viewport, isMobile: touch, hasTouch: touch });
  // A browser with touch looks like an iPad, so the page's first load tries to open the app (src/app/+html.tsx).
  await context.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  // "On its side" (on by default) set before the app reads it, only where this browser has no value of its own yet: setLandscape's choice stays.
  if (landscape !== "default") await context.addInitScript((value) => localStorage.getItem("worldMahjongLandscape") ?? localStorage.setItem("worldMahjongLandscape", value), landscape);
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
    await wallAndStakes(page, label, 40);
    if (preview === "pung" && !(await page.getByTestId("mahjong-claim-pong").isVisible())) failures.push(`${label}: no Pong chip`);
    if (preview === "melds" || preview === "watch") {
      await popup(page, label, "mahjong-plate-2", { width, height });
      await popup(page, label, "mahjong-plate-1", { width, height });
      await popup(page, label, "mahjong-river-3", { width, height });
    }
    if (await page.getByPlaceholder(CHAT_BOX).isVisible()) failures.push(`${label}: the World's chat bar shows over the table`);
    if (preview === "turn" && device.name === "15pro") await ringShots(page, label);
    if (preview === "turn") {
      // A tap picks a tile, and the chat button brings back the chat bar (over the table) with the chat log.
      await pickAndPutBack(page, label, { width, height });
      await swipes(page, label);
      await page.locator('[data-testid^="mahjong-tile-"]').nth(2).click();
      await still(page);
      await page.screenshot({ path: `${OUT}/mahjong-landscape-picked-${device.name}.png` });
      await page.getByTestId("mahjong-chat").click();
      if (!(await page.getByPlaceholder(CHAT_BOX).isVisible())) failures.push(`${label}: the chat button didn't bring the chat bar`);
      if (!(await page.getByTestId("mahjong-chat-log").isVisible())) failures.push(`${label}: no chat log while chatting`);
      await page.screenshot({ path: `${OUT}/mahjong-landscape-chat-${device.name}.png` });
      await page.getByTestId("mahjong-chat-close").click({ position: { x: 20, y: height / 2 } });
      if (await page.getByPlaceholder(CHAT_BOX).isVisible()) failures.push(`${label}: the chat bar stayed after closing`);
      if ((await page.locator('[data-testid^="mahjong-tile-"][aria-selected="true"]').count()) !== 1) failures.push(`${label}: chatting lost the picked tile`);
      // With a tile picked, a pop-up stays above Discard: it can still be pressed.
      await page.getByTestId("mahjong-plate-2").click();
      await page.getByTestId("mahjong-zoom-card").waitFor({ timeout: 5_000 });
      const discardFree = await page.getByTestId("mahjong-discard").evaluate((e) => {
        const r = e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      if (!discardFree) failures.push(`${label}: an open pop-up covers Discard`);
      await page.screenshot({ path: `${OUT}/mahjong-landscape-popup-picked-${device.name}.png` });
      await page.getByTestId("mahjong-zoom-close").click();
      await page.getByTestId("mahjong-zoom").waitFor({ state: "detached", timeout: 5_000 });
    }
  } catch (error) {
    failures.push(`${label}: ${String(error).split("\n")[0]}`);
    await page.screenshot({ path: `${OUT}/failed-mahjong-landscape-${preview}-${device.name}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

/**
 * Taps a seat's plate or pile and checks its pop-up: on screen whole (the ✕ too), on top of everything at its
 * corners and middle (nothing on the table draws over it), and its tiles scroll inside it when they don't fit.
 */
const popup = async (page, label, target, viewport) => {
  await page.getByTestId(target).click();
  await page.getByTestId("mahjong-zoom-discards").waitFor({ timeout: 5_000 });
  await still(page);
  const [card] = await boxes(page, '[data-testid="mahjong-zoom-card"]');
  const close = (await boxes(page, '[data-testid="mahjong-zoom-close"]'))[0];
  // Drawn turned the screen's sides are the table's, so the page's own box is what has to hold it.
  const screen = { width: viewport.width, height: viewport.height };
  if (!card) failures.push(`${label}: no pop-up card for ${target}`);
  else {
    if (card.x < -1 || card.y < -1 || card.x + card.width > screen.width + 1 || card.y + card.height > screen.height + 1) failures.push(`${label}: ${target}'s pop-up is cut off (${Math.round(card.x)},${Math.round(card.y)} ${Math.round(card.width)}×${Math.round(card.height)})`);
    if (card.height < 120) failures.push(`${label}: ${target}'s pop-up is only ${Math.round(card.height)} tall`);
    const covered = await page.evaluate((c) => {
      const zoom = document.querySelector('[data-testid="mahjong-zoom"]');
      const spots = [[0.5, 0.5], [0.1, 0.15], [0.9, 0.15], [0.1, 0.85], [0.9, 0.85], [0.5, 0.9]];
      return spots
        .map(([fx, fy]) => ({ fx, fy, el: document.elementFromPoint(c.x + c.width * fx, c.y + c.height * fy) }))
        .filter(({ el }) => el && !zoom.contains(el))
        .map(({ fx, fy, el }) => `${fx},${fy} ${el.closest("[data-testid]")?.getAttribute("data-testid") ?? el.tagName}`);
    }, card);
    if (covered.length > 0) failures.push(`${label}: something draws over ${target}'s pop-up: ${covered.join("; ")}`);
  }
  if (!close || close.x < 0 || close.y < 0 || close.x + close.width > screen.width || close.y + close.height > screen.height) failures.push(`${label}: ${target}'s pop-up ✕ is off the screen`);
  // The tiles scroll inside the card: their scroll box ends within it (a ScrollView that doesn't shrink grows past the
  // card's foot and reports no overflow of its own), and the last let-go tile scrolls into view inside it.
  const scroll = await page.getByTestId("mahjong-zoom-discards").evaluate((e) => {
    let el = e.parentElement;
    while (el && getComputedStyle(el).overflowY !== "auto" && getComputedStyle(el).overflowY !== "scroll") el = el.parentElement;
    return el ? { overflows: el.scrollHeight > el.clientHeight + 1, bottom: el.getBoundingClientRect().bottom } : null;
  });
  if (!scroll) failures.push(`${label}: ${target}'s pop-up has no scroll box for its tiles`);
  else if (card && scroll.bottom > card.y + card.height + 1) failures.push(`${label}: ${target}'s pop-up tiles run ${Math.round(scroll.bottom - card.y - card.height)} px past the card`);
  await page.locator('[data-testid="mahjong-zoom-discards"] > *').last().evaluate((e) => e.scrollIntoView({ block: "end" }));
  const last = (await boxes(page, '[data-testid="mahjong-zoom-discards"] > *')).at(-1);
  if (!last) failures.push(`${label}: ${target}'s pop-up shows no let-go tiles`);
  else if (card && (last.y + last.height > Math.min(card.y + card.height, scroll?.bottom ?? Infinity) + 1 || last.y < card.y - 1)) failures.push(`${label}: ${target}'s last let-go tile can't be scrolled into the pop-up`);
  console.log(`${label}: ${target}'s pop-up ${card ? `${Math.round(card.width)}×${Math.round(card.height)}` : "missing"}${scroll?.overflows ? ", scrolls" : ""}`);
  await page.screenshot({ path: `${OUT}/mahjong-landscape-popup-${label.replaceAll(" ", "-")}-${target}.png` });
  await page.getByTestId("mahjong-zoom-close").click();
  await page.getByTestId("mahjong-zoom").waitFor({ state: "detached", timeout: 5_000 });
};

/** Never touched, "On its side" is on: an upright phone browser draws the table turned, and a seat's pop-up fits it. */
const byDefault = async () => {
  const name = "by default";
  const viewport = { width: 390, height: 844 };
  const { context, page } = await open(viewport, true, { landscape: "default" });
  try {
    await atTable(page, "melds");
    if (!(await page.getByTestId("mahjong-turned").count())) failures.push(`${name}: a new browser's table isn't on its side`);
    await page.screenshot({ path: `${OUT}/mahjong-landscape-default.png` });
    await popup(page, name, "mahjong-plate-2", viewport);
    await popup(page, name, "mahjong-river-1", viewport);
  } catch (error) {
    failures.push(`${name}: ${String(error).split("\n")[0]}`);
    await page.screenshot({ path: `${OUT}/failed-mahjong-landscape-default.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

/**
 * The turn's ring (its turn is 30 s) from as the turn starts until it's red: every number it shows and whether it was
 * red is recorded in the page as it changes, so a slow runner can't miss a step. (The page's clock can't be set:
 * serverNow's offset follows the server's time.) Not red with 9 s or more left, red by 7 s (a quarter of 30, rounded
 * up), never back; shots at the start, half way and red.
 */
const ringShots = async (page, label) => {
  await page.evaluate(() => {
    const seen = (window.__ring = []);
    const note = () => {
      const seconds = Number(document.querySelector('[data-testid="mahjong-timer-seconds"]')?.textContent);
      const red = !!document.querySelector('[data-testid="mahjong-timer-low"]');
      const last = seen.at(-1);
      if (Number.isFinite(seconds) && (!last || last.seconds !== seconds || last.red !== red)) seen.push({ seconds, red });
    };
    note();
    new MutationObserver(note).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["data-testid"] });
  });
  await page.screenshot({ path: `${OUT}/mahjong-landscape-ring-full.png` });
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="mahjong-timer-seconds"]')?.textContent) <= 15, null, { timeout: 35_000 });
  await page.screenshot({ path: `${OUT}/mahjong-landscape-ring-half.png` });
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="mahjong-timer-seconds"]')?.textContent) <= 5, null, { timeout: 35_000 });
  await page.screenshot({ path: `${OUT}/mahjong-landscape-ring-red.png` });
  const seen = await page.evaluate(() => window.__ring);
  const trail = seen.map((s) => `${s.seconds}${s.red ? "r" : ""}`).join(" ");
  if (!(seen[0]?.seconds >= 9)) failures.push(`${label}: the ring was already at ${seen[0]?.seconds} s when it was first read (${trail})`);
  for (const s of seen) {
    if (s.red && s.seconds >= 9) failures.push(`${label}: the ring is red with ${s.seconds} s left (${trail})`);
    if (!s.red && s.seconds <= 7) failures.push(`${label}: the ring isn't red with ${s.seconds} s left (${trail})`);
  }
  if (!seen.some((s) => s.seconds <= 15 && s.seconds >= 9 && !s.red)) failures.push(`${label}: no white ring half way (${trail})`);
  console.log(`${label}: ring ${trail}`);
  // The pulse: the red ring dims and comes back (it's steady only with reduce motion).
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-testid="mahjong-timer-low"]')).opacity) < 0.6, null, { timeout: 5_000 }).catch(() => failures.push(`${label}: the red ring doesn't pulse`));
  await page.screenshot({ path: `${OUT}/mahjong-landscape-ring-red-pulse.png` });
};

/** The middle of the table is the wall, not a number, and the stakes sit in the top bar. */
const wallAndStakes = async (page, label, least) => {
  const wall = (await boxes(page, '[data-testid="mahjong-compass"]'))[0];
  if (!wall) failures.push(`${label}: no wall in the middle`);
  else if (wall.width < least) failures.push(`${label}: the wall is ${Math.round(wall.width)} across, under ${least}`);
  if (!(await page.getByTestId("mahjong-wall-left").getAttribute("aria-label"))?.endsWith("tiles left in the wall")) failures.push(`${label}: the wall doesn't say how many tiles are left`);
  if (/\d/.test((await page.getByTestId("mahjong-compass").innerText()) ?? "")) failures.push(`${label}: the middle still shows a number`);
  // The turn's countdown is a ring inside the wall, its seconds in the middle, and nowhere else.
  const rings = await boxes(page, '[data-testid="mahjong-timer"]');
  if (rings.length > 1) failures.push(`${label}: ${rings.length} timers`);
  const ring = rings[0];
  if (ring && wall && (ring.x < wall.x || ring.y < wall.y || ring.x + ring.width > wall.x + wall.width + 0.5 || ring.y + ring.height > wall.y + wall.height + 0.5)) failures.push(`${label}: the timer isn't inside the wall`);
  if (ring && !/^\d+$/.test((await page.getByTestId("mahjong-timer-seconds").innerText()).trim())) failures.push(`${label}: the timer's middle isn't the seconds left`);
  const leave = (await boxes(page, '[data-testid="mahjong-leave"]'))[0];
  for (const id of ["mahjong-stakes", "mahjong-status-left", "mahjong-status-wind"]) {
    const chip = (await boxes(page, `[data-testid="${id}"]`))[0];
    if (!chip || !leave || Math.abs(chip.y + chip.height / 2 - (leave.y + leave.height / 2)) > leave.height / 2) failures.push(`${label}: ${id} isn't in the top bar beside ✕`);
  }
  const left = await page.getByTestId("mahjong-status-left").getAttribute("aria-label");
  if (!/^\d+ tiles left$/.test(left ?? "")) failures.push(`${label}: the status doesn't say how many tiles are left (${left})`);
  return wall;
};

/**
 * A tap picks a tile and brings the Discard button: 44 or more, on screen,
 * clear of every tile in the hand. A second tap on it puts it back, and the
 * button goes; nothing is thrown.
 */
const pickAndPutBack = async (page, label, { width, height }) => {
  const tiles = page.locator('[data-testid^="mahjong-tile-"]');
  const before = await tiles.count();
  await tiles.nth(2).click();
  if ((await page.locator('[data-testid^="mahjong-tile-"][aria-selected="true"]').count()) !== 1) failures.push(`${label}: a tap didn't pick the tile`);
  const discard = (await boxes(page, '[data-testid="mahjong-discard"]'))[0];
  if (!discard) failures.push(`${label}: no Discard button with a tile picked`);
  else {
    if (discard.height < 56 || discard.width < 150) failures.push(`${label}: the Discard button is ${Math.round(discard.width)}x${Math.round(discard.height)}, not big (56 tall, 150 wide)`);
    if (discard.x < 0 || discard.y < 0 || discard.x + discard.width > width || discard.y + discard.height > height) failures.push(`${label}: the Discard button is off the screen`);
    for (const t of await boxes(page, '[data-testid^="mahjong-tile-"]')) if (overlaps(t, discard)) failures.push(`${label}: the Discard button covers ${t.id}`);
  }
  await tiles.nth(2).click();
  if ((await page.locator('[data-testid^="mahjong-tile-"][aria-selected="true"]').count()) !== 0) failures.push(`${label}: a second tap didn't put the tile back`);
  if (await page.getByTestId("mahjong-discard").count()) failures.push(`${label}: the Discard button stayed with nothing picked`);
  if ((await tiles.count()) !== before) failures.push(`${label}: a second tap threw the tile`);
};

/**
 * The swipes: a nudge up (about 25) picks a tile, a slide down puts it
 * back, and dragging the picked tile along the hand never lifts another.
 */
const swipes = async (page, label) => {
  const tiles = page.locator('[data-testid^="mahjong-tile-"]');
  const picked = page.locator('[data-testid^="mahjong-tile-"][aria-selected="true"]');
  const box = await tiles.nth(3).boundingBox();
  const id = await tiles.nth(3).getAttribute("data-testid");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const pickedIds = async () => (await picked.evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")))).join(", ") || "none";
  const drag = async (points) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (const [dx, dy] of points) await page.mouse.move(x + dx, y + dy);
    await page.mouse.up();
    await still(page);
  };
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const [dx, dy] of [[0, -6], [0, -14], [0, -20], [1, -26]]) await page.mouse.move(x + dx, y + dy);
  await page.mouse.up();
  await still(page);
  if ((await picked.count()) !== 1 || (await picked.first().getAttribute("data-testid")) !== id) failures.push(`${label}: a nudge up didn't pick ${id} (picked: ${await pickedIds()})`);
  // Held and dragged sideways over three tiles, then up a little: only the held one is ever up.
  let others = 0;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(x - step * box.width * 0.25, y - (step > 8 ? (step - 8) * 4 : 0));
    others = Math.max(others, await page.locator(`[data-testid^="mahjong-tile-"][aria-selected="true"]:not([data-testid="${id}"])`).count());
  }
  await page.mouse.move(x, y);
  await page.mouse.up();
  await still(page);
  if (others > 0) failures.push(`${label}: dragging the picked tile lifted another tile`);
  if ((await picked.count()) !== 1 || (await picked.first().getAttribute("data-testid")) !== id) failures.push(`${label}: dragging the picked tile around lost it (picked: ${await pickedIds()})`);
  await drag([[0, 6], [0, 14], [0, 24]]);
  if ((await picked.count()) !== 0) failures.push(`${label}: a slide down didn't put the tile back`);
};

/** Upright and on a desktop the table is the one it was: no chat button, and the World's chat bar below. */
const asBefore = async (name, viewport) => {
  const { context, page } = await open(viewport);
  try {
    await atTable(page, "turn");
    await page.screenshot({ path: `${OUT}/mahjong-landscape-turn-${name}.png` });
    if (await page.getByTestId("mahjong-chat").count()) failures.push(`${name}: a chat button upright`);
    if (!(await page.getByPlaceholder(CHAT_BOX).isVisible())) failures.push(`${name}: no chat bar upright`);
    // Bigger screens get a bigger wall.
    await wallAndStakes(page, name, viewport.width >= 1000 ? 70 : 40);
    await pickAndPutBack(page, name, viewport);
    await swipes(page, name);
    await page.locator('[data-testid^="mahjong-tile-"]').nth(1).click();
    await still(page);
    await page.screenshot({ path: `${OUT}/mahjong-landscape-picked-${name}.png` });
    await page.locator('[data-testid^="mahjong-tile-"]').nth(1).click();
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

/** Opens the table's options and sets "On its side". */
const setLandscape = async (page, on) => {
  await page.getByTestId("mahjong-options").click();
  const toggle = page.getByTestId("mahjong-option-landscape");
  await toggle.waitFor();
  if ((await toggle.getAttribute("aria-checked")) !== String(on)) await toggle.click();
  await page.getByTestId("mahjong-options-x").click();
  await page.getByTestId("mahjong-options-panel").waitFor({ state: "detached" });
  await still(page);
};

/**
 * "On its side" on a phone browser held upright: the table is drawn turned,
 * so the hand runs down the screen in one column, and touches work turned.
 */
const settingTurned = async () => {
  const name = "setting upright phone";
  const viewport = { width: 390, height: 844 };
  const { context, page } = await open(viewport);
  try {
    await atTable(page, "turn");
    await setLandscape(page, true);
    if (!(await page.getByTestId("mahjong-turned").count())) failures.push(`${name}: the table isn't drawn turned`);
    await page.screenshot({ path: `${OUT}/mahjong-landscape-setting-turned.png` });
    const tiles = await boxes(page, '[data-testid^="mahjong-tile-"]');
    if (tiles.length < 8) failures.push(`${name}: only ${tiles.length} hand tiles`);
    // Turned, the hand's one row is a column on the screen: every tile at the same distance from the screen's left edge.
    const lefts = tiles.map((t) => Math.round(t.x));
    if (Math.max(...lefts) - Math.min(...lefts) > 2) failures.push(`${name}: the turned hand isn't one row (lefts ${Math.min(...lefts)} to ${Math.max(...lefts)})`);
    for (const t of tiles) if (t.x < 0 || t.y < 0 || t.x + t.width > viewport.width || t.y + t.height > viewport.height) failures.push(`${name}: ${t.id} is off the screen`);
    // Turned, the World's chat bar stays hidden and the table has no chat button.
    if (await page.getByPlaceholder(CHAT_BOX).isVisible()) failures.push(`${name}: the World's chat bar shows over the turned table`);
    if (await page.getByTestId("mahjong-chat").count()) failures.push(`${name}: a chat button on the turned table`);
    const picked = page.locator('[data-testid^="mahjong-tile-"][aria-selected="true"]');
    const tile = page.locator('[data-testid^="mahjong-tile-"]').nth(3);
    await tile.click();
    if ((await picked.count()) !== 1) failures.push(`${name}: a tap didn't pick a tile turned`);
    const discard = (await boxes(page, '[data-testid="mahjong-discard"]'))[0];
    if (!discard) failures.push(`${name}: no Discard button turned`);
    await page.screenshot({ path: `${OUT}/mahjong-landscape-setting-turned-picked.png` });
    await tile.click();
    if ((await picked.count()) !== 0) failures.push(`${name}: a second tap didn't put the tile back turned`);
    // Up the turned table is towards the screen's right: a nudge that way picks, a slide back puts it back.
    const box = await tile.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const drag = async (points) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (const [dx, dy] of points) await page.mouse.move(x + dx, y + dy);
      await page.mouse.up();
      await still(page);
    };
    await drag([[6, 0], [14, 0], [20, 0], [26, 1]]);
    if ((await picked.count()) !== 1) failures.push(`${name}: a nudge up the turned table didn't pick`);
    await drag([[-6, 0], [-14, 0], [-24, 0]]);
    if ((await picked.count()) !== 0) failures.push(`${name}: a slide down the turned table didn't put the tile back`);
    // Scrubbing along the turned hand (down the screen) picks the tile the finger ends on.
    await drag([[0, 12], [0, box.height], [0, box.height * 2]]);
    if ((await picked.count()) !== 1) failures.push(`${name}: scrubbing along the turned hand picked nothing`);
    // Chatting with the phone on its side, then holding it upright again: the table is drawn turned, so chat closes.
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
    await still(page);
    await page.getByTestId("mahjong-chat").click();
    if (!(await page.getByPlaceholder(CHAT_BOX).isVisible())) failures.push(`${name}: on its side, the chat button didn't bring the chat bar`);
    await page.setViewportSize(viewport);
    await still(page);
    if (await page.getByPlaceholder(CHAT_BOX).isVisible()) failures.push(`${name}: the chat bar stayed over the table turned upright`);
    if (await page.getByTestId("mahjong-chat-log").count()) failures.push(`${name}: the chat log stayed over the table turned upright`);
    await setLandscape(page, false);
    if (await page.getByTestId("mahjong-turned").count()) failures.push(`${name}: still turned with the option off`);
    await page.screenshot({ path: `${OUT}/mahjong-landscape-setting-off.png` });
  } catch (error) {
    failures.push(`${name}: ${String(error).split("\n")[0]}`);
    await page.screenshot({ path: `${OUT}/failed-mahjong-landscape-setting-turned.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

/** "On its side" in a desktop window: the sideways table, its hand in one row. */
const settingDesktop = async () => {
  const name = "setting desktop";
  // A desktop browser: a mouse, not a touch screen.
  const { context, page } = await open({ width: 1280, height: 800 }, false);
  try {
    await atTable(page, "turn");
    await setLandscape(page, true);
    if (await page.getByTestId("mahjong-turned").count()) failures.push(`${name}: a desktop window is drawn turned`);
    const bottoms = (await boxes(page, '[data-testid^="mahjong-tile-"]')).map((t) => Math.round(t.y + t.height));
    if (Math.max(...bottoms) - Math.min(...bottoms) > 2) failures.push(`${name}: the hand is more than one row`);
    await page.screenshot({ path: `${OUT}/mahjong-landscape-setting-desktop.png` });
    // A tall desktop window isn't turned either, so the table stays upright and keeps the World's chat bar.
    await page.setViewportSize({ width: 800, height: 1100 });
    await still(page);
    if (await page.getByTestId("mahjong-turned").count()) failures.push(`${name}: a tall desktop window is drawn turned`);
    if (!(await page.getByPlaceholder(CHAT_BOX).isVisible())) failures.push(`${name}: no chat bar in a tall desktop window`);
    await page.screenshot({ path: `${OUT}/mahjong-landscape-setting-desktop-tall.png` });
  } catch (error) {
    failures.push(`${name}: ${String(error).split("\n")[0]}`);
    await page.screenshot({ path: `${OUT}/failed-mahjong-landscape-setting-desktop.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

try {
  await byDefault();
  await settingTurned();
  await settingDesktop();
  for (const device of SIDEWAYS) for (const preview of PREVIEWS) await sideways(device, preview);
  await asBefore("upright", { width: 390, height: 844 });
  await asBefore("desktop", { width: 1280, height: 800 });
} catch (error) {
  failures.push(String(error).split("\n")[0]);
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Mahjong on its side (by default): one row of hand tiles, nothing over them, chat behind its button, pop-ups whole and on top; upright and desktop as before." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
