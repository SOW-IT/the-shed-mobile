#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { keysToward } from "../../lib/plainsWalkToGate.mjs";
import { person, TEMPLE_FRIEND, TEMPLE_LEADER } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-temple";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const LANDSCAPE_PHONE = { width: 844, height: 390 };
const STEP_MS = 150;
const DRINK_BELOW_HP = 250;
const FALL_WITHIN_MS = 90_000;
const REVIVE_WITHIN_MS = 40_000;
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
      monsters: frame.monsters.filter((m) => m.hp > 0).map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z })),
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
  await inPlace(page, "The Outpost");
  if ((await page.getByTestId("plains-party").count()) > 0) {
    await page.getByTestId("plains-party").click();
    await page.getByTestId("plains-party-leave").click();
    await page.getByTestId("plains-party").waitFor({ state: "detached" });
  }
  return page;
};

const step = async (page, keys, ms = STEP_MS) => {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction((at) => window.seen.now >= at, (await seen(page)).now + ms);
  for (const key of keys) await page.keyboard.up(key);
};

const walkUntil = async (page, near, target, ms) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const now = await seen(page);
    const to = target(now);
    if (!to || now.me.dead) return false;
    if (Math.hypot(to.x - now.me.x, to.z - now.me.z) <= near) return true;
    await step(page, keysToward(now.me, to));
  }
  return false;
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

const openTemple = async (page) => {
  for (let tries = 1; tries <= TAP_TRIES && (await page.getByTestId("world-shop").count()) === 0; tries++) {
    const box = await page.getByTestId("plains-keeper-body-danielkim").boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await shows(page.getByTestId("world-shop"), 3000);
  }
  await page.getByTestId("world-shop-tab-temple").click();
  await page.getByTestId("temple-tab").waitFor();
};

const closeShop = async (page) => {
  await page.keyboard.press("Escape");
  await page.getByTestId("world-shop").waitFor({ state: "detached" });
};

const startButton = (page) => page.getByTestId("temple-start");
const canStart = async (page) => (await startButton(page).getAttribute("aria-disabled")) !== "true" && !(await startButton(page).isDisabled());

const leaveTemple = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-temple").waitFor();
  return page.getByTestId("plains-leave-temple");
};

try {
  const [leader, friend] = await Promise.all([signIn(TEMPLE_LEADER), signIn(TEMPLE_FRIEND)]);

  await openTemple(leader);
  await expect(leader, "with no party, Start run is off and says why", (async () => !(await canStart(leader)) && ((await leader.getByTestId("temple-refusal").textContent()) ?? "").length > 0)());
  await expect(leader, "the day's first win pays in full", shows(leader.getByTestId("temple-reward-full")));
  await shot(leader, "plains-temple-no-party");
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

  await openTemple(friend);
  await expect(friend, "only the leader can start a run", canStart(friend).then((can) => !can));
  await closeShop(friend);

  await openTemple(leader);
  await leader.waitForFunction(() => document.querySelector('[data-testid="temple-refusal"]')?.textContent === "");
  await shot(leader, "plains-temple-start");
  await startButton(leader).click();
  await friend.getByTestId("temple-ready").waitFor();
  await step(friend, [], 600);
  await shot(friend, "plains-temple-ready");
  await friend.getByTestId("temple-not-now").click();
  await expect(leader, "Not now calls the run off for the leader too", shows(leader.getByTestId("temple-off")));
  await shot(leader, "plains-temple-called-off");

  if ((await leader.getByTestId("world-shop").count()) === 0) await openTemple(leader);
  await startButton(leader).click();
  await friend.getByTestId("temple-ready-yes").click();
  await Promise.all([inPlace(leader, "The Sunken Temple"), inPlace(friend, "The Sunken Temple")]);
  await Promise.all([leader, friend].map((page) => page.getByTestId("temple-hud").waitFor()));
  await expect(leader, "both are in the same temple", leader.waitForFunction((id) => window.seen.others.some((f) => f.id === id), friendId).then(() => true, () => false));
  await shot(leader, "plains-temple-gather");
  await expect(leader, "the first room's monsters come", leader.waitForFunction(() => window.seen.dungeon?.stage === "chamber" && window.seen.monsters.length > 0).then(() => true, () => false));
  await shot(leader, "plains-temple-room-1");

  const fellBy = Date.now() + FALL_WITHIN_MS;
  while (Date.now() < fellBy && !(await seen(friend)).me.dead) {
    const { me } = await seen(leader);
    if (me.hp < DRINK_BELOW_HP) await leader.keyboard.press("1");
    await walkUntil(friend, 0.4, ({ me: at, monsters }) => [...monsters].sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0], 1500);
  }
  await expect(friend, `the Lv. 30 Mage went down within ${FALL_WITHIN_MS / 1000} s`, shows(friend.getByTestId("temple-you-down")));
  await expect(friend, "going down in the temple shows no defeated card", (await friend.getByTestId("plains-defeated").count()) === 0);
  await shot(friend, "plains-temple-down");

  const upBy = Date.now() + REVIVE_WITHIN_MS;
  let filling = false;
  while (Date.now() < upBy && (await seen(friend)).me.dead) {
    const { me } = await seen(leader);
    if (me.dead) break;
    if (me.hp < DRINK_BELOW_HP) await leader.keyboard.press("1");
    const there = await walkUntil(leader, 0.6, ({ others }) => others.find((f) => f.id === friendId), 3000);
    if (there && !filling && (await shows(leader.getByTestId("temple-reviving"), 1500))) {
      filling = true;
      await shot(leader, "plains-temple-reviving");
    }
    await step(leader, []);
  }
  await expect(leader, "the ring filled under the fallen friend", filling);
  await expect(friend, "standing by them got the friend back up", friend.waitForFunction(() => !window.seen.me.dead, undefined, { timeout: 2000 }).then(() => true, () => false));

  const back = await leaveTemple(friend);
  await shot(friend, "plains-temple-leave");
  await back.click();
  await inPlace(friend, "The Outpost");
  await (await leaveTemple(leader)).click();
  await inPlace(leader, "The Outpost");
  await expect(leader, "the ready card doesn't come back at The Outpost", (await leader.getByTestId("temple-ready").count()) === 0);
  await shot(leader, "plains-temple-back");
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await shot(page, `plains-temple-failed-${i + 1}`).catch(() => {});
} finally {
  for (const context of browser.contexts())
    for (const page of context.pages())
      if (await page.getByTestId("plains-minimap").getByText("The Sunken Temple", { exact: true }).count().catch(() => 0)) await leaveTemple(page).then((back) => back.click()).then(() => inPlace(page, "The Outpost")).catch(() => {});
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains temple: a party of two starts from Daniel Kim, Not now calls it off, both ready goes in together, the friend falls, the leader gets them up, and both leave for The Outpost." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
