#!/usr/bin/env node
// The minimum store build never blocks the web app. The seed puts an iOS
// minimum store build of 65 in force; `?storeBuild=64` makes a dev app ask as
// build 64 (the iOS check shows the blocker that gets), but the web app has
// no store build and never asks, so it shows nothing.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-update-blocker";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
page.setDefaultTimeout(TIMEOUT_MS);
const failures = [];

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/calendar?storeBuild=64`);
  // The signed-in app has drawn its screen and settled, by when the update
  // check would have answered had it been asked.
  await page.getByRole("tab").first().waitFor({ timeout: 30_000 }).catch(() => {});
  await page.waitForFunction(() => (document.body.innerText ?? "").trim().length > 20, null, { timeout: 30_000 });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.screenshot({ path: `${OUT}/web-store-build-64.png` });
  if ((await page.getByTestId("update-blocker").count()) > 0) failures.push("the web app showed the update blocker");
  if ((await page.getByText("Update The SHED", { exact: true }).count()) > 0) {
    failures.push('the web app showed "Update The SHED"');
  }
} catch (error) {
  failures.push(String(error).split("\n")[0]);
  await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Update blocker on web: /calendar?storeBuild=64 with an iOS minimum store build of 65 in force shows no blocker."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
