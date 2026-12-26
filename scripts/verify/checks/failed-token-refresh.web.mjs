#!/usr/bin/env node
// The app catches up by itself after a failed token refresh. Signed in with
// the People chart open, the server refuses the page's token and the refresh
// fails, as on a bad network. Once requests get through again, a department
// added elsewhere shows up without a reload. In a second browser the session
// was ended elsewhere, so the refresh is answered with a no: that one signs out.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { failureLine } from "../../lib/checkError.mjs";
import { PINNED } from "../../lib/pinnedBrowser.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-failed-token-refresh";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
/** The auth library asks twice, then gives up (RETRY_BACKOFF in its client). */
const LIBRARY_TRIES = 2;
/** Its own name each run, in case one that failed part-way left its department. */
const DEPARTMENT = `Reconnect ${Date.now().toString(36)}`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

/** The People chart, signed in, in a browser of its own. */
const open = async (label) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => failures.push(`${label}: page error: ${failureLine(error)}`));
  const net = { spoilToken: false, refusals: 0, requestsFail: false, failed: 0, socket: undefined, backend: undefined };
  await page.routeWebSocket(/\/api\/.*\/sync/, (socket) => {
    const server = socket.connectToServer();
    net.socket = socket;
    net.backend = socket.url().replace(/^ws/, "http").replace(/\/api\/.*/, "");
    socket.onMessage((message) => {
      const asked = JSON.parse(String(message));
      if (!net.spoilToken || asked.type !== "Authenticate" || asked.tokenType !== "User") return server.send(message);
      // The real server refuses a token whose signature is wrong, as it does one that has expired.
      net.spoilToken = false;
      server.send(JSON.stringify({ ...asked, value: `${asked.value.slice(0, asked.value.lastIndexOf(".") + 1)}${"A".repeat(342)}` }));
    });
    server.onMessage((message) => {
      if (JSON.parse(String(message)).type === "AuthError") net.refusals++;
      socket.send(message);
    });
  });
  await page.route(/\/api\/action$/, (route) => {
    if (!net.requestsFail) return route.continue();
    net.failed++;
    return route.abort("internetdisconnected");
  });
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
  await page.goto(`${BASE}/org`);
  await page.getByTestId("org-person").filter({ visible: true }).first().waitFor();
  const token = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((key) => key.startsWith("__convexAuthJWT_"))));
  /** Calls the backend as this person, from outside the page. */
  const call = async (kind, path, args) => {
    const reply = await fetch(`${net.backend}/api/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ path, args, format: "json" }),
    });
    const body = await reply.json();
    if (body.status !== "success") throw new Error(`${path}: ${body.errorMessage}`);
  };
  /** Drops the connection, and has the server refuse the token when it's back. */
  const refuseToken = async () => {
    net.spoilToken = true;
    await net.socket.close({ code: 4000 });
  };
  return { label, context, page, net, call, refuseToken };
};

const until = async (what, isSo) => {
  const end = Date.now() + TIMEOUT_MS;
  while (!isSo()) {
    if (Date.now() > end) throw new Error(`waited ${TIMEOUT_MS / 1000} s: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};

const run = async (label, steps) => {
  let at;
  try {
    at = await open(label);
    await steps(at);
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await at?.page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await at?.context.close();
  }
};

await Promise.all([
  run("refresh-fails", async ({ page, net, call, refuseToken }) => {
    net.requestsFail = true;
    await refuseToken();
    await until("the server refuses the token", () => net.refusals > 0);
    await until("the refresh fails", () => net.failed >= LIBRARY_TRIES);
    net.requestsFail = false;

    await call("mutation", "admin:upsertDepartment", { year: seed.year, name: DEPARTMENT, division: "Engagement" });
    try {
      const added = page.getByText(DEPARTMENT, { exact: true }).first();
      // Its longest wait between tries is 30 s.
      if (!(await added.waitFor({ state: "attached", timeout: 40_000 }).then(() => true, () => false))) {
        throw new Error("a department added elsewhere never showed up");
      }
      await added.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${OUT}/caught-up.png` });
      if ((await page.getByRole("button", { name: "Sign out", exact: true }).filter({ visible: true }).count()) === 0) throw new Error("it's no longer signed in");
    } finally {
      await call("mutation", "admin:removeDepartment", { year: seed.year, name: DEPARTMENT });
    }
  }),
  run("session-ended", async ({ page, net, call, refuseToken }) => {
    await call("action", "auth:signOut", {});
    await refuseToken();
    await until("the server refuses the token", () => net.refusals > 0);
    await page.getByRole("button", { name: "Sign out", exact: true }).filter({ visible: true }).first().waitFor({ state: "hidden" });
    await page.getByTestId("org-person").filter({ visible: true }).first().waitFor();
    await page.screenshot({ path: `${OUT}/signed-out.png` });
  }),
]);

await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "After a refused token and a failed refresh, the app shows a department added elsewhere without a reload, still signed in. When the session has really ended, it signs out."
    : `${failures.length} check(s) failed.`,
);
process.exit(failures.length === 0 ? 0 : 1);
