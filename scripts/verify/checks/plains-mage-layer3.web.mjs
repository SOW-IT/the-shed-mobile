#!/usr/bin/env node
// The Mage's layer 3 (docs/plains/plans/skills-layer3.md; shared/plainsMageLayer3.test.ts has the rules). Two seeded
// Lv. 45 Mages, each with all three of one side's layer 3s at rank 2:
//  - In the Skills window each upgrade's detail leads to its layer 3: theirs at rank 2, the other side's not on their
//    path; the layer 3's detail leads back. Claw Barrage's preview draws its gold fourth claw, Pyroblast's its big
//    ball and the burn's flames.
//  - Wilfred lists the Claw Mage's paths with their prices (50 for a layer 3, 100 for an upgrade with its layer 3),
//    and asks before switching one. The check cancels, so nothing is spent.
//  - In The Plains 1: Singularity opens its wormhole where the Mage left; Lifeward flashes and puts wings on the
//    Mage; Shock Step bursts where the Mage lands; Hallowed Ground aims, lands on the Mage and heals.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { LAYER3_CLAWS, LAYER3_COINS, LAYER3_PYROS, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-mage-layer3";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 900, height: 430 };
const WILFRED_VIEW = { width: 1280, height: 600 };
/** Where on Wilfred each tap goes, off his middle: a person in front of him covers some of him, seldom all. */
const WILFRED_TAPS = [{ x: 0, y: 0 }, { x: -12, y: 0 }, { x: 12, y: 0 }, { x: 0, y: -16 }];
// Further than this between two frames is a blink: a step or a bump goes nowhere near it, and the shortest blink
// here (Singularity's and Shock Step's 3.54 units at rank 1 since Blink's family went 30% less far on 20 Dec 2026) is well past it.
const JUMP_UNITS = 2.5;
// What Wilfred asks (PATH_RESET_COINS in shared/plainsJobs.ts): 50 coins a layer.
const LAYER3_PRICE = 50;
const UPGRADE_PRICE = 100;

mkdirSync(OUT, { recursive: true });
// Each run's heals leave its Mages higher, and leaving saves that, so a full Mage would be healed by nothing and fail
// the heal steps: each run (verify --repeat, CI's x3) takes the next seeded pair (CodeRabbit on #1013).
const RUNS = `${OUT}/.plains-mage-layer3-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= LAYER3_CLAWS.length) {
  console.log(`✘ run ${run + 1}: the seed has ${LAYER3_CLAWS.length} pairs of layer 3 Mages, one a run, and they've all been healed. Seed again for more runs.`);
  process.exit(1);
}
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

// Keeps what each frame drew: where the Mage stands, every zone and heal, and which test ids were ever in the page
// (a burst is gone again in under half a second).
const traceFrames = (jump) => {
  window.seen = { me: null, landed: null, zones: [], heals: [], ids: {}, charging: null, now: 0 };
  window.plainsTrace = (frame) => {
    const seen = window.seen;
    const was = seen.me;
    seen.me = { id: frame.me.id, x: frame.me.x, z: frame.me.z };
    if (was && !seen.landed && Math.hypot(seen.me.x - was.x, seen.me.z - was.z) > jump) seen.landed = { ...seen.me };
    seen.now = frame.now;
    seen.charging = frame.skills.charging;
    for (const effect of frame.effects) {
      if (effect.kind === "zone" && !seen.zones.some((zone) => zone.id === effect.id)) seen.zones.push({ id: effect.id, skill: effect.skill, x: effect.x, z: effect.z });
      if (effect.kind === "heal" && !effect.potion && !seen.heals.some((heal) => heal.id === effect.id)) seen.heals.push({ id: effect.id, fighter: effect.fighter, amount: effect.amount });
    }
    for (const id of ["plains-zone-singularity", "plains-zone-shockstep", "plains-zone-hallowedground", "plains-zone-lifeward", "plains-ward", "plains-sanctuary-aim"]) if (document.querySelector(`[data-testid="${id}"]`)) seen.ids[id] = true;
  };
};

const signIn = async (who) => {
  const context = await browser.newContext({ ...PINNED, viewport: WIDE, deviceScaleFactor: 2 });
  await context.addInitScript(traceFrames, JUMP_UNITS);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(who).email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) > 0) await backToGarden(page);
  return page;
};
const backToGarden = async (page) => {
  await page.getByTestId("plains-leave").click();
  await page.getByTestId("plains-leave-garden").click();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
/** Each upgrade and the layer 3 under it. */
const UNDER = { tripleclaw: "clawbarrage", fireball: "pyroblast", warp: "singularity", novastep: "shockstep", guardianlight: "lifeward", sanctuary: "hallowedground" };
/** The layer 3 node under an upgrade in the tree, shown without tapping anything: what it says, or null when there is none. */
const nodeUnder = async (page, upgrade) => {
  const node = page.getByTestId(`plains-skill-row-${UNDER[upgrade]}`);
  return (await node.waitFor({ timeout: 10_000 }).then(() => true, () => false)) ? node.getAttribute("aria-label") : null;
};
/** The Skills window: the layer 3s under the upgrades `taken` are at rank 2, those under `other` off their path. */
const readTree = async (page, who, taken, other) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-skills").click();
  await page.getByTestId("plains-skill-board").waitFor();
  for (const upgrade of taken) {
    const said = await nodeUnder(page, upgrade);
    await expect(page, `${who}'s tree shows ${UNDER[upgrade]} under ${upgrade} at rank 2 (got "${said}")`, said !== null && /, layer 3, rank 2 of 5$/.test(said));
  }
  for (const upgrade of other) {
    const said = await nodeUnder(page, upgrade);
    await expect(page, `${who}'s tree shows ${UNDER[upgrade]} under ${upgrade}, off their path (got "${said}")`, said !== null && /, layer 3, not on your path$/.test(said));
  }
};
/** Taps the layer 3 node under an upgrade and waits for the preview to draw `drawn` (each test id, at some frame). */
const previewDraws = async (page, upgrade, drawn) => {
  const skill = UNDER[upgrade];
  await page.getByTestId(`plains-skill-row-${skill}`).click();
  const preview = `plains-skill-preview-${skill}`;
  await page.getByTestId(preview).waitFor();
  for (const id of drawn) {
    const seen = await page.waitForFunction(({ preview, id }) => document.querySelector(`[data-testid="${preview}"] [data-testid="${id}"]`) !== null, { preview, id }, { timeout: 15_000, polling: 30 }).then(() => true, () => false);
    await expect(page, `${skill}'s preview draws ${id}`, seen);
  }
};
const closeSkills = (page) => page.getByTestId("plains-skills-close").click();
const intoPlains = async (page) => {
  await page.getByTestId("world-map-open").click();
  await page.getByTestId("world-map-spot-plains1").click();
  await page.getByTestId("teleport-yes").click();
  await page.getByTestId("plains-me").waitFor({ state: "attached" });
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.seen.me !== null);
};
/** Walks east, away from the map's west edge, and stops facing east: a blink goes the way the Mage faces. */
const walkEast = async (page) => {
  const from = await page.evaluate(() => window.seen.me.x);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction((from) => window.seen.me.x - from > 2, from, { timeout: 8000 });
  await page.keyboard.up("ArrowRight");
  await page.waitForFunction(() => {
    const was = window.stoodAt;
    window.stoodAt = { ...window.seen.me };
    return was !== undefined && was.x === window.seen.me.x && was.z === window.seen.me.z;
  }, undefined, { polling: 100 });
};
/** The key of the ring that holds `name`, once it is ready. */
const ringKey = (page, name) =>
  page.waitForFunction((label) => {
    const ring = [...document.querySelectorAll('[data-testid^="plains-skill-"]')].find((el) => el.getAttribute("aria-label") === label);
    return ring ? ring.getAttribute("data-testid").replace("plains-skill-", "") : null;
  }, `${name}, ready`, { timeout: 30_000 }).then((handle) => handle.jsonValue());
const zoneOf = (page, skill) => page.waitForFunction((skill) => window.seen.zones.find((zone) => zone.skill === skill) ?? null, skill, { timeout: 10_000 }).then((zone) => zone.jsonValue(), () => null);
const drew = (page, id) => page.waitForFunction((id) => window.seen.ids[id] === true, id, { timeout: 10_000 }).then(() => true, () => false);
const readyToBlink = (page) => page.evaluate(() => {
  window.seen.landed = null;
  return { ...window.seen.me };
});
const landingOf = (page) => page.waitForFunction(() => window.seen.landed, undefined, { timeout: 5000 }).then((me) => me.jsonValue(), () => null);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const myHeals = (page) => page.evaluate(() => window.seen.heals.filter((heal) => heal.fighter === window.seen.me.id).map((heal) => heal.amount));

/** Wilfred's Class tab, as a Mage sees it: their class, the paths to switch and the class reset. */
const openWilfred = async (page) => {
  // The seed's people past its named 41 join as "sweep.person322…", and that line widens the chat log over Wilfred at
  // 900 wide, where it took every tap (18 Dec 2026): a wider window puts him clear of it.
  await page.setViewportSize(WILFRED_VIEW);
  // Up to WILFRED_TAPS.length taps, each on another part of him: a card left by another check can take one, and so can
  // a person standing in front of him, whose profile then covers him (CI, 18 to 21 Dec 2026). Before each, both are put away.
  for (const [attempt, off] of WILFRED_TAPS.entries()) {
    if ((await page.getByTestId("world-profile").count()) > 0) {
      await page.getByRole("button", { name: "Close", exact: true }).last().click();
      await page.getByTestId("world-profile").waitFor({ state: "detached" });
    }
    for (const later of ["world-invite-later", "world-knock-later"]) {
      const button = page.getByTestId(later).first();
      if (await button.isVisible()) await button.click();
    }
    const wilfred = page.getByLabel("Wilfred Teh, gear shop", { exact: true }).first();
    await wilfred.waitFor({ state: "attached" });
    const box = await wilfred.boundingBox();
    await page.mouse.click(box.x + box.width / 2 + off.x, box.y + box.height / 2 + off.y);
    if (await page.getByTestId("world-shop").waitFor({ timeout: 15_000 }).then(() => true, () => false)) break;
    if (attempt === WILFRED_TAPS.length - 1) throw new Error(`Wilfred's shop didn't open after ${WILFRED_TAPS.length} taps`);
  }
  await page.getByTestId("world-shop-tab-class").click();
  await page.getByTestId("class-current").waitFor();
};
const priceOf = async (page, skill) => {
  const label = await page.getByTestId(`class-path-${skill}`).getAttribute("aria-label");
  return Number(/for (\d+) coins$/.exec(label ?? "")?.[1] ?? NaN);
};

try {
  // 1. The Claw Mage: the tree, Claw Barrage's preview, Wilfred's paths, then Singularity and Lifeward.
  const claw = await signIn(LAYER3_CLAWS[run]);
  await readTree(claw, "the Claw Mage", ["tripleclaw", "warp", "guardianlight"], ["fireball", "novastep", "sanctuary"]);
  await previewDraws(claw, "tripleclaw", ["plains-shot-claw-gold"]);
  await claw.screenshot({ path: `${OUT}/plains-mage-layer3-1-tree-claw.png` });
  await closeSkills(claw);

  await openWilfred(claw);
  await claw.getByTestId("class-paths").waitFor();
  await claw.getByTestId("class-paths").scrollIntoViewIfNeeded();
  await expect(claw, `Claw Barrage alone is ${LAYER3_PRICE} coins (got ${await priceOf(claw, "clawbarrage")})`, (await priceOf(claw, "clawbarrage")) === LAYER3_PRICE);
  await expect(claw, `Triple Claw with Claw Barrage is ${UPGRADE_PRICE} coins (got ${await priceOf(claw, "tripleclaw")})`, (await priceOf(claw, "tripleclaw")) === UPGRADE_PRICE);
  await claw.screenshot({ path: `${OUT}/plains-mage-layer3-2-wilfred-paths.png` });
  await claw.getByTestId("class-path-tripleclaw").click();
  await claw.getByTestId("class-path-confirm").waitFor();
  // The card pops in: a trial click waits for its button to stop moving, so the screenshot shows it settled.
  await claw.getByTestId("class-path-ok").click({ trial: true });
  const asked = (await claw.getByTestId("class-path-confirm").textContent()) ?? "";
  await expect(claw, `Wilfred asks before resetting both, with the coins after (got "${asked}")`, /Reset Triple Claw and Claw Barrage\?/.test(asked) && asked.includes(String(LAYER3_COINS - UPGRADE_PRICE)));
  await claw.screenshot({ path: `${OUT}/plains-mage-layer3-3-wilfred-confirm.png` });
  await claw.getByTestId("class-path-cancel").click();
  await claw.getByTestId("class-path-confirm").waitFor({ state: "detached" });
  await claw.getByTestId("world-shop-close").click({ position: { x: 8, y: 8 } });
  await claw.getByTestId("world-shop").waitFor({ state: "detached" });
  await claw.setViewportSize(WIDE);

  await intoPlains(claw);
  await walkEast(claw);
  const start = await readyToBlink(claw);
  await claw.keyboard.press(await ringKey(claw, "Singularity"));
  const hole = await zoneOf(claw, "singularity");
  await expect(claw, "Singularity opens a wormhole", hole !== null);
  if (hole) {
    await expect(claw, `the wormhole opens where the Mage left (${gap(hole, start).toFixed(2)} units from it)`, gap(hole, start) < 0.3);
    await expect(claw, "the wormhole is drawn", drew(claw, "plains-zone-singularity"));
    await claw.screenshot({ path: `${OUT}/plains-mage-layer3-4-singularity.png` });
    await expect(claw, "the Mage blinks away from it", landingOf(claw).then((landed) => landed !== null && gap(landed, hole) > JUMP_UNITS));
  }
  await claw.keyboard.press(await ringKey(claw, "Lifeward"));
  await expect(claw, "Lifeward's flash is drawn", drew(claw, "plains-zone-lifeward"));
  await expect(claw, "the Mage wears Lifeward's wings", drew(claw, "plains-ward"));
  await claw.screenshot({ path: `${OUT}/plains-mage-layer3-5-lifeward.png` });
  await expect(claw, `Lifeward heals the Mage (heals seen: ${JSON.stringify(await myHeals(claw))})`, claw.waitForFunction(() => window.seen.heals.some((heal) => heal.fighter === window.seen.me.id && heal.amount > 0), undefined, { timeout: 8000 }).then(() => true, () => false));
  await backToGarden(claw);
  await claw.context().close();

  // 2. The Pyroblast Mage: the tree, Pyroblast's preview, then Shock Step and Hallowed Ground.
  const pyro = await signIn(LAYER3_PYROS[run]);
  await readTree(pyro, "the Pyroblast Mage", ["fireball", "novastep", "sanctuary"], ["tripleclaw", "warp", "guardianlight"]);
  await previewDraws(pyro, "fireball", ["plains-shot-pyroblast", "plains-flare"]);
  await pyro.screenshot({ path: `${OUT}/plains-mage-layer3-6-tree-pyro.png` });
  await closeSkills(pyro);
  await intoPlains(pyro);
  await walkEast(pyro);
  const from = await readyToBlink(pyro);
  await pyro.keyboard.press(await ringKey(pyro, "Shock Step"));
  const burst = await zoneOf(pyro, "shockstep");
  await pyro.screenshot({ path: `${OUT}/plains-mage-layer3-7-shock-step.png` });
  await expect(pyro, "Shock Step bursts", burst !== null);
  if (burst) {
    await expect(pyro, "the burst is drawn", drew(pyro, "plains-zone-shockstep"));
    const landed = await landingOf(pyro);
    await expect(pyro, `the Mage lands where the burst is (${landed ? `${gap(landed, burst).toFixed(2)} units off` : "no move"})`, landed !== null && gap(landed, burst) < 0.3 && gap(burst, from) > JUMP_UNITS);
  }
  const key = await ringKey(pyro, "Hallowed Ground");
  await pyro.keyboard.down(key);
  await expect(pyro, "holding Hallowed Ground shows where it will land", drew(pyro, "plains-sanctuary-aim"));
  await pyro.waitForFunction((ms) => window.seen.charging !== null && window.seen.now - window.seen.charging >= ms, 500);
  const stood = await pyro.evaluate(() => ({ ...window.seen.me }));
  await pyro.keyboard.up(key);
  const circle = await zoneOf(pyro, "hallowedground");
  await expect(pyro, "letting go lays Hallowed Ground", circle !== null);
  if (circle) {
    await expect(pyro, `with the stick at rest it lands on the Mage (${gap(circle, stood).toFixed(2)} units off)`, gap(circle, stood) < 0.3);
    await expect(pyro, "Hallowed Ground is drawn", drew(pyro, "plains-zone-hallowedground"));
    const two = await pyro.waitForFunction(() => window.seen.heals.filter((heal) => heal.fighter === window.seen.me.id).length >= 2, undefined, { timeout: 8000 }).then(() => true, () => false);
    await expect(pyro, `it heals the Mage each second (heals seen: ${JSON.stringify(await myHeals(pyro))})`, two);
    await pyro.screenshot({ path: `${OUT}/plains-mage-layer3-8-hallowed-ground.png` });
  }
  await backToGarden(pyro);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-mage-layer3-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Mage layer 3: each hangs under its upgrade in the Skills window with its preview, Wilfred prices the paths at 50 and 100 and asks first, and Singularity, Lifeward, Shock Step and Hallowed Ground cast in The Plains 1." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
