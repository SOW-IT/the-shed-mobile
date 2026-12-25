#!/usr/bin/env node
// Opening someone else's profile, from People and from an address with an
// email in it. Signed out it asks you to sign in; signed in without a staff
// role it says "Staff only", with no Sign in; staff see the person. Your own
// profile opens without a role.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-profile-staff-only";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const STAFF = "sweep.staff@sow.org.au";
const ADMIN = "sweep.admin@sow.org.au";
const PROMPT = "Sign in to see this page";
const STAFF_ONLY = "Staff only";
const HISTORY = "Service history";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const run = async (label, email, steps) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => failures.push(`${label}: page error: ${failureLine(error)}`));
  const words = (text) => page.getByText(text, { exact: true }).filter({ visible: true });
  const expect = (what, ok) => {
    if (!ok) failures.push(`${label}: ${what}`);
  };
  const shot = (name) => page.evaluate(() => document.fonts.ready).then(() => page.screenshot({ path: `${OUT}/profile-staff-only-${label}-${name}.png` }));
  /** Waits for whichever of the three the person's page shows, and checks it's the one expected and the only one. */
  const personShows = async (where, expected) => {
    await words(PROMPT).or(words(STAFF_ONLY)).or(words(HISTORY)).first().waitFor();
    for (const text of [PROMPT, STAFF_ONLY, HISTORY]) {
      expect(`${where}: ${text === expected ? "shows" : "doesn't show"} "${text}"`, ((await words(text).count()) > 0) === (text === expected));
    }
    const signIn = await page.getByRole("button", { name: "Sign in with your SOW account" }).filter({ visible: true }).count();
    expect(`${where}: the sign-in button is there only with the prompt`, signIn > 0 === (expected === PROMPT));
  };
  const openFromPeople = async () => {
    await page.goto(`${BASE}/org`);
    await page.getByTestId("org-person").first().click();
    await page.waitForURL(/\/person\//);
    return decodeURIComponent(new URL(page.url()).pathname);
  };
  try {
    if (email) {
      await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
      await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
    }
    await steps({ page, words, expect, shot, personShows, openFromPeople });
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

await run("signed-out", null, async ({ page, expect, shot, personShows, openFromPeople }) => {
  expect("People opens a person without their email in the address", !(await openFromPeople()).includes("@"));
  await personShows("from People", PROMPT);
  await shot("from-people");
  await page.goto(`${BASE}/person/${ADMIN}`);
  await personShows("by email", PROMPT);
});

// A new account each run, so nothing has given it a role.
const guest = `no.role.${Date.now()}@sow.org.au`;
await run("no-role", guest, async ({ page, words, expect, shot, personShows, openFromPeople }) => {
  expect("People opens a person without their email in the address", !(await openFromPeople()).includes("@"));
  await personShows("from People", STAFF_ONLY);
  await shot("from-people");
  await page.goto(`${BASE}/person/${ADMIN}`);
  await personShows("by email", STAFF_ONLY);
  await page.goto(`${BASE}/profile`);
  await words(guest).first().waitFor();
  await shot("own-profile");
});

await run("staff", STAFF, async ({ page, words, expect, shot, personShows, openFromPeople }) => {
  expect("People opens a person by their email", (await openFromPeople()).includes("@"));
  await personShows("from People", HISTORY);
  await page.goto(`${BASE}/person/${ADMIN}`);
  await words(ADMIN).first().waitFor();
  await personShows("by email", HISTORY);
  await shot("by-email");
});

await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Someone else's profile asks you to sign in when signed out, says \"Staff only\" without a staff role, and opens for staff; your own opens without a role."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
