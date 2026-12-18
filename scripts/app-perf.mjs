#!/usr/bin/env node
// What the app outside The Plains costs on web: start-up, then opening
// Calendar, the games hub, Praise List, Devotionals and the org chart,
// standing on each, and scrolling it.
// Runs against a production web export served by `plains-perf.mjs stack --web`
// (a local Convex backend with the sweep seed), so it never touches dev or prod.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { bytesBySource, packageOf } from "./lib/sourceMapSizes.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = `node scripts/app-perf.mjs --base <url> [options]
       node scripts/app-perf.mjs --bundle <web export dir>

  --bundle <dir>        no browser: the JavaScript every page loads first (entry and __common, raw and
                        gzipped), each other file's size, and, when the export has source maps
                        (npx expo export --platform web --source-maps), the 30 files and packages that
                        put the most into __common. The World or a game's rules showing up there means
                        two lazily loaded parts share them (#905, perf/app-1218).

  First: node scripts/plains-perf.mjs stack --port <first> --web   (the export is served on <first>+4;
  --tree <dir> runs another checkout for a before number; --no-minify keeps component names)

  --base <url>          the stack's web export, e.g. http://127.0.0.1:3404
  --out <dir>           where perf.json and the screenshots go (.verify/app-perf)
  --runs 3              cold starts and screen opens repeated this many times; medians are reported
  --seconds 10          how long each "standing" span lasts
  --cpu 1               slow the page's CPU this many times (4 is roughly a mid-range phone)
  --person <email>      who signs in (the sweep's leader, staff, so Calendar is a tab)
  --profile             a CPU profile of each open: self time by script file and the 25 hottest functions,
                        and the 40 with the most time including what they call (names need --no-minify);
                        each profile is saved as <screen>-<run>.cpuprofile (open it in Chrome's DevTools)
  --components          count renders per component while opening, standing and scrolling (needs --no-minify)
  --screens a=/x,b=/y   the screens to open, name=path (default: the list below)

  Per screen (start = the app opening at / from a cold page; then /calendar, /games, /music,
  /devotionals, /org):
    settledMs           from navigation to the last React commit before a 1.5 s quiet spell
    scriptMs, taskMs    main-thread script and task time from navigation to settled
    commits             React commits from navigation to settled
    jsKB, jsFiles       JavaScript fetched for that page load (compressed size isn't served
                        locally, so this is the bytes on the wire uncompressed)
    convexKB, queries   Convex query results received from navigation to settled (the JSON of each
                        result, as the sync socket carries it, TransitionChunk parts joined) and
                        how many queries sent one;
                        perf.json lists them by function (convexKBByFunction)
    standing            commits a second, script ms a second, while nobody touches it
    scroll              frames over 25 ms and the p95 frame while the main list is wheel-scrolled
`;

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args[index + 1];
};
const flag = (name) => args.includes(`--${name}`);
if (option("bundle")) {
  const dir = join(resolve(option("bundle")), "_expo/static/js/web");
  const files = readdirSync(dir).filter((name) => name.endsWith(".js"));
  const kb = (bytes) => Math.round(bytes / 1024);
  const sized = files.map((name) => {
    const code = readFileSync(join(dir, name));
    return { name, first: /^(entry|__common)-/.test(name), rawKB: kb(code.length), gzipKB: kb(gzipSync(code, { level: 9 }).length) };
  });
  const first = sized.filter((file) => file.first);
  console.log(`Every page first: ${first.reduce((sum, file) => sum + file.rawKB, 0)} KB raw, ${first.reduce((sum, file) => sum + file.gzipKB, 0)} KB gzipped`);
  console.table(sized.sort((a, b) => b.rawKB - a.rawKB).slice(0, 15));
  const common = files.find((name) => name.startsWith("__common-"));
  if (common && existsSync(join(dir, `${common}.map`))) {
    const sizes = bytesBySource(readFileSync(join(dir, common), "utf8"), JSON.parse(readFileSync(join(dir, `${common}.map`), "utf8")));
    const grouped = new Map();
    for (const [source, bytes] of sizes) grouped.set(packageOf(source), (grouped.get(packageOf(source)) ?? 0) + bytes);
    console.log("In __common (KB, minified):");
    for (const [name, bytes] of [...grouped].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`${String(kb(bytes)).padStart(6)}  ${name}`);
  } else {
    console.log("No source map for __common: export with --source-maps to see what's in it.");
  }
  process.exit(0);
}
if (flag("help") || !option("base")) {
  console.log(USAGE);
  process.exit(option("base") ? 0 : 64);
}

const base = option("base").replace(/\/+$/, "");
const out = resolve(option("out", join(ROOT, ".verify/app-perf")));
const runs = Number(option("runs", 3));
const seconds = Number(option("seconds", 10));
const cpuRate = Number(option("cpu", 1));
const components = flag("components");
const profile = flag("profile");
const { chromium } = await import("playwright");
const { PINNED } = await import("./lib/pinnedBrowser.mjs");
const { SWEEP_PEOPLE } = await import("./lib/sweepSeedData.mjs");
const email = option("person", SWEEP_PEOPLE.leader);
mkdirSync(out, { recursive: true });

const SCREENS = option("screens")
  ? option("screens").split(",").map((pair) => {
      const [name, path] = pair.split("=");
      return { name, path };
    })
  : [
      { name: "start", path: "/" },
      { name: "calendar", path: "/calendar" },
      { name: "games", path: "/games" },
      { name: "praise", path: "/music" },
      { name: "devotionals", path: "/devotionals" },
      { name: "people", path: "/org" },
    ];

// The same React DevTools hook plains-perf.mjs uses: commits, and with
// --components which components rendered in each.
const hook = ({ tally }) => {
  window.__commits = 0;
  window.__lastCommit = 0;
  window.__renders = {};
  const seen = new WeakMap();
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject(renderer) {
      this.renderers.set(this.renderers.size + 1, renderer);
      return this.renderers.size;
    },
    onCommitFiberRoot(_id, root) {
      window.__commits += 1;
      window.__lastCommit = performance.now();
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
  const tick = (t) => {
    if (last !== null) window.__deltas.push(t - last);
    last = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

// Self time in a CPU profile, by script file (a chunk's name without its hash) and by function.
const selfTime = ({ nodes, samples, timeDeltas }) => {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const byScript = new Map();
  const byFunction = new Map();
  samples.forEach((id, n) => {
    const { callFrame } = byId.get(id);
    const ms = (timeDeltas[n] ?? 0) / 1000;
    const script = callFrame.url ? callFrame.url.split("/").at(-1).replace(/-[0-9a-f]{32}\.js$/, ".js") : `(${callFrame.functionName || "native"})`;
    byScript.set(script, (byScript.get(script) ?? 0) + ms);
    if (!callFrame.url) return;
    const name = `${callFrame.functionName || "(anonymous)"} ${script}:${callFrame.lineNumber + 1}:${callFrame.columnNumber + 1}`;
    byFunction.set(name, (byFunction.get(name) ?? 0) + ms);
  });
  // Inclusive: each sample counts once for every function on its stack (unminified exports name them).
  const parent = new Map();
  for (const node of nodes) for (const child of node.children ?? []) parent.set(child, node.id);
  const total = new Map();
  samples.forEach((id, n) => {
    const ms = (timeDeltas[n] ?? 0) / 1000;
    const names = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const { callFrame } = byId.get(at);
      if (callFrame.url && callFrame.functionName) names.add(callFrame.functionName);
    }
    for (const name of names) total.set(name, (total.get(name) ?? 0) + ms);
  });
  const top = (map, count) => Object.fromEntries([...map].sort((a, b) => b[1] - a[1]).slice(0, count).map(([name, ms]) => [name, Math.round(ms)]));
  return { byScript: top(byScript, 12), byFunction: top(byFunction, 25), byFunctionTotal: top(total, 40) };
};

const median = (values) => {
  const sorted = values.filter((value) => typeof value === "number").sort((a, b) => a - b);
  return sorted.length === 0 ? null : sorted[Math.floor(sorted.length / 2)];
};
const topRenders = (renders, per) => Object.fromEntries(Object.entries(renders).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([name, count]) => [name, +(count / per).toFixed(1)]));

const browser = await chromium.launch();
const results = { base, email, cpuRate, runs: [], medians: {} };
try {
  // Sign in once and keep the session, so each cold start reads it from storage.
  const signIn = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
  const signInPage = await signIn.newPage();
  await signInPage.goto(`${base}/e2e-auth?email=${encodeURIComponent(email)}&secret=sweep-only-secret`);
  await signInPage.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  const storageState = await signIn.storageState();
  await signIn.close();

  for (let run = 1; run <= runs; run++) {
    const thisRun = {};
    for (const screen of SCREENS) {
      // A new context each time: nothing cached, as a cold start or a link opened.
      const context = await browser.newContext({ ...PINNED, storageState, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
      await context.addInitScript(hook, { tally: components });
      const page = await context.newPage();
      page.setDefaultTimeout(60_000);
      const cdp = await context.newCDPSession(page);
      await cdp.send("Performance.enable");
      await cdp.send("Network.enable");
      if (cpuRate > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
      const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((metric) => [metric.name, metric.value]));
      const js = { bytes: 0, files: 0 };
      const scripts = new Set();
      cdp.on("Network.responseReceived", ({ requestId, type }) => {
        if (type === "Script") scripts.add(requestId);
      });
      cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
        if (!scripts.has(requestId)) return;
        js.files += 1;
        js.bytes += encodedDataLength;
      });
      // Convex query results: the sync socket's Transition messages, matched to
      // their function by the ModifyQuerySet that added each query.
      const convex = { byQuery: new Map(), byFunction: new Map(), counting: true };
      page.on("websocket", (socket) => {
        socket.on("framesent", ({ payload }) => {
          if (typeof payload !== "string" || !payload.includes('"ModifyQuerySet"')) return;
          for (const change of JSON.parse(payload).modifications ?? []) {
            if (change.type === "Add") convex.byQuery.set(change.queryId, change.udfPath);
          }
        });
        // A large transition comes as TransitionChunk frames: join their parts,
        // as the Convex client does, and count the whole transition.
        let parts = [];
        socket.on("framereceived", ({ payload }) => {
          if (typeof payload !== "string") return;
          let message = JSON.parse(payload);
          if (message.type === "TransitionChunk") {
            parts.push(message.chunk);
            if (parts.length < message.totalParts) return;
            message = JSON.parse(parts.join(""));
            parts = [];
          }
          if (!convex.counting || message.type !== "Transition") return;
          for (const change of message.modifications ?? []) {
            if (change.type !== "QueryUpdated") continue;
            const name = convex.byQuery.get(change.queryId) ?? "?";
            convex.byFunction.set(name, (convex.byFunction.get(name) ?? 0) + JSON.stringify(change.value).length);
          }
        });
      });
      if (profile) {
        await cdp.send("Profiler.enable");
        await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
        await cdp.send("Profiler.start");
      }
      const before = await metrics();
      const started = Date.now();
      await page.goto(`${base}${screen.path}`);
      // Settled: no commit for 1.5 s (and at least one commit), at most 30 s.
      // A page that reloads itself (a redirect, an update) starts the wait again.
      let settled;
      for (let tries = 0; !settled; tries++) {
        try {
          await page.waitForFunction(() => window.__commits > 0 && performance.now() - window.__lastCommit > 1500, undefined, { timeout: 30_000, polling: 100 });
          settled = await page.evaluate(() => ({ at: window.__lastCommit, commits: window.__commits, renders: window.__renders, url: location.pathname }));
        } catch (error) {
          if (tries > 3 || !/context was destroyed|navigation/i.test(String(error))) {
            console.error(screen.name, await page.evaluate(() => ({ commits: window.__commits, last: window.__lastCommit, now: performance.now(), url: location.pathname })).catch(String));
            throw error;
          }
          console.log(screen.name, "reloaded itself; waiting again");
          await page.waitForLoadState("load");
        }
      }
      const atSettle = await metrics();
      convex.counting = false;
      const convexBytes = [...convex.byFunction.values()].reduce((sum, bytes) => sum + bytes, 0);
      const cpuProfile = profile ? (await cdp.send("Profiler.stop")).profile : null;
      if (cpuProfile) writeFileSync(join(out, `${screen.name}-${run}.cpuprofile`), JSON.stringify(cpuProfile));
      const hot = cpuProfile ? selfTime(cpuProfile) : null;
      const open = {
        url: settled.url,
        settledMs: Math.round(settled.at),
        commits: settled.commits,
        scriptMs: Math.round((atSettle.ScriptDuration - before.ScriptDuration) * 1000),
        taskMs: Math.round((atSettle.TaskDuration - before.TaskDuration) * 1000),
        jsKB: Math.round(js.bytes / 1024),
        jsFiles: js.files,
        convexKB: +(convexBytes / 1024).toFixed(1),
        queries: convex.byFunction.size,
        convexKBByFunction: Object.fromEntries([...convex.byFunction].sort((a, b) => b[1] - a[1]).map(([name, bytes]) => [name, +(bytes / 1024).toFixed(1)])),
        heapMB: +(atSettle.JSHeapUsedSize / 1024 / 1024).toFixed(1),
        wallMs: Date.now() - started,
        ...(components ? { renders: topRenders(settled.renders, 1) } : {}),
        ...(hot ? { selfMsByScript: hot.byScript, selfMsByFunction: hot.byFunction, totalMsByFunction: hot.byFunctionTotal } : {}),
      };
      await page.screenshot({ path: join(out, `${screen.name}-${run}.png`) });
      // Standing: nobody touches it.
      await page.evaluate(() => {
        window.__commits = 0;
        window.__renders = {};
        window.__deltas = [];
      });
      const standBefore = await metrics();
      await page.waitForTimeout(seconds * 1000);
      const standAfter = await metrics();
      const stood = await page.evaluate(() => ({ commits: window.__commits, renders: window.__renders }));
      const standing = {
        commitsPerSec: +(stood.commits / seconds).toFixed(2),
        scriptMsPerSec: +(((standAfter.ScriptDuration - standBefore.ScriptDuration) * 1000) / seconds).toFixed(1),
        ...(components ? { rendersPerSec: topRenders(stood.renders, seconds) } : {}),
      };
      // Scroll: wheel down the tallest scrolling box on screen, then back up.
      const box = await page.evaluate(() => {
        const all = [...document.querySelectorAll("div")].filter((el) => {
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 40 && rect.width > 200 && rect.height > 200 && rect.bottom > 0 && rect.top < innerHeight;
        });
        all.sort((a, b) => b.scrollHeight - b.clientHeight - (a.scrollHeight - a.clientHeight));
        const el = all[0];
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + Math.min(rect.height / 2, 300), travel: el.scrollHeight - el.clientHeight };
      });
      let scroll = null;
      if (box) {
        await page.mouse.move(box.x, box.y);
        await page.evaluate(() => {
          window.__commits = 0;
          window.__renders = {};
          window.__deltas = [];
        });
        const scrollBefore = await metrics();
        const scrollStart = Date.now();
        for (let n = 0; n < 40; n++) {
          await page.mouse.wheel(0, n < 20 ? 120 : -120);
          await page.waitForTimeout(50);
        }
        const scrollSeconds = (Date.now() - scrollStart) / 1000;
        const scrollAfter = await metrics();
        const { deltas, commits, renders } = await page.evaluate(() => ({ deltas: window.__deltas, commits: window.__commits, renders: window.__renders }));
        const frames = [...deltas].sort((a, b) => a - b);
        scroll = {
          travelPx: box.travel,
          framesOver25Ms: deltas.filter((delta) => delta > 25).length,
          frameP95Ms: frames.length === 0 ? null : +frames[Math.floor(frames.length * 0.95)].toFixed(1),
          commits,
          scriptMsPerSec: +(((scrollAfter.ScriptDuration - scrollBefore.ScriptDuration) * 1000) / scrollSeconds).toFixed(1),
          ...(components ? { renders: topRenders(renders, 1) } : {}),
        };
      }
      thisRun[screen.name] = { open, standing, scroll, macLoad: +loadavg()[0].toFixed(1) };
      console.log(run, screen.name, JSON.stringify(thisRun[screen.name]));
      await context.close();
    }
    results.runs.push(thisRun);
  }
} finally {
  await browser.close();
}
for (const { name } of SCREENS) {
  const of = (pick) => median(results.runs.map((run) => pick(run[name])));
  results.medians[name] = {
    settledMs: of((r) => r.open.settledMs),
    commits: of((r) => r.open.commits),
    scriptMs: of((r) => r.open.scriptMs),
    taskMs: of((r) => r.open.taskMs),
    jsKB: of((r) => r.open.jsKB),
    jsFiles: of((r) => r.open.jsFiles),
    convexKB: of((r) => r.open.convexKB),
    queries: of((r) => r.open.queries),
    heapMB: of((r) => r.open.heapMB),
    standingCommitsPerSec: of((r) => r.standing.commitsPerSec),
    standingScriptMsPerSec: of((r) => r.standing.scriptMsPerSec),
    scrollFramesOver25Ms: of((r) => r.scroll?.framesOver25Ms),
    scrollFrameP95Ms: of((r) => r.scroll?.frameP95Ms),
    scrollCommits: of((r) => r.scroll?.commits),
  };
}
writeFileSync(join(out, "perf.json"), JSON.stringify(results, null, 1));
console.table(results.medians);
console.log(`written ${join(out, "perf.json")}`);
