#!/usr/bin/env node
// Where the app opens. Signed out it opens on Games, and nothing of People or
// the tab bar is drawn on the way; back from there is People, with its sign-in
// prompt. A link to a page opens that page. Signed in, it opens on
// Reimbursements, and while the sign-in is still being confirmed it waits
// rather than showing Games.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-opens-signed-out";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1280, height: 800 };
const PROMPT = "Sign in to see this page";
const GAMES_URL = /\/games\/?$/;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

/** Notes, at every change to the page, which of these have been drawn: what a flash would show. */
const watchScreens = (prompt) => {
  const seen = new Set();
  window.__screensSeen = () => [...seen];
  const look = () => {
    if (document.querySelector('[role="tablist"]')) seen.add("tab bar");
    if (document.querySelector('[data-testid^="nav-item-"]')) seen.add("sidebar");
    if (document.querySelector('[data-testid="games-back"]')) seen.add("Games");
    if (document.body?.textContent?.includes(prompt)) seen.add("People's prompt");
  };
  new MutationObserver(look).observe(document, { childList: true, subtree: true });
};

const run = async (label, viewport, steps) => {
  const context = await browser.newContext({ ...PINNED, viewport });
  await context.addInitScript(watchScreens, PROMPT);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => failures.push(`${label}: page error: ${failureLine(error)}`));
  const id = (testId) => page.getByTestId(testId).filter({ visible: true }).first();
  const prompt = page.getByText(PROMPT, { exact: true }).filter({ visible: true }).first();
  const expect = (what, ok) => {
    if (!ok) failures.push(`${label}: ${what}`);
  };
  const seen = () => page.evaluate(() => window.__screensSeen());
  const shot = (name) => page.evaluate(() => document.fonts.ready).then(() => page.screenshot({ path: `${OUT}/opens-signed-out-${label}-${name}.png` }));
  try {
    await steps({ context, page, id, prompt, expect, seen, shot });
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

const signedOut = (label, viewport, chrome) =>
  run(label, viewport, async ({ page, id, prompt, expect, seen, shot }) => {
    await page.goto(`${BASE}/`);
    await page.waitForURL(GAMES_URL);
    await id("games-open-guess").waitFor();
    await id("games-guest").waitFor();
    const onTheWay = await seen();
    expect(`only Games was drawn (${onTheWay.join(", ")})`, onTheWay.join() === "Games");
    await shot("1-first-screen");
    // Back from the first screen isn't a way back to it.
    await id("games-back").click();
    await page.waitForURL(/\/org\/?$/);
    await prompt.waitFor();
    // The same watcher on People: proof that it would have caught a flash.
    const onPeople = await seen();
    expect(`People draws its prompt and the ${chrome} (${onPeople.join(", ")})`, onPeople.includes("People's prompt") && onPeople.includes(chrome));
    await shot("2-back");
  });

await Promise.all([
  signedOut("phone", PHONE, "tab bar"),
  signedOut("wide", WIDE, "sidebar"),

  run("links", PHONE, async ({ page, id, prompt, expect, seen }) => {
    for (const path of ["/org", "/churches", `/person/${seed.people.admin}`, "/?tab=review"]) {
      await page.goto(`${BASE}${path}`);
      await prompt.waitFor();
      expect(`${path} opens without going by Games`, !(await seen()).includes("Games"));
    }
    await page.goto(`${BASE}/games/flappy`);
    await id("character-picker-flappy").waitFor();
    expect("a link to a game opens the game", new URL(page.url()).pathname.startsWith("/games/flappy"));
  }),

  run("signed-in", PHONE, async ({ context, page, id, expect, seen, shot }) => {
    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
    await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
    await id("top-bar-menu").waitFor();
    expect("signing in doesn't go by Games", !(await seen()).includes("Games"));

    // The next load's answers from the server are held, so the sign-in stays unconfirmed until they're let go.
    let letGo = () => {};
    const held = new Promise((resolve) => (letGo = resolve));
    let asked = () => {};
    const authSent = new Promise((resolve) => (asked = resolve));
    await context.routeWebSocket(/\/sync$/, (socket) => {
      const server = socket.connectToServer();
      socket.onMessage((message) => {
        server.send(message);
        if (String(message).includes('"Authenticate"')) asked();
      });
      server.onMessage((message) => void held.then(() => socket.send(message)));
    });
    await page.goto(`${BASE}/`);
    await authSent;
    // Two frames on from asking: long enough for a wrong guess to be drawn.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect("while the sign-in is being confirmed, neither Games nor People shows", (await seen()).length === 0);
    expect("and the address hasn't changed", new URL(page.url()).pathname === "/");
    await shot("1-loading");
    letGo();
    await id("top-bar-menu").waitFor();
    await page.getByRole("tab", { name: "Mine" }).or(page.getByText("Mine", { exact: true })).filter({ visible: true }).first().waitFor();
    expect("signed in, the app opens on Reimbursements", new URL(page.url()).pathname === "/");
    expect("and never went by Games", !(await seen()).includes("Games"));
    await shot("2-open");
  }),
]);

await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Signed out, the app opens on Games with nothing else drawn first, and back is People; a link opens its own page; signed in it opens on Reimbursements, and waits while the sign-in is confirmed."
    : `${failures.length} check(s) failed.`,
);
process.exit(failures.length === 0 ? 0 : 1);
