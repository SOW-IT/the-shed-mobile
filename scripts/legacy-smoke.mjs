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
import { readFileSync, writeFileSync } from "node:fs";
import { gameIds, landscapeShots, screenshots, smokeFlow } from "./lib/legacySmoke.mjs";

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

const [command, target] = process.argv.slice(2);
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
} else {
  console.error("Usage: node scripts/legacy-smoke.mjs flow <file> | check <screenshot dir> | warm");
  process.exit(1);
}
