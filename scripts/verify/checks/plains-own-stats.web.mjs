#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { person, SKILLS_CLASSED } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-own-stats";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const VIEWPORT = { width: 430, height: 900 };
const LEVEL = "Lv. 16";
const CLASS = "Warrior";
const SKILLS = ["cleave", "rush"];
const TRIES = 5;

mkdirSync(OUT, { recursive: true });
const email = person(SKILLS_CLASSED).email;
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
  window.ownSeen = null;
  window.plainsTrace = (frame) => {
    window.ownSeen = { id: frame.me.id, lockedOn: frame.me.lockedOn ?? null, monsters: frame.monsters.length };
  };
};

const seen = (page) => page.evaluate(() => window.ownSeen);

const plainsScale = (height) => Math.max(44, Math.min(84, height / 6.5));

const cardSays = async (page, how) => {
  const card = page.getByTestId("fighter-card");
  await card.waitFor();
  const said = {
    name: await card.getByTestId("fighter-card-name").innerText(),
    level: await card.getByTestId("fighter-card-level").innerText(),
    job: (await card.getByTestId("fighter-card-job").count()) ? await card.getByTestId("fighter-card-job").innerText() : null,
    exp: (await card.getByTestId("fighter-card-exp").count()) ? await card.getByTestId("fighter-card-exp").getAttribute("aria-label") : null,
    profile: await card.getByTestId("fighter-card-profile").count(),
  };
  console.log(`${how}: ${JSON.stringify(said)}`);
  await expect(page, `${how}: the card shows ${LEVEL} (got ${said.level})`, said.level === LEVEL);
  await expect(page, `${how}: the card names the class ${CLASS} (got ${said.job})`, said.job === CLASS);
  await expect(page, `${how}: your own card shows your EXP to the next level (got ${said.exp})`, /^\d+ of \d+ EXP$/.test(said.exp ?? ""));
  await expect(page, `${how}: your own card has no Profile button`, said.profile === 0);
  await card.getByTestId(`fighter-card-skill-${SKILLS[0]}`).waitFor({ timeout: 15_000 });
  for (const skill of SKILLS) await expect(page, `${how}: the card lists ${skill}`, (await card.getByTestId(`fighter-card-skill-${skill}`).count()) === 1);
  return said;
};

const closeCard = async (page) => {
  await page.getByTestId("fighter-card-close").click();
  await page.getByTestId("fighter-card").waitFor({ state: "detached" });
};

const lockAMonster = async (page) => {
  for (let tries = 1; tries <= TRIES; tries += 1) {
    await page.getByTestId("plains-monster").first().waitFor({ state: "attached" });
    const feet = (await Promise.all((await page.getByTestId("plains-monster").all()).map((monster) => monster.boundingBox()))).filter((foot) => foot && foot.x > 40 && foot.x < VIEWPORT.width - 40 && foot.y > 120 && foot.y < VIEWPORT.height - 160);
    const middle = { x: VIEWPORT.width / 2, y: VIEWPORT.height / 2 };
    const foot = feet.sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y))[0];
    console.log(`tap ${tries}: ${feet.length} monster(s) well inside the screen`);
    if (foot) await page.mouse.click(foot.x, foot.y - 10);
    else await page.waitForTimeout(1000);
    const locked = await page.waitForFunction(() => window.ownSeen?.lockedOn !== null && window.ownSeen?.lockedOn !== undefined, null, { timeout: 3000 }).then(() => true, () => false);
    if (locked) return (await seen(page)).lockedOn;
    console.log(`tap ${tries} on a monster locked nothing`);
  }
  throw new Error(`${TRIES} taps on monsters locked none`);
};

const tapMe = async (page) => {
  const stage = await page.getByTestId("plains").boundingBox();
  const k = plainsScale(stage.height);
  for (let tries = 1; tries <= TRIES; tries += 1) {
    const before = (await seen(page)).lockedOn;
    const foot = await page.getByTestId("plains-me").boundingBox();
    await page.mouse.click(foot.x, foot.y - 0.75 * k);
    const opened = await page.getByTestId("fighter-card").waitFor({ timeout: 3000 }).then(() => true, () => false);
    if (opened) return before;
    console.log(`tap ${tries} on yourself opened no card (lock ${before} to ${(await seen(page)).lockedOn}): a monster in front of you takes the tap`);
  }
  throw new Error(`${TRIES} taps on yourself opened no card`);
};

try {
  const context = await browser.newContext({ ...PINNED, viewport: VIEWPORT, deviceScaleFactor: 2 });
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
  await page.waitForFunction(() => window.ownSeen !== null);

  const chip = page.getByRole("button", { name: /^Your stats/ });
  const chipBox = await chip.boundingBox();
  console.log(`level chip target: ${Math.round(chipBox.width)}x${Math.round(chipBox.height)}, read as "${await chip.getAttribute("aria-label")}"`);
  await expect(page, `the level chip is at least 44 by 44 to tap (got ${Math.round(chipBox.width)}x${Math.round(chipBox.height)})`, chipBox.width >= 44 && chipBox.height >= 44);
  await expect(page, `the chip reads as your stats at ${LEVEL}`, (await chip.getAttribute("aria-label")) === `Your stats, level ${LEVEL.slice(4)}`);
  await chip.click();
  await cardSays(page, "from the chip");
  await page.screenshot({ path: `${OUT}/plains-own-stats-chip.png` });
  await page.getByTestId("fighter-card").screenshot({ path: `${OUT}/plains-own-stats-card.png` });
  await closeCard(page);

  const locked = await lockAMonster(page);
  console.log(`locked on to monster ${locked}`);
  const lockBefore = await tapMe(page);
  await cardSays(page, "from tapping yourself");
  const lockAfter = (await seen(page)).lockedOn;
  await expect(page, `tapping yourself keeps the lock (was ${lockBefore}, now ${lockAfter})`, lockBefore !== null && lockAfter === lockBefore);
  await page.screenshot({ path: `${OUT}/plains-own-stats-tap.png` });
  await closeCard(page);

  await page.keyboard.press("c");
  await cardSays(page, "from the C key");
  await page.keyboard.press("c");
  await expect(page, "C again closes your card", page.getByTestId("fighter-card").waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false));

  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-own-stats-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? `Plains own stats: the level chip, a tap on yourself and C each opened your own card at ${LEVEL} ${CLASS} with your EXP, and the tap kept your lock.` : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
