#!/usr/bin/env node
// What the offline and Café games cost on web: each game screen's start-up, then a stretch of play
// (frames, React commits, main-thread time), and the JS heap over a long session of one game.
// Runs against a production web export served by `plains-perf.mjs stack --web` (a local Convex backend
// with the sweep seed), so it never touches dev or prod. The export must be a test build (the stack's
// is): the arcade games play themselves through ?autoplay=, and the Café opens on a game against Bot.
//
//   node scripts/plains-perf.mjs stack --port 3410 --web          the export is served on 3414
//   node scripts/games-perf.mjs --base http://127.0.0.1:3414 [--runs 3] [--cpu 4]
//
// For a before number, export main against the same stack (`stack --tree <main checkout>`, or `npx expo
// export --platform web` of main with the stack's app.env, served on another port) and pass it as
// --against: the two are measured in turn, game by game.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const USAGE = `node scripts/games-perf.mjs --base <url> [options]

  --base <url>         the stack's web export, e.g. http://127.0.0.1:3414
  --against <url>      a second export (main's, for a before number): each game is measured on both in turn,
                       the order swapped each run (AB, BA, AB, BA), so the Mac's load drifting can't favour
                       either; give an even --runs (4 by default with --against) so each goes first as often
  --games a,b          only these (default: every one in GAMES below)
  --runs 3             each game opened and played this many times; medians are reported (4 with --against)
  --seconds 10         how long each stretch of play is measured
  --cpu 1              slow the page's CPU this many times (4 is roughly a mid-range phone)
  --soak <game>        then play this game for --soak-seconds, the heap after a GC every 30 s; with --against,
                       on both exports at once, in two pages side by side
  --soak-seconds 300
  --components         renders a second per component while playing (names need stack --no-minify)
  --profile            a CPU profile of each stretch of play: the 25 functions with the most self time
  --watch a,b          with --profile, these functions' self time a second, wherever they rank (names need
                       stack --no-minify)
  --out <dir>          results.json and a screenshot of each game mid-play (.verify/games-perf)

  Per game:
    openMs     from navigation (a cold page, signed in) to the game's board shown, on the page's own clock
    settledMs  from navigation to the last React commit before a 1 s quiet spell
  Every number of a stretch of play counts play only: frames, commits and renders while a game-over card is up
  aren't counted, and main-thread time is summed over the spans between game overs (deaths says how many there
  were; a game that doesn't play itself dies at random, and its card costs far less than play).
    fps, p95Ms, longPerSec   frames a second, the 95th-percentile frame gap, and frames over 25 ms a second
    commitsPerSec            React commits a second (the devtools hook)
    scriptMsPerCommit        script time over commits: what one frame of the game costs, however long it ran
    scriptMsPerSec, taskMsPerSec, layoutMsPerSec, styleMsPerSec   main-thread time a second (CDP)
    heapMB                   the JS heap after a GC at the end of the stretch
`;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args[index + 1];
};
const flag = (name) => args.includes(`--${name}`);
if (flag("help") || !option("base")) {
  console.log(USAGE);
  process.exit(option("base") ? 0 : 64);
}

const hold = (ms) => new Promise((done) => setTimeout(done, ms));
const keyFor = (page, key, downMs) => page.keyboard.down(key).then(() => hold(downMs)).then(() => page.keyboard.up(key));

/**
 * The games: where each opens, what shows once it has, and how a stretch of it is played. `start` begins the
 * run; `play` is called again and again until the stretch ends (it should take a few hundred ms at most).
 * A run that ends early (game over) is started again with space once the restart lock has passed.
 */
const ARCADE = (id, query, play = async () => hold(250)) => ({
  name: id,
  path: `/games/${id}${query}`,
  ready: "game-board",
  arcade: true,
  start: (page) => page.keyboard.press(" "),
  play,
});
const GAMES = [
  ARCADE("stack", "?autoplay=100000"),
  ARCADE("harvest", "?autoplay=100000"),
  ARCADE("beat", "?autoplay=10000"),
  { ...ARCADE("gnome", "?autoplay=100000"), ready: "gnome-ready" },
  ARCADE("hop", "?autoplay=100000"),
  ARCADE("chase", "?autoplay=100000"),
  ARCADE("crossing", "?autoplay=100000"),
  ARCADE("slicer", "?autoplay=100000"),
  ARCADE("snakes", "?autoplay=100000"),
  // Swoop, Flap, Mystic Man and Sky Shooter don't play themselves: the keys are held and tapped in a rhythm.
  ARCADE("glider", "", (page) => keyFor(page, " ", 380).then(() => hold(320))),
  ARCADE("flappy", "", (page) => keyFor(page, " ", 40).then(() => hold(330))),
  ARCADE("runner", "", (page) => keyFor(page, " ", 60).then(() => hold(420))),
  // Sky Shooter's busiest board: the spray, which flies itself and is never hit.
  { ...ARCADE("shooter", "?start=30000&autoplay=1000000"), name: "shooter-spray" },
  ARCADE("shooter", "", async (page) => {
    await keyFor(page, "ArrowLeft", 300);
    await keyFor(page, "ArrowRight", 300);
  }),
  ARCADE("doubles", "", async (page) => {
    for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]) await keyFor(page, key, 30).then(() => hold(200));
  }),
  // The Café's table games against Bot, offline: a move now and then, Bot answers.
  {
    name: "cafe-fourInARow",
    path: "/games/cafe?preview=fourInARow-bot",
    ready: "cafe-board-fourInARow",
    start: async () => {},
    play: async (page, n) => {
      const cell = page.getByTestId(`cafe-col-${n % 7}`).first();
      const box = await cell.boundingBox().catch(() => null);
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await hold(900);
    },
  },
  {
    name: "cafe-reversi",
    path: "/games/cafe?preview=reversi-bot",
    ready: "cafe-board-reversi",
    start: async () => {},
    play: () => hold(500),
  },
  // The party games: Spot On's setup and Guess!'s round, its clock running.
  { name: "spot-on", path: "/games/spot-on", ready: "spot-on-setup", start: async () => {}, play: () => hold(500) },
  {
    name: "guess",
    path: "/games/guess?seconds=120",
    ready: "guess-setup",
    start: async (page) => {
      await page.getByTestId("guess-start").first().click();
      await page.getByTestId("guess-word").first().waitFor({ timeout: 10_000 });
    },
    play: async (page) => {
      await page.keyboard.press("ArrowRight");
      await hold(1200);
    },
  },
];

const base = option("base").replace(/\/+$/, "");
const against = option("against")?.replace(/\/+$/, "");
const sites = against ? [{ label: "before", url: against }, { label: "after", url: base }] : [{ label: "this", url: base }];
const out = resolve(option("out", join(ROOT, ".verify/games-perf")));
const runs = Number(option("runs", option("against") ? 4 : 3));
if (against && runs % 2 === 1) console.warn(`--runs ${runs} is odd: "before" goes first one time more than "after"`);
const seconds = Number(option("seconds", 10));
const cpuRate = Number(option("cpu", 1));
const components = flag("components");
const profile = flag("profile");
const only = option("games", "").split(",").filter(Boolean);
const watch = option("watch", "").split(",").filter(Boolean);
const soakGame = option("soak");
const soakSeconds = Number(option("soak-seconds", 300));
const picked = only.length > 0 ? GAMES.filter((game) => only.includes(game.name)) : GAMES;
if (only.length > 0 && picked.length !== only.length) {
  console.error(`unknown game in --games: ${only.filter((name) => !GAMES.some((game) => game.name === name)).join(", ")}`);
  process.exit(64);
}
mkdirSync(out, { recursive: true });
const { chromium } = await import("playwright");
const { PINNED } = await import("./lib/pinnedBrowser.mjs");
const { SWEEP_PEOPLE } = await import("./lib/sweepSeedData.mjs");

// The React DevTools hook app-perf.mjs uses: commits, and with --components which components rendered.
const hook = ({ tally, ready }) => {
  // When the game's board first shows, on the page's clock (from navigation).
  window.__readyAt = null;
  const look = () => {
    if (window.__readyAt === null && document.querySelector(`[data-testid="${ready}"]`)) window.__readyAt = performance.now();
  };
  new MutationObserver(look).observe(document, { childList: true, subtree: true });
  window.__commits = 0;
  window.__lastCommit = 0;
  window.__renders = {};
  // Frames and commits while an arcade game's game-over card is up aren't play.
  const over = () => document.querySelector('[data-testid="game-over"]') !== null;
  const seen = new WeakMap();
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject(renderer) {
      this.renderers.set(this.renderers.size + 1, renderer);
      return this.renderers.size;
    },
    onCommitFiberRoot(_id, root) {
      window.__lastCommit = performance.now();
      if (over()) return;
      window.__commits += 1;
      if (!tally) return;
      const named = (type) => (type && (type.displayName || type.name)) || (type && type.type && (type.type.displayName || type.type.name)) || (type && type.render && (type.render.displayName || type.render.name)) || null;
      const stack = [root.current];
      while (stack.length > 0) {
        const fiber = stack.pop();
        if (fiber.tag === 0 || fiber.tag === 1 || fiber.tag === 11 || fiber.tag === 14 || fiber.tag === 15) {
          const last = seen.get(fiber) ?? (fiber.alternate ? seen.get(fiber.alternate) : undefined);
          if (!last || last.props !== fiber.memoizedProps || last.state !== fiber.memoizedState) {
            const name = named(fiber.type) ?? named(fiber.elementType) ?? "?";
            window.__renders[name] = (window.__renders[name] ?? 0) + 1;
          }
          const now = { props: fiber.memoizedProps, state: fiber.memoizedState };
          seen.set(fiber, now);
          if (fiber.alternate) seen.set(fiber.alternate, now);
        }
        if (fiber.sibling) stack.push(fiber.sibling);
        if (fiber.child) stack.push(fiber.child);
      }
    },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    checkDCE() {},
  };
  window.__deltas = [];
  let last = null;
  let lastOver = false;
  const tick = (t) => {
    const nowOver = over();
    if (last !== null && !nowOver && !lastOver) window.__deltas.push(t - last);
    last = t;
    lastOver = nowOver;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

const median = (values) => {
  const sorted = values.filter((value) => typeof value === "number" && Number.isFinite(value)).sort((a, b) => a - b);
  return sorted.length === 0 ? null : sorted[Math.floor(sorted.length / 2)];
};
const round = (value, places = 1) => (value === null ? null : +value.toFixed(places));
const hottest = ({ nodes, samples, timeDeltas }, span) => {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const self = new Map();
  const watched = Object.fromEntries(watch.map((name) => [name, 0]));
  samples.forEach((id, n) => {
    const { callFrame } = byId.get(id);
    const ms = (timeDeltas[n] ?? 0) / 1000;
    const name = `${callFrame.functionName || "(anonymous)"} ${callFrame.url.split("/").at(-1)}:${callFrame.lineNumber + 1}`;
    self.set(name, (self.get(name) ?? 0) + ms);
    if (callFrame.functionName in watched) watched[callFrame.functionName] += ms;
  });
  return {
    hottest: Object.fromEntries([...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([name, ms]) => [name, round(ms / span)])),
    watched: Object.fromEntries(Object.entries(watched).map(([name, ms]) => [name, round(ms / span, 2)])),
  };
};

const CORE = ["openMs", "fps", "p95Ms", "longPerSec", "commitsPerSec", "scriptMsPerSec", "scriptMsPerCommit", "taskMsPerSec", "deaths", "heapMB"];
const coreOf = (rows) => Object.fromEntries(Object.entries(rows).map(([game, row]) => [game, Object.fromEntries(CORE.map((key) => [key, row[key]]))]));
const browser = await chromium.launch();
const results = { base, against, cpuRate, seconds, runs: [], medians: {}, change: {}, soak: null };

const openPage = async (storageState, ready) => {
  const context = await browser.newContext({ ...PINNED, storageState, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  await context.addInitScript(hook, { tally: components, ready });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  if (cpuRate > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((metric) => [metric.name, metric.value]));
  const heapMB = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    return round((await metrics()).JSHeapUsedSize / 1024 / 1024);
  };
  return { context, page, cdp, metrics, heapMB };
};

const ended = async (page, game) => game.arcade && (await page.getByTestId("game-over").count()) > 0;
// A game that has ended is started again (after the restart lock), so the stretch stays play.
const playAgain = async (page, game) => {
  await hold(800);
  await page.keyboard.press(" ");
  await hold(150);
  await game.start(page);
};

const measureGame = async (game, { url, storageState }, run) => {
  const { context, page, cdp, metrics, heapMB } = await openPage(storageState, game.ready);
  try {
    await page.goto(`${url}${game.path}`);
    await Promise.race([
      page.getByTestId(game.ready).first().waitFor({ timeout: 60_000 }),
      page.waitForURL((to) => to.pathname === "/games", { timeout: 60_000 }).then(() => {
        throw new Error(`${game.name} isn't in this build`);
      }),
    ]);
    const openMs = await page.evaluate(() => Math.round(window.__readyAt));
    // Settled: no commit for 1 s, at most 20 s.
    let settledMs = null;
    for (const deadline = Date.now() + 20_000; Date.now() < deadline; ) {
      const quietFor = await page.evaluate(() => (window.__commits > 0 ? performance.now() - window.__lastCommit : 0));
      if (quietFor >= 1000) {
        settledMs = await page.evaluate(() => Math.round(window.__lastCommit));
        break;
      }
      await hold(200);
    }
    await game.start(page);
    await hold(500);
    if (profile) {
      await cdp.send("Profiler.enable");
      await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
      await cdp.send("Profiler.start");
    }
    await page.evaluate(() => {
      window.__deltas = [];
      window.__commits = 0;
      window.__renders = {};
    });
    // Main-thread time summed over the spans of play: each game over closes one, its restart opens the next.
    const spent = {};
    let playMs = 0;
    let deaths = 0;
    let from = await metrics();
    let fromAt = Date.now();
    const closeSpan = async () => {
      const to = await metrics();
      for (const name of Object.keys(to)) spent[name] = (spent[name] ?? 0) + (to[name] - (from[name] ?? 0));
      playMs += Date.now() - fromAt;
    };
    const started = Date.now();
    for (let n = 0; Date.now() - started < seconds * 1000; n++) {
      await game.play(page, n);
      if (await ended(page, game)) {
        await closeSpan();
        deaths++;
        await playAgain(page, game);
        from = await metrics();
        fromAt = Date.now();
      }
    }
    await closeSpan();
    const span = playMs / 1000;
    const { deltas, commits, renders } = await page.evaluate(() => ({ deltas: window.__deltas, commits: window.__commits, renders: window.__renders }));
    const top = profile ? hottest((await cdp.send("Profiler.stop")).profile, span) : undefined;
    const sorted = [...deltas].sort((a, b) => a - b);
    const perSec = (name) => round(((spent[name] ?? 0) * 1000) / span);
    await page.screenshot({ path: join(out, `${game.name}-${run}${sites.length > 1 ? `-${url.split(":").at(-1)}` : ""}.png`) });
    return {
      openMs,
      settledMs,
      fps: round(deltas.length / span),
      p95Ms: round(sorted[Math.floor(sorted.length * 0.95)] ?? null),
      longPerSec: round(deltas.filter((gap) => gap > 25).length / span, 2),
      commitsPerSec: round(commits / span),
      scriptMsPerCommit: commits > 0 ? round(((spent.ScriptDuration ?? 0) * 1000) / commits, 2) : null,
      deaths,
      playSeconds: round(span),
      scriptMsPerSec: perSec("ScriptDuration"),
      taskMsPerSec: perSec("TaskDuration"),
      layoutMsPerSec: perSec("LayoutDuration"),
      styleMsPerSec: perSec("RecalcStyleDuration"),
      heapMB: await heapMB(),
      ...(components ? { renders: Object.fromEntries(Object.entries(renders).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([name, count]) => [name, round(count / span)])) } : {}),
      ...(top ? { hottest: top.hottest } : {}),
      // Flattened, so the medians and the comparison take them like any other number.
      ...(top ? Object.fromEntries(Object.entries(top.watched).map(([name, ms]) => [`self:${name}`, ms])) : {}),
      ...(components ? Object.fromEntries(Object.entries(renders).map(([name, count]) => [`renders:${name}`, round(count / span)])) : {}),
    };
  } finally {
    await context.close();
  }
};

try {
  // Signed in, as most people play: the board, best and coins read the account. Each export is its own origin.
  for (const site of sites) {
    const signIn = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
    const signInPage = await signIn.newPage();
    await signInPage.goto(`${site.url}/e2e-auth?email=${encodeURIComponent(SWEEP_PEOPLE.leader)}&secret=sweep-only-secret`);
    await signInPage.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
    site.storageState = await signIn.storageState();
    await signIn.close();
  }

  for (let run = 1; run <= runs; run++) {
    const thisRun = Object.fromEntries(sites.map((site) => [site.label, {}]));
    for (const game of picked) {
      // Before and after in turn, the first one swapped each run.
      const order = run % 2 === 1 ? sites : [...sites].reverse();
      for (const site of order) {
        try {
          thisRun[site.label][game.name] = await measureGame(game, site, run);
        } catch (error) {
          thisRun[site.label][game.name] = { error: String(error).split("\n")[0] };
        }
        console.log(`run ${run} ${site.label} ${game.name}: ${JSON.stringify(thisRun[site.label][game.name])}`);
      }
    }
    results.runs.push(thisRun);
  }
  for (const site of sites) {
    results.medians[site.label] = {};
    for (const game of picked) {
      const all = results.runs.map((thisRun) => thisRun[site.label][game.name]).filter((row) => row && !row.error);
      if (all.length === 0) continue;
      const keys = [...new Set(all.flatMap((row) => Object.keys(row).filter((key) => typeof row[key] === "number")))];
      // A component that didn't render in a run rendered 0 times a second there.
      results.medians[site.label][game.name] = Object.fromEntries(keys.map((key) => [key, median(all.map((row) => row[key] ?? (key.startsWith("renders:") ? 0 : null)))]));
    }
  }
  if (against) {
    const watchedKeys = watch.flatMap((name) => [`self:${name}`, `renders:${name}`]).filter((key) => picked.some((game) => results.medians.before[game.name]?.[key] !== undefined));
    // After against before, in per cent of before, for the numbers that say what a frame costs.
    for (const game of picked) {
      const was = results.medians.before[game.name];
      const now = results.medians.after[game.name];
      if (!was || !now) continue;
      results.change[game.name] = Object.fromEntries(
        [...CORE, ...watchedKeys].map((key) => {
          const from = was[key] ?? 0;
          const to = now[key] ?? 0;
          return [key, from ? `${from} → ${to} (${to >= from ? "+" : ""}${round(((to - from) / from) * 100, 0)}%)` : `${from} → ${to}`];
        })
      );
    }
  }

  if (soakGame) {
    const game = GAMES.find((candidate) => candidate.name === soakGame);
    if (!game) throw new Error(`unknown --soak game ${soakGame}`);
    // Every export at once, a page each, so the same stretch of the Mac's load falls on both.
    const soak = async (site) => {
      const { context, page, heapMB } = await openPage(site.storageState, game.ready);
      try {
        await page.goto(`${site.url}${game.path}`);
        await page.getByTestId(game.ready).first().waitFor({ timeout: 60_000 });
        await game.start(page);
        const samples = [{ at: 0, heapMB: await heapMB() }];
        const started = Date.now();
        let nextSample = 30;
        for (let n = 0; Date.now() - started < soakSeconds * 1000; n++) {
          await game.play(page, n);
          if (await ended(page, game)) await playAgain(page, game);
          const at = (Date.now() - started) / 1000;
          if (at >= nextSample) {
            samples.push({ at: Math.round(at), heapMB: await heapMB() });
            console.log(`soak ${site.label} ${game.name} ${Math.round(at)} s: ${samples.at(-1).heapMB} MB`);
            nextSample += 30;
          }
        }
        return [site.label, { samples, growthMB: round(samples.at(-1).heapMB - (samples[1]?.heapMB ?? samples[0].heapMB)) }];
      } finally {
        await context.close();
      }
    };
    results.soak = { game: game.name, seconds: soakSeconds, ...Object.fromEntries(await Promise.all(sites.map(soak))) };
  }
} finally {
  await browser.close();
}

writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
for (const site of sites) {
  console.log(`\nmedians, ${site.label} (${site.url}):`);
  console.table(coreOf(results.medians[site.label]));
  const named = Object.fromEntries(
    Object.entries(results.medians[site.label]).map(([game, row]) => [game, Object.fromEntries(Object.entries(row).filter(([key]) => watch.some((name) => key === `self:${name}` || key === `renders:${name}`)))])
  );
  if (watch.length > 0) console.table(named);
}
if (against) {
  console.log("\nafter against before:");
  console.table(results.change);
}
for (const site of results.soak ? sites : []) {
  console.log(`soak ${results.soak.game}, ${site.label}: ${results.soak[site.label].samples.map((sample) => `${sample.at}s ${sample.heapMB}MB`).join(", ")}`);
}
console.log(`\n${join(out, "results.json")}`);
