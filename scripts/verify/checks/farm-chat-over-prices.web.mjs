#!/usr/bin/env node
// Chat over the farm's price tags. In the admin's backyard (the seed's), on a
// phone-sized window, you stand in front of a locked plot and say something
// long, so your bubble rises over the price tags behind you. Where the bubble
// and a tag overlap, the bubble is the one on top: the line can be read. It also stays up, on a phone whose clock runs
// behind the server's, while the server's copy of the line takes over from the phone's own.
//
// What is on top is asked of the page itself: everything over the stage lets
// clicks through (pointer-events: none), so for a moment they're turned on and
// document.elementFromPoint says what is drawn there.
// The World's accessible targets don't take clicks themselves (the stage
// above them does), so a click lands at a target's middle, as a finger would.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-farm-chat-over-prices";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WALK_MS = 30_000;
// How far behind the phone's clock is put as the line is said (it can misjudge the server's by up to a second), and how
// long the bubble is then watched: longer than that, and well inside the 8 s a bubble lasts.
const BEHIND_MS = 800;
const WATCH_MS = 2_000;
// A rerun on the same backend says a new line, so an old bubble can't pass it.
const LINE = `Has anyone seen how much the plots behind me cost these days ${String(Date.now()).slice(-4)}`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const context = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
await context.addInitScript(() => {
  const real = Date.now.bind(Date);
  window.behindMs = 0;
  Date.now = () => real() - window.behindMs;
});
const page = await context.newPage();
page.setDefaultTimeout(TIMEOUT_MS);
const id = (testId) => page.getByTestId(testId);
const shot = (what) => page.screenshot({ path: `${OUT}/farm-chat-over-prices-${what}.png` });
const centre = async (locator) => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const titled = (pattern) =>
  page.waitForFunction((source) => new RegExp(source, "i").test(document.querySelector('[data-testid="world-title"]')?.textContent ?? ""), pattern.source, { timeout: 30_000 }).then(
    () => true,
    () => false
  );
const menu = async (entry) => {
  await id("world-title").click();
  await id("world-menu").waitFor();
  const item = id(`world-menu-${entry}`);
  if ((await item.count()) > 0) {
    await item.click();
    return true;
  }
  await id("world-menu-close").click();
  return false;
};
// You have stood still a moment.
const settled = async () => {
  await page.evaluate(() => {
    window.__settled = null;
  });
  await page.waitForFunction(
    () => {
      const r = document.querySelector('[data-testid="world-me"]')?.getBoundingClientRect();
      const veil = document.querySelector('[data-testid="world-veil"]');
      const tappable = veil && getComputedStyle(veil).pointerEvents === "none";
      const now = r && tappable ? `${Math.round(r.x)},${Math.round(r.y)}` : "";
      const last = window.__settled;
      window.__settled = { now, still: now && last?.now === now ? last.still + 1 : 0 };
      return window.__settled.still >= 4;
    },
    null,
    { polling: 300, timeout: WALK_MS }
  );
};
// Each price tag the bubble overlaps, with what is drawn at the middle of the overlap.
const overlaps = () =>
  page.evaluate(() => {
    const bubble = document.querySelector('[data-testid="world-bubble"]');
    if (!bubble) return null;
    const b = bubble.getBoundingClientRect();
    const style = document.createElement("style");
    style.textContent = "* { pointer-events: auto !important; }";
    document.head.appendChild(style);
    try {
      return [...document.querySelectorAll('[data-testid="world-price-tag"]')].flatMap((tag) => {
        const t = tag.getBoundingClientRect();
        const left = Math.max(b.left, t.left);
        const right = Math.min(b.right, t.right);
        const top = Math.max(b.top, t.top);
        const bottom = Math.min(b.bottom, t.bottom);
        if (right - left < 4 || bottom - top < 4) return [];
        const x = (left + right) / 2;
        const y = (top + bottom) / 2;
        const hit = document.elementFromPoint(x, y);
        return [{ price: tag.textContent, x: Math.round(x), y: Math.round(y), bubbleOnTop: Boolean(hit && bubble.contains(hit)), tagOnTop: Boolean(hit && tag.contains(hit)) }];
      });
    } finally {
      style.remove();
    }
  });

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await id("world-title").waitFor();
  await id("world-me").waitFor({ state: "attached" });
  if (!/backyard/i.test((await id("world-title").textContent()) ?? "")) await menu("backyard");
  expect("didn't get into the backyard", await titled(/backyard/));
  await id("world-price-tag").first().waitFor({ state: "attached", timeout: 20_000 });

  // A locked plot with a plot in front of it (the front row is free, so the
  // middle row's plots 5 to 8 are the first that can be locked).
  const locked = page.getByLabel(/^Plot ([5-9]|1[0-2]), locked/);
  const count = await locked.count();
  let spot = null;
  for (let i = 0; i < count && !spot; i++) {
    const label = (await locked.nth(i).getAttribute("aria-label")) ?? "";
    const n = Number(/^Plot (\d+)/.exec(label)?.[1]);
    const front = page.getByLabel(new RegExp(`^Plot ${n - 4},`));
    if ((await front.count()) === 0) continue;
    const back = await centre(locked.nth(i));
    const ahead = await centre(front.first());
    // On the ground between the two plots.
    spot = { plot: n, x: (back.x + ahead.x) / 2, y: (back.y + ahead.y) / 2 };
  }
  expect("no locked plot with a plot in front of it to stand by", spot !== null);
  if (spot) {
    await settled();
    console.log(`· standing by plot ${spot.plot}, at ${Math.round(spot.x)},${Math.round(spot.y)}`);
    await page.mouse.click(spot.x, spot.y);
    await settled();
    // A tap that lands on a plot opens its sheet as well: closed, you stay where you walked to.
    for (const panel of ["world-plant-picker", "world-plot-offer", "world-building-offer", "world-pen-sheet"]) {
      if ((await id(`${panel}-close`).count()) > 0) {
        await id(`${panel}-close`).click();
        await id(panel).waitFor({ state: "detached", timeout: 5_000 }).catch(() => {});
      }
    }
    await shot("standing");
    await id("world-chat-input").fill(LINE);
    // Whether the bubble, once up, is there on every frame.
    await page.evaluate(
      ([behind, watch]) => {
        window.behindMs = behind;
        window.bubbleWatch = null;
        let since = null;
        const frame = (at) => {
          const up = document.querySelector('[data-testid="world-bubble"]') !== null;
          if (up) since ??= at;
          if (since !== null && !up) window.bubbleWatch = `gone after ${Math.round(at - since)} ms`;
          else if (since !== null && at - since >= watch) window.bubbleWatch = "stayed";
          else requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      },
      [BEHIND_MS, WATCH_MS],
    );
    await id("world-send").click();
    expect("your line didn't show over your head", await id("world-bubble").waitFor({ timeout: 15_000 }).then(() => true, () => false));
    // The bubble has grown in.
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-testid="world-bubble"]')).opacity) > 0.99, null, { timeout: 5_000 }).catch(() => {});
    const kept = await page.waitForFunction(() => window.bubbleWatch, null, { timeout: 15_000 }).then((handle) => handle.jsonValue(), () => "never seen");
    expect(`your bubble didn't stay up while the server's copy of the line arrived (${kept})`, kept === "stayed");
    const measured = await overlaps();
    expect("your bubble was gone when it was measured against the price tags", measured !== null);
    const found = measured ?? [];
    await shot("said");
    console.log(`· in front of plot ${spot.plot}: the bubble overlaps ${found.length} price tag(s)${found.map((o) => `\n  ${o.price} coins at ${o.x},${o.y}: ${o.bubbleOnTop ? "bubble on top" : o.tagOnTop ? "tag on top" : "something else on top"}`).join("")}`);
    expect("the bubble doesn't overlap any price tag, so nothing was tested (stand somewhere else)", measured === null || found.length > 0);
    for (const o of found) expect(`the ${o.price}-coin price tag is drawn over your chat bubble at ${o.x},${o.y}`, o.bubbleOnTop);
    // The page stays as it was shot: a close-up of where they overlap.
    if (found.length > 0) {
      const { x, y } = found[0];
      await page.screenshot({ path: `${OUT}/farm-chat-over-prices-close-up.png`, clip: { x: Math.max(0, x - 110), y: Math.max(0, y - 80), width: 220, height: 160 } });
    }
  }
} catch (error) {
  failures.push(failureLine(error));
  await shot("failed").catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Farm: a chat bubble is drawn over the price tags it overlaps, so the line can be read." : `${failures.length} step(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
