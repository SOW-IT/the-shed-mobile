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
// How far each fighter steps off The Plains 1's arrival spot, away from the Garden gate (intoPlains).
const OFF_THE_GATE = 3;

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

const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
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
  // Always from the Garden: CI runs this check three times on one backend, and a fighter picked up where the run
  // before left it (in The Plains 1, or sent home and napping) didn't move, and its teammates never saw it (run
  // 48706099350, 11 Dec 2026).
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.partySeen.me !== null);
  // Off the arrival spot, away from the gate back to the Garden: that spot is 1.7 from the gate, whose pad reaches
  // 0.8, and a snail's bump knocks a fighter 1 back. A fighter left standing there while the others came in was
  // bumped onto the pad and taken home 1.5 s later, and its teammates waited a minute for it (both locally, at
  // (-10.25, 6.92), and on CI, runs 48734831884 and 48749878866, 11 Dec 2026).
  await walkBy(page, "d", "x", OFF_THE_GATE);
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

// A spot on the fighter's name tag where a tap reaches the field, or null when something drawn over the field
// covers all of it. The tag itself takes no touches (pointerEvents "none" in FighterArt.tsx): the field
// (testID "plains") finds the fighter under the tap. The Plains 1's signpost quest card sits over a fighter standing
// behind it, and took every tap on the tag's middle (run 48394256767, 9 Dec 2026; 5 branches in 4 days).
const openSpotOn = (page, box) =>
  page.evaluate((box) => {
    for (const along of [0.5, 0.3, 0.7, 0.15, 0.85]) {
      const spot = { x: box.x + box.width * along, y: box.y + box.height / 2 };
      const owner = document.elementFromPoint(spot.x, spot.y)?.closest("[data-testid]");
      if (owner?.getAttribute("data-testid") === "plains") return spot;
    }
    return null;
  }, box);

/** Taps `id`'s name tag on `page` until their card opens. When the tag is covered, `target` (their own page) steps aside. */
const tapTagOf = async (page, id, target) => {
  for (let tries = 1; ; tries += 1) {
    const index = await page.waitForFunction((id) => {
      const at = window.partySeen.others.findIndex((f) => f.id === id);
      return at >= 0 && document.querySelectorAll('[data-testid="plains-other"]').length > at ? { at } : null;
    }, id);
    const { at } = await index.jsonValue();
    const tag = page.getByTestId("plains-other").nth(at).getByTestId(/plains-(fighter|mate)-tag/);
    const box = await tag.boundingBox();
    if (!box) throw new Error(`no name tag drawn for ${id}`);
    const spot = await openSpotOn(page, box);
    const tap = spot ?? { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (spot) {
      await page.mouse.click(tap.x, tap.y);
      if (await page.getByTestId("fighter-card").waitFor({ timeout: 3000 }).then(() => true, () => false)) return;
    }
    const under = await page.evaluate(({ x, y }) => {
      const ids = [];
      for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) if (el.dataset?.testid) ids.push(el.dataset.testid);
      return ids.join(" < ");
    }, tap);
    console.log(`tap ${tries} on ${id}'s tag at ${Math.round(tap.x)},${Math.round(tap.y)} ${spot ? "opened no card" : "is covered, so not tapped"}; under it: ${under || "nothing with a test id"}`);
    if (tries === 5) throw new Error(`tapping ${id}'s name tag five times opened no card`);
    // Out from under whatever covers the tag: a step along the path, then one across it.
    if (!spot) await (tries % 2 === 1 ? walkBy(target, "d", "x", 2) : walkBy(target, "s", "z", 1.5));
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

  await tapTagOf(leader, invitedId, invited);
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

  await tapTagOf(asker, leaderId, leader);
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
  // End back in the Garden, so the next check on this backend (or this one's next run) starts from there.
  for (const context of browser.contexts())
    for (const page of context.pages())
      if ((await page.getByTestId("plains-me").count().catch(() => 0)) > 0) await backToGarden(page).catch(() => {});
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains party: an invite and an ask to join both make a party, the leader kicks, and leaving a party of two disbands it." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
