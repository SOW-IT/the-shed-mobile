#!/usr/bin/env node
// Hop, driven on the web: the character picker's own arrow keys, steering
// with held keys (left, right, the last pressed winning over one still
// held, and a lost window focus letting go), steering by holding either
// half of the board and sliding across the middle, a second finger taking
// over from the first, the leave dialog pausing the run, the BEST line crossed once, the
// fall-off ending, Space not restarting while you're still mashing, the
// leaderboard and back, a tap steering within a few frames, a tall
// phone and a wide desktop window, and the one-bounce platforms' and tracks'
// contrast with the page from day through dusk to night. The run that ends plays itself
// (?autoplay=, test builds only), a practice run that isn't saved.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { pauseClock } from "../../lib/pageClock.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { freshGamesEachLoad } from "../../lib/freshGames.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-hop";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
const BEST = 160;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

const run = async (label, viewport, steps, options = {}) => {
  const page = await browser.newPage({ ...PINNED, viewport, ...options });
  page.setDefaultTimeout(TIMEOUT_MS);
  // freshRun goes to the game's address for a new run, not the one it left.
  await freshGamesEachLoad(page);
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

// The steering parts play on the page's own clock, stood still between
// steps: Playwright's fake clock moves it on 16 ms at a time, one frame, so
// a check sees the same play however busy the machine is. On a real clock a
// busy runner's frames are up to 100 ms (the game's cap, useGameLoop), so a
// fixed wait or a count of real frames was anything up to six times the play
// it meant, and the screen could still show a state from frames before.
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
    // Twice: a render can queue its effects behind it.
    post(2);
  }));
/**
 * The same platforms every run: Math.random seeded (mulberry32), so a run's
 * seed (newSeed) and so its layout are the same each time. With the clock
 * stepped too, a steering piece plays out the same on every machine, and
 * either always stays up or always falls off, never one run in ten.
 * The page draws from it too (Convex's reconnect jitter, for one), a
 * different number of times on each load, so the run's seed still moved:
 * "fell off in all 3 tries" on 6 PRs that didn't touch Hop, 30 Nov to
 * 3 Dec 2026. A steering check rewinds it (reseed) just before its run
 * starts.
 */
const seededRandom = (page) =>
  page.addInitScript(() => {
    const SEED = 0x5eed_0672;
    let state = SEED;
    window.__verifyReseed = () => {
      state = SEED;
    };
    Math.random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
  });

/** Rewinds the seeded Math.random, so the run about to start lays out the same platforms. */
const reseed = (page) => page.evaluate(() => window.__verifyReseed?.());

/** n frames of play on the stood-still clock, and the screen drawn. */
const frames = async (page, n) => {
  await page.clock.runFor(n * FRAME_MS);
  await drawn(page);
};

/** Where the character's middle is on screen (the copy on the board, when it's drawn twice at the seam). */
const playerX = async (page) => {
  await drawn(page);
  const boxes = await Promise.all((await page.getByTestId("hop-player").all()).map((el) => el.boundingBox()));
  const board = await id(page, "hop-scene").boundingBox();
  const inside = boxes.filter(Boolean).find((box) => box.x + box.width / 2 >= board.x && box.x + box.width / 2 <= board.x + board.width);
  return inside ? inside.x + inside.width / 2 - board.x : NaN;
};
/** How far x moved, the short way round the seam: negative is left. */
const moved = (from, to, width = 390) => ((((to - from) % width) + width * 1.5) % width) - width / 2;
const startCard = (page) => page.getByText(/Hold a side/).first();
const scoreText = (page) => id(page, "game-score").textContent();

/** A new run's start card, whatever the last run was doing. */
const freshRun = async (page) => {
  if (!(await startCard(page).isVisible().catch(() => false))) {
    await page.goto(`${BASE}/games/hop`);
    await id(page, "hop-scene").waitFor();
  }
  await startCard(page).waitFor();
  await page.waitForTimeout(600);
  await page.evaluate(() => document.activeElement?.blur());
};

/**
 * A steering check on a new run, on the stood-still clock (frames). Steering
 * off the first platform can miss every other one and fall off, and a run
 * that's falling ignores steering, so a run that ends partway is tried again:
 * half a second more play shows it, since falling off ends a run in 0.45 s
 * (HOP.dyingSeconds). Keep each piece short so most runs stay up. If every
 * try falls, that's the failure: its readings are of a run that had ended.
 */
const steering = async (page, label, steps) => {
  let notes = [];
  let fell = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    await freshRun(page);
    await pauseClock(page);
    await reseed(page);
    notes = [];
    try {
      await steps((what, ok) => notes.push([what, ok]));
      await frames(page, 32);
    } finally {
      await page.clock.resume();
    }
    fell = await id(page, "game-over").isVisible().catch(() => false);
    if (!fell) break;
  }
  if (fell) {
    const readings = notes.map(([what]) => what).join("; ");
    await expect(page, `phone ${label}: fell off in all 3 tries, so the steering couldn't be judged (last try: ${readings})`, false);
    return;
  }
  for (const [what, ok] of notes) await expect(page, `phone ${label}: ${what}`, ok);
};

// Signed out, so the best saved on this device is the one the run starts with.
const withBest = async (page) => {
  await page.goto(`${BASE}/games`);
  await page.evaluate((best) => {
    // A best made on Hop v2 (stored as 3): one saved with no version is launch Hop's, and v2 clears it.
    const versions = { shooter: 2, runner: 2, flappy: 2, glider: 3, hop: 3 };
    localStorage.setItem("games.bests.v2", JSON.stringify({ shooter: 0, runner: 0, flappy: 0, glider: 0, hop: best, resets: { runner: 1_795_429_500_000 }, versions }));
    localStorage.removeItem("games.characters");
  }, BEST);
  await page.reload();
};

await run("phone", { width: 390, height: 844 }, async (page) => {
  await page.clock.install();
  await seededRandom(page);
  await withBest(page);
  await id(page, "games-open-hop").click();
  await page.waitForURL(/\/games\/hop/);
  await id(page, "hop-scene").waitFor();
  await startCard(page).waitFor();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/hop-start.png` });

  // The picker keeps its arrow keys: choosing doesn't start the run.
  await id(page, "character-original").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page, "phone: → in the picker picks Sij", id(page, "character-sij").getAttribute("aria-checked").then((v) => v === "true"));
  await page.keyboard.press("ArrowRight");
  await expect(page, "phone: → again picks Original", id(page, "character-original").getAttribute("aria-checked").then((v) => v === "true"));
  await expect(page, "phone: the picker's arrow keys don't start a run", startCard(page).isVisible());
  await page.evaluate(() => document.activeElement?.blur());

  // Held keys steer, the last pressed winning; letting go of it hands back to the other still held.
  await steering(page, "keys", async (note) => {
    const start = await playerX(page);
    await page.keyboard.down("ArrowLeft");
    await frames(page, 21);
    note("← starts the run", await startCard(page).isHidden());
    const left = await playerX(page);
    note(`holding ← moves you left (${start.toFixed(0)} → ${left.toFixed(0)})`, moved(start, left) < -40);
    await page.screenshot({ path: `${OUT}/hop-steer-left.png` });
    await page.keyboard.down("ArrowRight");
    await frames(page, 18);
    const over = await playerX(page);
    note(`pressing → while still holding ← goes right (${left.toFixed(0)} → ${over.toFixed(0)})`, moved(left, over) > 30);
    await page.keyboard.up("ArrowRight");
    await frames(page, 18);
    const back = await playerX(page);
    note(`letting go of → goes straight back to ← (${over.toFixed(0)} → ${back.toFixed(0)})`, moved(over, back) < -30);
    await page.keyboard.down("ArrowRight");
    await page.keyboard.up("ArrowLeft");
    const stillRight = await playerX(page);
    await frames(page, 24);
    const right = await playerX(page);
    note(`letting go of the older ← leaves → steering right (${stillRight.toFixed(0)} → ${right.toFixed(0)})`, moved(stillRight, right) > 30);
    // The window losing focus lets go of a held key whose release it won't see.
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await frames(page, 27);
    const blurred = await playerX(page);
    await frames(page, 21);
    const afterBlur = await playerX(page);
    note(`a lost focus stops the steering (${blurred.toFixed(0)} → ${afterBlur.toFixed(0)})`, Math.abs(moved(blurred, afterBlur)) < 6);
    await page.keyboard.up("ArrowRight");
  });

  // A tap counts straight away: the frame after pressing, you're already moving that way, turning round included.
  // Short pieces, each on a run of its own: steering off the first platform
  // falls off, and a run that ends partway is tried again.
  const go = async () => {
    await page.keyboard.press(" ");
    await frames(page, 25);
  };
  await steering(page, "instant", async (note) => {
    await go();
    const before = await playerX(page);
    await page.keyboard.down("ArrowLeft");
    await frames(page, 3);
    const tapped = await playerX(page);
    note(`a tap of ← moves you left within three frames (${before.toFixed(1)} → ${tapped.toFixed(1)})`, moved(before, tapped) < -3);
    await page.keyboard.up("ArrowLeft");
    await page.keyboard.down("ArrowRight");
    await frames(page, 3);
    const turned = await playerX(page);
    note(`→ straight after turns you round within three frames (${tapped.toFixed(1)} → ${turned.toFixed(1)})`, moved(tapped, turned) > 3);
    await page.keyboard.up("ArrowRight");
    // Letting go mid-air is almost a dead stop: a few units at most, then still.
    await frames(page, 3);
    const released = await playerX(page);
    await frames(page, 6);
    const after = await playerX(page);
    note(`letting go of → mid-air stops you almost dead (${released.toFixed(1)} → ${after.toFixed(1)})`, Math.abs(moved(released, after)) < 3);
  });
  // Each side held for a moment, then let go: it goes that way, then stops.
  // Left then right, so you end up about where you began.
  await steering(page, "held", async (note) => {
    await go();
    for (const [key, sign] of [["ArrowLeft", -1], ["ArrowRight", 1], ["a", -1], ["d", 1]]) {
      const from = await playerX(page);
      await page.keyboard.down(key);
      await frames(page, 10);
      const held = await playerX(page);
      await page.keyboard.up(key);
      await frames(page, 4);
      const stopped = await playerX(page);
      await frames(page, 6);
      const still = await playerX(page);
      note(`holding ${key} moves you ${sign < 0 ? "left" : "right"} (${from.toFixed(0)} → ${held.toFixed(0)})`, moved(from, held) * sign > 30);
      note(`letting go of ${key} stops you (${stopped.toFixed(1)} → ${still.toFixed(1)})`, Math.abs(moved(stopped, still)) < 3);
    }
  });
  // Quick reversals, two frames each way: every press goes its own way at once.
  await steering(page, "reversals", async (note) => {
    await go();
    let wrong = 0;
    for (let i = 0; i < 6; i++) {
      const key = i % 2 === 0 ? "ArrowLeft" : "ArrowRight";
      const from = await playerX(page);
      await page.keyboard.down(key);
      await frames(page, 2);
      const to = await playerX(page);
      await page.keyboard.up(key);
      // Strictly the way pressed: a missing reading (NaN) counts as wrong too.
      if (!(moved(from, to) * (i % 2 === 0 ? -1 : 1) > 0)) wrong++;
    }
    note(`six quick reversals each go the way pressed (${6 - wrong} of 6)`, wrong === 0);
    await page.screenshot({ path: `${OUT}/hop-reversals.png` });
  });

  // Holding a half of the board steers that way; sliding across the middle turns round.
  await steering(page, "touch", async (note) => {
    const board = await id(page, "hop-scene").boundingBox();
    const y = board.y + board.height * 0.7;
    const before = await playerX(page);
    await page.mouse.move(board.x + board.width * 0.2, y);
    await page.mouse.down();
    await frames(page, 21);
    note("holding a half starts the run", await startCard(page).isHidden());
    const heldLeft = await playerX(page);
    note(`holding the left half steers left (${before.toFixed(0)} → ${heldLeft.toFixed(0)})`, moved(before, heldLeft) < -30);
    // A frame for each step of the slide: on the stood-still clock, moves
    // in one frame share a timestamp, and PanResponder keeps only the first.
    for (const share of [0.35, 0.5, 0.65, 0.8]) {
      await page.mouse.move(board.x + board.width * share, y);
      await frames(page, 1);
    }
    await frames(page, 20);
    const slid = await playerX(page);
    note(`sliding to the right half steers right (${heldLeft.toFixed(0)} → ${slid.toFixed(0)})`, moved(heldLeft, slid) > 30);
    await page.mouse.up();
    await page.screenshot({ path: `${OUT}/hop-touch.png` });
  });

  await freshRun(page);
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(100);
  await page.keyboard.up("ArrowRight");
  // The back button asks first, and the run waits meanwhile.
  await page.getByRole("button", { name: "Back to the games" }).click();
  await page.getByText("Leave this game?").first().waitFor();
  const paused = await scoreText(page);
  const pausedX = await playerX(page);
  await page.waitForTimeout(800);
  await expect(page, "phone: the leave dialog pauses the run", (async () => (await playerX(page)) === pausedX && (await scoreText(page)) === paused)());
  await page.screenshot({ path: `${OUT}/hop-leave-dialog.png` });
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page,
    "phone: Continue goes back to the run",
    page.getByText("Leave this game?").first().waitFor({ state: "hidden", timeout: 5_000 }).then(() => true, () => false)
  );
});

// The same on a touch screen, with real touch events rather than a mouse.
await run("phone-touch", { width: 390, height: 844 }, async (page) => {
  await page.clock.install();
  await seededRandom(page);
  await withBest(page);
  const cdp = await page.context().newCDPSession(page);
  // Each point is [x, y] (its place in the list is its id) or [x, y, id].
  // A touchEnd listing points lifts just those; with none it lifts them all.
  // Touch listeners are passive, so the browser answers before the page has
  // handled the touch: each waits until the page has seen it, or the clock
  // could step frames first.
  const finger = async (type, points) => {
    await page.evaluate(() => {
      window.__hopTouchSeen = new Promise((done) => {
        const seen = () => {
          for (const name of ["touchstart", "touchmove", "touchend", "touchcancel"]) window.removeEventListener(name, seen, true);
          done();
        };
        for (const name of ["touchstart", "touchmove", "touchend", "touchcancel"]) window.addEventListener(name, seen, true);
      });
    });
    await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y, id], i) => ({ x, y, id: id ?? i })) });
    await page.evaluate(() => window.__hopTouchSeen);
    await drawn(page);
  };
  // Three short pieces, each on a run of its own: one long one steered far
  // enough off the platforms to fall in every try about one run in three.
  await steering(page, "touch screen", async (note) => {
    const board = await id(page, "hop-scene").boundingBox();
    const y = board.y + board.height * 0.7;
    const before = await playerX(page);
    await finger("touchStart", [[board.x + board.width * 0.2, y]]);
    await frames(page, 21);
    note("a finger on a half starts the run", await startCard(page).isHidden());
    const heldLeft = await playerX(page);
    note(`a finger on the left half steers left (${before.toFixed(0)} → ${heldLeft.toFixed(0)})`, moved(before, heldLeft) < -30);
    // A frame for each step of the slide, as in the mouse's.
    for (const share of [0.35, 0.5, 0.65, 0.8]) {
      await finger("touchMove", [[board.x + board.width * share, y]]);
      await frames(page, 1);
    }
    await frames(page, 20);
    const slid = await playerX(page);
    note(`sliding the finger across the middle steers right (${heldLeft.toFixed(0)} → ${slid.toFixed(0)})`, moved(heldLeft, slid) > 30);
    await finger("touchEnd", []);
    await page.screenshot({ path: `${OUT}/hop-touch-screen.png` });
  });
  // A second finger on the other half takes over while the first is still down; lifting it hands straight back.
  await steering(page, "touch screen, two fingers", async (note) => {
    const board = await id(page, "hop-scene").boundingBox();
    const y = board.y + board.height * 0.7;
    await finger("touchStart", [[board.x + board.width * 0.8, y]]);
    await frames(page, 12);
    const right = await playerX(page);
    await finger("touchMove", [[board.x + board.width * 0.8, y], [board.x + board.width * 0.2, y]]);
    await frames(page, 18);
    const second = await playerX(page);
    note(`a second finger on the left half, the first still down on the right, goes left (${right.toFixed(0)} → ${second.toFixed(0)})`, moved(right, second) < -30);
    await finger("touchEnd", [[board.x + board.width * 0.2, y, 1]]);
    await frames(page, 18);
    const handedBack = await playerX(page);
    note(`lifting the second finger goes straight back right (${second.toFixed(0)} → ${handedBack.toFixed(0)})`, moved(second, handedBack) > 30);
    await finger("touchEnd", []);
  });
  // Holding right, tapping left three times: left for each tap, right again after.
  await steering(page, "touch screen, taps", async (note) => {
    const board = await id(page, "hop-scene").boundingBox();
    const y = board.y + board.height * 0.7;
    await finger("touchStart", [[board.x + board.width * 0.8, y]]);
    await frames(page, 6);
    let taps = 0;
    const readings = [];
    for (let i = 0; i < 3; i++) {
      const from = await playerX(page);
      await finger("touchMove", [[board.x + board.width * 0.8, y], [board.x + board.width * 0.2, y]]);
      await frames(page, 7);
      const during = await playerX(page);
      await finger("touchEnd", [[board.x + board.width * 0.2, y, 1]]);
      await frames(page, 7);
      const after = await playerX(page);
      readings.push([from, during, after].map((x) => x.toFixed(0)).join(" → "));
      if (moved(from, during) < 0 && moved(during, after) > 0) taps++;
    }
    note(`holding right, each of three taps on the left goes left, then back right (${taps} of 3: ${readings.join(", ")})`, taps === 3);
    await finger("touchEnd", []);
  });
}, { hasTouch: true, isMobile: true });

await run("phone-run", { width: 390, height: 844 }, async (page) => {
  await withBest(page);
  await page.goto(`${BASE}/games/hop?autoplay=500`);
  await id(page, "hop-scene").waitFor();
  await startCard(page).waitFor();
  await page.keyboard.press(" ");
  await id(page, "hop-best-line").waitFor();
  await page.screenshot({ path: `${OUT}/hop-best-line.png` });
  await id(page, "hop-best-badge").waitFor({ timeout: 30_000 });
  await page.screenshot({ path: `${OUT}/hop-best-crossed.png` });
  await expect(page, "phone: passing your best is noted once", (async () => {
    await page.waitForTimeout(2_500);
    return (await page.getByTestId("hop-best-badge").count()) === 0;
  })());
  await id(page, "game-over").waitFor({ timeout: 90_000 });
  // Still mashing: Space this soon after the end doesn't start again.
  await page.keyboard.press(" ");
  await page.waitForTimeout(200);
  await expect(page, "phone: Space right after the end doesn't restart", id(page, "game-over").isVisible());
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/hop-game-over.png` });
  await expect(page, "phone: a run that played itself isn't saved", id(page, "game-saved-note").textContent().then((t) => /Practice run/.test(t ?? "")));
  const final = Number((await id(page, "game-final-score").textContent())?.replace(/,/g, ""));
  await expect(page, `phone: the run climbed past its target before falling off (${final})`, final >= 500);

  // The game-over card's Leaderboard shows the arcade's menu over the game, saying to sign in (this part is signed out), and its Play starts a new run.
  await page.getByRole("button", { name: "Leaderboard", exact: true }).click();
  await id(page, "leaderboard-guest").waitFor();
  await expect(page, "phone: the leaderboard opens over the game, not on a route of its own", (async () => /\/games\/hop/.test(page.url()) && (await id(page, "leaderboard-screen").isVisible()))());
  await page.screenshot({ path: `${OUT}/hop-leaderboard.png` });
  await id(page, "leaderboard-play").click();
  await expect(page, "phone: Play on the leaderboard starts a new run", startCard(page).waitFor({ timeout: 10_000 }).then(() => true, () => false));
  await expect(page, "phone: and the leaderboard has gone", id(page, "leaderboard-screen").isHidden());
});

await run("wide", { width: 1280, height: 720 }, async (page) => {
  await page.goto(`${BASE}/games/hop`);
  await id(page, "hop-scene").waitFor();
  await startCard(page).waitFor();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/hop-wide-start.png` });
  await page.keyboard.down("d");
  await page.waitForTimeout(400);
  await page.keyboard.up("d");
  await expect(page, "wide: D starts and steers", startCard(page).isHidden());
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/hop-wide-playing.png` });
  const board = await id(page, "hop-scene").boundingBox();
  await expect(page, `wide: the board stays a portrait page (${board.width}×${board.height})`, board.height > board.width * 1.4);
});

// The propeller hat on the head of each character, facing each way. Read
// these: the cap sits on the top of the head (in place of any hat), not
// floating above it.
await run("propeller", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games`);
  for (const character of ["mine", "sij", "original"]) {
    await page.evaluate((hop) => {
      localStorage.setItem("games.characters", JSON.stringify({ runner: "mine", flappy: "mine", glider: "mine", hop }));
    }, character);
    for (const preview of ["propeller", "propellerleft"]) {
      await page.goto(`${BASE}/games/hop?preview=${preview}`);
      await id(page, "hop-scene").waitFor();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${OUT}/hop-${preview}-${character}.png` });
    }
  }
});

// Hop v2's leaderboard: two tabs, named as players know them, the new board first.
await run("leaderboard-tabs", { width: 390, height: 844 }, async (page) => {
  // The boards need an account.
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/games/leaderboard?game=hop`);
  const current = page.getByLabel("Hop v2 leaderboard", { exact: true }).first();
  const legacy = page.getByLabel("Hop v1 (legacy) leaderboard", { exact: true }).first();
  await current.waitFor();
  await expect(page, "leaderboard: Hop shows its v1 (legacy) tab", legacy.isVisible());
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/hop-leaderboard-v2.png` });
  await legacy.click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/hop-leaderboard-v1-legacy.png` });
  await current.click();
  await page.waitForTimeout(400);
});

// How hard it gets: the climb at 1k, 5k (night), 10k (the aurora) and 15k.
// Read these: narrower platforms higher up, moving ones blue when slow and
// red-orange when fast, each readable on its page.
await run("climb", { width: 390, height: 844 }, async (page) => {
  for (const preview of ["climb1k", "climb5k", "climb10k", "climb15k", "aurora"]) {
    await page.goto(`${BASE}/games/hop?preview=${preview}`);
    await id(page, "hop-scene").waitFor();
    await page.waitForTimeout(1200);
    const platforms = await page.locator('[data-testid^="hop-platform-"]').count();
    // Higher up the gaps are taller, so fewer fit on the page.
    await expect(page, `${preview}: platforms on the page (${platforms})`, platforms >= 3);
    await page.screenshot({ path: `${OUT}/hop-${preview}.png` });
  }
});

// The dashed strokes from day, through dusk into night (Hop at a height,
// ?preview=at4500). A still frame on the page's own clock, stood still, so it
// is the same picture every run. A one-bounce platform is drawn as it was
// before #688 (a cream pill with an inked dashed border 2 wide, at 85%), and
// its cream or its dashes stand out from the page (2.9:1, the old look's own
// worst, which hopDashes.test.ts pins). A moving platform's track keeps
// #688's edged dashes, at 3:1 (DASH_CONTRAST_FLOOR). Read these: the
// one-bounce platforms look as they used to, and the tracks are easy to see.
const OUTLINE_HEIGHTS = [1000, 4000, 4300, 4500, 4700, 5000, 6500];
const rgb = (css) => (css.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
const luminance = (css) => {
  const [r, g, b] = rgb(css).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
/** `colour` drawn at `opacity` over `paper`, as an rgb() string. */
const over = (paper, colour, opacity) => {
  const [p, q] = [rgb(paper), rgb(colour)];
  return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * opacity)).join(", ")})`;
};
for (const [size, viewport] of [["se", { width: 375, height: 667 }], ["promax", { width: 430, height: 932 }]]) {
  await run(`outline-${size}`, viewport, async (page) => {
    await page.clock.install();
    const readings = [];
    for (const height of OUTLINE_HEIGHTS) {
      await page.goto(`${BASE}/games/hop?preview=at${height}`);
      await id(page, "hop-scene").waitFor();
      await page.evaluate(() => document.fonts.ready);
      await pauseClock(page);
      await drawn(page);
      const drawnColours = await page.evaluate(() => {
        const scene = document.querySelector('[data-testid="hop-scene"]');
        const paper = getComputedStyle(scene.firstElementChild).backgroundColor;
        const pill = scene.querySelector('[data-testid="hop-platform-oneBounce"] > div');
        const pillStyle = pill ? getComputedStyle(pill) : null;
        const trackDash = scene.querySelector('[data-testid="hop-track"] > div');
        return {
          paper,
          fill: pillStyle?.backgroundColor ?? null,
          dash: pillStyle?.borderTopColor ?? null,
          dashed: pillStyle?.borderTopStyle ?? null,
          width: pillStyle?.borderTopWidth ?? null,
          opacity: pillStyle ? Number(pillStyle.opacity) : null,
          track: trackDash ? getComputedStyle(trackDash).backgroundColor : null,
          trackEdge: trackDash ? getComputedStyle(trackDash).borderTopColor : null,
        };
      });
      const { paper, fill, dash, dashed, width, opacity, track, trackEdge } = drawnColours;
      await expect(
        page,
        `${size} at ${height}: a one-bounce platform drawn as before, dashed 2px at 85% (${dashed} ${width} ${opacity})`,
        fill !== null && dashed === "dashed" && width === "2px" && opacity === 0.85
      );
      await expect(page, `${size} at ${height}: a moving platform's track in sight`, track !== null);
      if (fill === null || track === null) continue;
      const outline = Math.max(contrast(over(paper, fill, opacity), paper), contrast(over(paper, dash, opacity), paper));
      const line = Math.max(contrast(track, paper), contrast(trackEdge, paper));
      readings.push(`${height} ${outline.toFixed(2)}/${line.toFixed(2)}`);
      await expect(page, `${size} at ${height}: the one-bounce platform stands out from the page (${outline.toFixed(2)}:1 on ${paper})`, outline >= 2.9);
      await expect(page, `${size} at ${height}: the track stands out from the page (${line.toFixed(2)}:1 on ${paper})`, line >= 3);
      await page.screenshot({ path: `${OUT}/hop-outline-${size}-at${height}.png` });
      await page.clock.resume();
    }
    console.log(`Hop outline ${size}, height one-bounce/track contrast: ${readings.join(", ")}`);
  });
}

await browser.close();

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Hop: the picker keeps its arrow keys; ←/→/A/D and either half of the board steer, the last pressed wins over one still held (keys and fingers), a lost focus lets go; a tap moves you within three frames, each side and A/D hold and stop dead when let go, quick reversals go the way pressed; the leave dialog pauses; a run climbs past the BEST line (noted once), falls off and ends; Space waits out the mash; the leaderboard comes back to the card; tall phone and wide desktop; the propeller hat for each character; the climb at 1k, 5k, 10k and 15k and the aurora; one-bounce platforms drawn as before #688 and moving platforms' tracks stand out at every height from day through dusk to night, on a small and a big phone; Hop's leaderboard has v2 and v1 (legacy) tabs."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
