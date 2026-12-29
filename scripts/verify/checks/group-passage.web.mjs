#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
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
const OUT = arg("out") ?? "check-group-passage";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const SEED_FILE = resolve(arg("seed") ?? "sweep-seed.json");
const ENV_FILE = join(dirname(SEED_FILE), "env");
const seed = JSON.parse(readFileSync(SEED_FILE, "utf8"));
const MEMBER = seed.people.staff;

const asMember = (fn, args) =>
  JSON.parse(
    execFileSync("npx", ["convex", "run", fn, JSON.stringify(args), "--identity", JSON.stringify({ email: MEMBER, subject: MEMBER, issuer: "sweep" }), "--env-file", ENV_FILE], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    }).trim() || "null"
  );
const clearMembersDay = () => {
  const date = new Date().toLocaleDateString("en-CA", { timeZone: PINNED.timezoneId });
  const entry = asMember("devotionals:byDate", { date });
  if (entry) asMember("devotionals:save", { date, passage: "", notes: "", prayerPoints: "", base: entry.updatedAt });
};

mkdirSync(OUT, { recursive: true });
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const browser = await chromium.launch();
const signedIn = async (email) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } })).newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => failures.push(`page error: ${failureLine(error)}`));
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
  return page;
};
const button = (page, name) => page.getByRole("button", { name, exact: true }).filter({ visible: true }).last();
const choose = async (page, search, name, chapter) => {
  await page.getByTestId("devotional-passage-book").filter({ visible: true }).last().click();
  await page.getByPlaceholder("Search books").fill(search);
  await page.getByRole("radio", { name: new RegExp(`^${name}`) }).click();
  await page.getByTestId(`passage-chapter-${chapter}`).click();
};

clearMembersDay();
const owner = await signedIn(seed.people.admin);
try {
  const group = `${BASE}/devotionals/groups/${seed.devotionalGroupId}`;
  await owner.goto(group);
  await owner.getByRole("button", { name: /^(Choose today's|Change) passage$/ }).first().waitFor();
  if (await button(owner, "Change passage").isVisible().catch(() => false)) {
    await button(owner, "Change passage").click();
    await button(owner, "Remove passage").click();
  }
  await button(owner, "Choose today's passage").click();
  await choose(owner, "Psal", "Psalms", 23);
  await button(owner, "Save passage").waitFor();
  await owner.screenshot({ path: `${OUT}/group-passage-sheet.png` });
  await button(owner, "Save passage").click();
  await owner.getByTestId("group-today-passage").getByText("Psalm 23").waitFor();
  await owner.screenshot({ path: `${OUT}/group-passage-owner.png`, fullPage: true });

  const member = await signedIn(MEMBER);
  await member.goto(group);
  await member.getByTestId("group-today-passage").getByText("Psalm 23").waitFor();
  expect("a member can't choose the passage", (await member.getByRole("button", { name: /passage$/ }).count()) === 0);
  await button(member, "Log today").click();
  await member.getByTestId("devotional-group-passage").filter({ visible: true }).waitFor();
  await member.screenshot({ path: `${OUT}/group-passage-devotional.png`, fullPage: true });
  await button(member, "I've read it").click();
  await member.getByText("Read", { exact: true }).filter({ visible: true }).waitFor();
  await member.getByTestId("devotional-passage-display").getByText("Psalm 23").waitFor();
  await member.screenshot({ path: `${OUT}/group-passage-read.png`, fullPage: true });
  await member.getByTestId("devotional-back").click();
  await member.getByText("You're done today").filter({ visible: true }).waitFor();

  await button(owner, "Change passage").click();
  await button(owner, "Remove passage").click();
  await button(owner, "Choose today's passage").waitFor();
  expect("the passage goes once removed", (await owner.getByTestId("group-today-passage").count()) === 0);
} catch (error) {
  failures.push(failureLine(error));
  for (const [index, context] of browser.contexts().entries()) for (const page of context.pages()) await page.screenshot({ path: `${OUT}/failed-${index}.png` }).catch(() => {});
} finally {
  await browser.close();
}
try {
  clearMembersDay();
} catch (error) {
  failures.push(`cleanup: ${failureLine(error)}`);
}

for (const failure of failures) console.log(`✘ ${failure}`);
if (failures.length === 0) console.log("An owner chooses today's passage; a member sees it, marks it read and is done for the day; the owner removes it.");
process.exit(failures.length === 0 ? 0 : 1);
