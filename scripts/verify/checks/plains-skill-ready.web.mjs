#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { CLASSED_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-plains-skill-ready";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const RING = "plains-skill-q";

mkdirSync(OUT, { recursive: true });
const email = person(CLASSED_PERSON).email;
console.log(`signed in as ${email}`);

const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const ringState = (ring) => {
  const box = document.querySelector(`[data-testid="${ring}"]`);
  const opacityOf = (testId) => {
    const node = box?.querySelector(`[data-testid="${testId}"]`);
    return node ? Number(getComputedStyle(node).opacity) : null;
  };
  return {
    label: box?.getAttribute("aria-label") ?? null,
    text: box?.textContent ?? "",
    icon: opacityOf("plains-skill-icon"),
    halo: opacityOf("plains-skill-halo"),
    border: opacityOf("plains-skill-ready-border"),
    sweep: box?.querySelector('[data-testid="plains-skill-cooldown"]') !== null,
  };
};

try {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 900, height: 430 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-me").or(page.getByTestId("plains-me")).first().waitFor({ state: "attached" });
  if ((await page.getByTestId("plains-me").count()) === 0) {
    await page.getByTestId("world-title").click();
    await page.getByTestId("world-menu").waitFor();
    await page.getByTestId("world-menu-world-map").click();
    await page.getByTestId("world-map-spot-plains1").click();
    await page.getByTestId("teleport-yes").click();
    await page.getByTestId("plains-me").waitFor({ state: "attached" });
  }
  await page.getByTestId("plains-connecting").waitFor({ state: "detached" });
  await page.waitForFunction((ring) => document.querySelector(`[data-testid="${ring}"]`)?.getAttribute("aria-label") === "Double Shot, ready", RING);
  await page.screenshot({ path: `${OUT}/plains-skill-ready-before.png` });

  await page.keyboard.down("q");
  await page.keyboard.up("q");
  await page.waitForFunction(
    (ring) => {
      const box = document.querySelector(`[data-testid="${ring}"]`);
      const icon = box?.querySelector('[data-testid="plains-skill-icon"]');
      return box?.getAttribute("aria-label") === "Double Shot, cooling down" && icon !== null && icon !== undefined && Number(getComputedStyle(icon).opacity) < 0.4;
    },
    RING
  );
  const cooling = await page.evaluate(ringState, RING);
  console.log(`cooling: ${JSON.stringify(cooling)}`);
  await page.screenshot({ path: `${OUT}/plains-skill-cooling.png` });
  await expect(page, `the cooling ring shows no seconds (text "${cooling.text}")`, !/\d/.test(cooling.text));
  await expect(page, "the cooling ring keeps its dark sweep", cooling.sweep);
  await expect(page, `the cooling icon fades to 35% (got ${cooling.icon})`, cooling.icon !== null && Math.abs(cooling.icon - 0.35) < 0.02);

  await page.waitForFunction(
    (ring) => {
      const box = document.querySelector(`[data-testid="${ring}"]`);
      const halo = box?.querySelector('[data-testid="plains-skill-halo"]');
      return box?.getAttribute("aria-label") === "Double Shot, ready" && halo !== null && halo !== undefined && Number(getComputedStyle(halo).opacity) > 0.05;
    },
    RING
  );
  await page.screenshot({ path: `${OUT}/plains-skill-flash.png` });
  const flashing = await page.evaluate(ringState, RING);
  console.log(`flashing: ${JSON.stringify(flashing)}`);
  await expect(page, `the icon is back to full strength as it lights up (got ${flashing.icon})`, flashing.icon === 1);

  await page.waitForFunction(
    (ring) => {
      const box = document.querySelector(`[data-testid="${ring}"]`);
      const halo = box?.querySelector('[data-testid="plains-skill-halo"]');
      const border = box?.querySelector('[data-testid="plains-skill-ready-border"]');
      return halo && border && Number(getComputedStyle(halo).opacity) === 0 && Number(getComputedStyle(border).opacity) === 0;
    },
    RING
  );
  const rest = await page.evaluate(ringState, RING);
  console.log(`rest: ${JSON.stringify(rest)}`);
  await page.screenshot({ path: `${OUT}/plains-skill-rest.png` });
  await expect(page, "the sweep is gone once ready", !rest.sweep);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/plains-skill-ready-failed-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains skill ready: a ring fades with its sweep and no seconds while cooling, then lights up with a halo when ready." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
