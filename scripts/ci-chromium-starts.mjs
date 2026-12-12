// Starts Chromium the way the sweep and verify checks do (a plain
// chromium.launch()), draws a page and exits non-zero if it can't: the proof
// scripts/ci-install-chromium.sh wants before it skips apt.
import { chromium } from "playwright";
import { PINNED } from "./lib/pinnedBrowser.mjs";

const browser = await chromium.launch({ timeout: 15_000 });
try {
  const page = await browser.newPage({ ...PINNED, viewport: { width: 320, height: 120 } });
  await page.setContent("<h1>Started</h1>");
  const shot = await page.screenshot();
  if (shot.length === 0) throw new Error("Chromium drew an empty screenshot.");
  console.log(`Chromium ${browser.version()} started and drew a page.`);
} finally {
  await browser.close();
}
