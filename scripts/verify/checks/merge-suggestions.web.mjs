#!/usr/bin/env node
// Possible duplicates with the seed's members in it, as the campus leader:
// the two people on staff who look like a member (one of the same name, one
// by a shortened first name), and the two pairs of members of the same name.
// "Not the same" asks first and Cancel leaves the suggestion; Merge opens
// the review of the pair and closing it merges nothing. The check changes
// nothing, so the list is the seed's on every run.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-merge-suggestions";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
// scripts/lib/sweepSeedData.mjs: two staff matches and two pairs of members.
const SUGGESTIONS = 4;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
page.setDefaultTimeout(TIMEOUT_MS);

const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const shown = (locator, ms = 15_000) => locator.waitFor({ timeout: ms }).then(() => true, () => false);
const gone = (locator, ms = 15_000) => locator.waitFor({ state: "hidden", timeout: ms }).then(() => true, () => false);
const count = (locator) => locator.count();
const text = (words) => page.getByText(words, { exact: true });
// A sheet fades in: the screenshot is the first frame that matches the one before it.
const shot = async (what, options = {}) => {
  let frame = await page.screenshot(options);
  for (let tries = 0; tries < 20; tries++) {
    const next = await page.screenshot(options);
    const still = next.equals(frame);
    frame = next;
    if (still) break;
  }
  writeFileSync(`${OUT}/merge-suggestions-${what}.png`, frame);
};
const merges = page.getByRole("button", { name: "Merge", exact: true });
const notSame = page.getByRole("button", { name: "Not the same", exact: true });

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.leader)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/attendance/merges`);

  expect("no staff section", await shown(text("Staff who look like a member")));
  expect("no members section", await shown(text("Members who may be the same person")));
  expect("the empty state shows beside the list", (await count(text("No possible duplicates"))) === 0);
  // Abel: on staff, and a member of the same name. Bree: on staff, and a member called Bre.
  expect("Abel isn't matched to the member of his name", (await count(text("Abel Sweep"))) === 2);
  expect("Bree isn't suggested", (await count(text("Bree Sweep"))) === 1);
  expect("Bre isn't matched to Bree", (await count(text("Bre Sweep"))) === 1);
  expect('Bre doesn\'t read "Shortened first name"', (await count(page.getByText("Shortened first name"))) === 1);
  expect("the two Jordan Lees aren't paired", (await count(text("Jordan Lee"))) === 2);
  expect("the two Mia Chens aren't paired", (await count(text("Mia Chen"))) === 2);
  expect(`there aren't ${SUGGESTIONS} Merge buttons`, (await count(merges)) === SUGGESTIONS);
  expect(`there aren't ${SUGGESTIONS} "Not the same" buttons`, (await count(notSame)) === SUGGESTIONS);
  await shot("list", { fullPage: true });

  // "Not the same" asks first; Cancel leaves the suggestion where it was.
  await notSame.last().click();
  expect('"Not the same" didn\'t ask first', await shown(text("Not the same person?")));
  expect("the question doesn't name the pair", await shown(page.getByText('"Mia Chen" and "Mia Chen" won\'t be suggested as the same person again.', { exact: false })));
  await shot("not-the-same");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect("Cancel left the question up", await gone(text("Not the same person?")));
  expect("Cancel dismissed the suggestion", (await count(notSame)) === SUGGESTIONS);

  // Merge opens the review of the pair; closing it merges nothing.
  await merges.last().click();
  expect("Merge didn't open the review", await shown(text("Review merge")));
  await shot("review");
  await page.getByTestId("sheet-close").click();
  expect("the review didn't close", await gone(text("Review merge")));
  expect("closing the review merged the pair", (await count(merges)) === SUGGESTIONS);
} catch (error) {
  failures.push(failureLine(error));
  await shot("failed").catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Possible duplicates: two staff matched to members and two pairs of members, \"Not the same\" asks first and Cancel keeps the suggestion, and Merge opens the pair's review."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
