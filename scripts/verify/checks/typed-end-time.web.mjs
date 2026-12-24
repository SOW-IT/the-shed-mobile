#!/usr/bin/env node
// Typing an end time on the web. The field hands on every time the browser
// makes of the keys so far (10:00 PM starts as 1:00 PM), so moving an early
// one up to the start changed what people had typed. An end before the start
// is refused when it's saved instead.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { failureLine } from "../../lib/checkError.mjs";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-typed-end-time";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ ...PINNED, viewport: { width: 1000, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(60_000);
const failures = [];
const field = (label) => page.locator(`input[type="time"][aria-label="${label}"]`);
const typeTime = async (label, keys, want) => {
  await field(label).focus();
  await page.keyboard.type(keys);
  const got = await field(label).inputValue();
  if (got !== want) failures.push(`${label}: typing ${keys} gave ${got}, not ${want}`);
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/calendar`);
  await page.getByRole("button", { name: /^Add an event on/ }).click();
  await page.getByPlaceholder("e.g. Marketing meeting").fill("Typed times");
  await typeTime("Start", "0600PM", "18:00");
  await typeTime("End", "1000PM", "22:00");
  await typeTime("Start", "0900AM", "09:00");
  await typeTime("End", "1230PM", "12:30");
  await page.screenshot({ path: `${OUT}/typed-end-time.png` });

  await typeTime("End", "0800AM", "08:00");
  await page.getByRole("button", { name: "Add to Calendar", exact: true }).click();
  await page.getByText("The event has to end after it starts.").waitFor();
  await page.screenshot({ path: `${OUT}/end-before-start.png` });
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed-error.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Typed end time: the calendar keeps the times typed, and refuses an end before the start." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
