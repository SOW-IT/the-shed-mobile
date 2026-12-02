#!/usr/bin/env node
// The smoke run of this commit's bundle on an older build's native code
// (.github/workflows/eas-update-legacy.yml, job "Smoke run on the older iOS
// build"). Phones on that build would get this bundle over the air; this
// opens it there first.
//
//   flow <file>   write the Maestro flow (for PROFILE's app, production by
//                 default): start, sign in with the test
//                 sign-in, Home, the World, the games list and each game
//   check <dir>   fail when a screenshot is landscape (the old build can't
//                 turn, so a game that asks to must stay upright)
//   warm          call the functions the first screens use on the local
//                 backend until each answers fast, so the app doesn't open
//                 onto a cold backend (a first call can run past the limit)
//   attempt <dir> <flow>
//                 one attempt at the flow on SIM_UDID: stops any Maestro
//                 driver left on the simulator, runs Maestro for at most
//                 SMOKE_ATTEMPT_MINUTES (25), keeps its output in
//                 <dir>/maestro.log, and on failure writes one line on why
//                 to <dir>/reason.txt, report or not
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { failureReason, gameIds, landscapeShots, screenshots, smokeFlow } from "./lib/legacySmoke.mjs";
import { DRIVER_BUNDLE_ID } from "./lib/maestroDriver.mjs";
import { maestroDrivers } from "./lib/strayMaestro.mjs";

/**
 * Per game, what must not show on a build without the native feature
 * (scripts/verify/legacy-fallbacks.json): `notVisible` is a list of test ids
 * or texts, such as the tilt option, that the fallback leaves out.
 */
const fallbacks = () => {
  const { games = {} } = JSON.parse(readFileSync("scripts/verify/legacy-fallbacks.json", "utf8"));
  return games;
};

// The queries Home, the World and the games open with. Signed out, most
// answer with an auth error or nothing; that still loads and runs their code,
// which is what a cold backend is slow at.
const WARM = ["directory:orgChart", "world:onlineCount", "coins:mine", "farm:bag"];
const BACKEND = process.env.CONVEX_LOCAL_URL || "http://127.0.0.1:3210";

const timeQuery = async (path) => {
  const start = Date.now();
  try {
    await fetch(`${BACKEND}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, args: {}, format: "json" }),
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    return Infinity;
  }
  return Date.now() - start;
};

// Each query in turn until all of them answer in under a second, for up to
// 3 minutes. It never fails the job: the smoke run itself is the check.
const warm = async () => {
  const until = Date.now() + 180000;
  for (let round = 1; Date.now() < until; round++) {
    const times = [];
    for (const path of WARM) times.push(await timeQuery(path));
    console.log(`Round ${round}: ${WARM.map((path, i) => `${path} ${times[i]} ms`).join(", ")}`);
    if (times.every((ms) => ms < 1000)) return;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  console.log("::warning title=Backend still slow::The local backend didn't answer every warm-up query in under a second.");
};

const signal = (pid, name) => {
  try {
    process.kill(pid, name);
  } catch {
    // Already gone.
  }
};

// Maestro's driver (an xcodebuild of maestro-driver-ios) can outlive the
// Maestro that started it: on 2.14.119 attempt 1's driver came up after its
// Maestro had given up, and relaunching its runner killed attempt 2's, which
// then failed with "Failed to connect to /127.0.0.1". This runner's
// simulator is the smoke run's alone, so every driver on it is stale.
const stopDrivers = (udid) => {
  const ps = spawnSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" }).stdout ?? "";
  for (const pid of maestroDrivers(ps, udid)) signal(pid, "SIGKILL");
  spawnSync("xcrun", ["simctl", "terminate", udid, DRIVER_BUNDLE_ID], { stdio: "ignore" });
};

const readOr = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");

const attempt = async (dir, flow) => {
  const udid = process.env.SIM_UDID;
  if (!udid) throw new Error("SIM_UDID isn't set.");
  const minutes = Number(process.env.SMOKE_ATTEMPT_MINUTES || 25);
  mkdirSync(dir, { recursive: true });
  stopDrivers(udid);
  const report = join(dir, "report.xml");
  const logFile = join(dir, "maestro.log");
  const log = createWriteStream(logFile);
  // Its own process group, so a time limit stops Maestro's Java as well as
  // its launcher script.
  const child = spawn(
    "maestro",
    ["--device", udid, "test", flow, "--test-output-dir", join(dir, "shots"), "--format", "junit", "--output", report, "--debug-output", join(dir, "maestro")],
    { detached: true, stdio: ["ignore", "pipe", "pipe"] }
  );
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => {
      process.stdout.write(chunk);
      log.write(chunk);
    });
  }
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    signal(-child.pid, "SIGTERM");
    setTimeout(() => signal(-child.pid, "SIGKILL"), 15000).unref();
  }, minutes * 60000);
  // "exit", not "close": a driver Maestro left running can hold its output
  // open long after Maestro has gone.
  const code = await new Promise((resolve) => {
    child.on("error", (error) => {
      log.write(`${error.message}\n`);
      resolve(127);
    });
    child.on("exit", (exitCode) => resolve(exitCode ?? 128));
  });
  clearTimeout(timer);
  if (timedOut) signal(-child.pid, "SIGKILL");
  stopDrivers(udid);
  // Maestro's last lines (the error the reason comes from) can still be in
  // the pipes when "exit" fires: let them drain, for 5 seconds at most, as a
  // pipe a leftover process inherited may never end.
  const drained = (stream) => (!stream || stream.readableEnded ? Promise.resolve() : new Promise((resolve) => stream.once("end", resolve).once("error", resolve)));
  let bound;
  await Promise.race([Promise.all([drained(child.stdout), drained(child.stderr)]), new Promise((resolve) => (bound = setTimeout(resolve, 5000)))]);
  clearTimeout(bound);
  child.stdout?.destroy();
  child.stderr?.destroy();
  await new Promise((resolve) => log.end(resolve));
  if (code === 0 && !timedOut) return 0;
  const reason = failureReason({ report: readOr(report), log: readOr(logFile), code, timedOut, minutes });
  writeFileSync(join(dir, "reason.txt"), `${reason}\n`);
  console.log(`::error title=Smoke attempt failed::${reason}`);
  return 1;
};

const [command, target, extra] = process.argv.slice(2);
if (command === "flow" && target) {
  writeFileSync(
    target,
    smokeFlow({
      games: gameIds(),
      secret: process.env.SWEEP_E2E_SECRET || "sweep-only-secret",
      missing: fallbacks(),
      profile: process.env.PROFILE || "production",
    })
  );
  console.log(`Wrote ${target}`);
} else if (command === "check" && target) {
  const taken = screenshots(target);
  if (taken.length === 0) {
    console.log(`::error title=No screenshots::The smoke run left no screenshots in ${target}, so it can't say the app stayed upright.`);
    process.exit(1);
  }
  const wide = landscapeShots(target);
  for (const name of wide) console.log(`::error title=Landscape on the older build::${name} is landscape; the older build has no rotation, so the game must stay upright there.`);
  if (wide.length > 0) process.exit(1);
  console.log(`All ${taken.length} screenshots are upright.`);
} else if (command === "warm") {
  await warm();
} else if (command === "attempt" && target && extra) {
  process.exit(await attempt(target, extra));
} else {
  console.error("Usage: node scripts/legacy-smoke.mjs flow <file> | check <screenshot dir> | warm | attempt <dir> <flow>");
  process.exit(1);
}
