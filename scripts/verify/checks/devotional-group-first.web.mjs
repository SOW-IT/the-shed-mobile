#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { sydneyDay } from "../../lib/sweepSeedData.mjs";
import { arg, BASE, finish, outFolder, readSeed, signInAs } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-devotional-group-first");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const ENV_FILE = join(dirname(resolve(arg("seed") ?? "sweep-seed.json")), "env");
const seed = readSeed();
const OWNER = seed.people.admin;
const LONER = "sweep.person4@sow.org.au";
const DAY_MS = 24 * 60 * 60 * 1000;
const dayFromNow = (days) => sydneyDay(Date.now() + days * DAY_MS);

const runAs = (email, fn, args) =>
  JSON.parse(
    execFileSync("npx", ["convex", "run", fn, JSON.stringify(args), "--identity", JSON.stringify({ email, subject: email, issuer: "sweep" }), "--env-file", ENV_FILE], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    }).trim() || "null"
  );
const made = [];
const createGroup = (email, name, startDate, endDate) => {
  const { groupId } = runAs(email, "devotionalGroups:create", { name, startDate, endDate, sharingLevel: "count" });
  made.push([email, groupId]);
};

const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const shown = (locator) => locator.waitFor({ timeout: 15_000 }).then(() => true, () => false);
const browser = await chromium.launch();
const open = async (email) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } })).newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => failures.push(`page error: ${failureLine(error)}`));
  await signInAs(page, email);
  await page.goto(`${BASE}/devotionals`);
  return page;
};
const seen = (page, id) => page.getByTestId(id).filter({ visible: true }).first();
const shot = (page, what) => page.screenshot({ path: `${OUT}/devotional-group-first-${what}.png` });

try {
  createGroup(OWNER, "Started Today", dayFromNow(0), dayFromNow(5));
  createGroup(LONER, "Summer Psalms", dayFromNow(-20), dayFromNow(-1));
  const [owner, loner] = await Promise.all([open(OWNER), open(LONER)]);

  const first = seen(owner, "devotional-featured-group");
  expect("the latest group to start isn't on the first tab", await shown(first.getByText("Started Today")));
  expect("the card doesn't count today", await shown(first.getByText(/^\d of 1 done today$/)));
  await shot(owner, "latest");

  await owner.goto(`${BASE}/devotionals/groups/${seed.devotionalGroupId}`);
  await seen(owner, "group-today-progress").waitFor();
  await owner.goto(`${BASE}/devotionals`);
  expect("the group opened last isn't the one shown", await shown(first.getByText(/ of 4 done today$/)));
  await shot(owner, "last-opened");

  const past = seen(loner, "devotional-featured-group");
  expect("a group that just ended isn't on the first tab", await shown(past.getByText(/^Ended /)));
  await shot(loner, "ended");
  await past.click();
  expect("the group doesn't say it has ended", await shown(seen(loner, "group-ended")));
  expect("its owner can't change the dates", await shown(loner.getByRole("button", { name: "Change dates" })));
  expect("people can still be invited to it", (await loner.getByRole("button", { name: "Invite members" }).count()) === 0);
  await shot(loner, "ended-group");
  await loner.goto(`${BASE}/devotionals?tab=groups`);
  expect("the list doesn't mark it as ended", await shown(seen(loner, "devotional-past-groups").getByText("Ended", { exact: true })));
  await shot(loner, "ended-list");
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
  for (const [email, groupId] of made) runAs(email, "devotionalGroups:removeGroup", { groupId });
}

finish(failures, "Devotionals opens on your group: the one opened last, or the latest to start. One that has ended says so on the first tab, in the list and on its own page.");
