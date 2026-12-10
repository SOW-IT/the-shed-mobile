#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, SKILLS_MAXED } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-skill-cancel";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const OFF_BY = 90;
const HOLD_MS = 900;
const SETTLE_MS = 800;
const AWAY_UNITS = 4;
const SKILL_IDS = { Blink: "blink", "Group Heal": "groupheal" };
const CANCEL_FILL = "rgba(214, 40, 40, 0.8)";

mkdirSync(OUT, { recursive: true });
const email = person(SKILLS_MAXED).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const traceFrames = () => {
  window.cancelSeen = { now: 0, charging: null, readyAt: {}, x: null };
  window.plainsTrace = (frame) => {
    window.cancelSeen = { now: frame.now, charging: frame.skills.charging, readyAt: { ...frame.skills.readyAt }, x: frame.me.x };
  };
};

const seenNow = (page) => page.evaluate(() => window.cancelSeen.now);
const framesFor = (page, ms) => seenNow(page).then((from) => page.waitForFunction(({ start, wait }) => window.cancelSeen.now - start >= wait, { start: from, wait: ms }));
const cooling = (page, name) => page.evaluate((skill) => (window.cancelSeen.readyAt[skill] ?? 0) > window.cancelSeen.now, SKILL_IDS[name]);
const chargedFor = (page, ms) => page.waitForFunction((wait) => window.cancelSeen.charging !== null && window.cancelSeen.now - window.cancelSeen.charging >= wait, ms);

const ringOf = (page, name) =>
  page
    .waitForFunction((skill) => {
      const box = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => (el.getAttribute("aria-label") ?? "").startsWith(`${skill},`));
      return box ? box.getAttribute("data-testid") : null;
    }, name)
    .then((handle) => handle.jsonValue(), () => null);

const labelOf = (page, testId) => page.evaluate((id) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-label") ?? null, testId);

const showsRed = (page, testId) =>
  page.evaluate(
    ({ id, fill }) => {
      const box = document.querySelector(`[data-testid="${id}"]`);
      if (!box) return false;
      return [box, ...box.querySelectorAll("*")].some((node) => getComputedStyle(node).backgroundColor === fill);
    },
    { id: testId, fill: CANCEL_FILL }
  );

const middleOf = async (page, testId) => {
  const box = await page.getByTestId(testId).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const toThePlains = async (page) => {
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) === 0) {
    await page.getByTestId("world-map-open").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  // You arrive beside the Garden's portal, and a snail's bump onto its pad takes you back to the Garden mid-check
  // (CI on #859: the Group Heal hold then never started). Walk well clear of it first.
  await page.waitForFunction(() => window.cancelSeen.x !== null);
  const from = await page.evaluate(() => window.cancelSeen.x);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction(({ from, away }) => window.cancelSeen.x - from > away, { from, away: AWAY_UNITS }).finally(() => page.keyboard.up("ArrowRight"));
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await toThePlains(page);

  const blink = await ringOf(page, "Blink");
  const heal = await ringOf(page, "Group Heal");
  await expect(page, "a ring holds Blink", blink !== null);
  await expect(page, "a ring holds Group Heal", heal !== null);
  await page.waitForFunction((id) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-label") === "Blink, ready", blink);
  await page.waitForFunction((id) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-label") === "Group Heal, ready", heal);

  const at = await middleOf(page, blink);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x - OFF_BY, at.y, { steps: 6 });
  await page.screenshot({ path: `${OUT}/plains-skill-cancel-tap-off.png` });
  await expect(page, "Blink's ring turns red with the finger off it", showsRed(page, blink));
  await page.mouse.up();
  await framesFor(page, SETTLE_MS);
  await expect(page, `letting go off Blink's ring casts nothing (${await labelOf(page, blink)})`, !(await cooling(page, "Blink")) && (await labelOf(page, blink)) === "Blink, ready");
  await expect(page, "Blink's ring is no longer red once let go", !(await showsRed(page, blink)));

  const healAt = await middleOf(page, heal);
  await page.mouse.move(healAt.x, healAt.y);
  await page.mouse.down();
  await chargedFor(page, HOLD_MS);
  await page.mouse.move(healAt.x - OFF_BY, healAt.y, { steps: 6 });
  await page.screenshot({ path: `${OUT}/plains-skill-cancel-hold-off.png` });
  await expect(page, "Group Heal's ring turns red with the finger off it mid-charge", showsRed(page, heal));
  await page.mouse.move(healAt.x, healAt.y, { steps: 6 });
  await expect(page, "sliding back onto Group Heal's ring clears the red", !(await showsRed(page, heal)));
  await page.mouse.move(healAt.x - OFF_BY, healAt.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(() => window.cancelSeen.charging === null);
  await framesFor(page, SETTLE_MS);
  await expect(page, `letting go off Group Heal's ring heals nothing and spends no cooldown (${await labelOf(page, heal)})`, !(await cooling(page, "Group Heal")) && (await labelOf(page, heal)) === "Group Heal, ready");

  const attack = await middleOf(page, "plains-attack");
  await page.mouse.move(attack.x, attack.y);
  await page.mouse.down();
  await page.mouse.move(attack.x - OFF_BY - 30, attack.y, { steps: 6 });
  await page.screenshot({ path: `${OUT}/plains-skill-cancel-attack-off.png` });
  await expect(page, "the attack button turns red with the finger off it", showsRed(page, "plains-attack"));
  await page.mouse.up();
  await expect(page, "the attack button is no longer red once let go", !(await showsRed(page, "plains-attack")));

  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await framesFor(page, SETTLE_MS);
  await expect(page, "Blink waits for the finger to lift", !(await cooling(page, "Blink")));
  await page.mouse.up();
  await page.waitForFunction((id) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-label") === "Blink, cooling down", blink);
  await expect(page, "the traced frame sees Blink's cooldown, so its absence above meant nothing was cast", cooling(page, "Blink"));

  await page.mouse.move(healAt.x, healAt.y);
  await page.mouse.down();
  await chargedFor(page, HOLD_MS);
  await page.mouse.up();
  await page.waitForFunction((id) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-label") === "Group Heal, cooling down", heal);
  await page.screenshot({ path: `${OUT}/plains-skill-cancel-cast.png` });

  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  await toThePlains(page);
  await page.waitForFunction((id) => (document.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-label") ?? "").startsWith("Group Heal,"), heal);
  const back = await labelOf(page, heal);
  await page.screenshot({ path: `${OUT}/plains-skill-cancel-back.png` });
  await expect(page, `Group Heal is still cooling down after the Garden and back (${back})`, back === "Group Heal, cooling down");
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-skill-cancel-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains skill cancel: a ring or the attack button turns red off it, letting go there casts nothing, and a cooldown carries through the Garden." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
