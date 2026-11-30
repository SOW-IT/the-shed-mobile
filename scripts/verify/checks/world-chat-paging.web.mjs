#!/usr/bin/env node
// The World's chat log keeps loading earlier lines as it's scrolled to its
// top: in the Garden, the log opens on the newest page (25 lines, no button
// to tap), and is scrolled up as a mouse wheel would, a notch at a time,
// until it reaches its top. Three times: each brings in the next 25 earlier
// lines (75 in all, from the seed's history), and the line at the top stays
// where it was when they arrive.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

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
page.setDefaultTimeout(TIMEOUT_MS);
const shot = (what) => page.screenshot({ path: `${OUT}/world-chat-paging-${what}.png` });
const lineCount = () => page.locator(LINES).count();
const scrollTop = () => page.getByTestId("world-chat-log").evaluate((el) => el.scrollTop);
// The line at the top of what's in view: its label, and how far (px) it sits from the log's top edge.
const topLine = () =>
  page.getByTestId("world-chat-log").evaluate((el, selector) => {
    const top = el.getBoundingClientRect().top;
    const line = [...el.querySelectorAll(selector)].find((node) => node.getBoundingClientRect().bottom > top + 2);
    return line ? { label: line.getAttribute("aria-label"), from: Math.round(line.getBoundingClientRect().top - top) } : null;
  }, LINES);
const where = (label) =>
  page.getByTestId("world-chat-log").evaluate((el, { selector, label }) => {
    const line = [...el.querySelectorAll(selector)].find((node) => node.getAttribute("aria-label") === label);
    return line ? Math.round(line.getBoundingClientRect().top - el.getBoundingClientRect().top) : null;
  }, { selector: LINES, label });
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
// Up a wheel notch at a time over the log, each let to finish, until it's
// reached its top, as a person scrolling up stops there: no notch is still
// moving when the page comes in. Once the page is coming in (or has, and
// the log has moved down by it), that's this scroll done.
const toTop = async (shown) => {
  const box = await page.getByTestId("world-chat-log").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const coming = async () => (await lineCount()) !== shown || (await page.getByTestId("world-chat-loading").count()) > 0;
  for (let i = 0; i < 80 && (await scrollTop()) > TOP_SLACK && !(await coming()); i++) {
    await page.mouse.wheel(0, -Math.min(100, (await scrollTop()) - TOP_SLACK / 2));
    await settled();
  }
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.staff)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-chat-log").waitFor();
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length >= 20, LINES, { timeout: 15_000 }).catch(() => {});
  await frames();
  const counts = [await lineCount()];
  expect(`the log didn't open on the newest page of ${PAGE} (lines shown: ${counts[0]})`, counts[0] >= PAGE);
  expect("the log still has an 'earlier chat' button to tap", (await page.getByTestId("world-chat-earlier").count()) === 0);
  await shot("newest");

  for (let round = 1; round <= SCROLLS; round++) {
    const shown = counts[counts.length - 1];
    await toTop(shown);
    const reading = await topLine();
    await page
      .waitForFunction((args) => document.querySelectorAll(args.selector).length >= args.shown + args.page, { selector: LINES, shown, page: PAGE }, { timeout: 10_000 })
      .catch(() => {});
    // The "older lines…" row has gone, and the log has scrolled to hold your place.
    await page.getByTestId("world-chat-loading").waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
    await frames();
    counts.push(await lineCount());
    // The line you were reading stays where it was: the page came in above it.
    const after = reading?.label ? await where(reading.label) : null;
    expect(`scroll ${round}: the line at the top moved from ${reading?.from}px to ${after}px when the page came in`, reading !== null && after !== null && Math.abs(after - reading.from) <= 24);
    await shot(`scroll-${round}`);
  }
  const added = counts.slice(1).map((count, i) => count - counts[i]);
  expect(`three scrolls to the top didn't bring in ${SCROLLS * PAGE} earlier lines (lines shown: ${counts.join(", ")})`, counts[SCROLLS] - counts[0] >= SCROLLS * PAGE);
  for (const [i, more] of added.entries()) expect(`scroll ${i + 1} to the top brought in ${more} lines, not ${PAGE}`, more === PAGE);
  console.log(`lines shown: ${counts.join(", ")}`);
} catch (error) {
  failures.push(String(error).split("\n")[0]);
  await shot("failed").catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? `World chat: each of ${SCROLLS} scrolls to the top brought in ${PAGE} earlier lines, and the line being read stayed put.` : `${failures.length} step(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
