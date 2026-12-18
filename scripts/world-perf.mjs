#!/usr/bin/env node
// The World outside the Plains, measured on web: the Garden, the World map over it and the Café, with six other
// people played headless over the Convex HTTP API. The numbers in #996 came from this (with `main` exported beside
// the branch, before and after runs taken in turn).
//
//   node scripts/plains-perf.mjs stack --port 3380 --web --no-minify     a throwaway stack, with the sweep seed
//   node scripts/world-perf.mjs --base http://127.0.0.1:3384 --convex http://127.0.0.1:3380 [--runs 3] [--cpu 4]
//
// For a before number, `stack --tree <main checkout>` (or `npx expo export` of main against the same stack's
// app.env, served on another port) and the same command with that --base.
//
// Scenes, each measured for --seconds on the measured page's own clock (the admin, 390x844 at 2x):
//   enterWorld               from /world to your avatar shown (timed)
//   gardenStand              the Garden, the others standing (two of them in the pond)
//   gardenMeWalk             you walking between spots
//   gardenCrowdWalk          the six others walking about
//   openMap                  the World map, from the tap to its board shown (timed)
//   mapCrowdWalk             the map open, the six walking behind it
//   gardenAfterMapCrowdWalk  the map closed again, the six walking
//   enterCafe                from the tap on the Café's pad to The Café (timed; it includes the walk there)
//   cafeStand, cafeCrowdWalk, cafeMeWalk
// For each: frames a second and the 95th-percentile frame gap, React commits a second (the devtools hook), and
// script, task, layout and style time a second (CDP Performance.getMetrics), with the JS heap after a GC.
//
//   --only a,b         measure only these scenes (the rest still run, to get from one to the next)
//   --map-mid-walk     set off walking just before the map opens
//   --components       renders a second per component, by name (an unminified export: stack --no-minify)
//   --profile a,b      a CPU profile of these scenes: the 30 functions with the most self time
//   --out <dir>        screenshots, profiles and results.json (world-perf by default)
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "./lib/pinnedBrowser.mjs";
import { person } from "./lib/sweepSeedData.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args[index + 1];
};
const flag = (name) => args.includes(`--${name}`);
const BASE = option("base");
const CONVEX = option("convex");
if (!BASE || !CONVEX) {
  console.error("usage: node scripts/world-perf.mjs --base <web export URL> --convex <Convex URL> [--runs 3] [--cpu 4] [--seconds 10]");
  process.exit(2);
}
const RUNS = Number(option("runs", 1));
const CPU = Number(option("cpu", 4));
const SECONDS = Number(option("seconds", 10));
const ONLY = option("only", "").split(",").filter(Boolean);
const PROFILE = option("profile", "").split(",").filter(Boolean);
const COMPONENTS = flag("components");
const OUT = option("out", "world-perf");
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const VIEW = { width: 390, height: 844 };
const ME = "sweep.admin@sow.org.au";
const OTHERS = ["sweep.staff@sow.org.au", "sweep.leader@sow.org.au", "sweep.finance@sow.org.au", person(1).email, person(2).email, person(3).email];
// Where you walk, as shares of the screen: dry grass and path, clear of the notice board, the pads and the pond.
const ME_SPOTS = [[0.49, 0.41], [0.27, 0.42], [0.42, 0.84], [0.55, 0.86]];
const hold = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const round = (n) => Math.round(n * 10) / 10;
mkdirSync(OUT, { recursive: true });

/** Someone in the World without a browser: signed in over HTTP, with mutations as `m`. */
const call = async (kind, path, body, token) => {
  const response = await fetch(`${CONVEX}/api/${kind}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ path, args: body, format: "json" }),
  }).then((r) => r.json());
  if (response.status !== "success") throw new Error(`${path}: ${JSON.stringify(response).slice(0, 300)}`);
  return response.value;
};
const headless = async (email) => {
  const signed = await call("action", "auth:signIn", { provider: "e2e", params: { email, secret: SECRET } });
  return { email, m: (path, body = {}) => call("mutation", path, body, signed.tokens.token) };
};

// Before the app loads: React reports each commit to a devtools hook, and with --components each component that
// rendered (its props or state changed since the last commit). Frames and their gaps come from requestAnimationFrame.
const INIT = (components) => {
  window.__commits = 0;
  window.__frames = 0;
  window.__gaps = [];
  window.__renders = {};
  const seen = new WeakMap();
  const named = (t) => (t && (t.displayName || t.name)) || (t && t.type && (t.type.displayName || t.type.name)) || (t && t.render && (t.render.displayName || t.render.name)) || null;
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
      window.__commits++;
      if (!components) return;
      const stack = [root.current];
      while (stack.length) {
        const fiber = stack.pop();
        // Function, class, forwardRef and memo components.
        if ([0, 1, 11, 14, 15].includes(fiber.tag)) {
          const last = seen.get(fiber) ?? (fiber.alternate ? seen.get(fiber.alternate) : undefined);
          if (!last || last.props !== fiber.memoizedProps || last.state !== fiber.memoizedState) {
            let name = named(fiber.type) ?? named(fiber.elementType) ?? "?";
            // A View or a nameless component goes by the nearest named one above it.
            if (name === "?" || name === "View") {
              let up = fiber.return;
              let owner = null;
              while (up && !owner) {
                const above = named(up.type) ?? named(up.elementType);
                if (above && above !== "View" && !/^Animated|^Pressable$|^Text$/.test(above)) owner = above;
                up = up.return;
              }
              name = `${name}<${owner}`;
            }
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
    onScheduleFiberRoot() {},
    checkDCE() {},
  };
  let last = 0;
  const frame = (t) => {
    window.__frames++;
    if (last) window.__gaps.push(t - last);
    last = t;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

const others = [];
const othersTo = async (place) => {
  for (const other of others) {
    const joined = await other.m("world:join");
    if (joined.place !== place) await other.m("world:travel", { to: place }).catch((error) => console.log(`${other.email} didn't go to ${place}: ${error.message}`));
  }
};
const othersBeat = () => Promise.all(others.map((other) => other.m("world:heartbeat").catch(() => {})));
// In a row across the middle: in the Garden the first two stand in the pond, paddling.
const othersStand = () => Promise.all(others.map((other, i) => other.m("world:move", { toX: -3 + i * 1.2, toZ: 1 + (i % 2) }).catch(() => {})));
const somewhere = () => ({ toX: round(Math.random() * 10 - 5), toZ: round(Math.random() * 10 - 3) });
const going = { others: false, me: false };
const othersStroll = async () => {
  going.others = true;
  while (going.others) {
    await Promise.all(others.map((other) => other.m("world:move", somewhere()).catch(() => {})));
    await othersBeat();
    await hold(1500);
  }
};

const browser = await chromium.launch();
const results = [];
try {
  for (const email of OTHERS) others.push(await headless(email));
  const me = await headless(ME);
  for (let run = 1; run <= RUNS; run++) {
    await othersTo("garden");
    await othersStand();
    const context = await browser.newContext({ ...PINNED, viewport: VIEW, deviceScaleFactor: 2 });
    await context.addInitScript(INIT, COMPONENTS);
    const page = await context.newPage();
    page.setDefaultTimeout(90_000);
    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(ME)}&secret=${encodeURIComponent(SECRET)}`);
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
    // You start each run in the Garden, on the path stone near the bottom.
    const joined = await me.m("world:join");
    if (joined.place !== "garden") await me.m("world:travel", { to: "garden" }).catch(() => {});
    await me.m("world:move", { toX: 0, toZ: 5.6 }).catch(() => {});
    await page.goto(`${BASE}/`);
    await page.waitForLoadState("networkidle").catch(() => {});
    const cdp = await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    await cdp.send("HeapProfiler.enable");
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
    const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
    /** Until React hasn't committed for `ms` (or `timeout` passes: a World that never settles is what's measured next). */
    const quiet = (ms = 1000, timeout = 30_000) =>
      page
        .waitForFunction(
          (still) => {
            const at = performance.now();
            if (window.__quietCommits !== window.__commits) {
              window.__quietCommits = window.__commits;
              window.__quietSince = at;
            }
            return at - window.__quietSince > still;
          },
          ms,
          { timeout, polling: 100 }
        )
        .catch(() => {});
    const row = { run };
    const timed = async (name, act, shown) => {
      const m0 = await metrics();
      const c0 = await page.evaluate(() => window.__commits);
      const t0 = Date.now();
      await act();
      await shown();
      const shownMs = Date.now() - t0;
      await quiet();
      const m1 = await metrics();
      const c1 = await page.evaluate(() => window.__commits);
      row[name] = { shownMs, scriptMs: Math.round((m1.ScriptDuration - m0.ScriptDuration) * 1000), commits: c1 - c0 };
      console.log(`run ${run} ${name}: ${JSON.stringify(row[name])}`);
    };
    const measure = async (name, during = async () => {}) => {
      if (ONLY.length && !ONLY.includes(name)) return;
      await cdp.send("HeapProfiler.collectGarbage");
      const m0 = await metrics();
      const c0 = await page.evaluate(() => {
        window.__gaps = [];
        window.__renders = {};
        return { commits: window.__commits, frames: window.__frames };
      });
      const t0 = Date.now();
      const profiled = PROFILE.includes(name);
      if (profiled) {
        await cdp.send("Profiler.enable");
        await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
        await cdp.send("Profiler.start");
      }
      const busy = during();
      await hold(SECONDS * 1000);
      going.others = false;
      going.me = false;
      await busy;
      const elapsed = (Date.now() - t0) / 1000;
      if (profiled) {
        const { profile } = await cdp.send("Profiler.stop");
        writeFileSync(`${OUT}/${name}-${run}.cpuprofile`, JSON.stringify(profile));
        const byId = new Map(profile.nodes.map((node) => [node.id, node]));
        const self = new Map();
        profile.samples.forEach((id, i) => {
          const { callFrame: c } = byId.get(id);
          const key = `${c.functionName || "(anonymous)"} ${c.url.split("/").at(-1)}:${c.lineNumber + 1}`;
          self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
        });
        const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 30);
        console.log(`profile ${name}:\n${top.map(([key, ms]) => `  ${(ms / elapsed).toFixed(1)} ms/s ${key}`).join("\n")}`);
      }
      const m1 = await metrics();
      const c1 = await page.evaluate(() => ({ renders: window.__renders, commits: window.__commits, frames: window.__frames, gaps: window.__gaps.slice().sort((a, b) => a - b) }));
      await cdp.send("HeapProfiler.collectGarbage");
      const m2 = await metrics();
      const perSecond = (key) => round(((m1[key] - m0[key]) * 1000) / elapsed);
      row[name] = {
        fps: round((c1.frames - c0.frames) / elapsed),
        p95Ms: c1.gaps.length ? round(c1.gaps[Math.floor(c1.gaps.length * 0.95)]) : null,
        commitsPerS: round((c1.commits - c0.commits) / elapsed),
        scriptMsPerS: perSecond("ScriptDuration"),
        taskMsPerS: perSecond("TaskDuration"),
        layoutMsPerS: perSecond("LayoutDuration"),
        styleMsPerS: perSecond("RecalcStyleDuration"),
        heapMB: round(m2.JSHeapUsedSize / 1e6),
      };
      if (COMPONENTS) row[name].renders = Object.fromEntries(Object.entries(c1.renders).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([key, n]) => [key, round(n / elapsed)]));
      console.log(`run ${run} ${name}: ${JSON.stringify(row[name])}`);
      await page.screenshot({ path: `${OUT}/${name}-${run}.png` });
    };
    const meWalk = async () => {
      going.me = true;
      for (let i = 0; going.me; i++) {
        const [fx, fy] = ME_SPOTS[i % ME_SPOTS.length];
        await page.mouse.click(VIEW.width * fx, VIEW.height * fy).catch(() => {});
        await hold(1500);
      }
    };
    const titled = (pattern) => page.waitForFunction((source) => new RegExp(source).test(document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label") ?? ""), pattern, { timeout: 60_000 });

    await timed(
      "enterWorld",
      () => page.goto(`${BASE}/world`),
      async () => {
        await page.getByTestId("world-me").waitFor({ state: "attached" });
        await titled("Garden");
      }
    );
    await quiet(1500);
    await othersBeat();
    await measure("gardenStand");
    await measure("gardenMeWalk", meWalk);
    await quiet();
    await measure("gardenCrowdWalk", othersStroll);
    await othersStand();
    await quiet();

    // The World map over the Garden. (Forced: the click lands on the button under the HUD's own hit area.)
    if (flag("map-mid-walk")) {
      await page.mouse.click(VIEW.width * ME_SPOTS[1][0], VIEW.height * ME_SPOTS[1][1]);
      await hold(300);
    }
    await timed("openMap", () => page.getByTestId("world-map-open").click({ force: true }), () => page.getByTestId("world-map-board").waitFor());
    await measure("mapCrowdWalk", othersStroll);
    await page.getByTestId("world-map-close").click();
    await page.getByTestId("world-map").waitFor({ state: "detached" });
    await othersStand();
    await quiet();
    await measure("gardenAfterMapCrowdWalk", othersStroll);
    await othersBeat();

    // The Café: the others go first, then you take its pad.
    await othersTo("cafe");
    await othersStand();
    await me.m("world:move", { toX: 0, toZ: 5.6 }).catch(() => {});
    await quiet(1500);
    const pad = page.getByRole("button", { name: "Go to The Café", exact: true }).first();
    await timed(
      "enterCafe",
      async () => {
        const box = await pad.boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      },
      () => titled("Café")
    );
    await quiet(1500);
    await measure("cafeStand");
    await measure("cafeCrowdWalk", othersStroll);
    await measure("cafeMeWalk", meWalk);
    await quiet();
    await othersTo("garden");
    await me.m("world:travel", { to: "garden" }).catch(() => {});
    results.push(row);
    await context.close();
  }
} finally {
  await browser.close();
}
writeFileSync(`${OUT}/results.json`, `${JSON.stringify(results, null, 2)}\n`);
// The median of each number over the runs.
const median = (values) => {
  const sorted = values.filter((v) => v !== null && v !== undefined).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
};
for (const scene of Object.keys(results[0] ?? {}).filter((key) => key !== "run")) {
  const fields = Object.keys(results[0][scene]).filter((field) => field !== "renders");
  console.log(`${scene}: ${fields.map((field) => `${field} ${median(results.map((r) => r[scene]?.[field]))}`).join(", ")}`);
}
