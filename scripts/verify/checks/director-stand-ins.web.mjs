#!/usr/bin/env node
// Making someone Director who already has a stand-in in Finance settings: Save
// waits until the admin keeps or removes it. Set without that choice, as an
// older app does, the stand-in is on hold in Finance settings until an admin
// confirms it. One who can't be kept is named after the save, and removing one
// that changed while the question was open says nothing was removed.
// The check takes its person and their stand-in away at the end.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-director-stand-ins";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ON_HOLD = "On hold until an admin confirms it.";
// Someone only this check knows, so no other check's people change role.
const PERSON = "stand-ins-check@sow.org.au";
// Set as a stand-in, then taken off staff.
const LEAVER = "stand-ins-leaver@sow.org.au";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const shown = (locator, ms = 15_000) => locator.waitFor({ timeout: ms }).then(() => true, () => false);

const signIn = async (email) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 430, height: 1500 } });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  // The test backend's address, from the socket the app opens to it.
  const [socket] = await Promise.all([
    page.waitForEvent("websocket", { predicate: (ws) => new URL(ws.url()).pathname.endsWith("/sync") }),
    page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`),
  ]);
  const backend = `http://${new URL(socket.url()).host}`;
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  const mutate = async (path, args) => {
    const token = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((key) => key.startsWith("__convexAuthJWT_"))));
    const reply = await fetch(`${backend}/api/mutation`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ path, args, format: "json" }),
    }).then((r) => r.json());
    if (reply.status !== "success") throw new Error(`${path} failed: ${JSON.stringify(reply)}`);
    return reply.value;
  };
  const query = async (path, args) => {
    const token = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((key) => key.startsWith("__convexAuthJWT_"))));
    const reply = await fetch(`${backend}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ path, args, format: "json" }),
    }).then((r) => r.json());
    if (reply.status !== "success") throw new Error(`${path} failed: ${JSON.stringify(reply)}`);
    return reply.value;
  };
  return { page, mutate, query };
};
// The screenshot is the first frame that matches the one before it.
const shot = async (page, what) => {
  let frame = await page.screenshot();
  for (let tries = 0; tries < 20; tries++) {
    const next = await page.screenshot();
    const still = next.equals(frame);
    frame = next;
    if (still) break;
  }
  writeFileSync(`${OUT}/director-stand-ins-${what}.png`, frame);
};

const button = (page, name) => page.getByRole("button", { name, exact: true });
const choose = async (page, field, to) => {
  await page.getByRole("button", { name: new RegExp(`^${field}, `) }).click();
  await page.getByText(to, { exact: true }).last().click();
};

let admin = null;
// By person, as a stand-in's id changes when it comes off hold.
const standIns = async () =>
  (await admin.query("admin:listDelegations", { year: seed.year })).filter((d) => d.fromEmail === PERSON);
const profile = (role, email = PERSON) => ({
  year: seed.year,
  email,
  assignments: [role === "Staff" ? { role, department: "Data and IT" } : { role }],
});
try {
  admin = await signIn(seed.people.admin);
  const { page, mutate } = admin;
  await mutate("admin:setStaffProfile", profile("Staff"));
  await mutate("admin:addDelegation", { year: seed.year, fromEmail: PERSON, toEmail: seed.people.leader });

  await page.goto(`${BASE}/admin`);
  await page.getByRole("button", { name: new RegExp(`^Edit .*${PERSON}`) }).click();
  await choose(page, "Role", "Director");
  expect("the admin isn't asked about the stand-in", await shown(page.getByText(/^Already has stand-ins in Finance settings/)));
  expect("Save works before the admin chooses", await button(page, "Save").isDisabled());
  await shot(page, "asked");
  await choose(page, "Stand-ins", "Remove them");
  await button(page, "Cancel").click();
  await page.getByRole("button", { name: new RegExp(`^Edit .*${PERSON}`) }).click();
  await choose(page, "Role", "Director");
  await page.getByText(/^Already has stand-ins in Finance settings/).waitFor();
  expect("a choice from a cancelled edit is kept", await button(page, "Save").isDisabled());
  await choose(page, "Stand-ins", "Keep them");
  await button(page, "Save").click();
  await page.getByText(`Saved ${PERSON}`).waitFor();

  await page.goto(`${BASE}/finance-settings`);
  await page.getByText(/→/).first().waitFor();
  expect("a stand-in the admin kept is on hold", (await page.getByText(ON_HOLD).count()) === 0);

  await mutate("admin:setStaffProfile", profile("Staff"));
  await mutate("admin:setStaffProfile", profile("Director"));
  expect("an undecided stand-in isn't on hold", await shown(page.getByText(ON_HOLD)));
  await page.getByText(ON_HOLD).scrollIntoViewIfNeeded();
  await shot(page, "on-hold");
  await button(page, "Confirm").click();
  await page.getByText(ON_HOLD).waitFor({ state: "detached" });

  // Taken off hold, and so given a new id, while "Remove delegation?" is open.
  await mutate("admin:setStaffProfile", profile("Staff"));
  await mutate("admin:setStaffProfile", profile("Director"));
  await page.getByText(ON_HOLD).waitFor();
  // Not the question's own words, which go on after a colon.
  const listedRow = page.getByText(new RegExp(`^${PERSON}\\s+→[^:]+$`));
  const row = listedRow.locator("xpath=ancestor::*[.//*[@aria-label='Remove delegation']][1]");
  await row.getByRole("button", { name: "Remove delegation" }).click();
  await page.getByText("Remove delegation?", { exact: true }).waitFor();
  await mutate("admin:setStaffProfile", profile("Staff"));
  await page.getByText(ON_HOLD).waitFor({ state: "detached" });
  await button(page, "Remove delegation").last().click();
  const nothingRemoved = page.getByText(/so nothing was removed/);
  expect("the admin isn't told nothing was removed", await shown(nothingRemoved));
  expect("a stand-in that changed while the question was open was removed", (await standIns()).length === 1);
  await nothingRemoved.scrollIntoViewIfNeeded();
  await shot(page, "nothing-removed");

  // Asked again, about the stand-in as it is now.
  await row.getByRole("button", { name: "Remove delegation" }).click();
  await page.getByText("Remove delegation?", { exact: true }).waitFor();
  await button(page, "Remove delegation").last().click();
  await listedRow.waitFor({ state: "detached" });
  expect("the message stays after a removal that worked", (await nothingRemoved.count()) === 0);

  // Kept, but one has no profile that year.
  await mutate("admin:setStaffProfile", profile("Staff", LEAVER));
  await mutate("admin:addDelegation", { year: seed.year, fromEmail: PERSON, toEmail: LEAVER });
  await mutate("admin:removeStaffProfile", { year: seed.year, email: LEAVER });
  await page.goto(`${BASE}/admin`);
  await page.getByRole("button", { name: new RegExp(`^Edit .*${PERSON}`) }).click();
  await choose(page, "Role", "Director");
  await choose(page, "Stand-ins", "Keep them");
  await button(page, "Save").click();
  expect("the admin isn't told who stays on hold", await shown(page.getByText(new RegExp(`staff profile: ${LEAVER}\\. They stay on hold`))));
  await shot(page, "left-on-hold");
  await button(page, "Finance settings").last().click();
  expect("the one with no profile isn't on hold", await shown(page.getByText(ON_HOLD)));
  expect("Finance settings doesn't open on the year that was saved", new URL(page.url()).searchParams.get("year") === String(seed.year));
  await page.goto(`${BASE}/finance-settings?year=${seed.year + 1}`);
  await page.getByText("Approver delegation", { exact: true }).waitFor();
  // The picker, and a chip on each section's title.
  expect("a link to next year's settings opens this year's", (await page.getByText(String(seed.year + 1), { exact: true }).count()) > 1);
} catch (error) {
  failures.push(failureLine(error));
  if (admin) await shot(admin.page, "failed").catch(() => {});
} finally {
  if (admin) {
    const undo = async (path, args) => admin.mutate(path, args).catch((error) => failures.push(failureLine(error)));
    for (const { id } of await standIns().catch((error) => (failures.push(failureLine(error)), []))) await undo("admin:removeDelegation", { id });
    await undo("admin:removeStaffProfile", { year: seed.year, email: LEAVER });
    await undo("admin:removeStaffProfile", { year: seed.year, email: PERSON });
  }
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "A new Director's stand-ins: the admin keeps or removes them before saving, and undecided ones wait in Finance settings."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
