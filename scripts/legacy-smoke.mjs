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
} else {
  console.error("Usage: node scripts/legacy-smoke.mjs flow <file> | check <screenshot dir>");
  process.exit(1);
}
