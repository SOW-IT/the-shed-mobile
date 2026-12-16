#!/usr/bin/env node
// The World's chat log keeps loading earlier lines as it's scrolled to its
// top: in the Garden, the log opens on the newest page (25 lines, no button
// to tap), and is scrolled up as a mouse wheel would, a notch at a time,
// until it reaches its top. Three times: each brings in the next 25 earlier
// lines (75 in all, from the seed's history), and the line at the top stays
// where it was when they arrive. On a CPU slowed down six times.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-world-chat-paging";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PAGE = 25;
const SCROLLS = 3;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};

const LINES = '[data-testid="world-chat-line"], [data-testid="world-chat-system"]';
const context = await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } });
const page = await context.newPage();
// As a slow phone (or a busy CI runner): six times slower. Unthrottled on
// this Mac, a scroll that fetched two pages at once (50 lines, not 25) passed
// every run; throttled, it failed every run, as it did now and then in CI.
await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 6 });
page.setDefaultTimeout(TIMEOUT_MS);
const shot = (what) => page.screenshot({ path: `${OUT}/world-chat-paging-${what}.png` });
const lineCount = () => page.locator(LINES).count();
const scrollTop = () => page.getByTestId("world-chat-log").evaluate((el) => el.scrollTop);
// Where a line sits now (px from the log's top). Join and leave lines can say the same thing: the one nearest `near`.
const where = (label, near) =>
  page.getByTestId("world-chat-log").evaluate((el, { selector, label, near }) => {
    const top = el.getBoundingClientRect().top;
    const at = [...el.querySelectorAll(selector)].filter((node) => node.getAttribute("aria-label") === label).map((node) => Math.round(node.getBoundingClientRect().top - top));
    return at.length === 0 ? null : at.reduce((best, y) => (Math.abs(y - near) < Math.abs(best - near) ? y : best));
  }, { selector: LINES, label, near });
// Two animation frames: what a wheel notch or a page arriving did has been laid out and painted.
const frames = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
// The log has stopped moving: a wheel notch scrolls smoothly over several frames.
const settled = () =>
  page.getByTestId("world-chat-log").evaluate(
    (el) =>
      new Promise((done) => {
        let last = el.scrollTop;
        let still = 0;
        const look = () => {
          still = el.scrollTop === last ? still + 1 : 0;
          last = el.scrollTop;
          if (still >= 4) done();
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      })
  );
// How near the top counts as reaching it (TOP_SLACK in src/world/chatPages.ts).
const TOP_SLACK = 24;
// The line at the top of the log as it was just before older lines came
// in: the page notes it on every scroll, and keeps the last note from
// before the log's lines changed (a page can land while a notch settles).
const watchAnchor = () =>
  page.getByTestId("world-chat-log").evaluate((el, selector) => {
    const note = () => {
      const top = el.getBoundingClientRect().top;
      const line = [...el.querySelectorAll(selector)].find((node) => node.getBoundingClientRect().bottom > top + 2);
      return line ? { label: line.getAttribute("aria-label"), from: Math.round(line.getBoundingClientRect().top - top) } : null;
    };
    const watch = { last: note(), anchor: null };
    window.__chatAnchor = watch;
    const onScroll = () => {
      if (!watch.anchor) watch.last = note();
    };
    el.addEventListener("scroll", onScroll);
    // Only lines coming in above the ones shown (markShown) start the page: a line said meanwhile lands below them.
    const firstShown = el.querySelector('[data-shown-before="1"]');
    const above = (node) => firstShown === null || (node.compareDocumentPosition(firstShown) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    const changed = new MutationObserver((records) => {
      if (!records.some((record) => [...record.addedNodes].some(above))) return;
      watch.anchor = watch.last;
      changed.disconnect();
      el.removeEventListener("scroll", onScroll);
    });
    changed.observe(el.firstElementChild, { childList: true });
  }, LINES);
const anchorBefore = () => page.evaluate(() => window.__chatAnchor?.anchor ?? null);
// A page of earlier lines comes in above the lines shown, while a line said meanwhile comes in below them: on CI's
// shared backend another check's fighter leaving the Garden did, mid-scroll ("New messages", 26 lines, not 25, on two
// branches in the week to 16 Dec, #976 one of them). So the lines shown are marked before each scroll, and the page is what lands above
// the first marked one, not every new line.
const markShown = () =>
  page.evaluate((selector) => {
    for (const node of document.querySelectorAll(selector)) node.dataset.shownBefore = "1";
  }, LINES);
const earlierCount = () =>
  page.evaluate((selector) => {
    const nodes = [...document.querySelectorAll(selector)];
    const first = nodes.findIndex((node) => node.dataset.shownBefore === "1");
    return first === -1 ? nodes.length : first;
  }, LINES);
// Up a wheel notch at a time over the log, each let to finish, until it's
// reached its top, as a person scrolling up stops there: no notch is still
// moving when the page comes in. Once the page is coming in (or has, and
// the log has moved down by it), that's this scroll done.
const toTop = async () => {
  const box = await page.getByTestId("world-chat-log").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const coming = async () => (await earlierCount()) > 0 || (await page.getByTestId("world-chat-loading").count()) > 0;
  for (let i = 0; i < 80 && (await scrollTop()) > TOP_SLACK && !(await coming()); i++) {
    await page.mouse.wheel(0, -Math.min(100, (await scrollTop()) - TOP_SLACK / 2));
    await settled();
  }
};

// Someone else in the World, who says a line during scroll 2: it comes in below the lines shown while the older page
// comes in above, the case that failed on CI (Fable on #987: the counting fix needs a run that has it every time).
const SAID = `A line said mid-scroll, ${Date.now()}`;
const speaker = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } })).newPage();
speaker.setDefaultTimeout(TIMEOUT_MS);

try {
  await speaker.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.finance)}&secret=${encodeURIComponent(SECRET)}`);
  await speaker.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await speaker.goto(`${BASE}/world`);
  await speaker.getByTestId("world-chat-input").waitFor();
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.staff)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-chat-log").waitFor();
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length >= 20, LINES, { timeout: 15_000 }).catch(() => {});
  await frames();
  const counts = [await lineCount()];
  const added = [];
  expect(`the log didn't open on the newest page of ${PAGE} (lines shown: ${counts[0]})`, counts[0] >= PAGE);
  expect("the log still has an 'earlier chat' button to tap", (await page.getByTestId("world-chat-earlier").count()) === 0);
  await shot("newest");
  // The log keeps your place itself: the browser's scroll anchoring would move it a second time.
  const anchoring = await page.getByTestId("world-chat-log").evaluate((el) => getComputedStyle(el).overflowAnchor);
  expect(`the log leaves the browser's scroll anchoring on (overflow-anchor: ${anchoring})`, anchoring === "none");
  // At the newest line the box is its five rows (this window is a phone's
  // size), however long ago the lines were said: it used to shrink to a
  // strip when the last hour was quiet. Scrolling up a little and back down
  // to the newest leaves it the same height: it doesn't grow, or retract.
  const boxHeight = () => page.getByTestId("world-chat-log").evaluate((el) => el.clientHeight);
  const atNewest = await boxHeight();
  expect(`at the newest line the log isn't five rows tall (${atNewest}px)`, atNewest >= 5 * 19);
  const logBox = await page.getByTestId("world-chat-log").boundingBox();
  await page.mouse.move(logBox.x + logBox.width / 2, logBox.y + logBox.height / 2);
  await page.mouse.wheel(0, -40);
  await settled();
  const readingBack = await boxHeight();
  await page.mouse.wheel(0, 400);
  await settled();
  const backAtNewest = await boxHeight();
  expect(`the log changed height scrolling up and back down (${atNewest}px, ${readingBack}px, then ${backAtNewest}px)`, readingBack === atNewest && backAtNewest === atNewest);
  console.log(`the log stays ${atNewest}px tall at the newest line and reading back`);

  for (let round = 1; round <= SCROLLS; round++) {
    await markShown();
    await watchAnchor();
    if (round === 2) {
      await speaker.getByTestId("world-chat-input").fill(SAID);
      await speaker.getByTestId("world-send").click();
      const heard = await page
        .waitForFunction((text) => [...document.querySelectorAll('[data-testid="world-chat-line"]')].some((line) => (line.getAttribute("aria-label") ?? "").includes(text)), SAID, { timeout: 15_000 })
        .then(() => true, () => false);
      expect("scroll 2: the line said meanwhile never reached the log, so this run doesn't test a late line", heard);
      const cue = await page.getByTestId("world-chat-new").waitFor({ timeout: 5000 }).then(() => true, () => false);
      expect("scroll 2: reading back, the line said meanwhile didn't bring the New messages cue", cue);
      await shot("said-meanwhile");
    }
    await toTop();
    await page
      .waitForFunction(
        (args) => {
          const nodes = [...document.querySelectorAll(args.selector)];
          const first = nodes.findIndex((node) => node.dataset.shownBefore === "1");
          return (first === -1 ? nodes.length : first) >= args.page;
        },
        { selector: LINES, page: PAGE },
        { timeout: 10_000 },
      )
      .catch(() => {});
    // The "older lines…" row has gone, and the log has scrolled to hold your place.
    await page.getByTestId("world-chat-loading").waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
    await frames();
    counts.push(await lineCount());
    added.push(await earlierCount());
    // The line you were reading stays where it was: the page came in above it.
    const reading = await anchorBefore();
    const after = reading?.label ? await where(reading.label, reading.from) : null;
    expect(`scroll ${round}: the line at the top moved from ${reading?.from}px to ${after}px when the page came in`, reading !== null && after !== null && Math.abs(after - reading.from) <= 24);
    await shot(`scroll-${round}`);
  }
  const earlier = added.reduce((sum, more) => sum + more, 0);
  expect(`three scrolls to the top didn't bring in ${SCROLLS * PAGE} earlier lines (${earlier}; lines shown: ${counts.join(", ")})`, earlier >= SCROLLS * PAGE);
  for (const [i, more] of added.entries()) expect(`scroll ${i + 1} to the top brought in ${more} lines, not ${PAGE}`, more === PAGE);
  console.log(`lines shown: ${counts.join(", ")}; earlier lines each scroll brought in: ${added.join(", ")}`);
} catch (error) {
  failures.push(failureLine(error));
  await shot("failed").catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? `World chat: each of ${SCROLLS} scrolls to the top brought in ${PAGE} earlier lines, and the line being read stayed put.` : `${failures.length} step(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
