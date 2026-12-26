#!/usr/bin/env node
// The app opened signed out. It lands on People with this staff year's org
// chart: no sign-in prompt and no emails. Search finds this year's people,
// and tapping someone asks you to sign in. Signed in, search offers every
// year, and signing out takes away what it found, even before the server has
// answered again, and leaves no search, filter or chosen year for whoever is
// next. The seed has one staff year, so convex/directory.test.ts and
// convex/orgSearch.test.ts check that other years stay out.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-people-signed-out";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const PROMPT = "Sign in to see this page";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const run = async (label, viewport, steps) => {
  const context = await browser.newContext({ ...PINNED, viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => failures.push(`${label}: page error: ${failureLine(error)}`));
  // Everything the server says to this page.
  const answers = [];
  page.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => answers.push(String(payload))));
  const people = page.getByTestId("org-person").filter({ visible: true });
  const expect = (what, ok) => {
    if (!ok) failures.push(`${label}: ${what}`);
  };
  // Once the fonts are in and nothing is still fading in.
  const shot = async (name) => {
    await page.waitForFunction(() => document.fonts.status === "loaded" && [...document.querySelectorAll('[data-testid="org-person"], [data-testid="org-search-result"]')].every((el) => {
      for (let at = el; at; at = at.parentElement) if (Number(getComputedStyle(at).opacity) < 1) return false;
      return true;
    }));
    await page.screenshot({ path: `${OUT}/people-signed-out-${label}-${name}.png` });
  };
  try {
    await steps({ page, people, expect, shot, answers });
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

const signedOut = (label, viewport) =>
  run(label, viewport, async ({ page, people, expect, shot, answers }) => {
    await page.goto(`${BASE}/`);
    await people.first().waitFor();
    expect("the app opens on People", new URL(page.url()).pathname === "/org");
    expect("there's no sign-in prompt", (await page.getByText(PROMPT, { exact: true }).count()) === 0);
    await shot("1-first-screen");

    // Someone whose name is their own: the seed's staff without one all show as "SOW staff".
    const names = await people.evaluateAll((rows) => rows.map((row) => row.getAttribute("aria-label").split(",")[0]));
    const name = names.find((shown) => shown !== "SOW staff");
    const search = page.getByPlaceholder("Search people, roles or teams", { exact: true });
    await search.fill("staff");
    const results = page.getByTestId("org-search-result").filter({ visible: true });
    await results.first().waitFor();
    const years = await results.evaluateAll((rows) => rows.map((row) => row.getAttribute("aria-label")));
    expect(`search finds this staff year only (${years.length} found)`, years.length > 0 && years.every((label_) => label_.includes(`, ${seed.year},`)));
    await shot("2-search");
    await search.fill(name);
    await results.filter({ hasText: name }).first().click();
    await page.getByText(`${name} in ${seed.year}`, { exact: true }).waitFor();

    expect("the server sent the chart", answers.some((answer) => answer.includes('"divisions"')));
    const emails = answers.flatMap((answer) => answer.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []);
    expect(`the server sent no email (${emails.length})`, emails.length === 0);

    await people.first().click();
    await page.waitForURL(/\/person\//);
    expect("a person's address has no email in it", !decodeURIComponent(page.url()).includes("@"));
    await page.getByText(PROMPT, { exact: true }).filter({ visible: true }).first().waitFor();
    await shot("3-person");
  });

// Signs out with a year and a filter chosen and a search open, while the server's new answers are held back, as on a bad connection.
const signsOut = () =>
  run("signs-out", { width: 1280, height: 800 }, async ({ page, people, expect, shot }) => {
    const net = { holding: false, held: [], asked: [] };
    await page.routeWebSocket(/\/api\/.*\/sync/, (socket) => {
      const server = socket.connectToServer();
      socket.onMessage((message) => {
        net.asked.push(...(JSON.parse(String(message)).modifications ?? []).filter((asked) => asked.udfPath === "directory:orgChart"));
        server.send(message);
      });
      server.onMessage((message) => {
        // Signing out itself waits for an answer to an action, which goes through.
        if (net.holding && JSON.parse(String(message)).type.startsWith("Transition")) net.held.push(() => socket.send(message));
        else socket.send(message);
      });
    });
    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.staff)}&secret=${encodeURIComponent(SECRET)}`);
    await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
    await page.goto(`${BASE}/org`);
    await people.first().waitFor();
    const everyYear = page.getByPlaceholder("Search people, roles or teams in every year", { exact: true });
    const results = page.getByTestId("org-search-result").filter({ visible: true });
    const picked = page.getByRole("checkbox", { checked: true }).filter({ visible: true });
    const choseYear = () => net.asked.some(({ args }) => args[0].year !== undefined);
    // Opening someone chooses their year too.
    await everyYear.fill("staff");
    await results.first().click();
    const filter = page.getByRole("checkbox").filter({ visible: true }).first();
    await filter.click();
    await picked.first().waitFor();
    expect("signed in, opening someone chooses their year", choseYear());
    await everyYear.fill("staff");
    await results.first().waitFor();
    await shot("1-signed-in");

    const signOut = page.getByRole("button", { name: "Sign out", exact: true }).filter({ visible: true });
    await signOut.first().click();
    await page.getByText("Sign out of The SHED?", { exact: true }).waitFor();
    net.holding = true;
    await signOut.last().click();
    await signOut.first().waitFor({ state: "hidden" });
    expect("signed out, what was found signed in is gone", (await results.count()) === 0);
    expect("signed out, the chart from before is gone", (await people.count()) === 0);
    await page.screenshot({ path: `${OUT}/people-signed-out-signs-out-2-waiting.png` });

    net.holding = false;
    for (const send of net.held.splice(0)) send();
    const search = page.getByPlaceholder("Search people, roles or teams", { exact: true });
    await search.waitFor();
    await people.first().waitFor();
    expect("signed out, the search is empty", (await search.inputValue()) === "");
    expect("signed out, no filter is picked", (await filter.count()) === 1 && (await picked.count()) === 0);
    expect("signed out, nobody is singled out", (await page.getByText("Show everyone", { exact: true }).filter({ visible: true }).count()) === 0);
    await shot("3-signed-out");

    // The next person signs in from another tab, so this one is never reloaded.
    net.asked = [];
    const other = await page.context().newPage();
    await other.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.staff)}&secret=${encodeURIComponent(SECRET)}`);
    await everyYear.waitFor();
    await people.first().waitFor();
    expect("the next person signed in starts on this staff year", net.asked.length > 0 && !choseYear());
    expect("the next person signed in starts with an empty search", (await everyYear.inputValue()) === "");
  });

await Promise.all([
  signsOut(),
  signedOut("phone", { width: 390, height: 844 }),
  signedOut("wide", { width: 1280, height: 800 }),
  run("signed-in", { width: 390, height: 844 }, async ({ page, people }) => {
    await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.staff)}&secret=${encodeURIComponent(SECRET)}`);
    await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
    await page.goto(`${BASE}/org`);
    await people.first().waitFor();
    await page.getByPlaceholder("Search people, roles or teams in every year", { exact: true }).waitFor();
  }),
]);

await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Signed out, the app opens on People with this staff year's chart, without a prompt or an email; search finds this year's people; tapping someone asks you to sign in. Signed in, search offers every year, and signing out takes away what it found and leaves no search, filter or year behind."
    : `${failures.length} check(s) failed.`,
);
process.exit(failures.length === 0 ? 0 : 1);
