#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { walkToGate } from "../../lib/plainsWalkToGate.mjs";
import { CELLAR_FRIEND, CELLAR_LEADER, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-cellar";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const LANDSCAPE_PHONE = { width: 844, height: 390 };
const LANDED_MS = 20_000;
const TAP_TRIES = 5;

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const failures = [];
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const shows = (locator, timeout = 15_000) => locator.first().waitFor({ state: "attached", timeout }).then(() => true, () => false);
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await shot(page, `failed-${failures.length}`);
  }
};

const traceFrames = () => {
  window.seen = { me: null, others: [], monsters: [], dungeon: null };
  window.walkMe = null;
  window.plainsTrace = (frame) => {
    window.walkMe = { x: frame.me.x, z: frame.me.z };
    window.seen = {
      me: { id: frame.me.id, x: frame.me.x, z: frame.me.z },
      others: frame.others.map((f) => ({ id: f.id, x: f.x, z: f.z })),
      monsters: frame.monsters.filter((m) => m.hp > 0).map((m) => ({ kind: m.kind, level: m.level })),
      dungeon: frame.dungeon ?? null,
    };
  };
};
const seen = (page) => page.evaluate(() => window.seen);

const onMap = async (page, title) => {
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
const inRoom = (page, name, timeout = TIMEOUT_MS) =>
  page.waitForFunction((starts) => document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label")?.startsWith(starts), name, { timeout }).then(() => true, () => false);
const clickMiddle = async (page, locator) => {
  const box = await locator.first().boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const byPad = async (page, to, there) => {
  const pad = page.getByRole("button", { name: `Go to ${to}`, exact: true });
  await pad.first().waitFor({ state: "attached" });
  for (let tries = 1; tries <= TAP_TRIES; tries++) {
    await clickMiddle(page, pad);
    if (await there(10_000)) return;
  }
  throw new Error(`tapping the way to ${to} ${TAP_TRIES} times went nowhere`);
};

const signIn = async (who) => {
  const email = person(who).email;
  console.log(`signed in as ${email}`);
  const context = await browser.newContext({ ...PINNED, viewport: LANDSCAPE_PHONE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  if (!(await shows(page.getByTestId("plains-minimap"), LANDED_MS))) {
    if (await inRoom(page, "Café", 3000)) {
      await page.getByTestId("world-title").click();
      await page.getByLabel("Go to the Garden", { exact: true }).first().click();
      if (!(await inRoom(page, "Garden"))) throw new Error("never got back to The Garden");
    }
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
  }
  await onMap(page, "The Plains 1");
  if ((await page.getByTestId("plains-party").count()) > 0) {
    await page.getByTestId("plains-party").click();
    await page.getByTestId("plains-party-leave").click();
    await page.getByTestId("plains-party").waitFor({ state: "detached" });
  }
  return page;
};

const openCardOf = async (page, id) => {
  for (let tries = 1; tries <= TAP_TRIES; tries++) {
    const at = (await seen(page)).others.findIndex((f) => f.id === id);
    const tag = page.getByTestId("plains-other").nth(at).getByTestId(/plains-(fighter|mate)-tag/);
    if (at >= 0) await clickMiddle(page, tag);
    if (await shows(page.getByTestId("fighter-card"), 3000)) return;
  }
  throw new Error(`tapping ${id}'s name tag ${TAP_TRIES} times opened no card`);
};

const toCafe = async (page) => {
  await walkToGate(page, "plains1", "garden", "world-title");
  if (!(await inRoom(page, "Garden"))) throw new Error("never reached The Garden");
  await byPad(page, "The Café", (timeout) => inRoom(page, "Café", timeout));
};

const openCellar = async (page) => {
  const josh = page.getByLabel("Josh Quek, warrior trainer and keeper of The Café Cellar", { exact: true });
  await josh.first().waitFor({ state: "attached" });
  for (let tries = 1; tries <= TAP_TRIES && (await page.getByTestId("world-shop").count()) === 0; tries++) {
    await clickMiddle(page, josh);
    await shows(page.getByTestId("world-shop"), 3000);
  }
  await page.getByTestId("world-shop-tab-cellar").click();
  await page.getByTestId("temple-tab").waitFor();
};

const startButton = (page) => page.getByTestId("temple-start");
const canStart = async (page) => (await startButton(page).getAttribute("aria-disabled")) !== "true" && !(await startButton(page).isDisabled());

const leaveCellar = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-temple").click();
};

try {
  const leader = await signIn(CELLAR_LEADER);
  const friend = await signIn(CELLAR_FRIEND);

  const from = (await seen(friend)).me.x;
  await friend.keyboard.down("ArrowRight");
  await friend.waitForFunction((x) => window.seen.me.x > x + 5, from);
  await friend.keyboard.up("ArrowRight");
  const friendId = (await seen(friend)).me.id;
  await leader.waitForFunction((id) => window.seen.others.some((f) => f.id === id), friendId);
  await openCardOf(leader, friendId);
  await leader.getByTestId("fighter-card-party-invite").click();
  await leader.getByTestId("fighter-card-close").click();
  await friend.getByTestId("plains-party-accept").click();
  await leader.getByTestId(`plains-party-member-${friendId}`).waitFor();

  await toCafe(leader);
  await openCellar(leader);
  await expect(leader, "with the friend still on The Plains, Start run is off and says who is missing", shows(leader.getByTestId("temple-refusal").getByText("needs to be at The Café")).then(async (says) => says && !(await canStart(leader))));
  await shot(leader, "plains-cellar-friend-elsewhere");

  await toCafe(friend);
  await leader.waitForFunction(() => document.querySelector('[data-testid="temple-refusal"]')?.textContent === "");
  await shot(leader, "plains-cellar-start");
  await startButton(leader).click();
  await friend.getByTestId("temple-ready").waitFor();
  await friend.getByTestId("temple-ready-yes").click({ trial: true });
  await shot(friend, "plains-cellar-ready");
  await friend.getByTestId("temple-ready-yes").click();
  await Promise.all([onMap(leader, "The Café Cellar"), onMap(friend, "The Café Cellar")]);
  await Promise.all([leader, friend].map((page) => page.getByTestId("temple-hud").waitFor()));
  await expect(leader, "both are in the same cellar", leader.waitForFunction((id) => window.seen.others.some((f) => f.id === id), friendId).then(() => true, () => false));
  await expect(leader, "the first room's monsters come at the party's average level", leader.waitForFunction(() => window.seen.dungeon?.stage === "chamber" && window.seen.monsters.length > 0 && window.seen.monsters.every((m) => m.level === 15)).then(() => true, () => false));
  await expect(leader, "the counter says Room 1 of 2", shows(leader.getByTestId("temple-hud").getByText("Room 1 of 2")));
  await shot(leader, "plains-cellar-room-1");

  await leaveCellar(friend);
  await expect(friend, "leaving goes back to The Café", inRoom(friend, "Café"));
  await leaveCellar(leader);
  await expect(leader, "the leader is back at The Café too", inRoom(leader, "Café"));
  await expect(leader, "the ready card doesn't come back at The Café", (await leader.getByTestId("temple-ready").count()) === 0);
  await leader.getByTestId("world-me").waitFor();
  await shot(leader, "plains-cellar-back");
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await shot(page, `plains-cellar-failed-${i + 1}`).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains cellar: a party made on The Plains 1 walks to The Café, starts a run from Josh Quek, goes down together, meets the first room at its average level, and leaves for The Café." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
