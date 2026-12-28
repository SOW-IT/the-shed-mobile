#!/usr/bin/env node
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { offlineGamesLoaded } from "../../lib/offlineGames.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-gnome";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const ROUND_MS = 90_000;
const HOLE_KEYS = ["Digit1", "Digit2", "Digit3", "KeyQ", "KeyW", "KeyE", "KeyA", "KeyS", "KeyD", "KeyZ", "KeyX", "KeyC"];
const WORDS = new Set(["Fast!", "Quick", "Good", "Slow", "Guess"]);

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const pageErrors = [];

const run = async (label, options, steps) => {
  const context = await browser.newContext({ ...PINNED, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => pageErrors.push(`${label}: ${failureLine(error)}`));
  try {
    await steps(page, context);
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await context.close();
  }
};

const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const id = (page, testId) => page.getByTestId(testId).first();
const ready = (page) => page.getByText(/press space, to start/).first().waitFor({ timeout: 120_000 });
const number = (text) => Number((text ?? "").replace(/[,+]/g, ""));
const score = async (page) => number(await id(page, "game-score").textContent());
const scoreReaches = (page, points) =>
  page
    .waitForFunction((wanted) => Number(document.querySelector('[data-testid="game-score"]')?.textContent.replace(/,/g, "")) === wanted, points, { timeout: 1000 })
    .then(() => true, () => false);
const holding = (page, prefix) =>
  page.evaluate((start) => [...document.querySelectorAll(`[data-testid^="${start}"]`)].map((el) => Number(el.dataset.testid.slice(start.length))), prefix);
const waitFor = async (page, prefix, count = 1, ms = 20_000) => {
  const handle = await page.waitForFunction(
    ({ start, wanted }) => {
      const found = [...document.querySelectorAll(`[data-testid^="${start}"]`)].map((el) => Number(el.dataset.testid.slice(start.length)));
      return found.length >= wanted ? found : null;
    },
    { start: prefix, wanted: count },
    { timeout: ms, polling: 16 }
  );
  return handle.jsonValue();
};
const holeCentre = async (page, hole) => {
  const box = await id(page, `gnome-hole-${hole}`).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height * 0.6 };
};
const tapHole = async (page, hole) => {
  const at = await holeCentre(page, hole);
  await page.mouse.click(at.x, at.y);
};
const markAt = (page, hole) =>
  page
    .waitForFunction(
      (target) => {
        const cell = document.querySelector(`[data-testid="gnome-hole-${target}"]`)?.getBoundingClientRect();
        if (!cell) return null;
        const mark = [...document.querySelectorAll('[data-testid="gnome-mark"]')].find((el) => {
          const box = el.getBoundingClientRect();
          return box.left + box.width / 2 > cell.left && box.left + box.width / 2 < cell.right && box.top < cell.top + cell.height / 2 && box.bottom > cell.top - 40;
        });
        if (!mark) return null;
        return { points: mark.querySelector('[data-testid="gnome-mark-points"]').textContent, word: mark.querySelector('[data-testid="gnome-mark-word"]').textContent };
      },
      hole,
      { timeout: 5000, polling: 16 }
    )
    .then((handle) => handle.jsonValue(), () => null);
const upFor = (page, holes, ms) =>
  page.waitForFunction(
    ({ wanted, after }) => {
      const seen = (window.gnomeCheckUp ??= new WeakMap());
      const now = performance.now();
      return wanted.every((hole) => {
        const gnome = document.querySelector(`[data-testid="gnome-up-${hole}"]`);
        if (!gnome) return true;
        if (!seen.has(gnome)) seen.set(gnome, now);
        return now - seen.get(gnome) >= after;
      });
    },
    { wanted: holes, after: ms },
    { timeout: 5000, polling: 16 }
  );
const ripe = (page, after, count = 1, timeout = 20_000) =>
  page
    .waitForFunction(
      ({ age, wanted }) => {
        const seen = (window.gnomeCheckRipe ??= new WeakMap());
        const now = performance.now();
        const up = [...document.querySelectorAll('[data-testid^="gnome-up-"]')].map((el) => {
          if (!seen.has(el)) seen.set(el, now);
          return { hole: Number(el.dataset.testid.slice("gnome-up-".length)), since: seen.get(el) };
        });
        const aged = up.filter((gnome) => now - gnome.since >= age && now - gnome.since < age + 250);
        for (const gnome of aged) {
          const together = aged.filter((other) => Math.abs(other.since - gnome.since) < 20);
          if (together.length >= wanted) return together.slice(0, wanted).map((other) => other.hole);
        }
        return null;
      },
      { age: after, wanted: count },
      { timeout, polling: 16 }
    )
    .then((handle) => handle.jsonValue());
const clockHolds = (page, ms) =>
  page
    .waitForFunction(
      (after) => {
        const text = document.querySelector('[data-testid="gnome-time"]')?.textContent;
        const held = (window.gnomeCheckClock ??= { text, since: performance.now() });
        if (held.text !== text) return "moved";
        return performance.now() - held.since >= after ? "held" : null;
      },
      ms,
      { timeout: ms + 5000, polling: 50 }
    )
    .then((handle) => handle.jsonValue());
const emptyHole = async (page) => {
  const taken = new Set([...(await holding(page, "gnome-up-")), ...(await holding(page, "gnome-sunflower-")), ...(await holding(page, "gnome-bonked-")), ...(await holding(page, "gnome-drooped-")), ...(await holding(page, "gnome-ducking-"))]);
  return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].find((hole) => !taken.has(hole));
};
const signIn = async (page, email) => {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
};

await run("round", { viewport: { width: 390, height: 844 } }, async (page) => {
  await signIn(page, seed.people.staff);
  await page.goto(`${BASE}/games/leaderboard?game=gnome`);
  const mineBefore = id(page, "leaderboard-mine-score");
  const before = await Promise.race([
    mineBefore.waitFor({ timeout: 30_000 }).then(async () => number(await mineBefore.textContent())),
    page.getByText("No scores yet").first().waitFor({ timeout: 30_000 }).then(() => 0),
  ]);
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-gnome").click();
  await page.waitForURL(/\/games\/gnome/);
  await ready(page);
  await page.screenshot({ path: `${OUT}/gnome-start-card.png` });

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(" ");
  await expect(page, "space starts the round and its clock", page.waitForFunction(() => document.querySelector('[data-testid="gnome-time"]')?.textContent === "0:59", undefined, { timeout: 5000 }).then(() => true, () => false));

  const [first] = await ripe(page, 150);
  await tapHole(page, first);
  const hit = await markAt(page, first);
  await expect(page, `a tapped gnome shows its points and a word (${JSON.stringify(hit)})`, hit !== null && /^\+\d+$/.test(hit.points) && number(hit.points) >= 10 && number(hit.points) <= 100 && WORDS.has(hit.word));
  await expect(page, "the gnome shows it was bonked", id(page, `gnome-bonked-${first}`).waitFor({ timeout: 2000 }).then(() => true, () => false));
  await expect(page, "the score is the gnome's points", scoreReaches(page, number(hit?.points)));
  await page.screenshot({ path: `${OUT}/gnome-hit.png` });

  await page.waitForFunction(() => !document.querySelector('[data-testid^="gnome-up-"]'), undefined, { timeout: 5000 }).catch(() => {});
  const beforeKey = await score(page);
  const [keyed] = await ripe(page, 150);
  await page.keyboard.press(HOLE_KEYS[keyed]);
  const keyHit = await markAt(page, keyed);
  await expect(page, `a key hits the gnome in its hole (${JSON.stringify(keyHit)})`, keyHit !== null && /^\+\d+$/.test(keyHit.points));
  await expect(page, "the key's hit adds its points", scoreReaches(page, beforeKey + number(keyHit?.points)));

  const [sunflower] = await waitFor(page, "gnome-sunflower-");
  const beforeSunflower = await score(page);
  await tapHole(page, sunflower);
  const lost = await markAt(page, sunflower);
  await expect(page, `a sunflower costs 50 (${JSON.stringify(lost)})`, lost?.points === "-50" && lost.word === "Sunflower!");
  await expect(page, "the sunflower droops", id(page, `gnome-drooped-${sunflower}`).waitFor({ timeout: 2000 }).then(() => true, () => false));
  await expect(page, "the score drops by 50, never below nothing", scoreReaches(page, Math.max(0, beforeSunflower - 50)));
  await page.screenshot({ path: `${OUT}/gnome-sunflower.png` });

  const tapEmpty = async () => {
    const empty = await emptyHole(page);
    const beforeEmpty = await score(page);
    await tapHole(page, empty);
    return { beforeEmpty, missed: await markAt(page, empty) };
  };
  const firstTry = await tapEmpty();
  await scoreReaches(page, Math.max(0, firstTry.beforeEmpty + number(firstTry.missed?.points)));
  const { beforeEmpty, missed } = firstTry.missed?.points === "-15" ? firstTry : await tapEmpty();
  await expect(page, `an empty hole costs 15 (${JSON.stringify(missed)})`, missed?.points === "-15" && missed.word === "Missed");
  await expect(page, "the score drops by 15, never below nothing", scoreReaches(page, Math.max(0, beforeEmpty - 15)));

  await page.getByRole("button", { name: "Back to the games" }).click();
  await expect(page, "leaving the round asks first", page.getByText("Leave this game?").first().waitFor({ timeout: 10_000 }).then(() => true, () => false));
  const held = await id(page, "gnome-time").textContent();
  await expect(page, "the clock holds while the dialog is up", (await clockHolds(page, 1600)) === "held");
  await page.screenshot({ path: `${OUT}/gnome-paused.png` });
  await page.getByText("Continue", { exact: true }).first().click();
  await page.getByText("Leave this game?").first().waitFor({ state: "hidden" });
  await expect(page, "the clock runs again after Continue", page.waitForFunction((was) => document.querySelector('[data-testid="gnome-time"]')?.textContent !== was, held, { timeout: 3000 }).then(() => true, () => false));

  const beforePair = await score(page);
  const pair = await ripe(page, 130, 2, 45_000);
  const points = await Promise.all(pair.slice(0, 2).map((hole) => holeCentre(page, hole)));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points.map((at, i) => ({ x: at.x, y: at.y, id: i + 1 })) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  const both = await Promise.all(pair.slice(0, 2).map((hole) => markAt(page, hole)));
  await expect(page, `two fingers hit two gnomes at once (${JSON.stringify(both)})`, both.every((mark) => mark !== null && /^\+\d+$/.test(mark.points)));
  await expect(page, "both hits count", scoreReaches(page, beforePair + both.reduce((sum, mark) => sum + number(mark?.points), 0)));
  await page.screenshot({ path: `${OUT}/gnome-two-fingers.png` });

  const tapped = new Set();
  while (!(await id(page, "game-over").isVisible())) {
    const next = await page
      .waitForFunction(
        (done) => {
          if (document.querySelector('[data-testid="game-over"]')) return [];
          const up = [...document.querySelectorAll('[data-testid^="gnome-up-"]')].map((el) => el.dataset.testid);
          return up.some((tid) => !done.includes(tid)) ? up : null;
        },
        [...tapped],
        { timeout: ROUND_MS, polling: 50 }
      )
      .then((handle) => handle.jsonValue());
    tapped.clear();
    const holes = next.map((tid) => Number(tid.slice("gnome-up-".length)));
    await upFor(page, holes, 280).catch(() => {});
    const still = new Set(await holding(page, "gnome-up-"));
    for (const hole of holes) {
      tapped.add(`gnome-up-${hole}`);
      if (still.has(hole)) await tapHole(page, hole);
    }
  }
  await id(page, "game-over").waitFor({ timeout: ROUND_MS });
  await id(page, "game-final-score").waitFor();
  await id(page, "gnome-stat-best").waitFor();
  await page.screenshot({ path: `${OUT}/gnome-over.png` });
  await expect(page, "the card says the time is up", (await id(page, "game-over-detail").textContent()) === "Time's up.");
  const hitLine = await id(page, "gnome-stat-hit").textContent();
  await expect(page, `the card counts the gnomes hit (${hitLine})`, /^\d+ of 112$/.test(hitLine ?? "") && number(hitLine.split(" ")[0]) >= 5);
  await expect(page, "the card has the average tap", /^\d+ ms$/.test((await id(page, "gnome-stat-average").textContent()) ?? ""));
  await expect(page, "the card has the quickest tap", /^\d+ ms$/.test((await id(page, "gnome-stat-best").textContent()) ?? ""));
  await expect(page, "taps after a person's reaction time leave no guesses on the card", !(await id(page, "gnome-stat-guesses").isVisible()));
  const final = number(await id(page, "game-final-score").textContent());
  await expect(page, "the final score is the round's", final === (await score(page)) && final > 0);
  await expect(page, "the round is saved, not a practice", !(await page.getByText("Practice run. Not saved.").first().isVisible()));

  await expect(page, "the card says the round went on the leaderboard", page.getByText("Saved to the leaderboard.").first().isVisible());
  await id(page, "game-over").getByRole("button", { name: "Leaderboard" }).click();
  await id(page, "leaderboard-mine-score").waitFor({ timeout: 30_000 });
  await page
    .waitForFunction((wanted) => Number(document.querySelector('[data-testid="leaderboard-mine-score"]')?.textContent?.replace(/,/g, "")) === wanted, Math.max(before, final), { timeout: 30_000 })
    .catch(() => {});
  const mine = number(await id(page, "leaderboard-mine-score").textContent());
  await expect(page, `the leaderboard has the round (${mine} for ${final}, best before ${before})`, mine === Math.max(before, final));
  await page.screenshot({ path: `${OUT}/gnome-leaderboard.png` });
});

const firstHit = async (page) => {
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(" ");
  const [hole] = await ripe(page, 150);
  await tapHole(page, hole);
  return markAt(page, hole);
};

await run("guest-offline", { viewport: { width: 390, height: 844 } }, async (page, context) => {
  const gamesLoaded = offlineGamesLoaded(page);
  const picture = (name) => page.waitForResponse((response) => response.url().includes(name) && response.ok(), { timeout: 120_000 });
  const pictures = Promise.all([picture("gnome-sheet"), picture("gnome-garden")]);
  await page.goto(`${BASE}/`);
  await gamesLoaded;
  await expect(page, "the gnomes and the garden come with the offline games", pictures.then(() => true, () => false));
  await context.setOffline(true);
  await id(page, "offline-pill").click();
  await id(page, "games-open-gnome").click();
  await ready(page);
  await expect(page, "offline, the gnomes are drawn from their pictures", id(page, "gnome-ready").waitFor({ timeout: 10_000 }).then(() => true, () => false));
  const hit = await firstHit(page);
  await expect(page, `signed out and offline from the start, a gnome still scores (${JSON.stringify(hit)})`, hit !== null && /^\+\d+$/.test(hit.points));
  await page.screenshot({ path: `${OUT}/gnome-offline.png` });
  await context.setOffline(false);
});

await run("no-pictures", { viewport: { width: 390, height: 844 } }, async (page) => {
  await page.route((url) => url.href.includes("gnome-sheet"), (route) => route.abort());
  await page.goto(`${BASE}/games/gnome`);
  await ready(page);
  await expect(page, "a sheet that can't load gives plain gnomes, not a round that never starts", id(page, "gnome-ready-plain").waitFor({ timeout: 10_000 }).then(() => true, () => false));
  const hit = await firstHit(page);
  await expect(page, `a plain gnome scores like a drawn one (${JSON.stringify(hit)})`, hit !== null && /^\+\d+$/.test(hit.points));
  await page.screenshot({ path: `${OUT}/gnome-plain.png` });
});

await run("small-dark", { viewport: { width: 375, height: 667 }, colorScheme: "dark" }, async (page) => {
  await page.goto(`${BASE}/games/gnome`);
  await ready(page);
  for (let hole = 0; hole < 12; hole++) {
    const box = await id(page, `gnome-hole-${hole}`).boundingBox();
    await expect(page, `hole ${hole} is a big target on a small phone`, box.width >= 44 && box.height >= 44);
  }
  await page.screenshot({ path: `${OUT}/gnome-small-dark-start.png` });
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(" ");
  await ripe(page, 120);
  await page.screenshot({ path: `${OUT}/gnome-small-dark-playing.png` });
});

await run("tablet", { viewport: { width: 820, height: 1180 } }, async (page) => {
  await page.goto(`${BASE}/games/gnome?preview=busy`);
  await id(page, "gnome-board").waitFor();
  await waitFor(page, "gnome-drooped-");
  await page.screenshot({ path: `${OUT}/gnome-tablet-busy.png` });
});

await run("autoplay", { viewport: { width: 390, height: 844 } }, async (page) => {
  await page.goto(`${BASE}/games/gnome?autoplay=600`);
  await ready(page);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(" ");
  await id(page, "game-over").waitFor({ timeout: ROUND_MS });
  await expect(page, "a round that plays itself reaches its score", number(await id(page, "game-final-score").textContent()) >= 600);
  await expect(page, "a round that plays itself isn't saved", page.getByText("Practice run. Not saved.").first().isVisible());
});

await browser.close();
for (const error of pageErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Whack-a-Gnome: space starts the round, a tap and a key score a gnome by how fast, a sunflower and an empty hole cost points, the clock holds while paused, two fingers hit two gnomes, the round ends with its stats and goes on the leaderboard, it plays offline from a first open, and plain gnomes stand in for a sheet that can't load."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
