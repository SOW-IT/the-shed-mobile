#!/usr/bin/env node
// TWIG absence requests end to end. Setup, through the app's own mutations:
// a Human Resources member (People and Culture), a TWIG tag and a TWIG last
// week with a roll that the campus leader missed. Then, as the leader: the
// Absences list, the form (next Monday, a reason), and the request waiting
// for HR. As HR: the request to review, its sheet, and Approve. As the admin:
// Insights → TWIG's Absences section. Pending requests the leader left from an
// earlier run are withdrawn first, so the check runs again on the same seed.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { staffYearAt } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-twig-absence";
const SEED = resolve(arg("seed") ?? "sweep-seed.json");
const seed = JSON.parse(readFileSync(SEED, "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const ENV_FILE = join(dirname(SEED), "env");
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const HR = "sweep.hr@sow.org.au";
const { admin, leader } = seed.people;
const year = staffYearAt(Date.now());

const run = (fn, args, identity) => {
  const out = execFileSync(
    "npx",
    [
      "convex", "run", fn, JSON.stringify(args),
      "--identity", JSON.stringify({ email: identity, subject: identity, issuer: "sweep" }),
      "--env-file", ENV_FILE,
    ],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
  ).trim();
  try {
    return JSON.parse(out);
  } catch {
    return out;
  }
};

mkdirSync(OUT, { recursive: true });
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};

// --- Setup -----------------------------------------------------------------
run("admin:upsertDivision", { year, name: "Human Resources" }, admin);
run("admin:upsertDepartment", { year, name: "People and Culture", division: "Human Resources" }, admin);
run("admin:setStaffProfile", { year, email: HR, roles: ["Staff"], department: "People and Culture" }, admin);
const tagsOf = () => run("attendanceTags:list", {}, admin);
if (!tagsOf().some((t) => t.name === "TWIG" && (t.list ?? "events") === "events")) {
  run("attendanceTags:saveAll", { tags: [{ name: "TWIG", list: "events" }], deleteIds: [] }, admin);
}
const twig = tagsOf().find((t) => t.name === "TWIG" && (t.list ?? "events") === "events");
// Once per seed: a repeat run finds last week's TWIG in the form's options.
if (!(run("twigAbsences:options", {}, leader)?.recent ?? []).some((e) => e.name === "Sweep TWIG")) {
  const lastWeek = Date.now() - 7 * DAY;
  const eventId = run(
    "events:create",
    { name: "Sweep TWIG", dateStart: lastWeek, dateEnd: lastWeek + 2 * HOUR, subgroups: ["SOW"], tagIds: [twig._id] },
    admin
  );
  const memberId = run("attendanceMembers:create", { name: "Twig Sweep" }, admin);
  run("attendance:signIn", { eventId, memberId }, admin);
}
const mine = run("twigAbsences:mine", {}, leader) ?? [];
for (const row of mine) {
  if (row.status === "PENDING") run("twigAbsences:withdraw", { id: row._id }, leader);
}
// The first offered Monday the leader hasn't had approved on an earlier run.
const asked = new Set(mine.filter((r) => r.status === "APPROVED").map((r) => r.day));
const monday = (run("twigAbsences:options", {}, leader)?.mondays ?? []).find((day) => !asked.has(day));
// "Mon 14 Dec 2026", as the form labels it.
const dayLabel = (day) => {
  const date = new Date(`${day}T00:00:00Z`);
  const part = (options) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", ...options }).format(date);
  return `${part({ weekday: "short" })} ${date.getUTCDate()} ${part({ month: "short" })} ${date.getUTCFullYear()}`;
};

// --- In the browser --------------------------------------------------------
const browser = await chromium.launch();
let page;
const shown = (locator, ms = 15_000) => locator.first().waitFor({ timeout: ms }).then(() => true, () => false);
const text = (words) => page.getByText(words, { exact: true });
const shot = async (what, options = {}) => {
  let frame = await page.screenshot(options);
  for (let tries = 0; tries < 20; tries++) {
    const next = await page.screenshot(options);
    const still = next.equals(frame);
    frame = next;
    if (still) break;
  }
  writeFileSync(`${OUT}/twig-absence-${what}.png`, frame);
};
// Each person in a browser context of their own: switching accounts in one
// page left the last person's session in place (the token was already there).
const signIn = async (email) => {
  await page?.context().close();
  page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
};

try {
  // The leader: Attendance → Absences, then the form.
  await signIn(leader);
  await page.goto(`${BASE}/attendance?tab=absences`);
  expect("the Absences tab doesn't explain itself", await shown(text("Can't make a TWIG?")));
  await shot("leader-empty");
  await page.goto(`${BASE}/attendance/twig-absence/new`);
  expect("the form doesn't ask which TWIG", await shown(text("Which TWIG?")));
  expect("last week's TWIG isn't offered", await shown(page.getByRole("radio", { name: /Sweep TWIG/ })));
  expect("no Monday is offered", await shown(page.getByRole("radio", { name: /^Mon .*No TWIG event yet/ })));
  await page.getByRole("button", { name: "Send to HR", exact: true }).click();
  expect("sending with nothing picked isn't refused", await shown(text("Pick the TWIG or the day you can't come.")));
  expect("no Monday is left to ask about", monday !== undefined);
  await page.getByRole("radio", { name: `${dayLabel(monday)}, No TWIG event yet` }).click();
  await page.getByLabel("Why can't you come?").fill("Mid-semester exam that evening.");
  await shot("form", { fullPage: true });
  await page.getByRole("button", { name: "Send to HR", exact: true }).click();
  expect("the request isn't waiting for HR", await shown(text("Waiting for HR")));
  await shot("leader-pending", { fullPage: true });

  // HR: the request to review, its sheet, Approve.
  await signIn(HR);
  await page.goto(`${BASE}/attendance/twig-absence?tab=review`);
  expect("HR doesn't see a request to decide", await shown(text("To decide")));
  await shot("hr-list", { fullPage: true });
  await page.getByRole("button", { name: /TWIG on .*Pending/ }).first().click();
  expect("the sheet doesn't show the reason", await shown(text("Mid-semester exam that evening.")));
  await shot("hr-sheet");
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  expect("the request is still to decide", await text("To decide").waitFor({ state: "hidden", timeout: 15_000 }).then(() => true, () => false));
  expect("nothing is Approved", await shown(text("Approved")));
  await shot("hr-approved", { fullPage: true });

  // The admin: Insights → SOW → TWIG → Absences.
  await signIn(admin);
  await page.goto(`${BASE}/insights?tab=attendance`);
  const sow = page.getByRole("button", { name: /^SOW/ });
  if (await shown(sow, 10_000)) await sow.first().click();
  const twigTab = page.getByText("TWIG", { exact: true });
  if (await shown(twigTab, 10_000)) await twigTab.first().click();
  const heading = text("Absences");
  expect("Insights → TWIG has no Absences section", await shown(heading, 30_000));
  await heading.first().scrollIntoViewIfNeeded();
  await shot("insights");
} catch (error) {
  failures.push(String(error).split("\n")[0]);
  await page?.screenshot().then((png) => writeFileSync(`${OUT}/twig-absence-failed.png`, png)).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "TWIG absence: the leader asks to miss a Monday with a reason, HR sees it, approves it, and Insights → TWIG shows the Absences section."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
