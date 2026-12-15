#!/usr/bin/env node
// Games in the menu, right under World (Daniel, 15 Dec). Signed in, on a wide
// screen (the sidebar) and at a phone's size (the drawer): Games is the entry
// straight after World, and tapping it opens the games list, where the
// sidebar shows it as the current page. Signed out, on a wide screen, Games
// stands where World would be, and the phone keeps the top bar's Games.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-nav-games";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

/** The menu's entries on the screen, top to bottom, by their key. Waits until Games is in view and still. */
const menuKeys = async (page) => {
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="nav-item-games"]');
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const at = `${rect.left},${rect.top}`;
    const still = window.__navGamesAt === at;
    window.__navGamesAt = at;
    return still && rect.width > 0 && rect.left >= 0 && rect.right <= window.innerWidth;
  }, null, { polling: 100 });
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-testid^="nav-item-"]')]
      .map((el) => ({ key: el.getAttribute("data-testid").slice("nav-item-".length), rect: el.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width > 0 && rect.left >= 0 && rect.right <= window.innerWidth)
      .sort((a, b) => a.rect.top - b.rect.top)
      .map(({ key }) => key),
  );
};

const run = async (label, options, steps) => {
  const context = await browser.newContext({ ...PINNED, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => failures.push(`${label}: page error: ${failureLine(error)}`));
  const expect = (what, ok) => {
    if (!ok) failures.push(`${label}: ${what}`);
  };
  const shot = (name) => page.evaluate(() => document.fonts.ready).then(() => page.screenshot({ path: `${OUT}/nav-games-${label}-${name}.png` }));
  try {
    await steps({ page, expect, shot });
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/nav-games-${label}-failed.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

const signIn = async (page) => {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
};

const underWorld = (expect, keys) => {
  expect(`Games is in the menu once (${keys.join(", ")})`, keys.filter((key) => key === "games").length === 1);
  expect(`Games comes right after World (${keys.join(", ")})`, keys.indexOf("garden") >= 0 && keys[keys.indexOf("garden") + 1] === "games");
};

const opensList = async (page, expect) => {
  await page.getByTestId("nav-item-games").first().click();
  await page.waitForURL(/\/games\/?$/);
  expect("Games opens the games list", await page.getByTestId("games-open-guess").first().waitFor().then(() => true, () => false));
};

await run("wide", { viewport: WIDE, colorScheme: "light" }, async ({ page, expect, shot }) => {
  await signIn(page);
  await page.goto(`${BASE}/org`);
  underWorld(expect, await menuKeys(page));
  await shot("1-sidebar");
  await opensList(page, expect);
  // The current page's row is tinted; World's isn't.
  const tint = (key) => page.getByTestId(`nav-item-${key}`).first().evaluate((el) => getComputedStyle(el).backgroundColor);
  const [games, garden] = await Promise.all([tint("games"), tint("garden")]);
  expect(`the sidebar shows Games as the current page (${games} against World's ${garden})`, games !== garden);
  await shot("2-games");
});

await run("phone", { viewport: PHONE, colorScheme: "dark" }, async ({ page, expect, shot }) => {
  await signIn(page);
  await page.goto(`${BASE}/org`);
  await page.getByTestId("top-bar-menu").first().click();
  underWorld(expect, await menuKeys(page));
  await shot("1-drawer");
  await opensList(page, expect);
  await shot("2-games");
});

await run("wide-signed-out", { viewport: WIDE, colorScheme: "dark" }, async ({ page, expect, shot }) => {
  await page.goto(`${BASE}/org`);
  const keys = await menuKeys(page);
  expect(`signed out, there's no World (${keys.join(", ")})`, !keys.includes("garden"));
  expect(`signed out, Games is in the sidebar once (${keys.join(", ")})`, keys.filter((key) => key === "games").length === 1);
  await shot("1-sidebar");
});

await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Games in the menu: right under World in the sidebar and the drawer, signed in; it opens the games list and shows as the current page. Signed out, the sidebar has Games."
    : `${failures.length} check(s) failed.`,
);
process.exit(failures.length === 0 ? 0 : 1);
