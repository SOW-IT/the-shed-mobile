#!/usr/bin/env node
// TWIG absence requests end to end. Setup, through the app's own mutations:
// a Human Resources member (People and Culture), a TWIG tag and a TWIG last
// week with a roll that the campus leader missed. Then, as the leader:
// Attendance's absences button, its pop-up (no requests yet), the process
// behind the info icon, the form pop-up (next Monday, a reason), the request
// waiting for HR, and the old form link. As HR, through the notification's
// old link: the request to review, its sheet, Approve, and the decided
// request's sheet with no buttons (a decision is final). The leader's side:
// the approved request is final, a second Monday that HR declined offers
// asking again, and asking again marks it; HR sees the repeat with the
// declined request beside it. Then the seed's two
// other campus leaders ask about last week's TWIG (one approved, one
// declined), and as the admin: Insights opens on that TWIG, with one leader in
// each group; the leader's opens on their own campus. Cleanup puts the seed back, even after
// a failed step: the requests, the TWIG and its member go, and the tag, HR
// profile, department and division go when the check made them.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { DUPLICATE_STAFF, staffYearAt } from "../../lib/sweepSeedData.mjs";
import { failureLine } from "../../lib/checkError.mjs";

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
// The seed's other two campus leaders: one approved and one declined for last
// week's TWIG, while the leader has no request for it.
const [ABEL, BREE] = DUPLICATE_STAFF.map((p) => p.email);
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

// --- Setup (undone in cleanup) ----------------------------------------------
const structure = run("directory:yearStructure", { year }, admin);
const hadDivision = structure.divisions.some((d) => d.name === "Human Resources");
const hadDepartment = structure.departments.some((d) => d.name === "People and Culture");
const tagsOf = () => run("attendanceTags:list", {}, admin);
const isTwigTag = (t) => t.name === "TWIG" && (t.list ?? "events") === "events";
const hadTag = tagsOf().some(isTwigTag);
const created = { eventId: null, memberId: null };
let monday;
let mondays = [];

const cleanUp = () => {
  const undo = (what, step) => {
    try {
      step();
    } catch (error) {
      failures.push(`cleanup: ${what}: ${failureLine(error)}`);
    }
  };
  // Only this check writes TWIG absences on the seed: empty the table.
  undo("absence requests", () => {
    const dir = mkdtempSync(join(tmpdir(), "twig-absence-"));
    const file = join(dir, "twigAbsences.jsonl");
    writeFileSync(file, "");
    try {
      execFileSync("npx", ["convex", "import", "--table", "twigAbsences", "--replace", "--yes", file, "--env-file", ENV_FILE], {
        cwd: ROOT,
        stdio: ["ignore", "ignore", "inherit"],
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  if (created.eventId) undo("the TWIG", () => run("events:remove", { eventId: created.eventId }, admin));
  if (created.memberId) undo("its member", () => run("attendanceMembers:remove", { memberId: created.memberId }, admin));
  if (!hadTag) {
    undo("the TWIG tag", () => {
      const tag = tagsOf().find(isTwigTag);
      if (tag) run("attendanceTags:saveAll", { tags: [], deleteIds: [tag._id] }, admin);
    });
  }
  undo("the HR profile", () => run("admin:removeStaffProfile", { email: HR, year }, admin));
  if (!hadDepartment) undo("People and Culture", () => run("admin:removeDepartment", { year, name: "People and Culture" }, admin));
  if (!hadDivision) undo("Human Resources", () => run("admin:removeDivision", { year, name: "Human Resources" }, admin));
};

const setUp = () => {
  run("admin:upsertDivision", { year, name: "Human Resources" }, admin);
  run("admin:upsertDepartment", { year, name: "People and Culture", division: "Human Resources" }, admin);
  run("admin:setStaffProfile", { year, email: HR, roles: ["Staff"], department: "People and Culture" }, admin);
  if (!hadTag) run("attendanceTags:saveAll", { tags: [{ name: "TWIG", list: "events" }], deleteIds: [] }, admin);
  const twig = tagsOf().find(isTwigTag);
  const lastWeek = Date.now() - 7 * DAY;
  created.eventId = run(
    "events:create",
    { name: "Sweep TWIG", dateStart: lastWeek, dateEnd: lastWeek + 2 * HOUR, subgroups: ["SOW"], tagIds: [twig._id] },
    admin
  );
  created.memberId = run("attendanceMembers:create", { name: "Twig Sweep" }, admin);
  run("attendance:signIn", { eventId: created.eventId, memberId: created.memberId }, admin);
  mondays = run("twigAbsences:options", {}, leader)?.mondays ?? [];
  monday = mondays[0];
};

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
  setUp();
  // The leader: Attendance's absences button, its pop-up, the process
  // behind the info icon, then the form in a pop-up of its own.
  await signIn(leader);
  await page.goto(`${BASE}/attendance`);
  const absencesButton = page.getByRole("button", { name: "TWIG absences", exact: true });
  expect("Attendance has no absences button", await shown(absencesButton));
  expect("the Absences tab is still there", !(await shown(text("Absences"), 2_000)));
  await shot("button");
  // Each tab's footer carries the button (the pager keeps them all mounted).
  await absencesButton.first().click();
  expect("the pop-up doesn't say there are no absence requests yet", await shown(text("No absence requests yet")));
  await shot("leader-empty");
  await page.getByRole("button", { name: "How absence requests work", exact: true }).click();
  expect("the process doesn't start with sending a request", await shown(text("1. You send a request")));
  expect("the process doesn't say HR decides", await shown(text("2. HR approves or declines it")));
  await shot("process");
  await page.getByRole("button", { name: "Close", exact: true }).last().click();
  await text("1. You send a request").waitFor({ state: "hidden", timeout: 15_000 });
  await page.getByRole("button", { name: "Request absence", exact: true }).click();
  expect("the form doesn't ask which TWIG", await shown(text("Which TWIG?")));
  expect("the form still has the HR card", !(await shown(text("The Human Resources division decides"), 1_000)));
  expect("last week's TWIG isn't offered", await shown(page.getByRole("radio", { name: /Sweep TWIG/ })));
  expect("no Monday is offered", await shown(page.getByRole("radio", { name: /^Mon .*No TWIG event yet/ })));
  await page.getByRole("button", { name: "Send to HR", exact: true }).click();
  expect("sending with nothing picked isn't refused", await shown(text("Pick the TWIG or the day you can't come.")));
  expect("no Monday is left to ask about", monday !== undefined);
  await page.getByRole("radio", { name: `${dayLabel(monday)}, No TWIG event yet` }).click();
  await page.getByLabel("Why can't you come?").fill("Mid-semester exam that evening.");
  await shot("form");
  await page.getByRole("button", { name: "Send to HR", exact: true }).click();
  expect("the form didn't close", await text("Which TWIG?").waitFor({ state: "hidden", timeout: 15_000 }).then(() => true, () => false));
  expect("the request isn't waiting for HR", await shown(text("Waiting for HR")));
  await shot("leader-pending");
  // The old link to the form opens it on Attendance.
  await page.goto(`${BASE}/attendance/twig-absence/new`);
  expect("the old form link doesn't open the form", await shown(text("Which TWIG?")));

  // HR, from the notification's link: the request to review, its sheet, Approve.
  await signIn(HR);
  await page.goto(`${BASE}/attendance/twig-absence?tab=review`);
  expect("HR doesn't see a request to decide", await shown(text("To decide")));
  await shot("hr-list");
  await page.getByRole("button", { name: /TWIG on .*Pending/ }).first().click();
  expect("the sheet doesn't show the reason", await shown(text("Mid-semester exam that evening.")));
  await shot("hr-sheet");
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  expect("the request is still to decide", await text("To decide").waitFor({ state: "hidden", timeout: 15_000 }).then(() => true, () => false));
  expect("nothing is Approved", await shown(text("Approved")));
  await shot("hr-approved");
  // A decided request opens read-only: HR's decision is final.
  await page.getByRole("button", { name: /TWIG on .*Approved/ }).first().click();
  expect("the decided request's sheet doesn't open", await shown(text("Mid-semester exam that evening.")));
  expect("the decided request doesn't say it's final", await shown(page.getByText(/This decision is final/)));
  for (const button of ["Approve", "Decline"]) {
    expect(`a decided request still has ${button}`, (await page.getByRole("button", { name: button, exact: true }).count()) === 0);
  }
  expect("a decided request still asks for a note", !(await shown(page.getByLabel("Note to them (optional)"), 1_000)));
  await shot("hr-decided");

  // The leader's side of a decision. A second Monday, declined by HR: its
  // sheet offers asking again; the approved one says only that it's final.
  const again = mondays[1];
  expect("no second Monday to ask about", again !== undefined);
  run("twigAbsences:decide", { id: run("twigAbsences:submit", { day: again, reason: "Camp that weekend." }, leader), approve: false, note: "Please come if you can." }, HR);
  await signIn(leader);
  await page.goto(`${BASE}/attendance?absences=mine`);
  await page.getByRole("button", { name: `TWIG on ${dayLabel(monday)}, Approved`, exact: true }).click();
  expect("the leader's approved request doesn't say it's final", await shown(text("HR's decision is final.")));
  expect("an approved request offers asking again", !(await shown(page.getByText(/Request absence again/), 1_000)));
  await shot("leader-approved");
  await page.getByRole("button", { name: "Close", exact: true }).last().click();
  await text("HR's decision is final.").waitFor({ state: "hidden", timeout: 15_000 });
  await page.getByRole("button", { name: `TWIG on ${dayLabel(again)}, Declined`, exact: true }).click();
  expect("a declined request doesn't offer asking again", await shown(page.getByText(/Request absence again for this day/)));
  await shot("leader-declined");
  await page.getByRole("button", { name: "Close", exact: true }).last().click();
  await page.getByText(/Request absence again for this day/).waitFor({ state: "hidden", timeout: 15_000 });
  await page.getByRole("button", { name: "Request absence", exact: true }).click();
  await page.getByRole("radio", { name: `${dayLabel(again)}, No TWIG event yet` }).click();
  await page.getByLabel("Why can't you come?").fill("Camp moved; I can be back by 7.");
  await page.getByRole("button", { name: "Send to HR", exact: true }).click();
  expect("asking again didn't close the form", await text("Which TWIG?").waitFor({ state: "hidden", timeout: 15_000 }).then(() => true, () => false));
  expect("the declined request isn't marked asked again", await shown(page.getByText(/Asked again/)));
  await shot("leader-asked-again");

  // HR decides the repeat with the declined request in view.
  await signIn(HR);
  await page.goto(`${BASE}/attendance/twig-absence?tab=review`);
  await page.getByRole("button", { name: /TWIG on .*Pending/ }).first().click();
  expect("the repeat doesn't show its new reason", await shown(text("Camp moved; I can be back by 7.")));
  expect("the repeat doesn't show what was asked before", await shown(page.getByText(/^Asked before: Declined by/)));
  expect("the repeat doesn't show the earlier reason", await shown(text("Camp that weekend.")));
  expect("the repeat doesn't show HR's earlier note", await shown(text("Note: Please come if you can.")));
  await shot("hr-repeat");

  // Last week's TWIG: Abel approved, Bree declined, the leader no request.
  const past = run("twigAbsences:options", {}, ABEL)?.recent?.find((e) => e.eventId === created.eventId);
  expect("last week's TWIG isn't offered to Abel", past !== undefined);
  if (past) {
    const ask = (who, reason) => run("twigAbsences:submit", { day: past.day, eventId: past.eventId, reason }, who);
    run("twigAbsences:decide", { id: ask(ABEL, "Family wedding"), approve: true }, HR);
    run("twigAbsences:decide", { id: ask(BREE, "Assignment due"), approve: false }, HR);
  }

  // The admin: Insights opens on TWIG, last week's TWIG with its groups, and
  // one campus at a time.
  await signIn(admin);
  await page.goto(`${BASE}/insights`);
  expect("Insights doesn't open on last week's TWIG", await shown(text("Sweep TWIG"), 30_000));
  expect("last week's TWIG doesn't count its campus leaders", await shown(text("of 3 came")));
  expect("a campus isn't offered", await shown(page.getByRole("button", { name: "Campus: All campuses", exact: true })));
  for (const [group, who] of [
    ["No request", "Sweep Leader"],
    ["Not approved", "Bree Sweep"],
  ]) {
    expect(`${group} doesn't have one leader`, await shown(page.getByRole("button", { name: `${group}, 1`, exact: true })));
    expect(`${who} isn't listed`, await shown(text(who)));
  }
  expect("Bree isn't marked declined", await shown(text("Declined")));
  expect("the approved Monday isn't under upcoming leave", await shown(text("Upcoming approved leave")) && await shown(text(dayLabel(monday))));
  await shot("insights");
  expect("Approved leave doesn't have one leader", await shown(page.getByRole("button", { name: "Approved leave, 1", exact: true })));
  expect("Abel isn't listed under approved leave", await shown(text("Abel Sweep")));
  expect("Insights shows a leader's reason", !(await shown(text("Family wedding"), 1_000)));

  // A campus leader's Insights opens on their own campus.
  await signIn(leader);
  await page.goto(`${BASE}/insights`);
  const ownCampus = page.getByRole("button", { name: "Campus: UNSW", exact: true });
  expect("a campus leader's Insights doesn't open on their campus", await shown(ownCampus, 30_000));
  await ownCampus.click();
  await page.getByRole("button", { name: "All campuses", exact: true }).click();
  expect("All campuses can't be picked", await shown(page.getByRole("button", { name: "Campus: All campuses", exact: true })));

  // The pick stays while you look at another tab.
  await page.getByRole("tab", { name: "PPN" }).first().click();
  await page.getByRole("button", { name: /^Campus: / }).waitFor({ state: "hidden", timeout: 20_000 });
  await page.getByRole("tab", { name: "TWIG" }).first().click();
  expect("TWIG forgets the campus picked", await shown(page.getByRole("button", { name: "Campus: All campuses", exact: true })));
} catch (error) {
  failures.push(failureLine(error));
  await page?.screenshot().then((png) => writeFileSync(`${OUT}/twig-absence-failed.png`, png)).catch(() => {});
} finally {
  await browser.close();
  cleanUp();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "TWIG absence: from Attendance's absences button the leader requests an absence for a Monday with a reason, HR sees it, approves it, the decided request opens with no buttons, a declined request is asked again and HR sees the earlier one, and Insights opens on last week's TWIG with one leader approved, one declined and one with no request, on the leader's own campus for them, and keeps the campus they pick while they look at another tab."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
