#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { connect, createServer as createTcpServer } from "node:net";
import { homedir, loadavg } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = `node scripts/plains-perf.mjs <command> [options]

  room [--seconds 120]          the real PlainsRoom in Node: bytes a second to each phone, states a second
       [--players 1,4,20]       and step cost (mean and p95), whole states against changes only, 1 and 4
                                players unless --players lists the counts
       [--maps plains1,desert1] the maps to run (The Plains 1 and The Forest 1 unless given; The Desert 1,
                                the biggest, is the plan's perf case: docs/plains/plans/map-layouts.md)
  latency [--samples 40000]     the hit-timing model: share of your basic hits shown on the impact frame,
                                per class and link, the old lead (median + 60) against the new one
  stack --port <first> [--web]  a throwaway local stack on <first> and the next four ports: Convex backend
                                with the sweep seed, the Plains room, and with --web a production web export
                                served statically. Prints the URLs, stops on Ctrl-C. --tree <dir> runs
                                another checkout (main, for a before number); --no-minify keeps
                                component names for web --components
  web --base <url> [--out dir]  Playwright against a stack's web export: frame rate, script time, React
                                commits, socket traffic and own basic hits, standing, walking and fighting (walking to
                                the nearest monster), with Reduce Motion off and on
      [--person archer]         beginner (armoured), archer, warrior, mage, rogue, or an email
      [--map plains1]           the map to teleport to (a person of its level: --person with an email)
      [--runs 1] [--seconds 20] [--motion no-preference,reduce]
      [--cast "Shadow Army"]    press this skill as each span starts, once it's ready again: give a --person who has
                                it on a ring (an email from sweepSeedData.mjs) and --seconds within its stay
      [--swinging]              measure attacking on the spot too, after standing
      [--cpu 1]                 slow the page's CPU this many times (4 is roughly a mid-range phone)
      [--profile]               a CPU profile of each span: the 30 functions with the most self time
      [--garden]                measure standing in the Garden too, before going to the Plains
      [--components]            count renders a second per component (slows the page; names need an
                                unminified export: stack --no-minify)
      [--video <dir>]           record each run's page to a video in this folder
      [--shots]                 a screenshot at the end of each span, in --out
      [--styles]                count style writes a second (what the native side commits), by the
                                nearest testID, and the frames a second that write any (on iOS,
                                about Reanimated's commits a second)
      [--lag 0]                 add this many ms (give or take a third) to every room message, each way
      [--taps 0]                then tap attack this many times next to a monster and time each hit's
                                answer against the swing's impact frame
  crowd --dir <web export>      fixed walk and 16-monster fight, or --base <url> [--runs 3] [--cpu 4] [--out dir]
       [--maps plains1,forest1,beach1,mountains3,metro1,caverns3,ruins3] also for ios-crowd, default ruins3
  dark --base <url>             the Caverns' dark on its test map (/e2e-plains-dark): style writes a second by the
       [--seconds 10]           nearest testID, script and task time, standing and walking, for the same scene unlit,
       [--cpu 1]                with your light alone (the crystals out), with six lights, and with six hard-edged ones
  ios-crowd --udid <id>         same scenes with TheSHED already open under verify-lock [--runs 3] [--out dir]
  ios-cpu --process <name>      CPU share and peak sampled RSS of a simulator app process (its executable's name, e.g.
          | --pid <pid>         TheSHED; refused when more than one matches), sampled every second
          [--seconds 20]        (the app open in The Plains first, by hand or baguette)
`;

const args = process.argv.slice(2);
const command = args[0];
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args[index + 1];
};
const flag = (name) => args.includes(`--${name}`);

const shared = async (file) => {
  const { runnerImport } = await import("vite");
  return (await runnerImport(join(ROOT, file), { configFile: false, logLevel: "silent" })).module;
};

const roomBench = async () => {
  const seconds = Number(option("seconds", 120));
  const { layoutRound, STEP_MS } = await shared("shared/plains.ts");
  const { CLASS_MIN_APP_VERSION } = await shared("shared/plainsJobs.ts");
  const { randomLook } = await shared("shared/world.ts");
  const { PlainsRoom } = await shared("shared/plainsRoom.ts");
  const look = randomLook(() => 0.5);
  const run = async (map, players, delta) => {
    let clock = 1_000_000;
    const timers = new Map();
    let nextTimer = 1;
    const down = new Map();
    const states = new Map();
    let up = 0;
    let upCount = 0;
    const room = new PlainsRoom(map, {
      now: () => clock,
      every: (_ms, fn) => {
        timers.set(nextTimer, fn);
        return nextTimer++;
      },
      stop: (timer) => timers.delete(timer),
      send: (conn, message) => {
        down.set(conn, (down.get(conn) ?? 0) + JSON.stringify(message).length);
        if (message.t === "state") states.set(conn, (states.get(conn) ?? 0) + 1);
      },
      close: () => undefined,
      verify: async (token) => token.slice(3),
      join: async (userId) => ({ name: `Bench ${userId}`, look, level: 3, exp: 0, batch: 0, spoils: {} }),
      save: async (_user, _map, claim) => ({ level: 3, exp: claim.exp, batch: claim.batch, lost: 0, spoils: {} }),
      seed: () => 7,
    });
    const say = async (conn, message) => {
      const text = JSON.stringify(message);
      up += text.length;
      upCount += 1;
      await room.message(conn, text);
    };
    const conns = Array.from({ length: players }, (_, n) => `p${n}`);
    for (const conn of conns) {
      room.open(conn);
      await say(conn, { t: "hello", token: `ok:${conn}`, appVersion: CLASS_MIN_APP_VERSION, autoLock: true, delta, layout: layoutRound(map) });
    }
    for (let n = 0; n < 4; n++) await Promise.resolve();
    down.clear();
    states.clear();
    up = 0;
    upCount = 0;
    let stepMs = 0;
    const stepTimes = [];
    const steps = (seconds * 1000) / STEP_MS;
    for (let s = 0; s < steps; s++) {
      clock += STEP_MS;
      if (clock % 1000 === 0)
        for (const [n, conn] of conns.entries()) {
          await say(conn, { t: "ping", at: clock, rewind: 260, lead: 210 });
          const angle = (clock / 1000 + n) * 0.7;
          await say(conn, { t: "input", stick: { x: Math.round(Math.cos(angle) * 8) / 8, z: Math.round(Math.sin(angle) * 8) / 8 }, attack: true, rewind: 260, lead: 210, at: clock });
        }
      const started = performance.now();
      for (const fn of [...timers.values()]) fn();
      const took = performance.now() - started;
      stepMs += took;
      stepTimes.push(took);
    }
    const perPhone = conns.reduce((sum, conn) => sum + (down.get(conn) ?? 0), 0) / players / seconds;
    return { map, players, delta, downBytesPerSec: Math.round(perPhone), statesPerSec: +((states.get("p0") ?? 0) / seconds).toFixed(1), upMsgsPerSec: +(upCount / players / seconds).toFixed(2), upBytesPerSec: Math.round(up / players / seconds), stepUs: Math.round((stepMs / steps) * 1000), stepP95Us: Math.round([...stepTimes].sort((a, b) => a - b)[Math.floor(stepTimes.length * 0.95)] * 1000) };
  };
  const rows = [];
  const counts = option("players")?.split(",").map(Number);
  const maps = option("maps")?.split(",");
  const cases = counts || maps ? (maps ?? ["plains1", "forest1"]).flatMap((map) => (counts ?? [1, 4]).map((players) => [map, players])) : [["plains1", 1], ["plains1", 4], ["forest1", 4]];
  for (const [map, players] of cases) for (const delta of [false, true]) rows.push(await run(map, players, delta));
  console.table(rows);
};

const latencyModel = async () => {
  const samples = Number(option("samples", 40_000));
  const { STEP_MS, MAX_LEAD_MS, hitAtMs } = await shared("shared/plains.ts");
  const { JOBS } = await shared("shared/plainsJobs.ts");
  const { behindFor } = await shared("src/world/plains/smooth.ts");
  const HOLD_MS = 150;
  const FRAME_MS = 16;
  let seed = 12345;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const way = (link) => link.base + (random() * 2 - 1) * link.jitter + (random() < link.spike ? 300 : 0);
  const sorted = (trips) => [...trips].sort((a, b) => a - b);
  const leads = {
    "median + 60 (main)": (trips) => sorted(trips)[2] + 60,
    "4th of 5 + 100, under the rewind (perf/plains-room-deltas)": (trips, rewind) => Math.min(sorted(trips)[3] + 2 * STEP_MS, rewind),
  };
  const links = [
    { name: "25 ms each way, +-8", base: 25, jitter: 8, spike: 0 },
    { name: "50 ms each way, +-17", base: 50, jitter: 17, spike: 0 },
    { name: "100 ms each way, +-33, 4% +300", base: 100, jitter: 33, spike: 0.04 },
    { name: "150 ms each way, +-50, 4% +300", base: 150, jitter: 50, spike: 0.04 },
  ];
  const rows = [];
  for (const job of [undefined, ...Object.keys(JOBS)]) {
    const hitAt = hitAtMs(job);
    for (const link of links)
      for (const [name, lead] of Object.entries(leads)) {
        let on = 0;
        let early = 0;
        for (let n = 0; n < samples; n++) {
          const trips = Array.from({ length: 5 }, () => way(link) + way(link));
          const arrivals = Array.from({ length: 50 }, () => way(link));
          const soonest = Math.min(...arrivals);
          const rewind = Math.round(sorted(trips)[2] + behindFor(arrivals.map((arrival) => arrival - soonest)));
          const asked = Math.max(0, Math.min(MAX_LEAD_MS, Math.round(lead(trips, rewind))));
          const phase = random() * STEP_MS;
          const heard = Math.ceil((way(link) - phase) / STEP_MS) * STEP_MS + phase;
          const landed = heard + Math.max(0, Math.ceil((hitAt - asked) / STEP_MS)) * STEP_MS;
          const shown = landed + way(link);
          if (shown < hitAt - HOLD_MS) early++;
          else if (shown <= hitAt + FRAME_MS) on++;
        }
        rows.push({ class: job ?? "beginner", hitAt, link: link.name, lead: name, onImpactFrame: `${((100 * on) / samples).toFixed(1)}%`, shownEarly: `${((100 * early) / samples).toFixed(1)}%` });
      }
  }
  console.table(rows);
};

const CLASS_FIGHTERS = { mage: 0, rogue: 1 };
const WEAPONS = { mage: "staff", rogue: "dagger" };

const children = [];
const undos = [];
const stopAll = () => {
  for (const undo of undos.splice(0)) undo();
  for (const child of children.reverse()) if (child.exitCode === null) child.kill("SIGTERM");
};
const startChild = (name, cmd, rest, options) => {
  const child = spawn(cmd, rest, { ...options, stdio: ["ignore", "pipe", "pipe"] });
  const log = [];
  child.stdout.on("data", (chunk) => log.push(String(chunk)));
  child.stderr.on("data", (chunk) => log.push(String(chunk)));
  child.on("exit", (code) => {
    if (code) console.error(`${name} exited ${code}:\n${log.join("").slice(-2000)}`);
  });
  children.push(child);
  console.log(`${name}: pid ${child.pid}`);
  return child;
};
const waitFor = async (what, ok, ms) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await ok().catch(() => false)) return;
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error(`${what} didn't come up in ${ms / 1000} s`);
};
const sh = (cmd, rest, options = {}) => execFileSync(cmd, rest, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], ...options }).trim();

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".ttf": "font/ttf", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const serveStatic = (dir, port) =>
  createServer((request, response) => {
    let path;
    try {
      path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const tries = [join(dir, path), join(dir, `${path}.html`), join(dir, path, "index.html"), join(dir, "index.html")];
    const file = tries.find((candidate) => (candidate === dir || candidate.startsWith(`${dir}${sep}`)) && existsSync(candidate) && statSync(candidate).isFile());
    if (!file) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(response);
  }).listen(port, "127.0.0.1");

const answers = (port) =>
  new Promise((done) => {
    const socket = connect(port, "127.0.0.1");
    socket.once("connect", () => {
      socket.destroy();
      done(true);
    });
    socket.once("error", () => done(false));
  });
const bindable = (port) =>
  new Promise((done) => {
    const probe = createTcpServer();
    probe.once("error", () => done(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => done(true)));
  });
const portBusy = async (port) => (await answers(port)) || !(await bindable(port));

const stack = async () => {
  const first = Number(option("port"));
  if (!first) throw new Error("--port <first> is required");
  const tree = resolve(option("tree", ROOT));
  const ports = { convex: first, site: first + 1, room: first + 2, inspector: first + 3, web: first + 4 };
  const work = join(ROOT, ".verify", `plains-perf-${first}`);
  const busy = [];
  for (const port of Object.values(ports)) if (await portBusy(port)) busy.push(port);
  if (busy.length > 0) throw new Error(`in use: ${busy.join(", ")}; pick another --port (stack uses ${first} to ${first + 4})`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(join(work, "convex/storage"), { recursive: true });
  process.on("SIGINT", () => {
    stopAll();
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    stopAll();
    process.exit(0);
  });
  const instance = { name: "theshed-plains-perf", secret: "0".repeat(64) };
  const builds = readdirSync(join(homedir(), ".cache/convex/binaries")).filter((name) => name.startsWith("precompiled-")).sort();
  const binary = join(homedir(), ".cache/convex/binaries", builds.at(-1), "convex-local-backend");
  const adminKey = sh(binary, ["keygen", "admin-key", "--instance-name", instance.name, "--instance-secret", instance.secret]);
  startChild("convex", binary, ["--interface", "127.0.0.1", "--port", String(ports.convex), "--site-proxy-port", String(ports.site), "--instance-name", instance.name, "--instance-secret", instance.secret, "--local-storage", join(work, "convex/storage"), "--disable-beacon", join(work, "convex/db.sqlite3")], {});
  await waitFor("Convex backend", async () => (await fetch(`http://127.0.0.1:${ports.convex}/version`)).ok, 60_000);
  const envFile = join(work, "convex/env");
  writeFileSync(envFile, `CONVEX_SELF_HOSTED_URL=http://127.0.0.1:${ports.convex}\nCONVEX_SELF_HOSTED_ADMIN_KEY=${adminKey}\n`);
  const envLocal = join(tree, ".env.local");
  const envLocalBefore = existsSync(envLocal) ? readFileSync(envLocal) : null;
  const restoreEnvLocal = () => {
    if (envLocalBefore) writeFileSync(envLocal, envLocalBefore);
    else rmSync(envLocal, { force: true });
  };
  undos.push(restoreEnvLocal);
  try {
    sh("npx", ["convex", "dev", "--env-file", envFile, "--once", "--typecheck", "disable", "--codegen", "disable"], { cwd: tree });
  } finally {
    if (undos.includes(restoreEnvLocal)) undos.splice(undos.indexOf(restoreEnvLocal), 1);
    restoreEnvLocal();
  }
  sh("node", [join(tree, "scripts/generate-auth-keys.mjs")], { cwd: join(work, "convex") });
  const roomSecret = "plains-perf-room-secret";
  const settings = {
    JWT_PRIVATE_KEY: readFileSync(join(work, "convex/jwt_private_key.tmp"), "utf8").trim(),
    JWKS: readFileSync(join(work, "convex/jwks.tmp"), "utf8").trim(),
    SITE_URL: `http://127.0.0.1:${ports.site}`,
    E2E_AUTH_ENABLED: "true",
    E2E_AUTH_SECRET: "sweep-only-secret",
    PLAINS_SERVER_SECRET: roomSecret,
  };
  for (const [key, value] of Object.entries(settings)) {
    const valueFile = join(work, `convex/${key}.value`);
    writeFileSync(valueFile, value);
    sh("npx", ["convex", "env", "set", key, "--from-file", valueFile, "--env-file", envFile], { cwd: tree });
  }
  sh("node", [join(tree, "scripts/sweep-seed.mjs")], { cwd: tree, env: { ...process.env, CONVEX_ENV_FILE: envFile, SWEEP_SEED_OUT: join(work, "sweep-seed.json") } });
  const seedNow = Date.now();
  const classed = Object.entries(CLASS_FIGHTERS).map(([job, index]) => ({ email: `sweep.person${index}@sow.org.au`, level: 10, exp: 0, kills: 0, deaths: 0, spoils: {}, batch: 0, credit: 0, creditAt: seedNow, savedAt: seedNow, visits: [{ visit: 1, batch: 0, map: "plains1", at: seedNow - 86_400_000 }], job, classQuest: { doneAt: 0 }, jobSince: seedNow - 86_400_000, gear: { [`apprentice-${WEAPONS[job]}`]: 1 }, equipped: { sword: `apprentice-${WEAPONS[job]}` } }));
  const classedFile = join(work, "classed.jsonl");
  writeFileSync(classedFile, classed.map((row) => JSON.stringify(row)).join("\n"));
  sh("npx", ["convex", "import", "--append", "--yes", "--table", "plainsProfiles", classedFile, "--env-file", envFile], { cwd: tree });
  startChild("room", "npx", ["--yes", "wrangler@4.164.0", "dev", "--ip", "127.0.0.1", "--port", String(ports.room), "--inspector-port", String(ports.inspector), "--persist-to", join(work, "room"), "--var", `CONVEX_SITE_URL:http://127.0.0.1:${ports.site}`, "--var", `PLAINS_SERVER_SECRET:${roomSecret}`], { cwd: join(tree, "plains-server") });
  await waitFor("Plains room", async () => Boolean(await fetch(`http://127.0.0.1:${ports.room}/`)), 120_000);
  const appEnv = { EXPO_PUBLIC_CONVEX_URL: `http://127.0.0.1:${ports.convex}`, EXPO_PUBLIC_CONVEX_SITE_URL: `http://127.0.0.1:${ports.site}`, EXPO_PUBLIC_PLAINS_ROOM_URL: `ws://127.0.0.1:${ports.room}`, EXPO_PUBLIC_E2E: "1" };
  writeFileSync(join(work, "app.env"), Object.entries(appEnv).map(([key, value]) => `${key}=${value}`).join("\n") + "\n");
  if (flag("web")) {
    mkdirSync(join(work, "tmp"), { recursive: true });
    sh("npx", ["expo", "export", "--platform", "web", "--output-dir", join(work, "web"), "--clear", ...(flag("no-minify") ? ["--no-minify"] : [])], { cwd: tree, env: { ...process.env, ...appEnv, CI: "1", TMPDIR: join(work, "tmp") } });
    serveStatic(join(work, "web"), ports.web);
    console.log(`web export: http://127.0.0.1:${ports.web}`);
  }
  console.log(`Convex http://127.0.0.1:${ports.convex}, room ws://127.0.0.1:${ports.room}; the app's env is in ${join(work, "app.env")}. Ctrl-C stops.`);
  await new Promise(() => undefined);
};

const hottest = ({ nodes, samples, timeDeltas }, seconds) => {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const self = new Map();
  samples.forEach((id, n) => {
    const { callFrame } = byId.get(id);
    const name = `${callFrame.functionName || "(anonymous)"} ${callFrame.url.split("/").at(-1)}:${callFrame.lineNumber + 1}`;
    self.set(name, (self.get(name) ?? 0) + (timeDeltas[n] ?? 0) / 1000);
  });
  return Object.fromEntries([...self].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([name, ms]) => [name, +(ms / seconds).toFixed(1)]));
};

const webRun = async () => {
  const base = option("base")?.replace(/\/+$/, "");
  if (!base) throw new Error("--base <url> is required");
  const out = option("out", join(ROOT, ".verify/plains-perf-web"));
  const seconds = Number(option("seconds", 20));
  const runs = Number(option("runs", 1));
  const lagMs = Number(option("lag", 0));
  const taps = Number(option("taps", 0));
  const motions = option("motion", "no-preference,reduce").split(",");
  const castName = option("cast", null);
  mkdirSync(out, { recursive: true });
  const { chromium } = await import("playwright");
  const { PINNED } = await import("./lib/pinnedBrowser.mjs");
  const { CREEP_ARCHER, BEACH_PERSON, SWEEP_PEOPLE, person } = await import("./lib/sweepSeedData.mjs");
  const { hitAtMs, PLAINS, treesOf, edgesOf } = await shared("shared/plains.ts");
  const { pathTo, headFor, arrowKeys } = await import("./lib/plainsWalk.mjs");
  const fighters = { beginner: SWEEP_PEOPLE.leader, archer: person(CREEP_ARCHER).email, warrior: person(BEACH_PERSON).email, ...Object.fromEntries(Object.entries(CLASS_FIGHTERS).map(([job, index]) => [job, person(index).email])) };
  const who = option("person", "archer");
  const map = option("map", "plains1");
  const edges = edgesOf(map);
  const ground = { edges, gates: PLAINS[map].portals, crystals: PLAINS[map].cave?.crystals ?? [], blocks: PLAINS[map].layout.blocks, trees: treesOf(map) };
  const email = fighters[who] ?? who;
  const job = who in fighters && who !== "beginner" ? who : undefined;
  const components = flag("components");
  const cpuRate = Number(option("cpu", 1));
  if (!Number.isFinite(cpuRate) || cpuRate < 1) throw new Error("--cpu takes a slowdown of 1 or more, e.g. --cpu 4");
  const video = option("video", null);
  if (flag("video") && (!video || video.startsWith("--"))) throw new Error("--video takes a folder, e.g. --video out/video");
  const profile = flag("profile");
  const styles = flag("styles");
  const hook = ({ tally, styled }) => {
    window.__commits = 0;
    window.__renders = {};
    window.__styled = {};
    window.__frame = 0;
    window.__writeFrames = 0;
    window.__alone = {};
    let wroteIn = -1;
    let writers = new Set();
    const settle = () => {
      if (writers.size === 1) {
        const [only] = writers;
        window.__alone[only] = (window.__alone[only] ?? 0) + 1;
      }
      writers = new Set();
    };
    if (styled) {
      const watch = () =>
        new MutationObserver((changes) => {
          if (changes.length > 0 && wroteIn !== window.__frame) {
            settle();
            wroteIn = window.__frame;
            window.__writeFrames += 1;
          }
          for (const change of changes) {
            const owner = change.target.closest?.("[data-testid]")?.getAttribute("data-testid") ?? "(none)";
            const key = owner.replace(/[-_][0-9a-z]{12,}$/i, "-*").replace(/\d+/g, "#");
            window.__styled[key] = (window.__styled[key] ?? 0) + 1;
            writers.add(key);
          }
        }).observe(document, { attributes: true, attributeFilter: ["style"], subtree: true });
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
      else watch();
    }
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
      window.__frame += 1;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  let firstEntry = true;
  const results = { person: who, email, map, cast: castName, lagMs, cpuRate, profile, runs: [] };
  const browser = await chromium.launch();
  try {
    for (let run = 1; run <= runs; run++) {
      const thisRun = {};
      for (const motion of motions) {
        const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2, reducedMotion: motion, ...(video ? { recordVideo: { dir: join(video, `${run}-${motion}`), size: { width: 900, height: 430 } } } : {}) });
        await context.addInitScript(hook, { tally: components, styled: styles });
        const page = await context.newPage();
        page.setDefaultTimeout(60_000);
        const wire = { down: 0, downBytes: 0, convexDown: 0, convexDownBytes: 0, up: 0, upBytes: 0, you: null, deathAt: null, distance: 0, hits: 0, misses: 0, presses: [], landed: [], fighters: new Map(), monsters: new Map() };
        const keep = (known, entries) => {
          const present = new Set();
          for (const entry of entries) {
            present.add(entry.id);
            const next = { ...known.get(entry.id), ...entry };
            for (const key of entry["-"] ?? []) delete next[key];
            known.set(entry.id, next);
          }
          for (const id of [...known.keys()]) if (!present.has(id)) known.delete(id);
        };
        const size = (text) => (typeof text === "string" ? Buffer.byteLength(text) : text.length);
        const later = (send) => {
          let last = 0;
          return (message) => {
            const due = Math.max(last, Date.now() + (lagMs > 0 ? lagMs + (Math.random() * 2 - 1) * (lagMs / 3) : 0));
            last = due;
            setTimeout(() => send(message), due - Date.now());
          };
        };
        // Convex's own socket: what its query results cost a second, next to the room's.
        page.on("websocket", (socket) => {
          if (!/\/api\/[^/]+\/sync/.test(socket.url())) return;
          socket.on("framereceived", ({ payload }) => {
            wire.convexDown += 1;
            wire.convexDownBytes += size(payload);
          });
        });
        await page.routeWebSocket(/\/rooms\//, (socket) => {
          const server = socket.connectToServer();
          const toServer = later((message) => server.send(message));
          const toPage = later((message) => {
            wire.down += 1;
            wire.downBytes += size(message);
            if (typeof message === "string") {
              const parsed = JSON.parse(message);
              if (parsed.t === "welcome") wire.you = parsed.you;
              if (parsed.t === "state") {
                const previous = wire.fighters.get(wire.you);
                keep(wire.fighters, parsed.fighters);
                const current = wire.fighters.get(wire.you);
                if (current?.dead && wire.deathAt === null) wire.deathAt = performance.now();
                if (previous && current) wire.distance += Math.hypot(current.x - previous.x, current.z - previous.z);
                keep(wire.monsters, parsed.monsters);
              }
              for (const event of parsed.t === "state" ? parsed.events : []) {
                if (event.kind === "hit" && event.by === wire.you && !event.skill) {
                  wire.hits += 1;
                  wire.landed.push(Date.now());
                }
                if (event.kind === "miss" && event.fighter === wire.you) wire.misses += 1;
              }
            }
            socket.send(message);
          });
          socket.onMessage((message) => {
            wire.up += 1;
            wire.upBytes += size(message);
            if (typeof message === "string" && message.includes('"attack":true')) wire.presses.push(Date.now());
            toServer(message);
          });
          server.onMessage(toPage);
        });
        await page.goto(`${base}/e2e-auth?email=${encodeURIComponent(email)}&secret=sweep-only-secret`);
        await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
        await page.goto(`${base}/world`);
        await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
        if ((await page.getByTestId("plains-me").count()) > 0) {
          await page.getByTestId("plains-leave").click();
          await page.getByTestId("plains-leave-garden").click();
          await page.getByTestId("world-me").waitFor({ state: "attached" });
        }
        const cdp = await context.newCDPSession(page);
        await cdp.send("Performance.enable");
        if (cpuRate > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
        const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((metric) => [metric.name, metric.value]));
        /** Presses the ring that holds `castName` once it's ready, and waits out its fade-in. */
        const callSkill = async () => {
          const ring = await page.waitForFunction((label) => {
            const found = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === label);
            return found ? found.getAttribute("data-testid").replace("plains-skill-", "") : null;
          }, `${castName}, ready`);
          await page.keyboard.press(await ring.jsonValue());
          await page.waitForTimeout(500);
        };
        const measure = async (name, act) => {
          if (castName && name !== "garden") await callSkill();
          if (profile) {
            await cdp.send("Profiler.enable");
            await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
            await cdp.send("Profiler.start");
          }
          await page.evaluate(() => {
            window.__commits = 0;
            window.__renders = {};
            window.__styled = {};
            window.__writeFrames = 0;
            window.__alone = {};
            window.__deltas = [];
          });
          const wireBefore = { ...wire };
          const before = await metrics();
          const started = performance.now();
          await act();
          const after = await metrics();
          const elapsed = after.Timestamp - before.Timestamp;
          const { commits, deltas, renders, styled, writeFrames, alone } = await page.evaluate(() => ({ commits: window.__commits, deltas: window.__deltas, renders: window.__renders, styled: window.__styled, writeFrames: window.__writeFrames, alone: window.__alone }));
          const hot = profile ? hottest((await cdp.send("Profiler.stop")).profile, elapsed) : null;
          const frames = [...deltas].sort((a, b) => a - b);
          const per = (key) => Math.round(((after[key] - before[key]) * 1000) / elapsed);
          const mountedMonsters = await page.getByTestId(monsterIds).count();
          const defeated = wire.deathAt !== null || await page.getByTestId("plains-defeated").isVisible();
          await cdp.send("HeapProfiler.collectGarbage");
          const heap = await cdp.send("Runtime.getHeapUsage");
          thisRun[`${motion}/${name}`] = {
            defeated,
            deathMs: wire.deathAt === null ? null : Math.max(0, Math.round(wire.deathAt - started)),
            distance: +(wire.distance - wireBefore.distance).toFixed(2),
            durationMs: Math.round(elapsed * 1000),
            heapAfterGcMiB: +(heap.usedSize / 1048576).toFixed(1),
            scriptMsPerFrame: deltas.length ? +((after.ScriptDuration - before.ScriptDuration) * 1000 / deltas.length).toFixed(2) : null,
            mountedMonsters,
            fps: +(deltas.length / elapsed).toFixed(1),
            frameP95Ms: frames.length === 0 ? null : +frames[Math.floor(frames.length * 0.95)].toFixed(1),
            framesOver33Ms: deltas.filter((delta) => delta > 33.4).length,
            commitsPerSec: +(commits / elapsed).toFixed(1),
            scriptMsPerSec: per("ScriptDuration"),
            taskMsPerSec: per("TaskDuration"),
            hitsPerSec: +((wire.hits - wireBefore.hits) / elapsed).toFixed(2),
            missesPerSec: +((wire.misses - wireBefore.misses) / elapsed).toFixed(2),
            downBytesPerSec: Math.round((wire.downBytes - wireBefore.downBytes) / elapsed),
            downMsgsPerSec: +((wire.down - wireBefore.down) / elapsed).toFixed(1),
            upBytesPerSec: Math.round((wire.upBytes - wireBefore.upBytes) / elapsed),
            upMsgsPerSec: +((wire.up - wireBefore.up) / elapsed).toFixed(1),
            convexDownBytesPerSec: Math.round((wire.convexDownBytes - wireBefore.convexDownBytes) / elapsed),
            convexDownMsgsPerSec: +((wire.convexDown - wireBefore.convexDown) / elapsed).toFixed(1),
            macLoad: +loadavg()[0].toFixed(1),
            ...(hot ? { selfMsPerSec: hot } : {}),
            ...(components ? { rendersPerSec: Object.fromEntries(Object.entries(renders).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([name, count]) => [name, +(count / elapsed).toFixed(1)])) } : {}),
            ...(styles ? { framesWithWritesPerSec: +(writeFrames / elapsed).toFixed(1), framesWrittenByOneAlonePerSec: Object.fromEntries(Object.entries(alone).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([key, count]) => [key, +(count / elapsed).toFixed(1)])) } : {}),
            ...(styles ? { styleWritesPerSec: Object.fromEntries(Object.entries(styled).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([key, count]) => [key, +(count / elapsed).toFixed(1)])) } : {}),
          };
          if (flag("shots")) await page.screenshot({ path: join(out, `${run}-${motion}-${name}.png`) });
          const sample = thisRun[`${motion}/${name}`];
          sample.valid = !defeated && deltas.length > 0 && (name !== "walking" || sample.distance >= elapsed * 1.5) && (name !== "fighting" || wire.hits > wireBefore.hits);
          console.log(run, motion, name, JSON.stringify(sample));
          if (!sample.valid) {
            console.error(`Invalid ${name} sample. Check defeat, distance and hits before comparing runs.`);
            process.exitCode = 1;
          }
        };
        if (flag("garden")) await measure("garden", () => page.waitForTimeout(seconds * 1000));
        if ((await page.getByTestId("world-map-open").count()) > 0) await page.getByTestId("world-map-open").click();
        else {
          await page.getByTestId("world-title").click();
          await page.getByTestId("world-menu").waitFor();
          await page.getByTestId("world-menu-world-map").click();
        }
        // A map off the World map's window is clicked where it is: the board pans, it doesn't scroll.
        const spot = page.getByTestId(`world-map-spot-${map}`);
        if (map === "plains1") await spot.click();
        else await spot.dispatchEvent("click");
        await page.getByTestId("teleport-yes").waitFor();
        const start = performance.now();
        await page.getByTestId("teleport-yes").click();
        await page.getByTestId("plains-me").waitFor({ state: "attached" });
        await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
        thisRun[`${motion}/entry`] = { firstEntry, teleportToConnectedMs: Math.round(performance.now() - start) };
        firstEntry = false;
        await page.keyboard.down("ArrowRight");
        await page.waitForTimeout(2500);
        await page.keyboard.up("ArrowRight");
        await page.waitForTimeout(2000);
        const held = new Set();
        const nearestOnWire = () => {
          const me = wire.fighters.get(wire.you);
          if (!me) return null;
          const all = [...wire.monsters.values()].filter((monster) => (monster.hp ?? 1) > 0).map((monster) => ({ dx: monster.x - me.x, dz: monster.z - me.z, distance: Math.hypot(monster.x - me.x, monster.z - me.z) }));
          return all.sort((a, b) => a.distance - b.distance)[0] ?? null;
        };
        const steer = async (reach) => {
          const near = nearestOnWire();
          const want = new Set(near && near.distance > reach ? [Math.abs(near.dx) > 0.4 ? (near.dx > 0 ? "ArrowRight" : "ArrowLeft") : null, Math.abs(near.dz) > 0.4 ? (near.dz > 0 ? "ArrowDown" : "ArrowUp") : null].filter(Boolean) : []);
          await pressDirection(want);
          return near;
        };
        const pressDirection = async (want) => {
          for (const key of [...held]) if (!want.has(key)) {
            await page.keyboard.up(key);
            held.delete(key);
          }
          for (const key of want) if (!held.has(key)) {
            await page.keyboard.down(key);
            held.add(key);
          }
        };
        const face = async (near) => {
          const key = Math.abs(near.dx) >= Math.abs(near.dz) ? (near.dx > 0 ? "ArrowRight" : "ArrowLeft") : near.dz > 0 ? "ArrowDown" : "ArrowUp";
          await page.keyboard.down(key);
          await page.waitForTimeout(40);
          await page.keyboard.up(key);
        };
        const stopSteering = async () => {
          for (const key of [...held]) await page.keyboard.up(key);
          held.clear();
        };
        await measure("standing", () => page.waitForTimeout(seconds * 1000));
        if (flag("swinging") && !thisRun[`${motion}/standing`].defeated) {
          // Attacking on the spot, whatever is or isn't in reach: the same work every run.
          await measure("swinging", async () => {
            await page.keyboard.down(" ");
            await page.waitForTimeout(seconds * 1000);
            await page.keyboard.up(" ");
          });
          if (thisRun[`${motion}/swinging`].defeated) {
            await context.close();
            continue;
          }
        }
        if (!thisRun[`${motion}/standing`].defeated) await measure("walking", async () => {
          // Cross the field between its ends, steering round blocks and portals.
          const until = Date.now() + seconds * 1000;
          const middle = (edges.minX + edges.maxX) / 2;
          let right = (wire.fighters.get(wire.you)?.x ?? middle) <= middle;
          while (Date.now() < until && wire.deathAt === null) {
            const me = wire.fighters.get(wire.you);
            if (!me) break;
            const goal = { x: right ? edges.maxX - 2 : edges.minX + 2, z: (edges.minZ + edges.maxZ) / 2 };
            const way = pathTo(ground, me, goal, { near: 3 });
            if (!way) break;
            if (way.length === 1) {
              right = !right;
              continue;
            }
            const next = headFor(ground, way);
            await pressDirection(new Set(arrowKeys(next.x - me.x, next.z - me.z, true)));
            await page.waitForTimeout(150);
          }
          await stopSteering();
        });
        if (thisRun[`${motion}/standing`].defeated || thisRun[`${motion}/walking`].defeated) {
          await context.close();
          continue;
        }
        await measure("fighting", async () => {
          const until = Date.now() + seconds * 1000;
          let swinging = false;
          while (Date.now() < until && wire.deathAt === null) {
            const missesBefore = wire.misses;
            const near = await steer(1.1);
            const close = near !== null && near.distance <= 1.1;
            if (close && (!swinging || wire.misses > missesBefore)) {
              if (swinging) await page.keyboard.up(" ");
              await face(near);
              await page.keyboard.down(" ");
              swinging = true;
            }
            if (!close && swinging) {
              await page.keyboard.up(" ");
              swinging = false;
            }
            await page.waitForTimeout(close ? 250 : 100);
          }
          await stopSteering();
          if (swinging) await page.keyboard.up(" ");
        });
        if (taps > 0 && motion === motions[0] && !thisRun[`${motion}/fighting`].defeated) {
          const hitAt = hitAtMs(job);
          const lateness = [];
          let missed = 0;
          for (let n = 0; n < taps; n++) {
            if (wire.fighters.get(wire.you)?.dead) break;
            for (let tries = 0; tries < 60; tries++) {
              const near = await steer(1.1);
              if (near && near.distance <= 1.1) break;
              await page.waitForTimeout(100);
            }
            await stopSteering();
            const close = nearestOnWire();
            if (close) await face(close);
            const pressesBefore = wire.presses.length;
            const landedBefore = wire.landed.length;
            await page.keyboard.down(" ");
            await page.waitForTimeout(80);
            await page.keyboard.up(" ");
            await page.waitForTimeout(hitAt + 4 * Math.max(lagMs, 25) + 600);
            const press = wire.presses[pressesBefore];
            const landed = wire.landed[landedBefore];
            if (press === undefined || landed === undefined) missed += 1;
            else lateness.push(landed - (press + hitAt));
          }
          const sorted = [...lateness].sort((a, b) => a - b);
          thisRun.taps = {
            hitAtMs: hitAt,
            taps,
            noHit: missed,
            onImpactFrame: lateness.filter((ms) => ms <= 17).length,
            late: lateness.filter((ms) => ms > 17).length,
            latenessMedianMs: sorted.length === 0 ? null : Math.round(sorted[Math.floor(sorted.length / 2)]),
            latenessMaxMs: sorted.length === 0 ? null : Math.round(sorted.at(-1)),
            latenessMs: lateness.map(Math.round),
          };
          console.log(run, "taps", JSON.stringify(thisRun.taps));
        }
        await page.screenshot({ path: join(out, `plains-perf-${run}-${motion}.png`) });
        await context.close();
      }
      results.runs.push(thisRun);
    }
  } finally {
    await browser.close();
  }
  writeFileSync(join(out, "perf.json"), JSON.stringify(results, null, 1));
  console.log(`written ${join(out, "perf.json")}`);
};

const monsterIds = /^plains-monster(?:-locked|-buried)?$/;

// A rendering fixture, independent of room timing, terrain collisions and player progression.
const crowdScenes = () => {
  const maps = option("maps")?.split(",") ?? [null];
  return maps.flatMap((map) => {
    if (map !== null && !["plains1", "forest1", "beach1", "mountains3", "metro1", "caverns3", "ruins3"].includes(map)) throw new Error(`Unsupported crowd map: ${map}`);
    return ["walk", "fight"].map((scene) => map ? `${scene}-${map}` : scene);
  });
};

const crowdRun = async () => {
  const dir = option("dir");
  const base = option("base");
  if (!dir && !base) throw new Error("Give --dir <web export> or --base <url>");
  const runs = Number(option("runs", 3));
  const cpu = Number(option("cpu", 4));
  if (!Number.isInteger(runs) || runs < 1 || !Number.isFinite(cpu) || cpu < 1) throw new Error("Invalid runs or cpu");
  const out = resolve(option("out", ".verify/crowd"));
  mkdirSync(out, { recursive: true });
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const { PINNED } = await import("./lib/pinnedBrowser.mjs");
  const server = dir ? serveStatic(resolve(dir), 0) : null;
  const samples = [];
  try {
    if (server) await new Promise((done, fail) => server.once("listening", done).once("error", fail));
    const url = server ? `http://127.0.0.1:${server.address().port}` : base;
    for (let run = 1; run <= runs; run++) {
      for (const scene of crowdScenes()) {
        const page = await browser.newPage({ ...PINNED, viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, reducedMotion: "no-preference" });
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
        await page.goto(`${url}/e2e-plains-dark?scene=bench-${scene}&unlit=1`);
        const result = await page.getByTestId("plains-bench-result").getAttribute("aria-label", { timeout: 60000 });
        if (!result?.startsWith(`bench-${scene} `)) throw new Error(`Missing ${scene} timing`);
        const mounted = await page.getByTestId(monsterIds).count();
        if (mounted !== (scene.startsWith("fight") ? 16 : 0)) throw new Error(`${scene}: unexpected monster count ${mounted}`);
        if (scene.startsWith("fight")) {
          const locked = page.getByTestId("plains-monster-locked");
          for (const id of ["plains-lock-ring", "plains-lock-arrow"]) await locked.getByTestId(id).waitFor({ state: "visible" });
        }
        await cdp.send("HeapProfiler.collectGarbage");
        const { usedSize } = await cdp.send("Runtime.getHeapUsage");
        const sample = { run, scene, cpu, mounted, ...JSON.parse(result.slice(result.indexOf("{"))), heapAfterGcMiB: +(usedSize / 1048576).toFixed(1) };
        samples.push(sample);
        console.log(JSON.stringify(sample));
        await page.screenshot({ path: join(out, `${run}-${scene}.png`) });
        await page.close();
      }
    }
    writeFileSync(join(out, "crowd.json"), JSON.stringify(samples, null, 2));
  } finally {
    server?.close();
    await browser.close();
  }
};

const DARK_VARIANTS = { unlit: "scene=six&unlit=1", "your light": "scene=six&lamps=off", "six lights": "scene=six", "six, hard edges": "scene=six&hard=1" };
const SETTLE_MS = 3000;

const darkRun = async () => {
  const base = option("base");
  if (!base) throw new Error("--base <url> is required");
  const seconds = Number(option("seconds", 10));
  const cpuRate = Number(option("cpu", 1));
  const { chromium } = await import("playwright");
  const { PINNED } = await import("./lib/pinnedBrowser.mjs");
  const browser = await chromium.launch();
  const results = {};
  try {
    for (const [name, query] of Object.entries(DARK_VARIANTS))
      for (const walk of [0, 1]) {
        const page = await browser.newPage({ ...PINNED, viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, reducedMotion: "no-preference" });
        await page.goto(`${base.replace(/\/+$/, "")}/e2e-plains-dark?${query}&walk=${walk}`);
        await page.getByTestId("plains-me").waitFor({ state: "attached" });
        await page.waitForTimeout(SETTLE_MS);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Performance.enable");
        if (cpuRate > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
        const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((metric) => [metric.name, metric.value]));
        const before = await metrics();
        const counted = await page.evaluate(
          (ms) =>
            new Promise((done) => {
              const writes = {};
              let frames = 0;
              const watcher = new MutationObserver((changes) => {
                for (const change of changes) {
                  const owner = change.target.closest("[data-testid]")?.getAttribute("data-testid") ?? "(none)";
                  writes[owner] = (writes[owner] ?? 0) + 1;
                }
              });
              watcher.observe(document, { attributes: true, attributeFilter: ["style"], subtree: true });
              const from = performance.now();
              const tick = () => {
                if (performance.now() - from < ms) {
                  frames += 1;
                  requestAnimationFrame(tick);
                  return;
                }
                watcher.disconnect();
                done({ writes, frames });
              };
              requestAnimationFrame(tick);
            }),
          seconds * 1000
        );
        const after = await metrics();
        const per = (key) => Math.round(((after[key] - before[key]) * 1000) / seconds);
        const writes = Object.entries(counted.writes).sort((a, b) => b[1] - a[1]);
        results[`${name}, ${walk ? "walking" : "standing"}`] = { fps: +(counted.frames / seconds).toFixed(1), scriptMsPerSec: per("ScriptDuration"), taskMsPerSec: per("TaskDuration"), writesPerFrame: +(writes.reduce((sum, [, count]) => sum + count, 0) / counted.frames).toFixed(2), byView: Object.fromEntries(writes.map(([key, count]) => [key, +(count / counted.frames).toFixed(2)])) };
        await page.close();
      }
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify(results, null, 2));
};

const sampleProcess = async (name, given, seconds) => {
  if (!name && !given) throw new Error("--process <name> or --pid <pid> is required");
  const matches = given
    ? [given]
    : sh("ps", ["-axo", "pid=,comm="])
        .split("\n")
        .map((line) => line.trim().split(/\s+(.*)/))
        .filter(([, comm]) => comm === name || comm?.endsWith(`/${name}`))
        .map(([found]) => found);
  if (matches.length === 0) throw new Error(`no process named ${name}`);
  if (matches.length > 1) throw new Error(`${matches.length} processes named ${name} (${matches.join(", ")}); pass --pid`);
  const [pid] = matches;
  const cpuSeconds = () => sh("ps", ["-o", "time=", "-p", pid]).split(":").reduce((total, part) => total * 60 + Number(part), 0);
  const readings = [];
  let peakRssKiB = 0;
  let last = cpuSeconds();
  let lastAt = performance.now();
  for (let n = 0; n < seconds; n++) {
    await new Promise((done) => setTimeout(done, 1000));
    const now = cpuSeconds();
    const nowAt = performance.now();
    readings.push(+((100 * (now - last) * 1000) / (nowAt - lastAt)).toFixed(1));
    peakRssKiB = Math.max(peakRssKiB, Number(sh("ps", ["-o", "rss=", "-p", pid])));
    last = now;
    lastAt = nowAt;
  }
  const sorted = [...readings].sort((a, b) => a - b);
  return { pid: Number(pid), seconds, sampledPeakRssMiB: +(peakRssKiB / 1024).toFixed(1), macLoad: +loadavg()[0].toFixed(1), meanCpuPercent: +(readings.reduce((a, b) => a + b, 0) / readings.length).toFixed(1), medianCpuPercent: sorted[Math.floor(sorted.length / 2)], readings };
};

const iosCpu = async () => console.log(JSON.stringify(await sampleProcess(option("process"), option("pid"), Number(option("seconds", 20)))));

// The caller holds verify-lock and has opened this checkout in the simulator.
const iosCrowd = async () => {
  const udid = option("udid");
  const runs = Number(option("runs", 3));
  if (!udid || !Number.isInteger(runs) || runs < 1) throw new Error("Give --udid <simulator> and a positive run count");
  const out = resolve(option("out", ".verify/ios-crowd"));
  mkdirSync(out, { recursive: true });
  const resultLabel = (node) => node.identifier === "plains-bench-result" ? node.label : node.children?.map(resultLabel).find(Boolean);
  const samples = [];
  for (let run = 1; run <= runs; run++) {
    for (const scene of crowdScenes()) {
      sh("xcrun", ["simctl", "openurl", udid, `theshedmobile://e2e-plains-dark?scene=bench-${scene}&unlit=1`]);
      // Leave time for the link, orientation and bundle before sampling the process.
      await new Promise((done) => setTimeout(done, 7000));
      const processStats = await sampleProcess("TheSHED", null, 10);
      await new Promise((done) => setTimeout(done, 3000));
      sh("baguette", ["screenshot", "--udid", udid, "--output", join(out, `${run}-${scene}.jpg`), "--scale", "2"]);
      const label = resultLabel(JSON.parse(sh("baguette", ["describe-ui", "--udid", udid])));
      if (!label?.startsWith(`bench-${scene} `)) throw new Error(`Missing ${scene} timing. Check the screenshot and Metro bundle.`);
      const sample = { run, scene, ...JSON.parse(label.slice(label.indexOf("{"))), ...processStats };
      samples.push(sample);
      console.log(JSON.stringify(sample));
    }
  }
  writeFileSync(join(out, "crowd.json"), JSON.stringify(samples, null, 2));
};

const commands = { room: roomBench, latency: latencyModel, stack, web: webRun, crowd: crowdRun, dark: darkRun, "ios-cpu": iosCpu, "ios-crowd": iosCrowd };
if (!commands[command]) {
  console.log(USAGE);
  process.exit(command ? 64 : 0);
}
try {
  await commands[command]();
} catch (error) {
  stopAll();
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
