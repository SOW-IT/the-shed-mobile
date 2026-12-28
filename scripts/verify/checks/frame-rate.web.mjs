#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, REACH_PEOPLE } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-frame-rate";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2, permissions: ["clipboard-read", "clipboard-write"] });
const page = await context.newPage();
page.setDefaultTimeout(60_000);
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const shoot = (name) => page.screenshot({ path: `${OUT}/frame-rate-${name}.png` });
const inPlains = async () => {
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-testid="world-veil"]') ?? document.body).opacity) === (document.querySelector('[data-testid="world-veil"]') ? 0 : 1));
};
const reads = async (where, place) => {
  await page.waitForFunction((place) => document.querySelector('[data-testid="frame-rate"]')?.getAttribute("aria-label") === place && ["frame-rate-screen-fps", "frame-rate-game-fps"].every((id) => Number(document.querySelector(`[data-testid="${id}"]`)?.textContent) > 0), place);
  const [screen, game] = await Promise.all(["frame-rate-screen-fps", "frame-rate-game-fps"].map((id) => page.getByTestId(id).textContent()));
  console.log(`${where}: screen ${screen} fps, game ${game} fps`);
  await shoot(where);
};
const switchTo = async (id, on) => {
  await page.getByTestId(id).click();
  await page.waitForFunction(({ id, on }) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-checked") === String(on), { id, on });
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(REACH_PEOPLE.rogue).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  expect("nothing shows until it is turned on", (await page.getByTestId("frame-rate").count()) === 0);

  await page.getByTestId("world-ping").click();
  await page.getByTestId("world-setting-frame-rate").scrollIntoViewIfNeeded();
  await switchTo("world-setting-frame-rate", true);
  await page.getByTestId("world-frame-rate-share").waitFor();
  await shoot("world-setting");
  await page.getByTestId("world-settings-x").click();
  await reads("garden", "The Garden");

  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await inPlains();
  await reads("plains", "The Plains 1");
  await page.reload();
  await inPlains();
  await reads("plains-after-reload", "The Plains 1");

  await page.getByTestId("plains-settings").click();
  await page.getByTestId("plains-frame-rate-share").scrollIntoViewIfNeeded();
  await shoot("plains-setting");
  const said = new Promise((resolve) => page.once("dialog", (dialog) => dialog.accept().then(() => resolve(dialog.message()))));
  await page.getByTestId("plains-frame-rate-share").click();
  const message = await said;
  expect(`sharing says the readings were copied (${message})`, message.startsWith("Frame rates copied"));
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(`the readings name each place (${copied})`, copied.includes("web, SHED ") && copied.includes("The Plains 1 ("));
  await switchTo("plains-setting-frame-rate", false);
  await page.getByTestId("frame-rate").waitFor({ state: "detached" });
  expect("with it off there is nothing to share", (await page.getByTestId("plains-frame-rate-share").count()) === 0);
  await page.getByTestId("plains-settings-close").click();
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
} catch (error) {
  failures.push(failureLine(error));
  await shoot("failed").catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
if (failures.length === 0) console.log("PASS the frame rate shows in the Garden and The Plains once turned on, stays after a reload, and goes when turned off");
process.exit(failures.length === 0 ? 0 : 1);
