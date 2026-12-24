#!/usr/bin/env node
// Finance settings as the Finance Head, who can change them, and as their
// delegate, who sees the same amounts read only with a line saying who changes
// them. The check makes the delegation itself and takes it back at the end, so
// the backend is the seed's again for the next run.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-finance-settings-delegate";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const READ_ONLY = "Only the Finance Head and admins can change these.";
const SETTERS = ["Set Budget Manager", "Set threshold", "Set event threshold", "Add delegation"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const shown = (locator, ms = 15_000) => locator.waitFor({ timeout: ms }).then(() => true, () => false);

// Each person has a browser context of their own, so both stay signed in.
const signIn = async (email) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 430, height: 1500 } });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  // The test backend's address, from the socket the app opens to it.
  const [socket] = await Promise.all([
    page.waitForEvent("websocket", { predicate: (ws) => new URL(ws.url()).pathname.endsWith("/sync") }),
    page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`),
  ]);
  const backend = `http://${new URL(socket.url()).host}`;
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  const mutate = async (path, args) => {
    const token = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((key) => key.startsWith("__convexAuthJWT_"))));
    const reply = await fetch(`${backend}/api/mutation`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ path, args, format: "json" }),
    }).then((r) => r.json());
    if (reply.status !== "success") throw new Error(`${path} failed: ${JSON.stringify(reply)}`);
    return reply.value;
  };
  return { page, mutate };
};
const openSettings = async (page) => {
  await page.goto(`${BASE}/finance-settings`);
  await page.getByText("Approver delegation", { exact: true }).waitFor();
};
const setter = (page, name) => page.getByRole("button", { name, exact: true });
// The screenshot is the first frame that matches the one before it.
const shot = async (page, what) => {
  let frame = await page.screenshot();
  for (let tries = 0; tries < 20; tries++) {
    const next = await page.screenshot();
    const still = next.equals(frame);
    frame = next;
    if (still) break;
  }
  writeFileSync(`${OUT}/finance-settings-${what}.png`, frame);
};

let head = null;
let delegate = null;
let delegationId = null;
try {
  head = await signIn(seed.people.finance);
  delegationId = await head.mutate("admin:addDelegation", {
    year: seed.year,
    fromEmail: seed.people.finance,
    toEmail: seed.people.leader,
  });

  await openSettings(head.page);
  for (const name of SETTERS) expect(`the Finance Head has no "${name}" button`, await shown(setter(head.page, name)));
  expect("the Finance Head is told they can't change these", (await head.page.getByText(READ_ONLY).count()) === 0);
  await shot(head.page, "finance-head");

  delegate = await signIn(seed.people.leader);
  await openSettings(delegate.page);
  expect("the delegate isn't told who can change these", await shown(delegate.page.getByText(READ_ONLY, { exact: true })));
  expect("the delegate doesn't see both amounts", (await delegate.page.getByText(/^Threshold: \$[\d,]+$/).count()) === 2);
  expect("the delegate doesn't see the delegation", await shown(delegate.page.getByText(/→/)));
  for (const name of SETTERS) expect(`the delegate has a "${name}" button`, (await setter(delegate.page, name).count()) === 0);
  expect("the delegate can type an amount", (await delegate.page.getByRole("textbox").count()) === 0);
  expect("the delegate can remove a delegation", (await setter(delegate.page, "Remove delegation").count()) === 0);
  await shot(delegate.page, "delegate");
} catch (error) {
  failures.push(failureLine(error));
  const page = (delegate ?? head)?.page;
  if (page) await shot(page, "failed").catch(() => {});
} finally {
  if (delegationId) {
    await head.mutate("admin:removeDelegation", { id: delegationId }).catch((error) => failures.push(failureLine(error)));
  }
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Finance settings: the Finance Head can change them, and their delegate sees them read only with a line saying who can."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
