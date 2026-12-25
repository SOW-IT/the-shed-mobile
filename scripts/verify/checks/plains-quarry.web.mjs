#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, QUARRY_FRIEND, QUARRY_LEADER } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-quarry";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const LANDSCAPE_PHONE = { width: 844, height: 390 };
const TAP_TRIES = 5;

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const failures = [];
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await shot(page, `failed-${failures.length}`);
  }
};
const shows = (locator, timeout = 15_000) => locator.first().waitFor({ state: "attached", timeout }).then(() => true, () => false);

const traceFrames = () => {
  window.seen = { now: 0, me: null, others: [], monsters: [], dungeon: null };
  window.plainsTrace = (frame) => {
    const fighter = (f) => ({ id: f.id, x: f.x, z: f.z, hp: f.hp, dead: !!f.dead });
    window.seen = {
      now: frame.now,
      me: fighter(frame.me),
      others: frame.others.map(fighter),
      monsters: frame.monsters.filter((m) => m.hp > 0).map((m) => ({ kind: m.kind, level: m.level })),
      dungeon: frame.dungeon ?? null,
    };
  };
};
const seen = (page) => page.evaluate(() => window.seen);

const inPlace = async (page, title) => {
  await page.getByTestId("plains-minimap").getByText(title, { exact: true }).waitFor();
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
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
  await inPlace(page, "The Lantern Camp");
  if ((await page.getByTestId("plains-party").count()) > 0) {
    await page.getByTestId("plains-party").click();
    await page.getByTestId("plains-party-leave").click();
    await page.getByTestId("plains-party").waitFor({ state: "detached" });
  }
  return page;
};

const step = async (page, keys, ms) => {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await seen(page)).now + ms);
  for (const key of keys) await page.keyboard.up(key);
};

const openCardOf = async (page, id) => {
  for (let tries = 1; tries <= TAP_TRIES; tries++) {
    const at = (await seen(page)).others.findIndex((f) => f.id === id);
    const box = at < 0 ? null : await page.getByTestId("plains-other").nth(at).getByTestId(/plains-(fighter|mate)-tag/).boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    if (await shows(page.getByTestId("fighter-card"), 3000)) return;
  }
  throw new Error(`tapping ${id}'s name tag ${TAP_TRIES} times opened no card`);
};

const openQuarry = async (page) => {
  for (let tries = 1; tries <= TAP_TRIES && (await page.getByTestId("world-shop").count()) === 0; tries++) {
    const box = await page.getByTestId("plains-keeper-body-wilfred-camp").boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await shows(page.getByTestId("world-shop"), 3000);
  }
  await page.getByTestId("world-shop-tab-quarry").click();
  await page.getByTestId("temple-tab").waitFor();
};

const closeShop = async (page) => {
  await page.keyboard.press("Escape");
  await page.getByTestId("world-shop").waitFor({ state: "detached" });
};

const startButton = (page) => page.getByTestId("temple-start");
const canStart = async (page) => (await startButton(page).getAttribute("aria-disabled")) !== "true" && !(await startButton(page).isDisabled());

const leaveQuarry = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-temple").waitFor();
  return page.getByTestId("plains-leave-temple");
};

try {
  const leader = await signIn(QUARRY_LEADER);
  const friend = await signIn(QUARRY_FRIEND);

  await openQuarry(leader);
  await expect(leader, "with no party, Start run is off and says why", (async () => !(await canStart(leader)) && ((await leader.getByTestId("temple-refusal").textContent()) ?? "").length > 0)());
  await expect(leader, "the day's first win pays in full", shows(leader.getByTestId("temple-reward-full")));
  await shot(leader, "plains-quarry-no-party");
  await closeShop(leader);

  await step(friend, ["ArrowRight"], 900);
  await friend.waitForFunction(() => window.seen.others.length > 0);
  await leader.waitForFunction(() => window.seen.others.length > 0);
  const friendId = (await seen(friend)).me.id;
  await openCardOf(leader, friendId);
  await leader.getByTestId("fighter-card-party-invite").click();
  await leader.getByTestId("fighter-card-close").click();
  await friend.getByTestId("plains-party-accept").click();
  await leader.getByTestId(`plains-party-member-${friendId}`).waitFor();

  await openQuarry(leader);
  await leader.waitForFunction(() => document.querySelector('[data-testid="temple-refusal"]')?.textContent === "");
  await shot(leader, "plains-quarry-start");
  await startButton(leader).click();
  await friend.getByTestId("temple-ready").waitFor();
  await friend.getByTestId("temple-ready-yes").click({ trial: true });
  await shot(friend, "plains-quarry-ready");
  await friend.getByTestId("temple-ready-yes").click();
  await Promise.all([inPlace(leader, "The Dark Quarry"), inPlace(friend, "The Dark Quarry")]);
  await Promise.all([leader, friend].map((page) => page.getByTestId("temple-hud").waitFor()));
  await expect(leader, "both are in the same quarry", leader.waitForFunction((id) => window.seen.others.some((f) => f.id === id), friendId).then(() => true, () => false));
  await shot(leader, "plains-quarry-gather");
  await expect(leader, "the first room's monsters come at the party's average level", leader.waitForFunction(() => window.seen.dungeon?.stage === "chamber" && window.seen.monsters.length > 0 && window.seen.monsters.every((m) => m.level === 55 && ["glow-worm", "pale-newt"].includes(m.kind))).then(() => true, () => false));
  await expect(leader, "the counter says Room 1 of 3", shows(leader.getByTestId("temple-hud").getByText("Room 1 of 3")));
  await shot(leader, "plains-quarry-room-1");

  const back = await leaveQuarry(friend);
  await shot(friend, "plains-quarry-leave");
  await back.click();
  await inPlace(friend, "The Lantern Camp");
  await (await leaveQuarry(leader)).click();
  await inPlace(leader, "The Lantern Camp");
  await expect(leader, "the ready card doesn't come back at The Lantern Camp", (await leader.getByTestId("temple-ready").count()) === 0);
  await shot(leader, "plains-quarry-back");
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await shot(page, `plains-quarry-failed-${i + 1}`).catch(() => {});
} finally {
  for (const context of browser.contexts())
    for (const page of context.pages())
      if (await page.getByTestId("plains-minimap").getByText("The Dark Quarry", { exact: true }).count().catch(() => 0)) await leaveQuarry(page).then((back) => back.click()).then(() => inPlace(page, "The Lantern Camp")).catch(() => {});
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains quarry: a party of two starts from Wilfred Teh at The Lantern Camp, goes in together, meets the first room at its average level, and leaves for The Lantern Camp." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
