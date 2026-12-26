#!/usr/bin/env node
// Two tabs of one account on the Bank tab. While the first edits a bank
// account, the second deletes it: in the first the form closes and says the
// changes weren't saved, and the other account can be edited and one added.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-bank-edit-deleted";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const STAFF = "sweep.staff@sow.org.au";
const DELETED = "That bank account was deleted, so your changes weren't saved.";

mkdirSync(OUT, { recursive: true });
// Accounts of this run's own: the backend keeps those of an earlier one.
const run = Date.now() % 1e8;
const KEPT = { name: `Kept ${run}`, number: `1${run}` };
const GONE = { name: `Gone ${run}`, number: `2${run}` };

const browser = await chromium.launch();
const context = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
const failures = [];
const open = async () => {
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => failures.push(`page error: ${failureLine(error)}`));
  return page;
};
const button = (page, name) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const field = (page, name) => page.getByRole("textbox", { name, exact: true }).filter({ visible: true });
const addButton = (page) => page.getByRole("button", { name: /^Add (another account|bank details)$/ }).filter({ visible: true });
/** An account's Edit button: the preferred one's has no name in it. */
const editButton = (page, { name }) => button(page, `Edit ${name}`).or(button(page, "Edit preferred bank details")).first();
const toBank = async (page) => {
  await page.goto(`${BASE}/?tab=bank`);
  await addButton(page).waitFor();
};
const add = async (page, { name, number }) => {
  await addButton(page).click();
  await field(page, "Account name").fill(name);
  await field(page, "BSB").fill("062000");
  await field(page, "Account number").fill(number);
  await button(page, "Add account").click();
  await button(page, `Delete ${name}`).waitFor();
};
const remove = async (page, { name }) => {
  await button(page, `Delete ${name}`).click();
  await button(page, "Delete bank account").click();
  await button(page, `Delete ${name}`).waitFor({ state: "detached" });
};

const first = await open();
try {
  await first.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(STAFF)}&secret=${encodeURIComponent(SECRET)}`);
  await first.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
  await toBank(first);
  await add(first, KEPT);
  await add(first, GONE);
  const second = await open();
  await toBank(second);

  await button(first, `Edit ${GONE.name}`).click();
  await field(first, "Account name").fill("Typed but not saved");
  await first.screenshot({ path: `${OUT}/editing.png` });
  if (await addButton(first).isEnabled()) failures.push("another account can be added while one is edited");

  await remove(second, GONE);
  await field(first, "Account name").waitFor({ state: "detached" });
  await first.getByText(DELETED, { exact: true }).filter({ visible: true }).waitFor();
  // The cards slide to their new places over it: it has to end up readable, with nothing on top.
  await first.waitForFunction((words) => {
    const said = [...document.querySelectorAll("*")].find((el) => el.childElementCount === 0 && el.textContent === words && el.checkVisibility());
    const at = said?.getBoundingClientRect();
    return at && [0.1, 0.5, 0.9].every((down) => document.elementFromPoint(at.left + at.width / 4, at.top + at.height * down) === said);
  }, DELETED);
  await first.screenshot({ path: `${OUT}/deleted-elsewhere.png` });

  // A click waits for the button to be enabled, so one that stays off fails here.
  await editButton(first, KEPT).click();
  await field(first, "Account name").waitFor();
  await button(first, "Cancel").click();
  await addButton(first).click();
  await button(first, "Add account").waitFor();
  await button(first, "Cancel").click();
  await remove(first, KEPT);
  // This tab hides it before the server has deleted it; the other shows when it has.
  await button(second, `Delete ${KEPT.name}`).waitFor({ state: "detached" });
} catch (error) {
  failures.push(failureLine(error));
  await first.screenshot({ path: `${OUT}/failed.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Bank account deleted in another tab while it's edited: the form closes and says so, and the other account's Edit and the Add button work again."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
