#!/usr/bin/env node
// Spot On, driven on the web: its row in the Games list's Party games, the
// setup in Everyone mode (one player can't start), a whole turn passed hand
// to hand (the pass screen with the spot covered, the clue-giver's secret
// look, Hide it going straight to the dial with the "say your clue" banner,
// the group turning the dial, Lock it in held for 3 seconds, the reveal with
// the points; let go early and it asks for the whole 3 seconds), then
// Teams mode: teams switched by their chips, the left-or-right call, the
// reveal scoring both teams, a whole lap to the team scores, and the bonus
// switched off skipping the call. Leaving a turn asks first. One hold is a
// touch through the browser's long-press contextmenu, and one lock is a
// screen reader's activate. The dial never moves: its frame is read on every
// screen of a turn (pass, a new scale, secret, hidden, turned, held, locked,
// the call, the reveal, the next pass) and must stay within 1 px, centred,
// with the bands above and below it, on a small phone, a large one and wide
// and narrow windows.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-spot-on";
const TIMEOUT_MS = 60_000;
const QUESTION = "Are you sure you want to leave?";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const pageErrors = [];

const run = async (label, options, steps) => {
  const context = await browser.newContext({ ...PINNED, ...options });
  // A browser with touch looks like an iPad, so the page's first load tries to open the app (src/app/+html.tsx).
  await context.addInitScript(() => sessionStorage.setItem("shedAppBounce", "1"));
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => pageErrors.push(`${label}: ${failureLine(error)}`));
  try {
    await steps(page);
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
const shows = (locator, timeout = 10_000) => locator.waitFor({ timeout }).then(() => true, () => false);
const gone = (locator, timeout = 10_000) => locator.waitFor({ state: "hidden", timeout }).then(() => true, () => false);
const text = async (page, testId) => ((await id(page, testId).textContent()) ?? "").trim();
const button = (page, name) => page.getByRole("button", { name, exact: true }).last();

/**
 * The dial on each screen of a turn, by run: its frame (the box the layout
 * gives it) and the wheel drawn in it (the bezel's outer edge), so a dial
 * moved inside a still frame fails too. Every one must match the first to 1 px.
 */
const frames = new Map();
const frameOf = async (page, run, screen) => {
  const box = await id(page, "spot-on-dial-frame").boundingBox();
  const wheel = await id(page, "spot-on-wheel").boundingBox();
  if (!box || !wheel) throw new Error(`${run}: no dial on ${screen}`);
  if (!frames.has(run)) frames.set(run, []);
  frames.get(run).push({ screen, box, wheel });
  return { box, wheel };
};
const checkFrames = (run) => {
  const seen = frames.get(run) ?? [];
  const [first] = seen;
  for (const { screen, ...now } of seen.slice(1))
    for (const part of ["box", "wheel"]) {
      const moved = Math.max(...["x", "y", "width", "height"].map((k) => Math.abs(now[part][k] - first[part][k])));
      if (moved > 1) failures.push(`${run}: the dial's ${part === "box" ? "frame" : "drawn wheel"} moved ${moved.toFixed(1)} px from ${first.screen} to ${screen} (${JSON.stringify(first[part])} to ${JSON.stringify(now[part])})`);
    }
  return seen.length;
};

/** Waits for an element to finish fading in: every layer up to the page fully opaque, and still. */
const settled = (page, testId) =>
  page.waitForFunction((tid) => {
    let el = document.querySelector(`[data-testid="${tid}"]`);
    if (!el) return false;
    const box = el.getBoundingClientRect();
    const was = window.__spotOnLast ?? null;
    window.__spotOnLast = { tid, y: box.y };
    let opacity = 1;
    for (; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
    return opacity > 0.99 && was !== null && was.tid === tid && Math.abs(was.y - box.y) < 0.5;
  }, testId, { polling: 100 });

/** Waits for the screen's header (its Go back button) to finish fading in, for a screenshot. */
const headerIn = (page) =>
  page.waitForFunction(() => {
    let el = document.querySelector('[aria-label="Go back"]');
    if (!el) return false;
    let opacity = 1;
    for (; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
    return opacity > 0.99;
  });

/**
 * Taps one of a turn's buttons until its step has gone. A step ignores taps
 * for a moment after it opens (so a double tap can't carry on through it),
 * and a script taps faster than people do.
 */
const advance = async (page, testId) => {
  const target = id(page, testId);
  for (let tries = 0; tries < 10; tries++) {
    await target.click({ timeout: 2_000 }).catch(() => {});
    if (await gone(target, 900)) return;
  }
  throw new Error(`${testId} didn't move the turn on`);
};

/**
 * Turns the dial to `share` (0 to 1) of the scale, as a finger would: from
 * the top of the half circle round to that angle. The dial's hub sits at the
 * middle of its area's foot.
 */
const dragTo = async (page, share) => {
  const box = await id(page, "spot-on-slider").boundingBox();
  if (!box) throw new Error("no dial to turn");
  const hub = { x: box.x + box.width / 2, y: box.y + box.height - 2 };
  const reach = Math.min(box.width / 2, box.height) * 0.6;
  const at = (value) => {
    const turn = (value / 100 - 0.5) * Math.PI;
    return [hub.x + reach * Math.sin(turn), hub.y - reach * Math.cos(turn)];
  };
  await page.mouse.move(...at(50));
  await page.mouse.down();
  for (const value of [50 + (share * 100 - 50) / 3, 50 + ((share * 100 - 50) * 2) / 3, share * 100]) await page.mouse.move(...at(value), { steps: 3 });
  await page.mouse.up();
};

/** The needle's place on the scale, 0 to 100, from the angle it's drawn at (straight up is 50). */
const needleAt = (page) =>
  page.evaluate(() => {
    const needle = document.querySelector('[data-testid="spot-on-needle"]');
    if (!needle) return null;
    const [a, b] = new DOMMatrix(getComputedStyle(needle).transform).toFloat64Array();
    return Math.round((Math.atan2(b, a) / Math.PI) * 100 + 50);
  });

/**
 * Holds Lock it in until it says "Locked in!", and says how long that took
 * (never under its 3 seconds); then lets go, and the turn moves on. It waits
 * for the finger to lift: the reveal taking the button away under a finger
 * left iOS's next tap unanswered.
 */
const holdLock = async (page, { regrab = false, frame } = {}) => {
  // A short window's bottom band scrolls: bring the button into it first.
  await id(page, "spot-on-lock").scrollIntoViewIfNeeded();
  const box = await id(page, "spot-on-lock").boundingBox();
  if (!box) throw new Error("no Lock it in to hold");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  if (regrab) {
    // Let go just short of the 3 seconds and grab it again at once, while the bar is still running back: the new hold starts from empty.
    await page.mouse.down();
    await page.waitForFunction((at) => performance.now() - at > 2_700, await page.evaluate(() => performance.now()));
    await page.mouse.up();
  }
  const since = Date.now();
  await page.mouse.down();
  let held;
  try {
    if (frame) {
      await page.getByText(/^Keep holding/).first().waitFor({ timeout: 5_000 });
      await frame("holding");
    }
    await id(page, "spot-on-lock").getByText("Locked in!", { exact: true }).waitFor({ timeout: 10_000 });
    held = Date.now() - since;
    if (frame) await frame("locked");
    // Still held after "Locked in!": the turn waits for the finger.
    await page.waitForFunction((at) => performance.now() - at > 800, await page.evaluate(() => performance.now()));
    await expect(page, "Lock it in waits for the finger to lift before the turn moves on", shows(id(page, "spot-on-step-guess")));
  } finally {
    await page.mouse.up();
  }
  await page.waitForFunction(() => !document.querySelector('[data-testid="spot-on-step-guess"]'), null, { timeout: 5_000 });
  return held;
};

/**
 * Holds Lock it in with a finger (a touch, through Chrome's DevTools
 * protocol), and half a second in sends the contextmenu that Chrome on
 * Android and Windows touch screens fire on a long press: that used to end
 * the press, so every hold said "Too quick!". The hold has to run through it
 * to "Locked in!", and the menu itself has to be stopped.
 */
const touchHoldLock = async (page) => {
  const box = await id(page, "spot-on-lock").boundingBox();
  if (!box) throw new Error("no Lock it in to hold");
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  try {
    await page.waitForFunction((at) => performance.now() - at > 600, await page.evaluate(() => performance.now()));
    const menuStopped = await page.evaluate(({ x, y }) => {
      const target = document.elementFromPoint(x, y);
      const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 });
      target?.dispatchEvent(event);
      return target !== null && event.defaultPrevented;
    }, point);
    await expect(page, "a touch long press's contextmenu is stopped (no menu over the button)", Promise.resolve(menuStopped));
    await expect(page, "and the touch hold runs through it to Locked in!", shows(id(page, "spot-on-lock").getByText("Locked in!", { exact: true })));
    await expect(page, "not Too quick!", Promise.resolve((await page.getByText("Too quick! Hold for 3 seconds").count()) === 0));
  } finally {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  }
  await page.waitForFunction(() => !document.querySelector('[data-testid="spot-on-step-guess"]'), null, { timeout: 5_000 });
};

/** One turn from the pass screen to the reveal, with a screenshot of each step under `tag`, and the dial's frame read on each. */
const playTurn = async (page, tag, { share, call, newScale = false } = { share: 0.7 }) => {
  const frame = (screen) => frameOf(page, tag, screen);
  await expect(page, `${tag}: the pass screen names who's up`, shows(id(page, "spot-on-step-pass")));
  const who = await text(page, "spot-on-pass-name");
  await frame("pass");
  await page.screenshot({ path: `${OUT}/${tag}-1-pass.png` });
  if (newScale) {
    const pair = await text(page, "spot-on-pair");
    await advance(page, "spot-on-new-pair");
    await page.waitForFunction((was) => document.querySelector('[data-testid="spot-on-pair"]')?.textContent?.trim() !== was, pair);
    await frame("pass, new scale");
  }
  await advance(page, "spot-on-show");
  await expect(page, `${tag}: the clue-giver sees the target`, shows(id(page, "spot-on-bands")));
  await expect(page, `${tag}: with the clue rule`, shows(id(page, "spot-on-rule")));
  await frame("secret");
  await page.screenshot({ path: `${OUT}/${tag}-2-secret.png` });
  await advance(page, "spot-on-hide");
  // No "Start guessing": Hide it goes straight to the dial, with the clue-giver's banner over it.
  await expect(page, `${tag}: Hide it goes straight to the guess`, shows(id(page, "spot-on-step-guess")));
  await expect(page, `${tag}: with the "say your clue" banner`, shows(id(page, "spot-on-say-clue")));
  await expect(page, `${tag}: no bands once hidden`, Promise.resolve((await id(page, "spot-on-bands").count()) === 0));
  await frame("hidden");
  await page.screenshot({ path: `${OUT}/${tag}-3-hidden.png` });
  await dragTo(page, share);
  await expect(page, `${tag}: the banner goes once the dial moves`, gone(id(page, "spot-on-say-clue")));
  // The question takes the banner's place: the dial doesn't jump under the finger (a long name wraps the banner).
  await frame("turned");
  const at = await needleAt(page);
  await expect(page, `${tag}: turning the dial moves the needle near ${Math.round(share * 100)} (at ${at})`, Promise.resolve(at !== null && Math.abs(at - share * 100) <= 3));
  await page.screenshot({ path: `${OUT}/${tag}-4-guess.png` });
  const held = await holdLock(page, { frame });
  await expect(page, `${tag}: Lock it in only locks after the whole 3 seconds (${held} ms)`, Promise.resolve(held >= 3000));
  if (call) {
    await expect(page, `${tag}: the other team is asked left or right`, shows(id(page, "spot-on-call-question")));
    await frame("call");
    await page.screenshot({ path: `${OUT}/${tag}-5-call.png` });
    await advance(page, `spot-on-call-${call}`);
  }
  await expect(page, `${tag}: the reveal`, shows(id(page, "spot-on-step-reveal")));
  await expect(page, `${tag}: the reveal shows the target`, shows(id(page, "spot-on-bands")));
  await settled(page, "spot-on-bands");
  const points = await text(page, "spot-on-result-points");
  await expect(page, `${tag}: the reveal says the points and whose (${points})`, Promise.resolve(points === "No points" || points === `+${points.match(/^\+(\d)/)?.[1]} points for ${who}`));
  await frame("reveal");
  await page.screenshot({ path: `${OUT}/${tag}-6-reveal.png` });
  return { who, points: Number(points.match(/^\+(\d)/)?.[1] ?? 0) };
};

await run("everyone", { viewport: { width: 390, height: 844 } }, async (page) => {
  await page.goto(`${BASE}/games`);
  await expect(page, "Spot On is in Party games, under Guess!", shows(id(page, "games-open-spot-on")));
  const guess = await id(page, "games-open-guess").boundingBox();
  const spot = await id(page, "games-open-spot-on").boundingBox();
  await expect(page, "Spot On sits below Guess!", Promise.resolve(guess && spot && guess.y < spot.y));
  await id(page, "games-open-spot-on").click();
  await page.waitForURL(/\/games\/spot-on/);
  await id(page, "spot-on-setup").waitFor();
  await id(page, "spot-on-mode-everyone").click();

  // One player can't start: there's nobody to guess.
  for (let i = 3; i >= 1; i--) await id(page, `spot-on-remove-${i}`).click();
  await expect(page, "one player: Start says why it can't", shows(page.getByText("Add someone to guess")));
  await id(page, "spot-on-add-player").click();
  await id(page, "spot-on-name-0").fill("Sam");
  await id(page, "spot-on-name-0").press("Enter");
  await id(page, "spot-on-name-1").fill("Ali");
  await id(page, "spot-on-name-1").press("Enter");
  await expect(page, "two players can start: the button says Start", shows(id(page, "spot-on-start").getByText("Start", { exact: true })));
  await id(page, "spot-on-name-1").blur();
  await page.mouse.move(195, 400);
  await page.mouse.wheel(0, -3000);
  await page.screenshot({ path: `${OUT}/setup-everyone.png`, fullPage: true });

  await id(page, "spot-on-start").click();
  // Lock it in let go early: it asks for the whole 3 seconds and the turn stays.
  await advance(page, "spot-on-show");
  await advance(page, "spot-on-hide");
  const lock = await id(page, "spot-on-lock").boundingBox();
  await page.mouse.move(lock.x + lock.width / 2, lock.y + lock.height / 2);
  await page.mouse.down();
  await page.waitForFunction((since) => performance.now() - since > 800, await page.evaluate(() => performance.now()));
  await page.mouse.up();
  await expect(page, "Lock it in let go early says to hold for 3 seconds", shows(page.getByText("Too quick! Hold for 3 seconds")));
  await expect(page, "and the guess stays", shows(id(page, "spot-on-step-guess")));
  await page.screenshot({ path: `${OUT}/everyone-too-quick.png` });
  // Space held with the focus on nothing, then the focus moves to another button (as Tab would) before it's let go: its key-up still lets go.
  await expect(page, "Too quick! clears", shows(page.getByText("Hold for 3 seconds to lock it in"), 5_000));
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  await page.keyboard.down(" ");
  await expect(page, "Space held holds it", shows(page.getByText(/^Keep holding/).first()));
  await id(page, "spot-on-close").focus();
  await page.keyboard.up(" ");
  await expect(page, "Space let go with the focus moved still lets go (Too quick!)", shows(page.getByText("Too quick! Hold for 3 seconds")));
  // Back to the start of that turn: closing it asks, and Leave and Start carry the lap on from it.
  await id(page, "spot-on-close").click();
  await button(page, "Leave").click();
  await expect(page, "a lap left mid-turn carries on", shows(id(page, "spot-on-start").getByText("Carry on", { exact: true })));
  await id(page, "spot-on-start").click();
  const first = await playTurn(page, "everyone");
  await expect(page, "Sam gives the first clue", Promise.resolve(first.who === "Sam"));
  await expect(page, "next is Ali", shows(page.getByText("Next: pass to Ali")));
  // A double tap on Next stops at the pass screen: it doesn't go on to show Ali's spot to the room.
  // Past the reveal's own guard first (600 ms from when it opened, timed in the page), as a person reading it would be.
  await page.waitForFunction((since) => performance.now() - since > 800, await page.evaluate(() => performance.now()));
  const next = await id(page, "spot-on-next").boundingBox();
  await page.mouse.dblclick(next.x + next.width / 2, next.y + next.height / 2);
  await expect(page, "a double tap on Next stops at the pass screen", shows(id(page, "spot-on-step-pass")));
  await expect(page, "and doesn't show the next spot", Promise.resolve((await id(page, "spot-on-step-secret").count()) === 0));
  await frameOf(page, "everyone", "next pass");
  checkFrames("everyone");

  // Ali's turn: a new pair once, then leaving asks, and Stay keeps the turn.
  await id(page, "spot-on-step-pass").waitFor();
  const pair = await text(page, "spot-on-pair");
  await advance(page, "spot-on-new-pair");
  await expect(page, "New pair changes the scale", page.waitForFunction((was) => document.querySelector('[data-testid="spot-on-pair"]')?.textContent?.trim() !== was, pair).then(() => true, () => false));
  await expect(page, "New pair is once a turn", gone(id(page, "spot-on-new-pair")));
  await id(page, "spot-on-close").click();
  await expect(page, "closing a turn asks", shows(page.getByText(QUESTION)));
  await expect(page, "it says the turn won't count", shows(page.getByText("This turn won't count.")));
  await button(page, "Stay").click();
  await expect(page, "Stay closes the question", gone(page.getByText(QUESTION)));
  await expect(page, "Stay keeps the turn", shows(id(page, "spot-on-step-pass")));

  const second = await playTurn(page, "everyone-ali", { share: 0.3 });
  checkFrames("everyone-ali");
  await advance(page, "spot-on-next");
  await expect(page, "a lap of two ends in the scores", shows(id(page, "spot-on-scores")));
  await expect(page, "the scores say the group's total", Promise.resolve((await text(page, "spot-on-scores-title")) === `Together you scored ${first.points + second.points} point${first.points + second.points === 1 ? "" : "s"}`));
  await headerIn(page);
  await page.screenshot({ path: `${OUT}/scores-everyone.png`, fullPage: true });
});

await run("teams", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page) => {
  await page.goto(`${BASE}/games/spot-on`);
  await id(page, "spot-on-setup").waitFor();
  await id(page, "spot-on-mode-teams").click();
  // The longest name, so the "say your clue" banner wraps.
  await id(page, "spot-on-name-0").fill("W".repeat(16));
  await expect(page, "Teams mode has a Shuffle button", shows(id(page, "spot-on-shuffle")));
  await expect(page, "and the left or right bonus, on", shows(page.getByRole("switch", { name: "Left or right bonus", checked: true })));
  // Four players split 1, 2, 1, 2. Moving one leaves Team 2 short.
  await id(page, "spot-on-team-1").click();
  await expect(page, "a team short of two can't start", shows(page.getByText("Team 2 needs at least 2 players")));
  await id(page, "spot-on-team-1").click();
  await expect(page, "even teams can start", shows(id(page, "spot-on-start").getByText("Start", { exact: true })));
  await page.screenshot({ path: `${OUT}/setup-teams.png`, fullPage: true });

  await id(page, "spot-on-start").click();
  await expect(page, "the pass screen says the team", shows(id(page, "spot-on-team-badge-0")));
  const turn = await playTurn(page, "teams", { share: 0.42, call: "left" });
  await expect(page, "the reveal says how the call went", shows(id(page, "spot-on-call-result")));
  await expect(page, "and both teams' totals", shows(page.getByText(new RegExp(`^Team 1: ${turn.points}$`))));
  checkFrames("teams");
  // Leaving the next turn and starting again carries the lap on from it.
  await advance(page, "spot-on-next");
  await id(page, "spot-on-step-pass").waitFor();
  const second = await text(page, "spot-on-pass-name");
  await id(page, "spot-on-close").click();
  await expect(page, "leaving a turn says the lap carries on", shows(page.getByText("This turn won't count. Start carries on the lap from it.")));
  await button(page, "Leave").click();
  await expect(page, "the setup offers to carry on", shows(id(page, "spot-on-start").getByText("Carry on", { exact: true })));
  await id(page, "spot-on-start").click();
  await expect(page, "it carries on at clue 2", page.waitForFunction(() => document.querySelector('[data-testid="spot-on-turn-count"]')?.textContent?.trim() === "Clue 2 of 4").then(() => true, () => false));
  await expect(page, `with ${second} again`, Promise.resolve((await text(page, "spot-on-pass-name")) === second));
  // The rest of the lap, then the team scores.
  for (let n = 2; n <= 4; n++) {
    if (n > 2) await advance(page, "spot-on-next");
    await advance(page, "spot-on-show");
    await advance(page, "spot-on-hide");
    // One of them held with a finger, as on a phone's browser.
    if (n === 3) await touchHoldLock(page);
    else {
      const held = await holdLock(page, { regrab: n === 4 });
      await expect(page, `clue ${n}: Lock it in takes the whole 3 seconds${n === 4 ? ", grabbed again as it ran back" : ""} (${held} ms)`, Promise.resolve(held >= 3000));
    }
    await advance(page, "spot-on-call-right");
    await id(page, "spot-on-step-reveal").waitFor();
  }
  await expect(page, "the last turn's button is See the scores", shows(page.getByText("See the scores")));
  await advance(page, "spot-on-next");
  await expect(page, "the lap ends in the team scores", shows(id(page, "spot-on-team-score-0")));
  await expect(page, "with a winner or a draw", Promise.resolve(/^(Team [12] wins!|It's a draw!)$/.test(await text(page, "spot-on-scores-title"))));
  await headerIn(page);
  await page.screenshot({ path: `${OUT}/scores-teams.png`, fullPage: true });

  // The bonus off: no call.
  // Tapped until the setup opens, like the turn's buttons: one tap now and then went unanswered as the scores screen came in.
  // A team's big number (its card's first line that is only a number) is its clues plus its calls, the setup's own test for scores. A lap can end 0 to 0 (the dial is
  // left where it sits, and the secret spot is random): then there are no scores to start again, and no note (#988's CI,
  // run 49907746440, drew 0 to 0).
  const totals = await Promise.all([0, 1].map(async (tm) => Number((await id(page, `spot-on-team-score-${tm}`).innerText()).split("\n").map((l) => l.trim()).find((l) => /^\d+$/.test(l)))));
  await expect(page, `the team totals read as numbers (${totals.join(", ")})`, Promise.resolve(totals.every((n) => Number.isInteger(n))));
  const scoredLap = totals.some((n) => n > 0);
  await advance(page, "spot-on-change");
  await id(page, "spot-on-start").waitFor();
  if (scoredLap) await expect(page, "with scores, the setup says a mode switch starts them again", shows(id(page, "spot-on-mode-resets")));
  else await expect(page, "with a 0 to 0 lap, the setup has no scores to start again", Promise.resolve((await id(page, "spot-on-mode-resets").count()) === 0));
  await id(page, "spot-on-bonus").click();
  await expect(page, "the bonus switches off", shows(page.getByRole("switch", { name: "Left or right bonus", checked: false })));
  await id(page, "spot-on-start").click();
  await advance(page, "spot-on-show");
  await advance(page, "spot-on-hide");
  // A screen reader's activate: a click with nothing held (detail 0), once the step's opening guard is past. It locks at once.
  await page.waitForFunction((since) => performance.now() - since > 800, await page.evaluate(() => performance.now()));
  await id(page, "spot-on-lock").evaluate((node) => node.click());
  await expect(page, "a screen reader's activate locks the guess", shows(id(page, "spot-on-lock").getByText("Locked in!", { exact: true })));
  await expect(page, "with the bonus off, Lock it in goes straight to the reveal", shows(id(page, "spot-on-step-reveal")));
  await expect(page, "and no call result", Promise.resolve((await id(page, "spot-on-call-result").count()) === 0));
});

/**
 * The dial never moves (Daniel, 16 Dec 2026): one Teams turn with the
 * longest name, on a small phone, a large one, a narrow and a wide window,
 * the smallest phone (320 wide) and a phone's browser turned sideways. The
 * dial (frame and drawn wheel) is the same on every screen of it, the wheel
 * centred on the screen where the screen is tall enough, and each band stays
 * in its own box, off the dial and on the screen: where it doesn't fit it
 * scrolls, and the close button and the dial still take their touches. A
 * screenshot of each screen, to stack.
 */
const SIZES = [
  // `overflows`: whether a band has to scroll for this turn's longest name (true), must never (false), or may (unset).
  { name: "se", viewport: { width: 375, height: 667 } },
  { name: "pro", viewport: { width: 402, height: 874 }, overflows: false },
  { name: "narrow", viewport: { width: 360, height: 640 } },
  { name: "wide", viewport: { width: 1280, height: 720 }, overflows: false },
  { name: "smallest", viewport: { width: 320, height: 568 }, overflows: true },
  // Too short to centre: the dial sits just under the bar, and both bands scroll.
  { name: "sideways", viewport: { width: 844, height: 390 }, overflows: true, centred: false },
  // Shorter still: the dial is drawn smaller so both bands keep room for a heading and a button.
  { name: "sideways-small", viewport: { width: 568, height: 320 }, overflows: true, centred: false },
];
for (const { name, viewport, overflows, centred = true } of SIZES) {
  await run(`fixed-${name}`, { viewport }, async (page) => {
    const tag = `fixed-${name}`;
    let scrolled = false;
    const frame = async (screen) => {
      const { box, wheel } = await frameOf(page, tag, screen);
      const seen = await page.evaluate(() => {
        const rect = (tid) => document.querySelector(`[data-testid="${tid}"]`)?.getBoundingClientRect() ?? null;
        const scrolls = (tid) => {
          const el = document.querySelector(`[data-testid="${tid}"]`);
          return el ? el.scrollHeight > el.clientHeight + 1 : false;
        };
        // What a tap at a point lands on: the close button's middle, and a point on the wheel's face.
        const hits = (x, y, tid) => Boolean(document.elementFromPoint(x, y)?.closest(`[data-testid="${tid}"]`));
        const close = rect("spot-on-close");
        const wheel = rect("spot-on-wheel");
        return {
          top: rect("spot-on-band-top"),
          bottom: rect("spot-on-band-bottom"),
          scrolls: scrolls("spot-on-band-top") || scrolls("spot-on-band-bottom"),
          closeTaps: close ? hits(close.x + close.width / 2, close.y + close.height / 2, "spot-on-close") : false,
          dialTaps: wheel ? hits(wheel.x + wheel.width / 2, wheel.y + wheel.height * 0.4, "spot-on-dial-frame") : false,
        };
      });
      const { top, bottom } = seen;
      scrolled ||= seen.scrolls;
      const off = [];
      if (Math.abs(wheel.x + wheel.width / 2 - viewport.width / 2) > 1) off.push("not centred across");
      // The wheel you see: from the bezel's top to the hub's line (its box runs a pixel past the line).
      if (centred && Math.abs(wheel.y + (wheel.height - 1) / 2 - viewport.height / 2) > 1) off.push(`not centred down (${wheel.y + (wheel.height - 1) / 2} for ${viewport.height / 2})`);
      if (!top || top.bottom > box.y + 1) off.push(`the top band reaches the dial (${top?.bottom} past ${box.y})`);
      if (!bottom || bottom.top < box.y + box.height - 1) off.push(`the bottom band reaches the dial (${bottom?.top} above ${box.y + box.height})`);
      if (!bottom || bottom.bottom > viewport.height + 1) off.push(`the bottom band runs off the screen (${bottom?.bottom})`);
      if (!top || top.left < -1 || top.right > viewport.width + 1) off.push("the top band runs off the side");
      if (!seen.closeTaps) off.push("a tap on the close button lands on something else");
      if (!seen.dialTaps) off.push("a tap on the dial lands on something else");
      if (off.length > 0) failures.push(`${tag} ${screen}: ${off.join("; ")}`);
      await page.screenshot({ path: `${OUT}/${tag}-${String(frames.get(tag).length).padStart(2, "0")}-${screen.replace(/[ ,]+/g, "-")}.png` });
    };
    await page.goto(`${BASE}/games/spot-on`);
    await id(page, "spot-on-setup").waitFor();
    await id(page, "spot-on-mode-teams").click();
    // The longest name: the pass screen's name and the guess's banner wrap.
    await id(page, "spot-on-name-0").fill("W".repeat(16));
    await id(page, "spot-on-name-0").press("Enter");
    if (!(await page.getByRole("switch", { name: "Left or right bonus", checked: true }).count())) await id(page, "spot-on-bonus").click();
    await id(page, "spot-on-start").click();
    await id(page, "spot-on-step-pass").waitFor();
    await frame("pass");
    const pair = await text(page, "spot-on-pair");
    await advance(page, "spot-on-new-pair");
    await page.waitForFunction((was) => document.querySelector('[data-testid="spot-on-pair"]')?.textContent?.trim() !== was, pair);
    await frame("pass, new scale");
    await advance(page, "spot-on-show");
    await settled(page, "spot-on-bands");
    await frame("secret");
    await advance(page, "spot-on-hide");
    await id(page, "spot-on-say-clue").waitFor();
    await frame("hidden");
    await dragTo(page, 0.35);
    await gone(id(page, "spot-on-say-clue"));
    await frame("turned");
    await holdLock(page, { frame });
    await id(page, "spot-on-call-question").waitFor();
    await frame("call");
    await advance(page, "spot-on-call-right");
    await id(page, "spot-on-step-reveal").waitFor();
    await settled(page, "spot-on-bands");
    await frame("reveal");
    await advance(page, "spot-on-next");
    await id(page, "spot-on-step-pass").waitFor();
    await frame("next pass");
    const screens = checkFrames(tag);
    await expect(page, `${tag}: the dial was read on all 10 screens of the turn (${screens})`, Promise.resolve(screens === 10));
    // The sizes that can't fit a band must really have scrolled one, or they test nothing; a large phone and a wide window never need to.
    if (overflows !== undefined) await expect(page, `${tag}: a band ${overflows ? "scrolls where it can't fit" : "never needs to scroll"}`, Promise.resolve(scrolled === overflows));
  });
}

await run("stills", { viewport: { width: 390, height: 844 } }, async (page) => {
  // Test builds open on a still moment: a bullseye's reveal, with its rings, and the team scores.
  await page.goto(`${BASE}/games/spot-on?preview=reveal`);
  await expect(page, "the reveal preview is a bullseye", shows(page.getByText("Spot on!")));
  await settled(page, "spot-on-bands");
  await page.screenshot({ path: `${OUT}/preview-bullseye.png` });
  await page.goto(`${BASE}/games/spot-on?preview=team-scores`);
  await expect(page, "the team scores preview", shows(id(page, "spot-on-team-score-0")));
  await page.screenshot({ path: `${OUT}/preview-team-scores.png` });
});

await browser.close();

for (const error of pageErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Spot On: the dial holds still, centred, on every screen of a turn (pass, new scale, secret, hidden, turned, held, locked, call, reveal, next pass) on a small and a large phone, the smallest, a narrow and a wide window and two turned sideways (bands scrolling in their own boxes, the close button and dial still taking taps); the row opens it; one player can't start; a turn goes pass, secret, then straight to the dial (turned) with the clue banner, Lock it in held 3 seconds (let go early, it asks again; a touch hold runs through the long press's contextmenu; a screen reader's click locks), reveal; a new scale once; leaving asks; Teams mode switches teams, calls left or right, scores a lap to a winner, and the bonus off skips the call."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
