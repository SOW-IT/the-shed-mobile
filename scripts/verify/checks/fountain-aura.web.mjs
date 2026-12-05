#!/usr/bin/env node
// The fountain's aura (FountainHeal in src/world/plains/FountainHp.tsx): a
// seeded Lv. 1 player 12 HP short of their 50 (FOUNTAIN_PEOPLE in
// scripts/lib/sweepSeedData.mjs) walks into the fountain's ring in the
// Garden. While it heals them: a pulsing green glow at their feet and a halo
// round their body, with motes rising through it. Two ticks later (10 s
// each) they're full: one calm ring at their feet, and no halo. Screenshots
// of both. Each run (verify --repeat, CI's ×3) takes the next seeded player,
// as the one before is full now.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { FOUNTAIN_PEOPLE, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-fountain-aura";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
// Two ticks of FOUNTAIN_EVERY_MS from arriving, and room for the walk.
const FULL_MS = 35_000;
// Where a run may tap in the fountain's ring, as shares of its width and height: beside the basin, clear of the
// notices board in front of it (which takes a tap there): left, right, behind, and in front by the ring's edge.
const SPOTS = [
  [0.17, 0.55],
  [0.83, 0.6],
  [0.3, 0.22],
  [0.7, 0.22],
  [0.1, 0.72],
  [0.9, 0.72],
];

mkdirSync(OUT, { recursive: true });
const RUNS = `${OUT}/.fountain-aura-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
// The fountain leaves a player full, and nothing outside the Plains lowers HP again, so this check can't put
// its player back as it found them. The seed has one short player a run: a run past them says so plainly,
// rather than timing out on a full player (CodeRabbit on #775).
if (run >= FOUNTAIN_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${FOUNTAIN_PEOPLE.length} players short of full HP, one a run, and they're all full now. Seed again for more runs.`);
  process.exit(1);
}
const email = person(FOUNTAIN_PEOPLE[run]).email;
console.log(`run ${run + 1}: ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};
const inGarden = (page) =>
  page.waitForFunction(() => document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label")?.startsWith("Garden"), null, { timeout: 2000 }).then(
    () => true,
    () => false
  );

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  if (!(await inGarden(page))) throw new Error(`a new player should start in the Garden, not "${await page.getByTestId("world-title").getAttribute("aria-label")}"`);
  await expect(page, "nothing heals away from the fountain", (await page.getByTestId("fountain-heal").count()) === 0);

  // Into the ring, at the spot farthest from anyone there: the runs before's players are still resting where
  // they stopped (a closed page doesn't leave the World at once), and a tap on one opens their menu instead.
  const ring = page.locator('[data-testid="fountain-ring"] > div').first();
  await ring.waitFor({ state: "attached" });
  const box = await ring.boundingBox();
  const people = await page.evaluate(() =>
    [...document.querySelectorAll('[role="button"][aria-label]')]
      .filter((el) => /^[A-Z][a-z]+ [A-Z]\.( |,|$)/.test(el.getAttribute("aria-label") ?? ""))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })
  );
  const spots = SPOTS.map(([across, down]) => ({ x: box.x + box.width * across, y: box.y + box.height * down }));
  const room = (spot) => Math.min(Infinity, ...people.map((p) => Math.hypot(p.x - spot.x, p.y - spot.y)));
  const ranked = [...spots].sort((a, b) => room(b) - room(a));
  console.log(`${people.length} other people in sight; tapping ${Math.round(room(ranked[0]))} px from the nearest`);
  await page.mouse.click(ranked[0].x, ranked[0].y);
  // A tap that still lands on someone opens their menu: the next tap closes it, and the one after walks.
  for (const next of ranked.slice(1)) {
    if (!(await page.getByTestId("world-person-hud").isVisible())) break;
    console.log("that tap opened someone's menu; trying the next spot");
    await page.mouse.click(next.x, next.y);
    await page.getByTestId("world-person-hud").waitFor({ state: "hidden", timeout: 5000 });
    await page.mouse.click(next.x, next.y);
  }
  if (await page.getByTestId("world-person-hud").isVisible()) throw new Error("every tap into the ring landed on someone, not the ground");

  const aura = page.getByTestId("fountain-heal-aura");
  await aura.waitFor({ state: "attached", timeout: 30_000 });
  const pill = await page.getByTestId("fountain-hp").getAttribute("aria-label");
  console.log(`healing: "${pill}"`);
  await expect(page, `the pill says they're resting short of 50 (got "${pill}")`, /Resting at the fountain, (3[89]|4\d) of 50 HP/.test(pill ?? ""));
  await page.screenshot({ path: `${OUT}/fountain-healing.png` });
  // The aura pulses: two looks half a beat apart aren't the same.
  const pulses = await page
    .waitForFunction(
      () => {
        const halo = document.querySelectorAll('[data-testid="fountain-heal-aura"] > div')[1];
        if (!halo) return false;
        const look = `${getComputedStyle(halo).opacity} ${getComputedStyle(halo).transform}`;
        window.__haloFirst ??= look;
        return look !== window.__haloFirst;
      },
      null,
      { polling: 100, timeout: 3000 }
    )
    .then(() => true, () => false);
  await expect(page, "the healing halo pulses", pulses);
  await expect(page, "a full player's calm ring isn't shown while healing", (await page.getByTestId("fountain-heal-full").count()) === 0);

  await page.getByTestId("fountain-heal-full").waitFor({ state: "attached", timeout: FULL_MS });
  const full = await page.getByTestId("fountain-hp").getAttribute("aria-label");
  console.log(`full: "${full}"`);
  await expect(page, `the pill says 50 of 50 (got "${full}")`, full === "Resting at the fountain, 50 of 50 HP");
  await expect(page, "no healing aura at full HP", (await aura.count()) === 0);
  await page.screenshot({ path: `${OUT}/fountain-full.png` });
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/fountain-aura-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Fountain aura: a pulsing halo while the fountain healed, then a calm ring at full HP." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
