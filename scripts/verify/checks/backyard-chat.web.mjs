#!/usr/bin/env node
// The World's chat in the backyard: two people, one in their backyard and one
// in the Garden. First the owner says a line at home: it stays in their log,
// tagged [Home], in the backyard, out in the Garden and back in the backyard,
// and the Garden never sees it. In the backyard you read the Garden's lines and what you say
// there reaches the Garden, tagged [Backyard]. Then out to the Garden and back
// in, and the chat is still there both ways. Then, in the Garden, the log
// pages back through the week's chat (the seed's history) as it's scrolled
// up, to its start; and a line said while someone reads older ones shows a
// "New messages" cue instead of pulling their log down. Join and leave lines:
// someone who comes and goes while you're there shows in your log, and the
// seed's week of old ones never does, however far back.
// The World's accessible targets don't take clicks themselves (the stage
// above them does), so a pad is clicked at its middle, as a finger would.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { CHAT_COMINGS_PEOPLE, CHAT_VISITOR, person as sweepPerson } from "../../lib/sweepSeedData.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-backyard-chat";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const HEAR_MS = 15_000;
// A rerun on the same backend says new lines, so an old one can't pass it.
const STAMP = String(Date.now()).slice(-5);
const FROM_GARDEN = `Anyone out back? ${STAMP}`;
const FROM_YARD = `In my backyard ${STAMP}`;
const FROM_HOME = `Said at home ${STAMP}`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const person = async (email, name) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 430, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-me").waitFor({ state: "attached" });
  await page.waitForTimeout(1500);
  return { page, name };
};

const shot = ({ page, name }, what) => page.screenshot({ path: `${OUT}/backyard-chat-${name}-${what}.png` });
const titled = ({ page }, pattern) =>
  page.waitForFunction((source) => new RegExp(source).test(document.querySelector('[data-testid="world-title"]')?.textContent ?? ""), pattern.source, { timeout: 30_000 }).then(
    () => true,
    () => false
  );
const menu = async ({ page }, entry) => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  const item = page.getByTestId(`world-menu-${entry}`);
  if ((await item.count()) > 0) {
    await item.click();
    return true;
  }
  await page.getByTestId("world-menu-close").click();
  return false;
};
const clickMiddle = async (page, locator) => {
  const box = await locator.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const intoHome = async (who) => {
  const here = await who.page.getByTestId("world-title").textContent();
  if (/home/i.test(here ?? "") && !/backyard/i.test(here ?? "")) return true;
  await menu(who, "home");
  return titled(who, /home/i);
};
const intoBackyard = async (who) => {
  const here = await who.page.getByTestId("world-title").textContent();
  if (/backyard/i.test(here ?? "")) return true;
  await intoHome(who);
  if (await menu(who, "backyard")) return titled(who, /backyard/i);
  const pad = who.page.getByLabel("Go to Backyard");
  await pad.waitFor({ state: "attached" });
  await who.page.waitForTimeout(800);
  // Still at home for 20 s while the visitor came and went, they nap (world-nap), and a napper's first tap only
  // wakes them: wake them first, so the tap on the pad walks them through.
  const napping = who.page.locator(`[data-testid="world-napping"][aria-label="You're napping"]`);
  if (await napping.count()) {
    await clickMiddle(who.page, pad);
    await napping.waitFor({ state: "detached", timeout: 5_000 }).catch(() => {});
  }
  await clickMiddle(who.page, pad);
  return titled(who, /backyard/i);
};
const toGarden = async (who) => {
  await menu(who, "garden");
  return titled(who, /Garden/);
};
const say = async ({ page }, text) => {
  await page.getByTestId("world-chat-input").fill(text);
  await page.getByTestId("world-send").click();
};
// A line by what it says, and where it was said ("in Backyard"), from its label.
const hears = ({ page }, text, where) =>
  page
    .waitForFunction(
      ({ text, where }) =>
        [...document.querySelectorAll('[data-testid="world-chat-line"]')].some((line) => {
          const label = line.getAttribute("aria-label") ?? "";
          return label.includes(text) && (where === null ? !/, in /.test(label) : label.endsWith(`, in ${where}`));
        }),
      { text, where },
      { timeout: HEAR_MS }
    )
    .then(
      () => true,
      () => false
    );
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const lineCount = ({ page }) => page.locator('[data-testid="world-chat-line"], [data-testid="world-chat-system"]').count();
// Scrolls the log up with the wheel over it, as a mouse would.
const scrollLogUp = async ({ page }) => {
  const box = await page.getByTestId("world-chat-log").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -4000);
};
// Where the log is scrolled: px from its top, and from its bottom. (Playwright's
// isVisible doesn't know a line was scrolled out of the log's box.)
const logAt = ({ page }) =>
  page.getByTestId("world-chat-log").evaluate((el) => ({ top: el.scrollTop, fromBottom: el.scrollHeight - el.clientHeight - el.scrollTop }));
// Up to the start of the week's chat, a page at a time. Says how many lines each scroll showed.
const scrollToStart = async (who) => {
  // The newest page has come in.
  await who.page.waitForFunction(() => document.querySelectorAll('[data-testid="world-chat-line"], [data-testid="world-chat-system"]').length >= 20, null, { timeout: HEAR_MS }).catch(() => {});
  const counts = [await lineCount(who)];
  for (let i = 0; i < 12 && (await who.page.getByTestId("world-chat-start").count()) === 0; i++) {
    const before = counts[counts.length - 1];
    await scrollLogUp(who);
    // An older page came in, or the start of the week showed.
    await who.page
      .waitForFunction(
        (shown) =>
          document.querySelectorAll('[data-testid="world-chat-line"], [data-testid="world-chat-system"]').length > shown ||
          document.querySelector('[data-testid="world-chat-start"]') !== null,
        before,
        { timeout: 8_000 }
      )
      .catch(() => {});
    counts.push(await lineCount(who));
  }
  // The last page came in above the line being read, which stays put: up once more to the start.
  await scrollLogUp(who);
  await who.page.waitForFunction(() => document.querySelector('[data-testid="world-chat-log"]').scrollTop < 30, null, { timeout: 8_000 }).catch(() => {});
  return counts;
};

// The seed's people whose old join and leave lines are in the week's chat
// (chatHistoryRows): a line's label starts with their first name.
const SEEDED = new Set(CHAT_COMINGS_PEOPLE.map((who) => who.name.split(" ")[0]));
const fromSeed = (label) => SEEDED.has(label.split(" ")[0]);
// Every join and leave line in the log, by its label.
const comings = ({ page }) => page.locator('[data-testid="world-chat-system"]').evaluateAll((lines) => lines.map((line) => line.getAttribute("aria-label") ?? ""));

let owner;
let neighbour;
try {
  owner = await person(seed.people.admin, "owner");
  neighbour = await person(seed.people.staff, "garden");
  if (!(await titled(neighbour, /Garden/))) await toGarden(neighbour);
  // Someone comes into the World and goes while the neighbour is there: a
  // join line now, and a left line a minute on (by the time the log is paged back).
  const before = await comings(neighbour);
  const visitor = await person(sweepPerson(CHAT_VISITOR).email, "visitor");
  // Their name as the neighbour's log shows it, from the join line that just
  // came in: one more of it than before (a rerun on the same backend has the last run's).
  const visitorJoin = await neighbour.page
    .waitForFunction(
      (known) => {
        const labels = [...document.querySelectorAll('[data-testid="world-chat-system"]')].map((line) => line.getAttribute("aria-label") ?? "");
        const count = (list, label) => list.filter((one) => one === label).length;
        return labels.find((label) => label.endsWith(" joined the World") && count(labels, label) > count(known, label)) ?? null;
      },
      before,
      { timeout: HEAR_MS }
    )
    .then((found) => found.jsonValue(), () => null);
  expect("garden: the visitor's join line didn't come in", visitorJoin !== null);
  const visitorName = visitorJoin?.replace(/ joined the World$/, "") ?? "(no visitor)";
  // Leaving from the menu, as a person would: the app says goodbye (a page
  // load wouldn't, and the sweep would notice only minutes later).
  expect("visitor: no Leave in the menu", await menu(visitor, "leave"));
  await visitor.page.getByTestId("world-leave-confirm").click();
  await visitor.page.getByTestId("world-title").waitFor({ state: "detached" });
  // Their page stays open until their left line is in: leaving sends world.leave without waiting for it, and closing
  // the page at once could drop it, so the server would still have them in the World (no left line, and the next
  // run's visitor no join line), where a phone, still running, gets it through.
  const visitorLines = Date.now();

  // At home: a line said there.
  expect("owner: didn't get home", await intoHome(owner));
  await owner.page.getByTestId("world-chat-input").waitFor();
  await say(owner, FROM_HOME);
  expect("home: didn't show your own line", await hears(owner, FROM_HOME, null));
  await shot(owner, "said-at-home");

  expect("owner: didn't get into the backyard", await intoBackyard(owner));
  await owner.page.waitForTimeout(1500);
  expect("owner: no chat box in the backyard", await owner.page.getByTestId("world-chat-input").isVisible());
  await shot(owner, "arrived");
  // What you said at home is still in your log out back, tagged [Home].
  expect("backyard: your line from home went missing", await hears(owner, FROM_HOME, "Home"));

  // Reading: the Garden's line shows in the backyard, tagged.
  await say(neighbour, FROM_GARDEN);
  expect("backyard: didn't show the Garden's line, tagged [Garden]", await hears(owner, FROM_GARDEN, "The Garden"));
  await shot(owner, "reads-garden");

  // Talking: the backyard's line shows in the backyard and in the Garden, tagged.
  await say(owner, FROM_YARD);
  expect("backyard: didn't show your own line", await hears(owner, FROM_YARD, null));
  await owner.page.waitForTimeout(600);
  await shot(owner, "said");
  expect("garden: didn't hear the backyard's line, tagged [Backyard]", await hears(neighbour, FROM_YARD, "Backyard"));
  await neighbour.page.waitForTimeout(600);
  await shot(neighbour, "hears-backyard");

  // Out to the Garden and back in: the chat is there all along.
  expect("owner: didn't get to the Garden", await toGarden(owner));
  expect("garden: the owner's backyard line went missing", await hears(owner, FROM_YARD, "Backyard"));
  expect("garden: the owner's line from home went missing", await hears(owner, FROM_HOME, "Home"));
  // The Garden never heard it.
  expect("garden: the neighbour saw a line said at someone's home", !(await hears(neighbour, FROM_HOME, "Home")));
  await owner.page.waitForTimeout(600);
  await shot(owner, "left-to-garden");
  expect("owner: didn't get back into the backyard", await intoBackyard(owner));
  await owner.page.waitForTimeout(1200);
  expect("back in the backyard: the chat box is gone", await owner.page.getByTestId("world-chat-input").isVisible());
  expect("back in the backyard: the Garden's line went missing", await hears(owner, FROM_GARDEN, "The Garden"));
  expect("back in the backyard: your earlier line went missing", await hears(owner, FROM_YARD, "Backyard"));
  expect("back in the backyard: your line from home went missing", await hears(owner, FROM_HOME, "Home"));
  await shot(owner, "back-in-backyard");

  // The visitor's left line comes a minute after they went.
  await neighbour.page
    .waitForFunction(
      ({ name, known }) =>
        [...document.querySelectorAll('[data-testid="world-chat-system"]')].filter((line) => (line.getAttribute("aria-label") ?? "").startsWith(`${name} left`)).length >
        known.filter((label) => label.startsWith(`${name} left`)).length,
      { name: visitorName, known: before },
      { timeout: Math.max(5_000, visitorLines + 120_000 - Date.now()) }
    )
    .catch(() => {});
  await visitor.page.context().close();

  // The week's chat, 25 lines at a time: the neighbour scrolls their log up in the Garden.
  const counts = await scrollToStart(neighbour);
  expect(`garden: scrolling up didn't page back (lines shown: ${counts.join(", ")})`, counts[counts.length - 1] >= counts[0] + 60);
  expect("garden: no 'start of the week's chat' at the top", (await neighbour.page.getByTestId("world-chat-start").count()) === 1 && (await logAt(neighbour)).top < 30);
  await shot(neighbour, "start-of-week");

  // Join and leave lines, back to the start of the week: the visitor's, and none of the seed's old ones.
  const shown = await comings(neighbour);
  const old = shown.filter(fromSeed);
  expect(`garden: old join and leave lines showed: ${old.slice(0, 3).join("; ")}`, old.length === 0);
  expect(`garden: the visitor's join line didn't show (${shown.join("; ")})`, shown.includes(`${visitorName} joined the World`));
  const leftLines = (labels) => labels.filter((label) => label.startsWith(`${visitorName} left`)).length;
  expect(`garden: the visitor's left line didn't show (${shown.join("; ")})`, leftLines(shown) > leftLines(before));
  await shot(neighbour, "comings");

  // Reading old lines: a new one doesn't pull the log down, a cue says it's there.
  const LATE = `While you scrolled ${STAMP}`;
  await say(owner, LATE);
  expect("garden: no 'New messages' cue while reading older lines", await neighbour.page.getByTestId("world-chat-new").waitFor({ timeout: HEAR_MS }).then(() => true, () => false));
  expect("garden: a new line pulled the log down from the older lines", (await logAt(neighbour)).top < 30);
  await shot(neighbour, "new-messages");
  await neighbour.page.getByTestId("world-chat-new").click();
  expect("garden: the new line isn't in the log", await hears(neighbour, LATE, "Backyard"));
  const down = await neighbour.page
    .getByTestId("world-chat-log")
    .evaluate((el) => new Promise((done) => {
      const until = Date.now() + 5_000;
      const look = () => (el.scrollHeight - el.clientHeight - el.scrollTop < 10 ? done(true) : Date.now() > until ? done(false) : requestAnimationFrame(look));
      look();
    }));
  expect("garden: the cue didn't take you down to the newest", down);
  expect("garden: the cue stayed after going to the newest", !(await neighbour.page.getByTestId("world-chat-new").isVisible()));
  await shot(neighbour, "back-to-newest");
} catch (error) {
  failures.push(failureLine(error));
  if (owner) await shot(owner, "failed").catch(() => {});
  if (neighbour) await shot(neighbour, "failed").catch(() => {});
} finally {
  // Back to the Garden: the checks after this one (and the iOS ones, on the
  // same account) start from wherever you were left.
  const where = owner ? await owner.page.getByTestId("world-title").textContent({ timeout: 5_000 }).catch(() => null) : null;
  if (owner && !/Garden/.test(where ?? "")) {
    await toGarden(owner).catch(() => {});
    await owner.page.waitForTimeout(1500);
  }
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Backyard: a line said at home stays in your log in the backyard, in the Garden and back again, and the Garden never sees it. The World's chat shows there, what you say there reaches the Garden tagged [Backyard], and it's all still there after leaving and coming back. The log pages back to the start of the week, showing the join and leave lines from while you're there and none of the week's old ones, and a new line while you read shows a cue."
    : `${failures.length} step(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
