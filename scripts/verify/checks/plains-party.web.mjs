#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { PARTY_PEOPLE, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-party";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const [LEADER, INVITED, ASKER] = PARTY_PEOPLE;

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const traceFrames = () => {
  window.partySeen = { me: null, others: [] };
  window.plainsTrace = (frame) => {
    window.partySeen = { me: { id: frame.me.id, x: frame.me.x, z: frame.me.z, party: frame.me.party ?? null }, others: frame.others.map((f) => ({ id: f.id, party: f.party ?? null })) };
  };
};

const intoPlains = async (email) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) === 0) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.partySeen.me !== null);
  return page;
};

const idOf = (page) => page.evaluate(() => window.partySeen.me.id);

const leaveAnyParty = async (page) => {
  if ((await page.getByTestId("plains-party").count()) === 0) return;
  await page.getByTestId("plains-party").click();
  await page.getByTestId("plains-party-leave").click();
  await page.getByTestId("plains-party").waitFor({ state: "detached" });
};

const walkBy = async (page, key, axis, distance) => {
  const from = await page.evaluate((axis) => window.partySeen.me[axis], axis);
  await page.keyboard.down(key);
  const walked = await page.waitForFunction(({ axis, from, distance }) => Math.abs(window.partySeen.me[axis] - from) >= distance, { axis, from, distance }, { timeout: 8000 }).then(() => true, () => false);
  await page.keyboard.up(key);
  if (!walked) console.log(`walking ${key} stopped short: ${axis} went from ${from} to ${await page.evaluate((axis) => window.partySeen.me[axis], axis)}`);
};

/** The signpost's quests, opened by a tap or a walk past its board, cover the name tags (#895's CI run): close them. */
const closeQuests = async (page) => {
  if (!(await page.getByTestId("quest-card").isVisible())) return;
  await page.getByTestId("quest-card-close").click();
  await page.getByTestId("quest-card").waitFor({ state: "detached" });
};

const tapTagOf = async (page, id) => {
  for (let tries = 1; ; tries += 1) {
    await closeQuests(page);
    const index = await page.waitForFunction((id) => {
      const at = window.partySeen.others.findIndex((f) => f.id === id);
      return at >= 0 && document.querySelectorAll('[data-testid="plains-other"]').length > at ? { at } : null;
    }, id);
    const tag = page.getByTestId("plains-other").nth((await index.jsonValue()).at).getByTestId(/plains-(fighter|mate)-tag/);
    const box = await tag.boundingBox();
    if (!box) throw new Error(`no name tag drawn for ${id}`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const opened = await page.getByTestId("fighter-card").waitFor({ timeout: 3000 }).then(() => true, () => false);
    if (opened) return;
    const under = await page.evaluate(({ x, y }) => {
      const ids = [];
      for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) if (el.dataset?.testid) ids.push(el.dataset.testid);
      return ids.join(" < ");
    }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    console.log(`tap ${tries} on ${id}'s tag at ${Math.round(box.x)},${Math.round(box.y)} opened no card; under it: ${under || "nothing with a test id"}`);
    if (tries === 5) throw new Error(`tapping ${id}'s name tag five times opened no card`);
  }
};

const membersShown = (page, count) =>
  page.waitForFunction((count) => document.querySelectorAll('[data-testid^="plains-party-member-"]').length === count, count).then(
    () => true,
    () => false
  );

try {
  const leader = await intoPlains(person(LEADER).email);
  const invited = await intoPlains(person(INVITED).email);
  const asker = await intoPlains(person(ASKER).email);
  for (const page of [leader, invited, asker]) await leaveAnyParty(page);
  const [leaderId, invitedId, askerId] = await Promise.all([leader, invited, asker].map(idOf));
  console.log(`leader ${leaderId}, invited ${invitedId}, asker ${askerId}`);

  await walkBy(leader, "d", "x", 4);
  await walkBy(leader, "s", "z", 1);
  await walkBy(invited, "d", "x", 2.5);
  await walkBy(invited, "s", "z", 2.5);
  await walkBy(asker, "d", "x", 1.2);
  await walkBy(asker, "s", "z", 1);

  await tapTagOf(leader, invitedId);
  await leader.getByTestId("fighter-card-party-invite").click();
  await leader.getByTestId("fighter-card-party-asked").waitFor();
  await leader.getByTestId("fighter-card-close").click();
  await invited.getByTestId("plains-party-ask").waitFor();
  await invited.screenshot({ path: `${OUT}/plains-party-invite.png` });
  await invited.getByTestId("plains-party-accept").click();
  await expect(leader, "the leader's party panel shows two members", membersShown(leader, 2));
  await expect(invited, "the invited player's party panel shows two members", membersShown(invited, 2));
  await expect(leader, "the leader is marked on the panel", leader.getByTestId(`plains-party-member-${leaderId}`).getByTestId("plains-party-leader").waitFor().then(() => true, () => false));
  await expect(leader, "the leader sees the teammate's name tag in party colours", leader.getByTestId("plains-mate-tag").first().waitFor().then(() => true, () => false));
  await leader.screenshot({ path: `${OUT}/plains-party-two.png` });

  await tapTagOf(asker, leaderId);
  await asker.getByTestId("fighter-card-party-join").click();
  await asker.getByTestId("fighter-card-close").click();
  await leader.getByTestId("plains-party-ask").waitFor();
  await leader.screenshot({ path: `${OUT}/plains-party-ask-to-join.png` });
  await leader.getByTestId("plains-party-accept").click();
  await expect(asker, "asking to join puts the asker in the party", membersShown(asker, 3));
  await expect(invited, "everyone sees the third member", membersShown(invited, 3));
  await asker.screenshot({ path: `${OUT}/plains-party-three.png` });

  await leader.getByTestId("plains-party").click();
  await leader.getByTestId("plains-party-card").waitFor();
  await leader.screenshot({ path: `${OUT}/plains-party-card.png` });
  await expect(invited, "only the leader can kick", (async () => {
    await invited.getByTestId("plains-party").click();
    await invited.getByTestId("plains-party-card").waitFor();
    const kicks = await invited.locator('[data-testid^="plains-party-kick-"]').count();
    await invited.getByTestId("plains-party-close").click();
    return kicks === 0;
  })());
  await leader.getByTestId(`plains-party-kick-${askerId}`).click();
  await expect(asker, "the kicked player's party panel goes", asker.getByTestId("plains-party").waitFor({ state: "detached" }).then(() => true, () => false));
  await expect(leader, "the party is back to two after the kick", membersShown(leader, 2));
  await leader.getByTestId("plains-party-close").click();
  await leader.screenshot({ path: `${OUT}/plains-party-kicked.png` });

  await invited.getByTestId("plains-party").click();
  await invited.getByTestId("plains-party-leave").click();
  await expect(invited, "leaving takes the panel away", invited.getByTestId("plains-party").waitFor({ state: "detached" }).then(() => true, () => false));
  await expect(leader, "a party of one disbands", leader.getByTestId("plains-party").waitFor({ state: "detached" }).then(() => true, () => false));
  await expect(leader, "no name tag stays in party colours", leader.waitForFunction(() => document.querySelectorAll('[data-testid="plains-mate-tag"]').length === 0).then(() => true, async () => {
    console.log(`leader still sees mates: ${JSON.stringify(await leader.evaluate(() => window.partySeen))}`);
    return false;
  }));
  await leader.screenshot({ path: `${OUT}/plains-party-left.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-party-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains party: an invite and an ask to join both make a party, the leader kicks, and leaving a party of two disbands it." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
