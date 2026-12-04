#!/usr/bin/env node
// Garden Dash, driven on the web: the start card's character picker, how to
// play and the three chasers, starting with a key, changing lanes with the
// arrow keys and with a mouse swipe across the board in a slow-motion practice
// run (?slow=, so it all happens on the clear run-up; one swipe is one lane,
// however far it drags), jumping and sliding, the leave dialog pausing a
// run, a run left alone ending in the group hug with Go back to the Games
// list, a corner taken in its zone (clean) and the next one missed
// (?drill=corners, test builds only: obstacles are dodged for you and the
// corners are yours), a run that plays itself (?autoplay=, never saved) to
// its end, and each still preview (?preview=) at an iPhone SE's size and a
// Pro Max's, with the picture reaching the bottom of the screen. The corners
// play on the page's own clock, stepped a frame at a time (as hop.web.mjs
// does), so a busy runner's slow frames can't carry the run past the clean
// stretch between seeing it and swiping.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { pauseClock } from "../../lib/pageClock.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-chase";
const TIMEOUT_MS = 60_000;
// A run left alone runs into something within the first segment or two.
const RUN_MS = 90_000;
const PREVIEWS = ["start", "stumble", "jump", "slide", "pit", "fell", "corner", "clean", "fork", "threeway", "turning", "late", "missed", "fast", "dusk", "night", "caught", "forest", "farm", "chain"];
// The board at a small phone's size and a big one's, for the camera's framing.
const PHONES = { se: { width: 375, height: 667 }, max: { width: 440, height: 956 } };
const FRAMED = ["start", "corner", "fork", "pit", "fast", "forest", "farm", "chain"];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const consoleErrors = [];

const run = async (label, steps) => {
  const page = await browser.newPage({ ...PINNED, viewport: { width: 430, height: 900 } });
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => consoleErrors.push(`${label}: ${failureLine(error)}`));
  try {
    await steps(page);
  } catch (error) {
    failures.push(`${label}: ${failureLine(error)}`);
    await page.screenshot({ path: `${OUT}/failed-${label}.png` }).catch(() => {});
  } finally {
    await page.close();
  }
};

const expect = async (page, what, ok) => {
  if (!(await ok)) {
    failures.push(what);
    await page.screenshot({ path: `${OUT}/failed-${failures.length}.png` });
  }
};

const id = (page, testId) => page.getByTestId(testId).first();

// The page's clock, stood still between steps and moved on 16 ms at a time,
// one frame: the run sees the same play however busy the machine is.
const FRAME_MS = 16;
/** The screen showing what the game has stepped to: React draws in a message task, so one posted after it runs once it has. */
const drawn = (page) =>
  page.evaluate(() => new Promise((done) => {
    const post = (left) => {
      if (left === 0) return done();
      const channel = new MessageChannel();
      channel.port1.onmessage = () => post(left - 1);
      channel.port2.postMessage(0);
    };
    post(2);
  }));
/** Frames of play on the stood-still clock until `ok` holds (or `most` frames pass); whether it held. */
const framesUntil = async (page, ok, most) => {
  for (let i = 0; i < most; i++) {
    if (await ok()) return true;
    await page.clock.runFor(FRAME_MS * 4);
    await drawn(page);
  }
  return ok();
};
const attached = (page, testId) => () => page.getByTestId(testId).count().then((n) => n > 0);
/** The start card once the course has loaded and a key can start the run. */
const ready = (page) => page.getByText(/press an arrow, to start/).first().waitFor({ timeout: 120_000 });
/** Until the runner stops moving across the board: two looks a tenth of a second apart, the same. */
const settled = async (page) => {
  await page.evaluate(() => delete window.__chaseLastX);
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-testid="chase-player"]');
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const last = window.__chaseLastX;
      window.__chaseLastX = x;
      return last !== undefined && Math.abs(last - x) < 0.5;
    },
    null,
    { polling: 100, timeout: 5000 }
  );
};
const playerX = async (page) => {
  const box = await id(page, "chase-player").boundingBox();
  return box ? box.x + box.width / 2 : NaN;
};

await run("play", async (page) => {
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-chase").click();
  await page.waitForURL(/\/games\/chase/);
  await id(page, "character-picker-chase").waitFor();
  await id(page, "chase-chasers").getByText("Wilfred T.").waitFor();
  await id(page, "character-sij").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/chase-start-card.png` });
  await expect(page, "the start card shows how to play: lanes, jump, slide and the turn on the colour", id(page, "chase-how-to").getByText("Turn on the colour").isVisible());
  const chasers = id(page, "chase-chasers");
  await expect(page, "the start card names all three chasers", Promise.all(["Josh K.", "Wilfred T.", "Josh Q."].map((name) => chasers.getByText(name, { exact: true }).isVisible())).then((seen) => seen.every(Boolean)));

  // Start with a key; the run counts up. The picker keeps the arrow keys
  // while it has focus (they step through the characters), so focus leaves it first.
  await ready(page);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ArrowUp");
  await expect(page, "a key starts the run", id(page, "character-picker-chase").waitFor({ state: "hidden", timeout: 5000 }).then(() => true, () => false));
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="game-score"]')?.textContent?.replace(/,/g, "") ?? 0) > 0, null, { timeout: 5000 }).catch(() => {});
  const score = Number((await id(page, "game-score").textContent()).replace(/,/g, ""));
  await expect(page, `the score counts up as you run (${score})`, score > 0);

  // The back button pauses and asks.
  await page.getByRole("button", { name: "Back to the games" }).click();
  await expect(page, "leaving a run asks first", page.getByText("Leave this game?").first().waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.getByText("Continue", { exact: true }).first().click();

  // Left alone, the run ends: the hug, then Go back to the Games list.
  await id(page, "game-over").waitFor({ timeout: RUN_MS });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/chase-game-over.png` });
  const detail = await id(page, "game-over-detail").textContent();
  await expect(page, `the game-over card says how the run ended (${detail})`, /group hug/.test(detail ?? ""));
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await expect(page, "Go back comes back to the Games list", id(page, "games-open-chase").waitFor({ timeout: 20_000 }).then(() => true, () => false));
});

await run("lanes", async (page) => {
  // A practice run in slow motion (test builds only, never saved), so the
  // lane changes all happen on the first stretch's clear run-up, whatever the seed.
  await page.goto(`${BASE}/games/chase?drill=lanes&slow=0.2`);
  await id(page, "game-play-area").waitFor();
  await ready(page);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ArrowUp");
  await id(page, "character-picker-chase").waitFor({ state: "hidden", timeout: 5000 });
  await id(page, "chase-lane-middle").waitFor({ state: "attached" });
  // Lanes: left with a key moves the runner left on screen; right comes back.
  const middle = await playerX(page);
  await page.keyboard.press("ArrowLeft");
  await settled(page);
  const left = await playerX(page);
  await expect(page, `ArrowLeft moves you a lane left (${middle} → ${left})`, left < middle - 10);
  await page.screenshot({ path: `${OUT}/chase-left-lane.png` });
  await expect(page, "ArrowLeft heads you for the left lane", id(page, "chase-lane-left").count().then((n) => n === 1));
  // One swipe is one lane: a mouse drag right across the whole board, well past
  // a swipe's length and held at the end, moves you one lane, to the middle.
  const board = await id(page, "game-play-area").boundingBox();
  const y = board.y + board.height * 0.7;
  const drag = async (from, to, hold) => {
    await page.mouse.move(board.x + board.width * from, y);
    await page.mouse.down();
    await page.mouse.move(board.x + board.width * to, y, { steps: 12 });
    await page.waitForTimeout(hold);
    await page.mouse.up();
  };
  await drag(0.1, 0.9, 350);
  await settled(page);
  const back = await playerX(page);
  await expect(page, `a long drag right moves you one lane, to the middle (${left} → ${back}, the middle is ${middle})`, back > left + 10 && Math.abs(back - middle) < 12);
  await expect(page, "and no further: you're heading for the middle lane, not the right", id(page, "chase-lane-middle").count().then((n) => n === 1));
  // Lifting and swiping again moves you again.
  await drag(0.4, 0.6, 0);
  await settled(page);
  const right = await playerX(page);
  await expect(page, `a second swipe right moves you to the right lane (${back} → ${right})`, right > back + 10);
  await page.keyboard.press("ArrowLeft");
  // Jump and slide.
  await page.keyboard.press(" ");
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/chase-jump.png` });
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/chase-slide.png` });

});

await run("corners", async (page) => {
  // Obstacles are dodged for you; the corners are yours. On the page's clock.
  await page.clock.install();
  await page.goto(`${BASE}/games/chase?drill=corners`);
  await id(page, "game-play-area").waitFor();
  await ready(page);
  await page.waitForTimeout(600);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ArrowUp");
  await pauseClock(page);
  try {
    // The first corner: its zone shows the way to swipe. Step to the clean moment, then turn.
    await expect(page, "the run reaches its first corner's zone", framesUntil(page, attached(page, "chase-turn-cue"), 400));
    await page.screenshot({ path: `${OUT}/chase-turn-zone.png` });
    const way = (await id(page, "chase-turn-left").count()) > 0 ? "Left" : "Right";
    await expect(page, "the first corner goes one way", Promise.all([id(page, "chase-turn-left").count(), id(page, "chase-turn-right").count()]).then(([l, r]) => l + r === 1));
    await expect(page, "the zone comes to its clean stretch", framesUntil(page, attached(page, "chase-turn-clean"), 100));
    await page.keyboard.press(`Arrow${way}`);
    await expect(page, "a turn swiped in the zone's clean stretch is a clean turn", framesUntil(page, attached(page, "chase-clean"), 30));
    await page.screenshot({ path: `${OUT}/chase-clean-turn.png` });
    await expect(page, "the cue goes once round the corner", framesUntil(page, () => attached(page, "chase-turn-cue")().then((on) => !on), 60));
    await expect(page, "the run carries on round the corner", id(page, "game-over").count().then((n) => n === 0));
    // (Keeping your lane round a corner is a unit test: here the drill's dodging can move you off it straight after.)
    const turned = Number((await id(page, "game-score").textContent()).replace(/,/g, ""));
    // The next corner, with no swipe at all: into the hedge, and the hug.
    await expect(page, "the run reaches the next corner", framesUntil(page, attached(page, "chase-turn-cue"), 600));
    await expect(page, "the corner left alone ends the run", framesUntil(page, attached(page, "game-over"), 200));
    await page.clock.runFor(1000);
    await drawn(page);
    await page.screenshot({ path: `${OUT}/chase-missed-corner.png` });
    const detail = await id(page, "game-over-detail").textContent();
    await expect(page, `a corner with no swipe ends the run (${detail})`, /missed the turn/.test(detail ?? "") && /group hug/.test(detail ?? ""));
    const final = Number((await id(page, "game-final-score").textContent()).replace(/,/g, ""));
    await expect(page, `the run went on between the corners (${turned} → ${final})`, final > turned + 20);
    await expect(page, "a drill isn't saved", page.getByText("Practice run. Not saved.").first().isVisible());
  } finally {
    await page.clock.resume();
  }
});

await run("autoplay", async (page) => {
  await page.goto(`${BASE}/games/chase?autoplay=300`);
  await id(page, "game-play-area").waitFor();
  await ready(page);
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}/chase-autoplay-running.png` });
  await id(page, "game-over").waitFor({ timeout: RUN_MS });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/chase-autoplay-over.png` });
  const final = Number((await id(page, "game-final-score").textContent()).replace(/,/g, ""));
  await expect(page, `the self-playing run reached its score (${final})`, final >= 300);
  await expect(page, "a self-playing run isn't saved", page.getByText("Practice run. Not saved.").first().isVisible());
});

await run("previews", async (page) => {
  for (const preview of PREVIEWS) {
    await page.goto(`${BASE}/games/chase?preview=${preview}`);
    await id(page, "chase-board").waitFor();
    await id(page, "chase-player").waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/chase-preview-${preview}.png` });
  }
  await page.goto(`${BASE}/games/chase?preview=start`);
  await id(page, "chase-joshk").waitFor();
  await expect(page, "the chasers are on your heels at the start", page.getByText("Wilfred T.").first().isVisible());
  await page.goto(`${BASE}/games/chase?preview=fork`);
  await id(page, "chase-turn-cue").waitFor();
  await expect(page, "at a T-junction the cue shows both ways", Promise.all([id(page, "chase-turn-left").isVisible(), id(page, "chase-turn-right").isVisible()]).then((seen) => seen.every(Boolean)));
  await page.goto(`${BASE}/games/chase?preview=threeway`);
  await expect(page, "at a three-way it shows straight on too", id(page, "chase-turn-straight").waitFor({ timeout: 10_000 }).then(() => true, () => false));
  // The chase camera's framing on a small phone and a big one: the runner big on the board.
  for (const [phone, viewport] of Object.entries(PHONES)) {
    await page.setViewportSize(viewport);
    for (const preview of FRAMED) {
      await page.goto(`${BASE}/games/chase?preview=${preview}`);
      await id(page, "chase-player").waitFor();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/chase-${phone}-${preview}.png` });
      const [runner, area, board] = await Promise.all([id(page, "chase-player").boundingBox(), id(page, "game-play-area").boundingBox(), id(page, "chase-board").boundingBox()]);
      await expect(page, `${preview} on ${phone}: the runner is on the board`, !!runner && !!area && runner.x + runner.width / 2 > area.x && runner.x + runner.width / 2 < area.x + area.width);
      // The picture goes all the way down: the board's foot is the screen's bottom edge.
      await expect(page, `${preview} on ${phone}: the picture reaches the bottom of the screen (${board ? Math.round(board.y + board.height) : "?"} of ${viewport.height})`, !!board && board.y + board.height >= viewport.height - 1);
    }
  }
});

await browser.close();
for (const error of consoleErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Garden Dash: the start card, how to play and chasers, key and swipe lane changes (one swipe, one lane), jump and slide, the leave dialog, a run's end in the group hug and Go back, a corner turned clean and a corner missed, a self-playing run, and every preview at two phone sizes."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
