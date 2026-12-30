#!/usr/bin/env node
// The minimum store build never blocks the web app. The seed puts an iOS
// minimum store build of 65 in force; `?storeBuild=64` makes a dev app ask as
// build 64 (the iOS check shows the blocker that gets), but the web app has
// no store build and never asks, so it shows nothing.
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BASE, finish, outFolder, readSeed, signInAs } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-update-blocker");
const seed = readSeed();
const TIMEOUT_MS = 60_000;

const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
page.setDefaultTimeout(TIMEOUT_MS);
const failures = [];

try {
  await signInAs(page, seed.people.admin);
  await page.goto(`${BASE}/calendar?storeBuild=64`);
  // The calendar has drawn (its Today and Month buttons are up), by when the
  // update check would have answered had it been asked. A loading or error
  // screen fails here rather than passing for "no blocker".
  await page.getByText("Today", { exact: true }).first().waitFor({ timeout: 30_000 });
  await page.getByText("Month", { exact: true }).first().waitFor({ timeout: 30_000 });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.screenshot({ path: `${OUT}/web-store-build-64.png` });
  if ((await page.getByTestId("update-blocker").count()) > 0) failures.push("the web app showed the update blocker");
  if ((await page.getByText("Update The SHED", { exact: true }).count()) > 0) {
    failures.push('the web app showed "Update The SHED"');
  }
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "Update blocker on web: /calendar?storeBuild=64 with an iOS minimum store build of 65 in force shows no blocker.");
