#!/usr/bin/env node
// Napping (shared/nap.ts): someone who has done nothing for 20 seconds is
// drawn asleep, eyes shut and head down, with "z z z" by their name, on
// everyone's screen and their own. Two seeded people: Staff sits on a garden
// chair, Admin stands on the lawn, and nobody touches anything.
//   - At 21 seconds both nap, on Admin's screen: Staff on the chair, Admin
//     standing. Admin's people list says Staff is napping.
//   - Admin taps the lawn: Admin wakes at once; Staff sleeps on.
//   - Staff opens the World menu (nothing anyone else can see, so Staff's
//     phone stamps that it's busy): within a couple of seconds Admin sees
//     Staff awake. Staff closes it and is left still: asleep again 20 seconds on.
//
// The World's accessible targets don't take clicks themselves (the stage
// above them does), so a click lands at a target's middle, as a finger would.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-world-nap";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const WALK_MS = 30_000;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const shot = (page, name) => page.screenshot({ path: `${OUT}/world-nap-${name}.png` });
// How the World names a seeded account: "sweep.staff@…" is "Sweep Staff",
// shown as "Sweep S." (accountName and shortName in shared/names.ts).
const worldNameOf = (email) => {
  const words = email.split("@")[0].split(/[._]/).map((word) => word[0].toUpperCase() + word.slice(1));
  return words.length > 1 ? `${words[0]} ${words.at(-1)[0]}.` : words[0];
};
const clickMiddle = async (page, locator) => {
  const box = await locator.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
// Everyone in sight (and you) has stood still a moment: nobody is walking.
const settled = (page) =>
  page.waitForFunction(
    () => {
      const at = [...document.querySelectorAll('[role="button"][aria-label], [data-testid="world-me"]')].map((e) => {
        const r = e.getBoundingClientRect();
        return `${e.getAttribute("aria-label")}:${Math.round(r.x)},${Math.round(r.y)}`;
      });
      const now = at.join("|");
      const last = window.__settled;
      window.__settled = { now, still: last?.now === now ? last.still + 1 : 0 };
      return window.__settled.still >= 4;
    },
    null,
    { polling: 300, timeout: WALK_MS }
  );
const inGarden = (page) =>
  page.waitForFunction(() => document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label")?.startsWith("Garden"), null, { timeout: 2000 }).then(
    () => true,
    () => false
  );
// Back to the Garden from wherever an earlier check left you (the backyard
// has no Garden pad), by the World menu's Garden row, as world-fullscreen does.
const toGarden = async (page) => {
  await settled(page);
  if (await inGarden(page)) return;
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  const row = page.getByTestId("world-menu-garden");
  if ((await row.count()) === 0) throw new Error(`not in the Garden and no Garden row in the menu from "${await page.getByTestId("world-title").getAttribute("aria-label")}"`);
  await row.click();
  await page.waitForFunction(() => document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label")?.startsWith("Garden"), null, { timeout: 30_000 });
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  await settled(page);
};
// On the paved circle, clear of the table.
const lawn = async (page, step) => {
  const stage = await page.getByTestId("world-stage").boundingBox();
  // Left of the fountain, as the iOS flow taps (30%, 45%): the notices board stands below the fountain.
  await page.mouse.click(stage.x + stage.width * (0.3 + 0.04 * step), stage.y + stage.height * 0.47);
};
const signedIn = async (email, step) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  await toGarden(page);
  await lawn(page, step);
  return page;
};
const myPose = (page, want) =>
  page
    .waitForFunction((label) => document.querySelector('[data-testid="world-me"]')?.getAttribute("aria-label") === label, want, { timeout: WALK_MS })
    .then(() => true, () => false);
const chair = (page, side) => page.getByRole("button", { name: `Garden table, ${side} chair, sit down`, exact: true }).first();
const zzz = (page, label) => page.locator(`[data-testid="world-napping"][aria-label="${label}"]`);
// Whether `label`'s "z z z" shows (or, `shown` false, has gone) within `ms`.
const napsWithin = (page, label, ms, shown = true) =>
  zzz(page, label)
    .first()
    .waitFor({ state: shown ? "visible" : "detached", timeout: ms })
    .then(() => true, () => false);
/** Time standing still is what's checked here: nothing to wait on but the clock. */
const hold = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  const admin = await signedIn(seed.people.admin, 0);
  const staff = await signedIn(seed.people.staff, 1);
  const staffName = worldNameOf(seed.people.staff);
  // Each is timed from their own last action: Staff from sitting down, Admin
  // from stopping on the lawn. Nobody touches anything after that.
  await clickMiddle(staff, chair(staff, "right"));
  if (!(await myPose(staff, "You, sitting"))) failures.push(`the right chair didn't seat ${staffName}`);
  const staffStill = Date.now();
  await lawn(admin, 0);
  await settled(admin);
  const adminStill = Date.now();
  // 15 seconds after Staff sat (and less after Admin stopped), nobody naps yet.
  await hold(Math.max(0, staffStill + 15_000 - Date.now()));
  if (Date.now() - staffStill < 19_000 && (await zzz(admin, `${staffName} is napping`).count())) failures.push(`${staffName} napped before 20 seconds still`);
  if (Date.now() - adminStill < 19_000 && (await zzz(admin, "You're napping").count())) failures.push("Admin napped on their own screen before 20 seconds still");
  await hold(Math.max(0, Math.max(staffStill, adminStill) + 21_500 - Date.now()));
  if (!(await napsWithin(admin, `${staffName} is napping`, 5_000))) failures.push(`after 21 seconds still, Admin doesn't see ${staffName} napping`);
  if (!(await napsWithin(admin, "You're napping", 5_000))) failures.push("after 21 seconds still, Admin isn't napping on their own screen");
  if (!(await napsWithin(staff, "You're napping", 5_000))) failures.push(`after 21 seconds still, ${staffName} isn't napping on their own screen`);
  await shot(admin, "both-asleep");
  await shot(staff, "staff-own-screen");

  // A tap on the lawn wakes Admin at once; Staff sleeps on.
  await lawn(admin, 1);
  if (!(await napsWithin(admin, "You're napping", 1_000, false))) failures.push("a tap didn't wake Admin at once on their own screen");
  if (!(await zzz(admin, `${staffName} is napping`).count())) failures.push(`Admin's tap woke ${staffName}`);
  await settled(admin);
  await shot(admin, "admin-awake");

  // Admin's people list marks Staff napping. (An open list keeps Admin awake.)
  await clickMiddle(admin, admin.getByTestId("world-people"));
  await admin.getByTestId("world-people-panel").waitFor();
  const marked = await admin
    .getByText("💤 Napping")
    .first()
    .waitFor({ timeout: 5_000 })
    .then(() => true, () => false);
  if (!marked) failures.push(`the people list doesn't say ${staffName} is napping`);
  // The panel and its rows fade in one after another: the picture waits for them.
  await hold(1_200);
  await shot(admin, "people-list");
  await admin.getByTestId("world-people-x").click();

  // Staff opens the World menu: busy on a screen only Staff sees. Admin sees Staff wake.
  await staff.getByTestId("world-title").click();
  await staff.getByTestId("world-menu").waitFor();
  if (!(await napsWithin(staff, "You're napping", 1_000, false))) failures.push(`opening the menu didn't wake ${staffName} on their own screen`);
  if (!(await napsWithin(admin, `${staffName} is napping`, 3_000, false))) failures.push(`${staffName} opened a menu and Admin didn't see them wake within 3 seconds`);
  await shot(admin, "staff-awake");
  await staff.getByTestId("world-menu-close").click();
} catch (error) {
  failures.push(failureLine(error));
} finally {
  await browser.close();
}
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Napping: 20 seconds still naps you on everyone's screen, sitting or standing, the people list says so, and a tap or an open menu wakes you." : `${failures.length} step(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);
