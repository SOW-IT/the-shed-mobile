#!/usr/bin/env node
// The seeded devotional group, as its owner (the admin): the group's
// calendar counts the seeded members' days, a day lists who did it and what
// they read, and Invite Members lists who can be invited apart from who is
// already in the group or invited. Then one invitation end to end: search,
// pick Dara, send, see her waiting in Group settings, and cancel it there,
// which leaves the group as the seed made it for the next run. Last, the link
// in a notice about the group's level opens the choice of what you share.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { monthsBefore, sydneyDay } from "../../lib/sweepSeedData.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-devotional-invite";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;

// scripts/lib/sweepSeedData.mjs: who the seed puts in the group.
const ABEL = "sweep.person0@sow.org.au";
const BREE = "sweep.person1@sow.org.au";
const DARA = "sweep.person3@sow.org.au";
const ELI = "sweep.person4@sow.org.au";
const MEMBERS = 4;
const WAITING = 2;
const ALREADY = MEMBERS - 1 + WAITING;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
page.setDefaultTimeout(TIMEOUT_MS);

const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const id = (testId) => page.getByTestId(testId);
// A sheet fades in: the screenshot is the first frame that matches the one before it.
const shot = async (what) => {
  let frame = await page.screenshot();
  for (let tries = 0; tries < 20; tries++) {
    const next = await page.screenshot();
    const still = next.equals(frame);
    frame = next;
    if (still) break;
  }
  writeFileSync(`${OUT}/devotional-invite-${what}.png`, frame);
};
const shown = (locator, ms = 15_000) => locator.waitFor({ timeout: ms }).then(() => true, () => false);
const gone = (locator, ms = 15_000) => locator.waitFor({ state: "hidden", timeout: ms }).then(() => true, () => false);
const invitee = (email) => id(`invite-person-${email}`);

const openSettings = async () => {
  await page.getByRole("button", { name: "Group settings" }).click();
  await page.getByText(`${MEMBERS} members`).waitFor();
};
// The row of someone waiting to join: the innermost block holding both their name and a Cancel button.
const waitingRow = (name) =>
  page.locator("div").filter({ has: page.getByText(name, { exact: true }) }).filter({ has: page.getByRole("button", { name: "Cancel", exact: true }) }).last();
const cancelInvite = async (name) => {
  await waitingRow(name).getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Cancel invite", exact: true }).click();
  return gone(page.getByText(name, { exact: true }));
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  const today = sydneyDay(Date.now());
  await page.goto(`${BASE}/devotionals/groups/${seed.devotionalGroupId}`);
  await id("group-calendar-grid").waitFor();
  await id("group-today-progress").waitFor();

  // The day of two passages, which three of the four did. Early in a month
  // it's in the month before.
  const day = id(`group-day-${seed.devotionalMultiDate}`);
  for (let back = monthsBefore(seed.devotionalMultiDate, today); back > 0; back--) {
    await page.getByRole("button", { name: "Previous month" }).click();
  }
  expect("the seeded day isn't on the group's calendar", await shown(day));
  const counted = page.locator(`[data-testid="group-day-${seed.devotionalMultiDate}"][aria-label$=", 3 of 4 done"]`);
  if (!(await shown(counted))) {
    const dayLabel = (await day.getAttribute("aria-label")) ?? "";
    expect(`the seeded day reads "${dayLabel}", not 3 of 4 done`, false);
  }
  await day.click();
  expect("the day doesn't list Abel", await shown(id(`day-member-${ABEL}`)));
  expect("the day doesn't show Abel's passage", await shown(id(`day-member-${ABEL}`).getByText("Philippians 2:1-11")));
  expect("the day doesn't show Bree's two passages", await shown(id(`day-member-${BREE}`).getByText(/Genesis 1-3/)));
  expect("the day doesn't list the Head as not done", await shown(id(`day-member-${seed.people.staff}`)));
  await id("group-day-detail").scrollIntoViewIfNeeded();
  await shot("group-day");

  // A run that stopped after sending would leave Dara invited: take that back first.
  await openSettings();
  if ((await page.getByText("Dara Sweep", { exact: true }).count()) > 0) await cancelInvite("Dara Sweep");
  expect(`Group settings doesn't show ${WAITING} waiting to join`, await shown(page.getByText(`${WAITING} waiting to join`)));
  await shot("settings");
  await id("sheet-close").click();
  await gone(page.getByText(`${MEMBERS} members`));

  // Invite Members: who can be invited, and who's already there.
  await page.getByRole("button", { name: "Invite members" }).first().click();
  expect("the invite sheet didn't open", await shown(page.getByPlaceholder("Search people")));
  expect("Dara can't be picked", await shown(invitee(DARA)));
  expect("Eli can't be picked", await shown(invitee(ELI)));
  expect("a member can be picked again", (await invitee(ABEL).count()) === 0);
  expect(`"Already in the group" doesn't count ${ALREADY}`, await shown(page.getByText(`Already in the group (${ALREADY})`)));
  expect("no member is marked Member", (await page.getByText("Member", { exact: true }).count()) === MEMBERS - 1);
  expect("nobody is marked Invited", (await page.getByText("Invited", { exact: true }).count()) === WAITING);
  await shot("sheet");

  // Search narrows the list; picking Dara fills the tray and names the button.
  await page.getByPlaceholder("Search people").fill("dar");
  expect("the search still lists Eli", await gone(invitee(ELI)));
  expect("the search lost Dara", await shown(invitee(DARA)));
  await invitee(DARA).click();
  expect("picking Dara didn't fill the tray", await shown(id("invite-selected")));
  const send = page.getByRole("button", { name: "Invite 1 person" });
  expect('the button doesn\'t read "Invite 1 person"', await shown(send));
  await shot("picked");
  await send.click();
  expect("the invitation wasn't confirmed", await shown(id("invite-sent")));
  expect('it doesn\'t say "Invited Dara Sweep"', ((await id("invite-sent").textContent()) ?? "").includes("Invited Dara Sweep"));
  expect("Dara can still be picked after her invitation", await gone(invitee(DARA)));
  await shot("sent");
  await id("sheet-close").click();
  await gone(page.getByPlaceholder("Search people"));

  // She's waiting to join; cancelling puts the group back as the seed made it.
  await openSettings();
  expect("Dara isn't waiting to join", await shown(page.getByText(`${WAITING + 1} waiting to join`)));
  await shot("settings-waiting");
  expect("cancelling Dara's invite didn't take her off the list", await cancelInvite("Dara Sweep"));
  expect("the group isn't back to the seed's invites", await shown(page.getByText(`${WAITING} waiting to join`)));

  await page.goto(`${BASE}/devotionals/groups/${seed.devotionalGroupId}?sharing=1`);
  expect("a level notice's link doesn't open what you share", await shown(id("personal-sharing-passage")));
  await shot("sharing");
  await id("sheet-close").click();
  expect("closing what you share doesn't leave the group", (await gone(id("personal-sharing-passage"))) && (await shown(id("group-calendar-grid"))));
} catch (error) {
  failures.push(failureLine(error));
  await shot("failed").catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Devotional group: the calendar counts the seeded days, a day lists who read what, Invite Members splits who can be invited from who's in or invited, and an invitation is sent, shows as waiting and is cancelled. A level notice's link opens what you share."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
