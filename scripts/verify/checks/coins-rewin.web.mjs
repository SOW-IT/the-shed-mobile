#!/usr/bin/env node
// Winning 1st back, driven: the admin was paid for 1st on Swoop's board and
// then passed, so a real Swoop run (left alone until it's over) that beats
// whoever passed them pays +25 and the game-over coin chip says "1st place
// again on Swoop". The board is set up through submitScores on the run's own
// local backend (its env file sits beside the seed), as each person.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CURRENT_GAME_VERSION } from "../../lib/gameVersions.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-coins-rewin";
const SEED = resolve(arg("seed") ?? "sweep-seed.json");
const seed = JSON.parse(readFileSync(SEED, "utf8"));
const ENV_FILE = join(dirname(SEED), "env");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
// How long a Swoop run left alone may take to end.
const RUN_MS = 150_000;
const GAME = "glider";
// The board the app's own run is scored on: seeding another leaves the run on a board where nobody was passed.
const VERSION = CURRENT_GAME_VERSION[GAME];

const admin = seed.people.admin;
const rival = "sweep.rewin.rival@sow.org.au";
let n = 0;
const submit = (email, score) => {
  const scores = [{ runId: `check-rewin-${n++}`, game: GAME, version: VERSION, score, durationMs: 60_000, playedAt: Date.now() - 1000 }];
  const out = execFileSync(
    "npx",
    ["convex", "run", "gameScores:submitScores", JSON.stringify({ scores }), "--env-file", ENV_FILE, "--identity", JSON.stringify({ email, subject: email, issuer: "sweep" })],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
  );
  return JSON.parse(out.trim()).coins;
};

const failures = [];
const expectThat = (what, ok) => {
  if (!ok) failures.push(what);
};

// Eight people at 1 and the admin at 2, then the rival is the 10th: the board
// pays its top 3 (the rival 1st). The admin climbs to 1st (+10, the rest of
// 1st's 30), and the rival passes them again (the rival's own re-win, +25).
for (let i = 0; i < 8; i++) submit(`sweep.rewin${i}@sow.org.au`, 1);
submit(admin, 2);
const paidAs = (coins, want) => coins.length === 1 && coins[0].coins === want.coins && coins[0].place === want.place && coins[0].again === want.again;
const shown = (coins) => JSON.stringify(coins);
const tenth = submit(rival, 3);
expectThat(`the 10th person pays the rival 1st (paid ${shown(tenth)})`, paidAs(tenth, { coins: 30, place: 1 }));
const climb = submit(admin, 4);
expectThat(`the admin's climb to 1st pays 10 (paid ${shown(climb)})`, paidAs(climb, { coins: 10, place: 1 }));
const back = submit(rival, 5);
expectThat(`the rival winning 1st back pays 25 again (paid ${shown(back)})`, paidAs(back, { coins: 25, place: 1, again: true }));

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
page.setDefaultTimeout(TIMEOUT_MS);
const id = (testId) => page.getByTestId(testId).first();

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/games`);
  await id(`games-open-${GAME}`).click();
  await page.waitForURL(new RegExp(`/games/${GAME}`));
  const area = id("game-play-area");
  await area.waitFor();
  await page.waitForTimeout(1_000);
  const box = await area.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await id("game-over").waitFor({ timeout: RUN_MS });
  const chip = id("game-coins");
  const paid = await chip.waitFor({ timeout: 30_000 }).then(() => true, () => false);
  await page.waitForTimeout(1_000);
  await page.screenshot({ path: `${OUT}/swoop-rewin-game-over.png` });
  expectThat("the game-over card shows the coin chip", paid);
  if (paid) {
    const label = await chip.getAttribute("aria-label");
    expectThat(`the chip says "1st place again on Swoop: 25 coins" (it says "${label}")`, label === "1st place again on Swoop: 25 coins");
    await chip.screenshot({ path: `${OUT}/swoop-rewin-chip.png` });
  }
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed-coins-rewin.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? 'Winning 1st back: after being passed, a Swoop run that beats the rival pays +25 and the game-over chip says "1st place again on Swoop".'
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
