#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-member-profile";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const ADMIN = "sweep.admin@sow.org.au";
const HOUR = 3_600_000;
const STAMP = Date.now();
const MEMBER = `Check Member ${STAMP}`;
const OTHER = `Check Other ${STAMP}`;
const EVENT = `Check Camp ${STAMP}`;
const ACCOUNT = `no.role.member.${STAMP}@sow.org.au`;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const ENV_FILE = join(dirname(resolve(arg("seed") ?? "sweep-seed.json")), "env");

const convex = (...args) => execFileSync("npx", ["convex", ...args, "--env-file", ENV_FILE], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
const asAdmin = (fn, args) => JSON.parse(convex("run", fn, JSON.stringify(args), "--identity", JSON.stringify({ email: ADMIN, subject: ADMIN, issuer: "sweep" })) || "null");
const addMembers = (rows) => {
  const dir = mkdtempSync(join(tmpdir(), "member-profile-"));
  const file = join(dir, "members.jsonl");
  writeFileSync(file, rows.map((row) => JSON.stringify(row)).join("\n"));
  try {
    convex("import", "--table", "attendanceMembers", "--append", "--yes", file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const memberIdOf = (name) => asAdmin("attendanceMembers:byName", { name }).find((row) => row.name === name)?._id;

mkdirSync(OUT, { recursive: true });
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const browser = await chromium.launch();
let eventId = null;

const signedIn = async (email) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (error) => failures.push(`page error: ${failureLine(error)}`));
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
  return page;
};
const words = (page, text) => page.getByText(text, { exact: true }).filter({ visible: true }).first();

try {
  const page = await signedIn(ACCOUNT);
  await page.goto(`${BASE}/profile`);
  await page.getByText(`ask a leader to add ${ACCOUNT}`).waitFor();
  await page.screenshot({ path: `${OUT}/member-profile-unmatched.png` });

  addMembers([{ name: MEMBER, email: ACCOUNT }, { name: OTHER }]);
  await page.getByTestId("attendance-card").waitFor();
  expect("a member with no attendance says so", await words(page, "Nothing yet").isVisible());

  eventId = asAdmin("events:create", { name: EVENT, dateStart: Date.now(), dateEnd: Date.now() + 2 * HOUR, subgroups: ["SOW"] });
  const token = asAdmin("checkIn:enable", { eventId });
  await page.goto(`${BASE}/checkin/${token}`);
  await words(page, `You're signed in, ${MEMBER}.`).waitFor();
  await page.screenshot({ path: `${OUT}/member-profile-checked-in.png` });
  await page.getByRole("button", { name: "Undo" }).click();
  await words(page, "You're not signed in.").waitFor();
  await page.getByRole("button", { name: "Sign me in again" }).click();
  await words(page, `You're signed in, ${MEMBER}.`).waitFor();

  await page.goto(`${BASE}/profile`);
  await words(page, "1 event").waitFor();
  await page.screenshot({ path: `${OUT}/member-profile-card.png`, fullPage: true });
  await page.getByTestId("attendance-card").click();
  await page.waitForURL(/\/member\/me$/);
  await words(page, "Your time at SOW").waitFor();
  await words(page, EVENT).waitFor();
  await page.screenshot({ path: `${OUT}/member-profile-own.png` });

  await page.goto(`${BASE}/member/${memberIdOf(OTHER)}`);
  await words(page, "You can't open this profile").waitFor();

  const leader = await signedIn(ADMIN);
  await leader.goto(`${BASE}/member/${memberIdOf(MEMBER)}`);
  await words(leader, "Their time at SOW").waitFor();
  await words(leader, EVENT).waitFor();
  await leader.goto(`${BASE}/member/me`);
  await words(leader, "Attendance").waitFor();
  await leader.screenshot({ path: `${OUT}/member-profile-leader.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const context of browser.contexts()) for (const page of context.pages()) await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => {});
} finally {
  await browser.close();
}

try {
  if (eventId) asAdmin("events:remove", { eventId });
  for (const name of [MEMBER, OTHER]) {
    const memberId = memberIdOf(name);
    if (memberId) asAdmin("attendanceMembers:remove", { memberId });
  }
} catch (error) {
  failures.push(`cleanup: ${failureLine(error)}`);
}

for (const failure of failures) console.log(`✘ ${failure}`);
if (failures.length === 0) console.log("A member with no staff role checks in with their account, undoes it, and sees their own attendance and nobody else's; a leader sees theirs.");
process.exit(failures.length === 0 ? 0 : 1);
