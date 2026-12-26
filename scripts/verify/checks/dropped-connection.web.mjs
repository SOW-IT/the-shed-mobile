#!/usr/bin/env node
// What people see when the connection drops while they're using the app. On
// the calendar: an entry saved while offline says why it's still going, and
// when it goes through later it doesn't close the second entry someone has
// started since. On a leaderboard: the podium doesn't push the rows down as
// they arrive, and the scores already on screen stay when the connection goes.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-dropped-connection";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
// Its own name each run: one that failed part-way leaves its entry on the calendar.
const FIRST = `Lunch ${Date.now().toString(36)}`;
const SECOND = "Typed while the first one saved";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ ...PINNED, viewport: { width: 375, height: 667 } });

// The app's Convex socket, which setOffline alone leaves open: while `down`
// it's closed and can't reconnect.
const net = { down: false, sockets: new Set() };
await context.routeWebSocket(/\/api\/.*\/sync/, (socket) => {
  if (net.down) return void socket.close({ code: 4000 });
  const server = socket.connectToServer();
  net.sockets.add(socket);
  socket.onMessage((message) => server.send(message));
  server.onMessage((message) => socket.send(message));
});
const drop = async () => {
  net.down = true;
  await context.setOffline(true);
  for (const socket of net.sockets) await socket.close({ code: 4000 });
  net.sockets.clear();
};
const reconnect = async () => {
  net.down = false;
  await context.setOffline(false);
};

const page = await context.newPage();
page.setDefaultTimeout(60_000);
const failures = [];
const expect = async (what, ok) => {
  if (await ok) return;
  failures.push(what);
  await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
};
const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
const nameField = page.getByPlaceholder("e.g. Marketing meeting");

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));

  await page.goto(`${BASE}/calendar`);
  await button(/^Add an event on/).click();
  await nameField.fill(FIRST);
  await drop();
  await button("Add to Calendar").click();
  const why = page.getByText(/this will save once you're back online/);
  await expect("calendar: a save made offline says why it's still going", why.waitFor({ timeout: 15_000 }).then(() => true, () => false));
  await page.screenshot({ path: `${OUT}/calendar-saving-offline.png` });

  await button("Cancel").click();
  await nameField.waitFor({ state: "hidden" });
  await button(/^Add an event on/).click();
  await nameField.fill(SECOND);
  await reconnect();
  // The first entry is on the calendar, so its save has answered.
  await page.getByText(FIRST).first().waitFor({ state: "attached" });
  // A sheet that was going to close fades out within this: hidden fails it, and only staying open passes.
  await expect("calendar: the first save leaves the second entry open", nameField.waitFor({ state: "hidden", timeout: 3_000 }).then(() => false, () => true));
  await expect("calendar: the second entry keeps what was typed", nameField.inputValue({ timeout: 5_000 }).then((text) => text === SECOND, () => false));
  await page.screenshot({ path: `${OUT}/calendar-second-kept.png` });

  // Take the entry off again, so a repeat finds the calendar as this one did.
  await button("Cancel").click();
  await button("Discard").click();
  await nameField.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: new RegExp(FIRST) }).last().click();
  await button("Delete").click();
  await button("Delete entry").click();
  await page.getByText(FIRST).first().waitFor({ state: "detached" });

  // Where the first row is each time it moves, from the first frame it's drawn.
  await page.addInitScript(() => {
    window.rowTops = [];
    const look = () => {
      const top = document.querySelector('[data-testid="leaderboard-row"]')?.getBoundingClientRect().top;
      if (top !== undefined && window.rowTops.at(-1) !== Math.round(top)) window.rowTops.push(Math.round(top));
      requestAnimationFrame(look);
    };
    look();
  });
  await page.goto(`${BASE}/games/leaderboard?game=runner`);
  const row = page.getByTestId("leaderboard-row").first();
  await row.waitFor();
  const withPodium = await page.evaluate(() => document.querySelector('[data-testid="leaderboard-podium"]') !== null);
  await expect("leaderboard: the podium is there as soon as the rows are", Promise.resolve(withPodium));
  await page.getByTestId("leaderboard-podium").waitFor();
  const tops = await page.evaluate(() => window.rowTops);
  await expect(`leaderboard: the rows don't move as it loads (tops ${tops.join(", ")})`, Promise.resolve(tops.length === 1));

  await drop();
  await page.getByText(/You're offline/).first().waitFor();
  await expect("leaderboard: the scores stay when the connection drops", row.isVisible());
  await page.screenshot({ path: `${OUT}/leaderboard-offline.png` });
} catch (error) {
  // The first line says what timed out; the call log's "waiting for" line says on what.
  const lines = String(error).split("\n");
  failures.push([lines[0], lines.find((line) => line.includes("waiting for"))?.trim()].filter(Boolean).join(" "));
  await page.screenshot({ path: `${OUT}/failed-error.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Dropped connection: an offline calendar save says why it waits and later leaves the next entry open, and a leaderboard loads without moving and keeps its scores offline."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
