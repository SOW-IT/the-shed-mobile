#!/usr/bin/env node
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-discard-changes";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ANSWER_MS = 10_000;
const TYPED = "Discard check picnic";
const MEMBER = "Discard Check";
const CHURCH = "Discard check church";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ ...PINNED, viewport: { width: 390, height: 844 } });
page.setDefaultTimeout(TIMEOUT_MS);

const failures = [];
const button = (name) => page.getByRole("button", { name, exact: true }).last();
const question = page.getByRole("dialog", { name: "Discard changes?" });
const nameField = page.getByPlaceholder("e.g. Marketing meeting");
const shows = (locator) => locator.waitFor({ timeout: ANSWER_MS }).then(() => true, () => false);
const gone = (locator) => locator.waitFor({ state: "detached", timeout: ANSWER_MS }).then(() => true, () => false);
const expect = async (what, ok) => {
  if (await ok) return true;
  failures.push(what);
  await page.screenshot({ path: `${OUT}/discard-changes-failed-${failures.length}.png` });
  return false;
};
const path = () => new URL(page.url()).pathname;

const openCalendar = async () => {
  await page.locator('a[role="tab"][href="/calendar"]').first().click();
  await button(/^Add an event on/).waitFor();
};
const openForm = async () => {
  if ((await nameField.count()) > 0) return;
  await button(/^Add an event on/).click();
  await nameField.waitFor();
};
const drag = async () => {
  const header = await page.getByTestId("sheet-header").first().boundingBox();
  await page.mouse.move(header.x + 60, header.y + 10);
  await page.mouse.down();
  for (const down of [40, 100, 180, 260]) await page.mouse.move(header.x + 60, header.y + 10 + down);
  await page.mouse.up();
};
const tapOutside = () => page.mouse.click(12, 12);
const ways = {
  "tapping outside": tapOutside,
  "the X": () => page.getByTestId("sheet-close").first().click(),
  Cancel: () => button("Cancel").click(),
  "dragging it down": drag,
  Escape: async () => {
    await nameField.focus();
    await page.keyboard.press("Escape");
  },
};
const goBack = () => page.goBack({ waitUntil: "commit" }).catch(() => {});

const closesQuietly = async (state, close) => {
  await close();
  if (!(await expect(`${state}: the pop-up doesn't just close`, gone(nameField)))) {
    if ((await question.count()) > 0) await button("Discard").click();
    await nameField.waitFor({ state: "detached" });
  }
  await expect(`${state}: it asks`, (await question.count()) === 0);
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/org`);
  await openCalendar();

  for (const [way, close] of Object.entries(ways)) {
    await openForm();
    await closesQuietly(`untouched, ${way}`, close);
  }
  await openForm();
  await nameField.fill(TYPED);
  await nameField.fill("");
  await closesQuietly("typed and undone", tapOutside);

  await openForm();
  await closesQuietly("untouched, the browser's back", goBack);

  for (const [way, close] of Object.entries({ ...ways, "the browser's back": goBack })) {
    if (path() !== "/calendar") await openCalendar();
    await openForm();
    await nameField.fill(TYPED);
    await close();
    if (!(await expect(`typed, ${way}: no question`, shows(question)))) continue;
    await expect(`typed, ${way}: it asks more than once`, (await question.count()) === 1);
    if (way === "Escape") await page.keyboard.press("Escape");
    else await button("Keep editing").click();
    await expect(`${way}, Keep editing: the question stays`, gone(question));
    const kept = (await nameField.count()) > 0 ? await nameField.inputValue() : "nothing";
    await expect(`${way}, Keep editing: the form has ${kept}, not "${TYPED}"`, kept === TYPED);
    await expect(`${way}, Keep editing: the page is ${path()}`, path() === "/calendar");
    if (way === "Escape") {
      const focused = await nameField.evaluate((field) => field === document.activeElement);
      await expect("Escape, Keep editing: the cursor isn't back in the field", focused);
    }
  }

  await openForm();
  await nameField.fill(TYPED);
  await tapOutside();
  if (await expect("typed: no question to answer Discard", shows(question))) {
    await page.screenshot({ path: `${OUT}/discard-changes-question.png` });
    await button("Discard").click();
    await expect("Discard: the pop-up stays", gone(nameField));
    await expect("Discard: the question stays", gone(question));
  }
  await openForm();
  await expect("after Discard, the form opens with the old text", (await nameField.inputValue()) === "");

  await nameField.fill(TYPED);
  await goBack();
  if (await expect("browser's back: no question to answer Discard", shows(question))) {
    await button("Discard").click();
    await expect("browser's back, Discard: it doesn't go back", page.waitForURL(/\/org$/, { timeout: ANSWER_MS }).then(() => true, () => false));
  }

  if (path() !== "/org") await page.goto(`${BASE}/org`);
  await page.locator('a[role="tab"][href="/attendance"]').first().click();
  await page.getByText("Members", { exact: true }).first().click();
  await button("+ Create member").click();
  const names = page.getByLabel("Name", { exact: true });
  await names.first().fill(MEMBER);
  await button(/^Local church:/).click();
  await button(/a church$/).click();
  await page.getByPlaceholder("e.g. Harbour City Church").fill(CHURCH);
  await goBack();
  if (await expect("nested, browser's back: no question", shows(question))) {
    await expect("nested, browser's back: it asks more than once", (await question.count()) === 1);
    await button("Discard").click();
    await expect("nested, Discard: the church form stays", gone(page.getByPlaceholder("e.g. Harbour City Church")));
    await expect("nested, Discard: the question stays", gone(question));
    const member = (await names.count()) > 0 ? await names.first().inputValue() : "nothing";
    await expect(`nested, Discard: the member form has ${member}, not "${MEMBER}"`, member === MEMBER);
    await expect(`nested, Discard: the page is ${path()}`, path() === "/attendance");
    await goBack();
    await expect("nested, back again: the member form doesn't ask", shows(question));
  }
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/discard-changes-failed.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Pop-ups with unsaved typing ask before closing, and only then."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
