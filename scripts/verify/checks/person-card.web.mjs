#!/usr/bin/env node
// Someone you tap in the World: the menu's door asks them to invite you home,
// they get the request card and invite you, and you get the invite card.
// More opens their profile (no games against them yet); the People list
// opens the same profile, here for someone with games seeded against the
// admin (scripts/lib/sweepSeedData.mjs, worldVersus and cafeVersus), and for
// someone in the app and someone not here, who aren't in the World. Each
// profile shows their Plains fighter, or says they've never been.
// Screenshots of each, on both phones. The World's accessible targets don't
// take clicks themselves (the stage above them does), so a click lands at a
// target's middle, as a finger would.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { ADMIN_FIGHTER_LEVEL, CLASSED_PERSON, person } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-person-card";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
// One of the seed's PLAYING people (scripts/lib/sweepSeedData.mjs): in a game, never in the Plains.
const IN_APP_PERSON = 2;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};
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
const inGarden = (page) =>
  page.waitForFunction(() => document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label")?.startsWith("Garden"), null, { timeout: 2000 }).then(
    () => true,
    () => false
  );
// Resolves once an element has stopped moving and fading for a few frames (a card's pop-in, a sheet sliding up).
const settled = (locator) =>
  locator.evaluate(
    (el) =>
      new Promise((done) => {
        let last = "";
        let same = 0;
        const tick = () => {
          const box = el.getBoundingClientRect();
          const now = `${box.x},${box.y},${box.width},${box.height},${getComputedStyle(el).opacity}`;
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 5) done();
          else requestAnimationFrame(tick);
        };
        tick();
      })
  );
// The World opens where you last were, and the checks before this one share
// the backend and accounts (farm-chat-over-prices leaves the admin in their
// backyard, chapel-pews in the Chapel, home-furniture at home), so each
// player goes to the Garden first, by the title's menu, which has the Garden
// from every other place.
const toGarden = async (page) => {
  if (await inGarden(page)) return;
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  const entry = page.getByTestId("world-menu-garden");
  if ((await entry.count()) === 0) throw new Error(`not in the Garden and no Garden in the menu from "${await page.getByTestId("world-title").getAttribute("aria-label")}"`);
  await entry.click();
  await page.waitForFunction(() => document.querySelector('[data-testid="world-title"]')?.getAttribute("aria-label")?.startsWith("Garden"), null, { timeout: 30_000 });
  await page.getByTestId("world-me").waitFor({ state: "attached" });
};
const signedIn = async (email) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } })).newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  await toGarden(page);
  return page;
};
const tapPerson = async (page, email) => {
  const target = page.getByRole("button", { name: worldNameOf(email), exact: true }).first();
  await target.waitFor({ state: "attached", timeout: 30_000 });
  await clickMiddle(page, target);
  await page.getByTestId("world-person-hud").waitFor();
  await settled(page.getByTestId("world-person-hud"));
};
// The profile's Plains fighter (PlainsFighter in src/world/plains/FighterGear.tsx), from what Convex saved: the
// leader and the people not here have been to the fields (scripts/lib/sweepSeedData.mjs); the admin, the staff
// member and the three in the app haven't. A screenshot of the box as `name`, and what it says.
const fighterOf = async (page, name) => {
  const box = page.getByTestId("world-profile-fighter");
  await box.waitFor({ timeout: 15_000 });
  await box.scrollIntoViewIfNeeded();
  await box.screenshot({ path: `${OUT}/${name}.png` });
  const level = page.getByTestId("world-profile-fighter-level");
  const said = {
    level: (await level.count()) ? await level.innerText() : null,
    none: (await page.getByTestId("world-profile-fighter-none").count()) > 0,
    sword: (await box.getByTestId("fighter-card-sword").count()) ? await box.getByTestId("fighter-card-sword").innerText() : null,
    helmet: (await box.getByTestId("fighter-card-helmet").count()) ? await box.getByTestId("fighter-card-helmet").innerText() : null,
    body: (await box.getByTestId("fighter-card-body").count()) ? await box.getByTestId("fighter-card-body").innerText() : null,
  };
  console.log(`${name}: ${JSON.stringify(said)}`);
  return said;
};
const closeSheet = async (page) => {
  await page.getByTestId("sheet-close").last().click();
  await page.getByTestId("world-profile").waitFor({ state: "hidden", timeout: 10_000 });
};

// Repeated runs (verify --repeat, CI's ×3) share one backend, and an ask
// that was answered leaves the asker holding an invite, so the door then
// says Go. Each run takes the next pair that hasn't asked yet. None of them
// is the admin and the leader, whose seeded games the People list step reads.
const PAIRS = [
  ["admin", "staff"],
  ["staff", "admin"],
  ["leader", "staff"],
  ["staff", "leader"],
];
const RUNS = `${OUT}/.person-card-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
const [askerRole, ownerRole] = PAIRS[run % PAIRS.length];
console.log(`run ${run + 1}: ${askerRole} asks ${ownerRole}`);

try {
  const pages = {};
  for (const role of ["admin", "staff", "leader"]) pages[role] = await signedIn(seed.people[role]);
  const { admin } = pages;
  const asker = pages[askerRole];
  const owner = pages[ownerRole];
  const ownerEmail = seed.people[ownerRole];

  // The menu, with the door.
  await tapPerson(asker, ownerEmail);
  const door = asker.getByTestId("world-hud-visit");
  await asker.getByTestId("world-person-hud").screenshot({ path: `${OUT}/person-menu.png` });
  const doorLabel = await door.getAttribute("aria-label");
  console.log(`door button: "${(await door.innerText()).replace(/\n/g, " / ")}", read as "${doorLabel}"`);
  await expect(asker, "the door asks them to invite you", /invite you to their home/.test(doorLabel ?? ""));
  const hud = await asker.getByTestId("world-person-hud").boundingBox();
  await expect(asker, "the menu fits the phone", hud.x >= 0 && hud.x + hud.width <= 430);
  await door.click();

  // The owner: the request card.
  const card = owner.getByTestId("world-knock").first();
  await card.waitFor({ timeout: 30_000 });
  await settled(card);
  await card.screenshot({ path: `${OUT}/request-card.png` });
  await owner.screenshot({ path: `${OUT}/request-owner.png` });
  await expect(owner, "the card says they'd like to visit", /would like to visit your home/.test(await card.innerText()));
  await asker.screenshot({ path: `${OUT}/request-asker.png` });

  // Asking again while it's open says so instead of sending another.
  await tapPerson(asker, ownerEmail);
  await expect(asker, "the door says it has asked", (await asker.getByTestId("world-hud-visit").innerText()).includes("Asked"));
  // Pressing it again only says you're waiting (and closes the menu).
  await asker.getByTestId("world-hud-visit").click();

  // Invite: the asker gets the normal invite card.
  await owner.getByTestId("world-knock-allow").first().click();
  const invite = asker.getByTestId("world-invite").first();
  await invite.waitFor({ timeout: 30_000 });
  await settled(invite);
  await invite.screenshot({ path: `${OUT}/invite-card.png` });
  await asker.screenshot({ path: `${OUT}/invite-asker.png` });
  await asker.getByTestId("world-invite-later").click();

  // More: the profile, with its games against them. Mostly none, but a check before this one on the same backend can
  // have seated the two together (mahjong does: "Mahjong, played 1" on #988's CI, run 49882250950), so the card has
  // come in when it shows either its "haven't played" line or a game's row.
  await tapPerson(asker, ownerEmail);
  await asker.getByTestId("world-hud-more").click();
  await asker.getByTestId("world-profile").waitFor();
  await asker.getByTestId("world-person-h2h").getByTestId(/^world-h2h-/).first().waitFor({ timeout: 15_000 });
  await settled(asker.getByTestId("world-profile"));
  await asker.screenshot({ path: `${OUT}/profile-more-no-games.png` });
  const ownerFighter = await fighterOf(asker, "fighter-more");
  // The seed gives the leader and the admin fighters (the admin's an upgrade chooser's, since #854); staff has never
  // been in the fields. Run 2 (staff asks the admin) expected none for the admin and failed whenever the check ran three
  // times in a row (#988's CI, run 49893804526).
  if (ownerRole === "leader") await expect(asker, `the leader's profile shows Lv. 6 (got ${ownerFighter.level})`, ownerFighter.level === "Lv. 6");
  else if (ownerRole === "admin") await expect(asker, `the admin's profile shows Lv. ${ADMIN_FIGHTER_LEVEL} (got ${ownerFighter.level})`, ownerFighter.level === `Lv. ${ADMIN_FIGHTER_LEVEL}`);
  else await expect(asker, `the ${ownerRole}, never in the fields, says so in one line`, ownerFighter.none && ownerFighter.level === null && ownerFighter.sword === null);
  const visit = asker.getByTestId("world-profile-visit");
  await expect(asker, "holding their invite, the profile's door says Go", (await visit.innerText()).includes("Go"));
  await expect(asker, "someone beside you has no Walk over on their profile", (await asker.getByTestId("world-profile-walk").count()) === 0);
  await closeSheet(asker);

  // The People list opens the same profile, here with games.
  await admin.getByTestId("world-people").click();
  await admin.getByTestId("world-people-panel").waitFor();
  await settled(admin.getByTestId("world-people-panel"));
  await admin.screenshot({ path: `${OUT}/people-list.png` });
  // In the panel: the leader's figure in the World behind it has the same name, and the stage takes clicks meant for it.
  const leaderRow = admin.getByTestId("world-people-panel").getByRole("button", { name: new RegExp(`^${worldNameOf(seed.people.leader).replace(".", "\\.")}`) }).first();
  await leaderRow.click();
  await admin.getByTestId("world-profile").waitFor();
  await admin.getByTestId("world-h2h-mahjong").waitFor({ timeout: 15_000 });
  await settled(admin.getByTestId("world-profile"));
  await admin.screenshot({ path: `${OUT}/profile-people-games.png` });
  const leaderFighter = await fighterOf(admin, "fighter-leader");
  await expect(admin, `the leader's fighter is Lv. 6 (got ${leaderFighter.level})`, leaderFighter.level === "Lv. 6");
  await expect(admin, `the leader holds an Iron sword (got ${leaderFighter.sword})`, /^Iron sword/.test(leaderFighter.sword ?? ""));
  await expect(admin, `the leader wears a Bronze helmet (got ${leaderFighter.helmet})`, /^Bronze helmet/.test(leaderFighter.helmet ?? ""));
  await expect(admin, `the leader wears Iron mail (got ${leaderFighter.body})`, /^Iron mail/.test(leaderFighter.body ?? ""));
  const mahjong = await admin.getByTestId("world-h2h-mahjong").getAttribute("aria-label");
  await expect(admin, `mahjong reads 5 played, 1 won, 2 lost, 1 drawn (got "${mahjong}")`, mahjong === `Mahjong: 5 played, you won 1, ${worldNameOf(seed.people.leader)} won 2, 1 drawn`);
  await expect(admin, "older Café games show as one row", (await admin.getByTestId("world-h2h-earlier").count()) === 1);
  await closeSheet(admin);

  // Someone in the app but not in the World: their profile says where they
  // are and has no door, invite or walk over.
  const openPeople = async () => {
    await admin.getByTestId("world-people").click();
    await admin.getByTestId("world-people-panel").waitFor();
    await settled(admin.getByTestId("world-people-panel"));
  };
  const noRoomActions = async (who) => {
    for (const id of ["world-profile-visit", "world-profile-invite"])
      await expect(admin, `${who}'s profile has no ${id}`, (await admin.getByTestId(id).count()) === 0);
  };
  // "In the app" is seen in the last 150 s (IN_APP_MS), and the seed's
  // appSeenAt is the seed's own time, so late in a long run nobody was left in
  // the list (8 Dec nightly). Someone the seed has playing, and who has never
  // been to the Plains, opens the Games tab in their own browser: their
  // heartbeat puts them in the app, not in the World.
  const inAppPage = await (await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } })).newPage();
  inAppPage.setDefaultTimeout(TIMEOUT_MS);
  await inAppPage.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(person(IN_APP_PERSON).email)}&secret=${encodeURIComponent(SECRET)}`);
  await inAppPage.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await inAppPage.goto(`${BASE}/games`);
  await openPeople();
  const inApp = admin.getByTestId("world-in-app").locator('[data-testid^="world-away-"]').first();
  await inApp.waitFor({ timeout: 30_000 });
  await inApp.click();
  await admin.getByTestId("world-profile").waitFor();
  await settled(admin.getByTestId("world-profile"));
  await admin.screenshot({ path: `${OUT}/profile-in-app.png` });
  const inAppWhere = await admin.getByTestId("world-profile-away").innerText();
  await expect(admin, `the in-app profile says where they are (got "${inAppWhere}")`, /In the app|🕹️/.test(inAppWhere));
  await noRoomActions("an in-app person");
  const inAppFighter = await fighterOf(admin, "fighter-in-app");
  await expect(admin, "someone in the app who has never been to the Plains: one line, no empty gear", inAppFighter.none && inAppFighter.sword === null);
  await closeSheet(admin);

  // Someone not here at all: Poke on their row opens the message, not the
  // profile; tapping their name opens the profile.
  await openPeople();
  await admin.getByTestId("world-offline-toggle").click();
  const offlineRows = admin.locator('[data-testid^="world-offline-"]').filter({ has: admin.locator('[data-testid^="world-away-"]') });
  await offlineRows.first().waitFor({ timeout: 30_000 });
  // Ari (person 26) has a seeded fighter and is first by name among those not here; people seen lately come first.
  const ari = offlineRows.filter({ hasText: /Ari S/ });
  const seededFighter = (await ari.count()) > 0;
  const offline = seededFighter ? ari.first() : offlineRows.first();
  const poke = offline.getByRole("button", { name: /^Poke / });
  if ((await poke.isEnabled()) === true) {
    await poke.click();
    await admin.getByTestId("world-poke-message").waitFor();
    await expect(admin, "Poke opens the message, not the profile", (await admin.getByTestId("world-profile").count()) === 0);
    await admin.getByRole("button", { name: "Cancel" }).last().click();
  } else console.log("poke is waiting out the hour: its button is off, so only the profile is tapped");
  await offline.locator('[data-testid^="world-away-"]').click();
  await admin.getByTestId("world-profile").waitFor();
  await settled(admin.getByTestId("world-profile"));
  await admin.screenshot({ path: `${OUT}/profile-offline.png` });
  const offlineWhere = await admin.getByTestId("world-profile-away").innerText();
  await expect(admin, `the offline profile says they're not here (got "${offlineWhere}")`, offlineWhere.includes("Not here right now"));
  await noRoomActions("an offline person");
  const offlineFighter = await fighterOf(admin, "fighter-offline");
  if (seededFighter) await expect(admin, `someone offline shows their saved level and sword (got ${JSON.stringify(offlineFighter)})`, /^Lv\. \d+$/.test(offlineFighter.level ?? "") && offlineFighter.sword !== null);
  else await expect(admin, `someone offline shows a fighter or says they've never been (got ${JSON.stringify(offlineFighter)})`, offlineFighter.level !== null || offlineFighter.none);
  await closeSheet(admin);

  await openPeople();
  const [classedFirst, classedLast] = person(CLASSED_PERSON).name.split(" ");
  const classedRow = admin.locator('[data-testid^="world-offline-"]').filter({ has: admin.locator('[data-testid^="world-away-"]'), hasText: new RegExp(`${classedFirst} ${classedLast[0]}\\.`) });
  if ((await admin.locator('[data-testid^="world-offline-"]').filter({ has: admin.locator('[data-testid^="world-away-"]') }).count()) === 0) await admin.getByTestId("world-offline-toggle").click();
  await admin.locator('[data-testid^="world-offline-"]').filter({ has: admin.locator('[data-testid^="world-away-"]') }).first().waitFor({ timeout: 30_000 });
  const showMore = admin.getByTestId("world-offline-more");
  while ((await classedRow.count()) === 0 && (await showMore.count()) > 0) {
    const shown = await admin.locator('[data-testid^="world-offline-"]').count();
    await showMore.click();
    await admin.waitForFunction((was) => document.querySelectorAll('[data-testid^="world-offline-"]').length > was, shown, { timeout: 30_000 });
  }
  await classedRow.first().waitFor({ timeout: 30_000 });
  await classedRow.first().scrollIntoViewIfNeeded();
  await classedRow.first().locator('[data-testid^="world-away-"]').click();
  await admin.getByTestId("world-profile").waitFor();
  await settled(admin.getByTestId("world-profile"));
  await fighterOf(admin, "fighter-classed");
  await expect(admin, "an Archer's profile names the class", (await admin.getByTestId("world-profile-fighter-class").innerText()) === "Archer");
  await expect(admin, "a classed player's profile has no Walk over", (await admin.getByTestId("world-profile-walk").count()) === 0);
  await closeSheet(admin);
} catch (error) {
  failures.push(failureLine(error));
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) await page.screenshot({ path: `${OUT}/person-card-failed-player-${i + 1}.png` }).catch(() => {});
} finally {
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Person card: the door asked for an invite, the owner invited from the request card, the asker got the invite, More and the People list opened the profile with and without games, and so did someone in the app and someone not here, each with their Plains fighter or a line saying they've never been."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
