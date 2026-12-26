#!/usr/bin/env node
// Hop stays as light while the page scrolls up as while it's still. A run
// that plays itself (?autoplay=, test builds only) climbs on the page's own
// clock, stepped one 16 ms frame at a time, so every machine sees the same
// frames. Through React's devtools hook it counts, for each commit, whether
// the camera moved since the last one and how many platforms React drew
// again (platform views given new props). It fails when a frame that only scrolls
// redraws more than SCROLL_REDRAWS platforms: platforms sit still on the
// page and the camera moves them all at once, so a scrolled frame redraws
// only the ones that change (sliding, squashed by a landing, a spring
// going off), and below 1,000 points nothing slides.
//
// `--measure` also times the same climbs on a real clock with the CPU
// slowed (4× by default, `--throttle <n>`), early in a run and past the night
// change, for `--seconds <n>` each (12 by default): frame times and how long
// each frame's step and React render took, split by whether the camera
// moved, and React commits a second, with the machine's load average. Those
// numbers are printed and saved in hop-scroll.json, not judged.
import { mkdirSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { pauseClock } from "../../lib/pageClock.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-hop-scroll";
const MEASURE = process.argv.includes("--measure") || process.env.HOP_SCROLL_MEASURE === "1";
const SECONDS = Number(arg("seconds") ?? process.env.HOP_SCROLL_SECONDS ?? 12);
const THROTTLE = Number(arg("throttle") ?? process.env.HOP_SCROLL_THROTTLE ?? 4);
const TIMEOUT_MS = 60_000;
const VIEWPORT = { width: 390, height: 844 };
const FRAME_MS = 16;
/** The most platforms a frame that only scrolls may draw again, below 1,000 points. */
const SCROLL_REDRAWS = 3;
/** Frames longer than this count as janky (a 60 Hz frame missed). */
const JANK_MS = 25;

// Installed before the app loads: React finds a devtools hook and reports
// every commit to it. Each commit, it finds Hop's scene (the component whose
// props hold the run's state) and counts the platforms drawn and the ones
// that rendered in that commit.
const HOOK = () => {
  window.__hop = { commits: [], frames: [], frameStart: 0, lastCamera: null };
  const isScene = (fiber) => {
    const state = fiber.memoizedProps?.state;
    return typeof fiber.type === "function" && state && typeof state.camera === "number" && Array.isArray(state.platforms);
  };
  /** A platform as drawn: the view each copy of it sits in. */
  const isPlatform = (fiber) => typeof fiber.memoizedProps?.testID === "string" && fiber.memoizedProps.testID.startsWith("hop-platform-");
  const find = (fiber, test) => {
    const stack = [fiber];
    while (stack.length) {
      const at = stack.pop();
      if (!at) continue;
      if (test(at)) return at;
      if (at.sibling) stack.push(at.sibling);
      if (at.child) stack.push(at.child);
    }
    return null;
  };
  /** Every platform's props React has committed, so a new object shows a platform drawn again. */
  const seen = new WeakSet();
  const platforms = (scene) => {
    let drawn = 0;
    let rendered = 0;
    const stack = [scene.child];
    while (stack.length) {
      const at = stack.pop();
      if (!at) continue;
      if (isPlatform(at)) {
        drawn++;
        // Drawn again: React gave it props it hasn't had before. One React
        // skipped keeps the props object it had.
        if (!seen.has(at.memoizedProps)) {
          seen.add(at.memoizedProps);
          rendered++;
        }
      }
      if (at.sibling) stack.push(at.sibling);
      if (at.child) stack.push(at.child);
    }
    return { drawn, rendered };
  };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    isDisabled: false,
    supportsFiber: true,
    renderers: new Map(),
    inject(renderer) {
      const id = this.renderers.size + 1;
      this.renderers.set(id, renderer);
      return id;
    },
    onCommitFiberRoot(_id, root) {
      const hop = window.__hop;
      const at = performance.now();
      const scene = find(root.current, isScene);
      if (!scene) return;
      const { camera, time } = scene.memoizedProps.state;
      const moved = hop.lastCamera !== null && camera !== hop.lastCamera;
      hop.lastCamera = camera;
      hop.commits.push({ at, work: at - hop.frameStart, time, moved, ...platforms(scene) });
    },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onScheduleFiberRoot() {},
    checkDCE() {},
  };
  // Registered before the game's loop, so it runs first in every frame.
  let last = null;
  const frame = (now) => {
    const hop = window.__hop;
    if (last !== null) hop.frames.push({ ms: now - last, moved: hop.commits.at(-1)?.moved ?? false });
    last = now;
    hop.frameStart = performance.now();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const results = [];

/** A measuring window: time is what's being measured here, not a stand-in for waiting on something to show. */
const hold = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const round = (n) => Math.round(n * 10) / 10;
const median = (values) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
const quantile = (values, q) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
};

/** The screen showing what the game has stepped to: React draws in a message task, so one posted after it runs once it has. */
const drawn = (page) =>
  page.evaluate(() => new Promise((done) => {
    const post = (left) => {
      if (left === 0) return done();
      const channel = new MessageChannel();
      channel.port1.onmessage = () => post(left - 1);
      channel.port2.postMessage(0);
    };
    post(2);
  }));

/** The same platforms every run (see hop.web.mjs): Math.random seeded. */
const SEEDED = () => {
  let state = 0x5eed_0672;
  Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
};

const open = async (path) => {
  const context = await browser.newContext({ ...PINNED, viewport: VIEWPORT });
  await context.addInitScript(HOOK);
  await context.addInitScript(SEEDED);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}${path}`);
  await page.getByTestId("hop-scene").first().waitFor();
  await page.getByText(/Hold a side/).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  // Hop's pictures and the avatar drawings in the character picker each redraw their own part when they arrive. On a slow
  // machine they could arrive while the ready card's second was counted, and read as three commits with nothing moving
  // (#1116, 25 Dec 2026).
  await page.getByTestId("character-sij-loading").waitFor({ state: "detached" });
  await page.waitForLoadState("networkidle");
  await drawn(page);
  return { context, page };
};
const take = (page) => page.evaluate(() => {
  const hop = window.__hop;
  const taken = { commits: hop.commits, frames: hop.frames };
  hop.commits = [];
  hop.frames = [];
  return taken;
});

// Judged: early in a run, on the stood-still clock. The ready card first
// (nothing moves, so nothing should commit), then 6 seconds of climbing.
{
  const { context, page } = await open("/games/hop?autoplay=900");
  try {
    await page.clock.install();
    await pauseClock(page);
    await take(page);
    await page.clock.runFor(60 * FRAME_MS);
    await drawn(page);
    const ready = await take(page);
    await page.keyboard.press(" ");
    await drawn(page);
    await take(page);
    for (let i = 0; i < 6 * 60; i++) {
      await page.clock.runFor(FRAME_MS);
      if (i % 30 === 29) await drawn(page);
    }
    await drawn(page);
    const { commits } = await take(page);
    await page.screenshot({ path: `${OUT}/hop-scroll-early.png` });
    const scrolled = commits.filter((c) => c.moved && c.drawn > 0);
    const still = commits.filter((c) => !c.moved && c.drawn > 0);
    const result = {
      scene: "early, stepped clock",
      readyCommits: ready.commits.length,
      commits: commits.length,
      scrolledCommits: scrolled.length,
      platformsDrawn: median(commits.map((c) => c.drawn)),
      redrawnWhenScrolled: { median: median(scrolled.map((c) => c.rendered)), max: Math.max(0, ...scrolled.map((c) => c.rendered)) },
      redrawnWhenStill: { median: median(still.map((c) => c.rendered)), max: Math.max(0, ...still.map((c) => c.rendered)) },
    };
    results.push(result);
    console.log(`${result.scene}: ${JSON.stringify(result)}`);
    if (scrolled.length < 30) failures.push(`the run scrolled in only ${scrolled.length} commits of ${commits.length}, too few to judge`);
    else if (result.redrawnWhenScrolled.median > SCROLL_REDRAWS)
      failures.push(
        `a frame that scrolls draws ${result.redrawnWhenScrolled.median} of ${result.platformsDrawn} platforms again (median; at most ${SCROLL_REDRAWS})`
      );
    if (ready.commits.length > 2) failures.push(`the ready card commits ${ready.commits.length} times in a second with nothing moving`);
  } catch (error) {
    failures.push(`early: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/hop-scroll-failed.png` }).catch(() => {});
  } finally {
    await context.close();
  }
}

// Measured: real clock, CPU slowed. Early, and from 5,500 points (night,
// with sliding, breaking and one-bounce platforms on the page).
const timed = async (scene, path) => {
  const { context, page } = await open(path);
  try {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
    await page.keyboard.press(" ");
    // Half a second of the run left out (the start card going), then the window.
    await hold(500);
    await take(page);
    await hold(SECONDS * 1000);
    const { commits, frames } = await take(page);
    await page.screenshot({ path: `${OUT}/hop-scroll-${scene}.png` });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    const live = commits.filter((c) => c.drawn > 0);
    const span = live.length > 1 ? (live.at(-1).at - live[0].at) / 1000 : SECONDS;
    const side = (moved) => {
      const f = frames.filter((x) => x.moved === moved).map((x) => x.ms);
      const w = live.filter((c) => c.moved === moved);
      return {
        frames: f.length,
        frameMs: { median: round(median(f)), p95: round(quantile(f, 0.95)) },
        jankyPct: round((100 * f.filter((ms) => ms > JANK_MS).length) / Math.max(1, f.length)),
        workMs: { median: round(median(w.map((c) => c.work))), p95: round(quantile(w.map((c) => c.work), 0.95)) },
        redrawn: median(w.map((c) => c.rendered)),
      };
    };
    const result = {
      scene,
      throttle: THROTTLE,
      // The machine's 1-minute load average when the window ended: timings taken on a busy machine mean little.
      load: round(loadavg()[0]),
      commitsPerS: round(live.length / span),
      platformsDrawn: median(live.map((c) => c.drawn)),
      still: side(false),
      moving: side(true),
    };
    results.push(result);
    console.log(`${scene}: ${JSON.stringify(result)}`);
  } catch (error) {
    failures.push(`${scene}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/hop-scroll-${scene}-failed.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};
if (MEASURE) {
  await timed("early", "/games/hop?autoplay=100000");
  await timed("night", "/games/hop?start=5500&autoplay=100000");
}

await browser.close();
writeFileSync(`${OUT}/hop-scroll.json`, `${JSON.stringify(results, null, 2)}\n`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? `Hop scroll: a frame that scrolls the page draws at most ${SCROLL_REDRAWS} platforms again (median ${results[0]?.redrawnWhenScrolled.median} of ${results[0]?.platformsDrawn}), and the ready card stays still.`
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
