#!/usr/bin/env node
// The admin's backyard (the seed's), on a phone-sized window, three things:
// - Watering: tapping the thirsty tomato walks you there and waters it. While
//   the can pours, nothing shows over the plant: no thirsty drop, no card.
//   Once it's done the card comes back, saying it's growing.
// - The egg: Henrietta's egg lies on the coop's floor. Tapping the egg walks
//   you to the coop and puts it in the bag (+1 Egg); it leaves the ground.
// - The milk: tapping Bessie, a grown cow with milk, brings her to the front
//   fence while you walk there, and she's milked there (a pail fills) before
//   the milk goes in the bag (+1 Milk).
// Each is shot as a sequence, so the PR can show it happening.
// Verify runs a check three times on one backend, and an egg, milk or a
// thirsty plant can be taken once: a later run that finds one already taken
// (the hen's or cow's label no longer says it's ready, the tomato's no longer
// that it needs water) says so and goes on. One that's ready must show.
// The World's accessible targets don't take clicks themselves (the stage
// above them does), so a target is clicked at its middle, as a finger would.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-farm-animals";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WALK_MS = 30_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const context = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
const page = await context.newPage();
page.setDefaultTimeout(TIMEOUT_MS);
const id = (testId) => page.getByTestId(testId);
const shot = (what) => page.screenshot({ path: `${OUT}/farm-animals-${what}.png` });
const shown = (locator, ms = 10_000) => locator.waitFor({ timeout: ms }).then(() => true, () => false);
// The egg and the can are drawn as a point with their parts around it: a box of no size, which Playwright never calls visible.
const there = (locator, ms = 10_000) => locator.waitFor({ state: "attached", timeout: ms }).then(() => true, () => false);
const gone = (locator, ms = 10_000) => locator.waitFor({ state: "detached", timeout: ms }).then(() => true, () => false);
const clickMiddle = async (locator) => {
  await locator.waitFor({ state: "attached" });
  const box = await locator.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const titled = (pattern) =>
  page.waitForFunction((source) => new RegExp(source, "i").test(document.querySelector('[data-testid="world-title"]')?.textContent ?? ""), pattern.source, { timeout: 30_000 }).then(
    () => true,
    () => false
  );
const menu = async (entry) => {
  await id("world-title").click();
  await id("world-menu").waitFor();
  const item = id(`world-menu-${entry}`);
  if ((await item.count()) > 0) {
    await item.click();
    return true;
  }
  await id("world-menu-close").click();
  return false;
};
/** Shoots every `every` ms until `done()` is true or `ms` runs out; says whether it came true. */
const shootUntil = async (what, done, ms, every = 450) => {
  const end = Date.now() + ms;
  for (let i = 0; Date.now() < end; i++) {
    if (i < 8) await shot(`${what}-${i}`);
    if (await done()) return true;
    await new Promise((resolve) => setTimeout(resolve, every));
  }
  return false;
};
/** The middle of what an animal's drawing covers (its own box is a point at its feet). */
const drawnMiddle = (selector) =>
  page.evaluate((css) => {
    const root = document.querySelector(css);
    if (!root) return null;
    const boxes = [...root.querySelectorAll("*")].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    if (boxes.length === 0) return null;
    const left = Math.min(...boxes.map((r) => r.left));
    const right = Math.max(...boxes.map((r) => r.right));
    const top = Math.min(...boxes.map((r) => r.top));
    const bottom = Math.max(...boxes.map((r) => r.bottom));
    return { x: (left + right) / 2, y: top + (bottom - top) * 0.6 };
  }, selector);
// Bessie, the grown cow, in any mood: her testID is
// world-animal-cow-2-<mood>, and on CI she has been drawn hungry on some runs
// and fed on others (#739's run 46880900636), which isn't what this check is about.
const BESSIE = '[data-testid^="world-animal-cow-2-"]';
const opacityOf = (testId) =>
  page.evaluate((tid) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    return el ? Number(getComputedStyle(el).opacity) : 0;
  }, testId);

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await id("world-title").waitFor();
  await id("world-me").waitFor({ state: "attached" });
  if (!/backyard/i.test((await id("world-title").textContent()) ?? "")) await menu("backyard");
  expect("didn't get into the backyard", await titled(/backyard/));
  expect("the backyard's animals didn't load", await there(page.getByLabel(/^Henrietta, chicken/).first(), 20_000));
  await page.waitForTimeout(1500);
  const eggReady = (await page.getByLabel(/^Henrietta, chicken.*egg ready/).count()) > 0;
  const milkReady = (await page.getByLabel(/^Bessie, cow.*milk ready/).count()) > 0;
  const thirsty = (await page.getByLabel(/tomato.*needs water/i).count()) > 0;
  if (eggReady) expect("Henrietta has an egg ready, but there's no egg on the coop floor", await there(page.locator('[data-testid^="world-egg-"]').first()));
  await shot("backyard");

  // Watering the thirsty tomato: the can pours over a plant with nothing on top of it.
  if (!thirsty) console.log("· the tomato was watered by an earlier run on this backend");
  const drops = page.getByTestId("world-plant-thirsty");
  if (thirsty) {
    const thirstyBefore = await drops.count();
    await clickMiddle(page.getByLabel(/tomato.*needs water/i).first());
    expect("tapping the thirsty tomato didn't water it", await there(id("world-watering-can"), WALK_MS));
    await shot("water-pouring");
    expect("the plant's card shows while the can pours", (await id("world-plant-card").count()) === 0);
    expect(`the tomato's thirsty drop shows while the can pours (${thirstyBefore} drops before, ${await drops.count()} now)`, (await drops.count()) === thirstyBefore - 1);
    expect("the can didn't finish", await gone(id("world-watering-can")));
    expect("the plant's card didn't come back after the water", await shown(id("world-plant-card"), 5_000));
    const after = (await id("world-plant-card").innerText().catch(() => "")) ?? "";
    expect(`the card after watering still says it needs water (${after.replace(/\s+/g, " ")})`, !/needs water/i.test(after));
    await shot("water-done");
  }

  // The egg: tap it where it lies.
  if (!eggReady) console.log("· Henrietta's egg was picked up by an earlier run on this backend");
  if (eggReady) {
    const egg = page.locator('[data-testid^="world-egg-"]').first();
    expect("the egg's tap target isn't there", (await page.getByLabel("Henrietta's egg, pick up").count()) === 1);
    await clickMiddle(page.getByLabel("Henrietta's egg, pick up"));
    const gain = id("world-gain-chip");
    expect("tapping the egg didn't put it in the bag", await shootUntil("egg", async () => (await gain.count()) > 0 && /Egg/.test(await gain.innerText()), WALK_MS));
    expect("the egg is still on the ground after it was picked up", await gone(egg, 5_000));
    await shot("egg-done");
    await gone(gain);
  }

  // The milk: tap Bessie; she comes to the fence and is milked there.
  if (!milkReady) console.log("· Bessie was milked by an earlier run on this backend");
  const cowAt = milkReady ? await drawnMiddle(`${BESSIE}[data-testid$="-ready"]`) : null;
  if (milkReady) expect("Bessie has milk ready, but no grown cow with milk is drawn in the barn", cowAt !== null);
  if (cowAt) {
    const gain = id("world-gain-chip");
    await page.mouse.click(cowAt.x, cowAt.y);
    let pail = null;
    const milked = await shootUntil(
      "milk",
      async () => {
        if (pail === null && (await opacityOf("world-cow-pail")) > 0) pail = await drawnMiddle(BESSIE);
        return (await gain.count()) > 0 && /Milk/.test(await gain.innerText());
      },
      WALK_MS,
      300
    );
    expect("tapping the cow didn't milk her into the bag", milked);
    expect("no milking pail showed", pail !== null);
    // Milked at the front fence: lower on the screen than most of the barn, and not where she was tapped (unless she was there already).
    expect(`the cow wasn't milked where she was tapped from (${JSON.stringify(cowAt)} → ${JSON.stringify(pail)})`, pail !== null && pail.y >= cowAt.y - 2);
    await shot("milk-done");
  }
} catch (error) {
  failures.push(failureLine(error));
  await shot("failed").catch(() => {});
} finally {
  // Back to the Garden: the checks after this one start from wherever you were left.
  await menu("garden").catch(() => {});
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Farm: watering shows the water with nothing over the plant, then its card, updated; the egg is picked up off the ground into the bag; a cow with milk comes to the fence and is milked there into the bag."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
