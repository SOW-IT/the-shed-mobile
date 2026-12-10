#!/usr/bin/env node
// The Coins panel's podium says what a leaderboard's top 3 pay: 1st 30, 2nd
// 20 and 3rd 10 (50, 25 and 10 before). The World's coin chip opens it; the
// podium's words for screen readers and the "+N" over each step must agree.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-coins-podium";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;

const PAYS = [30, 20, 10];
const SAID = "1st place 30 coins, 2nd place 20 coins, 3rd place 10 coins";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expectThat = (what, ok) => {
  if (!ok) failures.push(what);
};
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
page.setDefaultTimeout(TIMEOUT_MS);
const id = (testId) => page.getByTestId(testId).first();

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await id("world-title").waitFor();
  await id("world-coins").waitFor();
  await id("world-coins").click();
  const podium = id("world-coins-podium");
  await podium.waitFor();
  // The panel springs open: wait until its size holds still before the picture.
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('[data-testid="world-coins-panel"]');
      if (!panel) return false;
      const { width, height } = panel.getBoundingClientRect();
      const now = `${width}x${height}`;
      const last = window.__coinsPanelSize;
      window.__coinsPanelSize = now;
      return last === now && getComputedStyle(panel).opacity === "1";
    },
    null,
    { polling: 250 }
  );
  await page.screenshot({ path: `${OUT}/coins-panel.png` });
  await podium.screenshot({ path: `${OUT}/coins-podium.png` });
  const label = (await podium.getAttribute("aria-label")) ?? "";
  expectThat(`the podium says "${SAID}" (it says "${label}")`, label.includes(SAID));
  for (const [i, coins] of PAYS.entries()) {
    const step = (await id(`world-coins-place-${i + 1}`).innerText()).replace(/\s+/g, " ").trim();
    expectThat(`${i + 1}${["st", "nd", "rd"][i]} place's step shows +${coins} (it shows "${step}")`, step.includes(`+${coins}`));
  }
  await id("world-coins-close").click();
  await podium.waitFor({ state: "hidden" });
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed-coins-podium.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Coins podium: the World's coin chip opens the Coins panel, whose podium shows +30, +20 and +10 over 1st, 2nd and 3rd and says the same to a screen reader."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
