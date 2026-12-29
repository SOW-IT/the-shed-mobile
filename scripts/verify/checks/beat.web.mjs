#!/usr/bin/env node
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-beat";
const TIMEOUT_MS = 60_000;
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--disable-audio-output"] });
const failures = [];
const pageErrors = [];

const run = async (label, viewport, steps) => {
  const page = await browser.newPage({ ...PINNED, viewport });
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on("pageerror", (error) => pageErrors.push(`${label}: ${failureLine(error)}`));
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
const ready = (page) => id(page, "beat-song-garden").waitFor({ timeout: 120_000 });
const score = async (page) => Number((await id(page, "game-score").textContent()).replace(/,/g, ""));
const comes = (locator, timeout = 10_000) => locator.waitFor({ timeout }).then(() => true, () => false);
const holds = (page, what, argument, timeout = 10_000) => page.waitForFunction(what, argument, { timeout }).then(() => true, () => false);
const milliseconds = async (page) => parseInt(await id(page, "beat-timing-offset").textContent(), 10);

const hearStarts = (page) =>
  page.addInitScript(() => {
    window.__starts = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, from = 0, ...rest) {
      window.__starts.push({ at: performance.now() + Math.max(0, when - this.context.currentTime) * 1000, from, seconds: this.buffer?.duration ?? 0 });
      return start.call(this, when, from, ...rest);
    };
  });

const playByEye = (page, how = "keys") =>
  page.evaluate((by) => {
    const keys = ["d", "f", "j", "k"];
    const above = new Map();
    window.__playing = true;
    const look = () => {
      if (!window.__playing) return;
      const board = document.querySelector('[data-testid="beat-board"]')?.getBoundingClientRect();
      if (board) {
        const across = document.querySelector('[data-testid="beat-line"]').getBoundingClientRect();
        const line = across.top + across.height / 2;
        for (const note of document.querySelectorAll('[data-testid="beat-note"]')) {
          const box = note.getBoundingClientRect();
          const under = box.top + box.height / 2 >= line - 6;
          if (under && above.get(note) === true) {
            const x = box.left + box.width / 2;
            if (by === "fingers") {
              const spot = { clientX: x, clientY: line, bubbles: true, pointerId: Math.floor(Math.random() * 1e9), pointerType: "touch" };
              const target = document.elementFromPoint(x, line);
              target?.dispatchEvent(new PointerEvent("pointerdown", spot));
              requestAnimationFrame(() => target?.dispatchEvent(new PointerEvent("pointerup", spot)));
            } else {
              const key = keys[Math.floor(((x - board.left) / board.width) * 4)];
              window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
              requestAnimationFrame(() => window.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true })));
            }
          }
          above.set(note, !under);
        }
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, how);

const tapInTime = (page, lateMs, taps = 12) =>
  page.evaluate(
    ({ late, count }) =>
      new Promise((done) => {
        const { at } = window.__starts.filter((one) => Math.abs(one.seconds - 18.75) < 0.2).at(-1);
        let k = 1;
        const look = () => {
          if (performance.now() >= at + 750 + k * 750 + late) {
            window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
            k++;
          }
          if (k <= count) requestAnimationFrame(look);
          else done();
        };
        look();
      }),
    { late: lateMs, count: taps }
  );

await run("play", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games`);
  await id(page, "games-open-beat").click();
  await page.waitForURL(/\/games\/beat/);
  await ready(page);
  await page.screenshot({ path: `${OUT}/beat-start-card.png` });
  await id(page, "beat-song-beach").click();
  await expect(page, "the notes start to fall", comes(id(page, "beat-note")));
  await playByEye(page);
  await expect(page, "a note tapped on the line counts", comes(id(page, "beat-mark").filter({ hasText: /Perfect|Good/ }), 20_000));
  await expect(page, "a run of them makes a combo", comes(id(page, "beat-combo"), 20_000));
  await page.screenshot({ path: `${OUT}/beat-playing.png` });

  await page.getByRole("button", { name: "Back to the games" }).click();
  await expect(page, "leaving a run asks first", comes(page.getByText("Leave this game?").first()));
  await expect(page, "Timing is in the pause dialog", comes(id(page, "beat-open-timing")));
  await page.screenshot({ path: `${OUT}/beat-paused.png` });
  const held = await score(page);
  await id(page, "beat-open-timing").click();
  await id(page, "beat-timing").waitFor();
  await id(page, "beat-timing-done").getByRole("button").click();
  await expect(page, "nothing scored while it was paused", (await score(page)) === held);
  await page.getByText("Continue", { exact: true }).first().click();
  await expect(
    page,
    "the song carries on after Continue",
    holds(page, (was) => Number(document.querySelector('[data-testid="game-score"]').textContent.replace(/,/g, "")) > was, held, 20_000)
  );
  await id(page, "game-over").waitFor({ timeout: 90_000 });
  await id(page, "game-over-detail").waitFor();
  await page.screenshot({ path: `${OUT}/beat-game-over.png` });
  const detail = (await id(page, "game-over-detail").textContent()) ?? "";
  console.log(detail);
  await expect(page, `the card sums the song up (${detail})`, /^Beach Day: \d+ perfect, \d+ good, \d+ missed\./.test(detail));
  await expect(page, "notes tapped on the line are nearly all hits", Number(detail.match(/(\d+) missed/)?.[1] ?? 999) < 25);
  await id(page, "game-over-back").getByRole("button", { name: "Go back" }).click();
  await expect(page, "Go back comes back to the Games list", comes(id(page, "games-open-beat"), 20_000));
});

await run("timing", { width: 390, height: 844 }, async (page) => {
  await hearStarts(page);
  await page.goto(`${BASE}/games/beat`);
  await ready(page);
  await id(page, "beat-open-timing").click();
  await id(page, "beat-timing").waitFor();
  await id(page, "beat-timing-more").getByRole("button").click();
  await expect(page, "a nudge adds 5 ms", holds(page, () => document.querySelector('[data-testid="beat-timing-offset"]').textContent === "+5 ms"));
  await id(page, "beat-timing-reset").getByRole("button").click();
  await expect(page, "Reset goes back to 0", holds(page, () => document.querySelector('[data-testid="beat-timing-offset"]').textContent === "0 ms"));
  await page.screenshot({ path: `${OUT}/beat-timing.png` });
  await id(page, "beat-timing-listen").getByRole("button").click();
  await expect(page, "the beat plays", holds(page, () => window.__starts.some((one) => Math.abs(one.seconds - 18.75) < 0.2), undefined, 20_000));
  await page.screenshot({ path: `${OUT}/beat-timing-tapping.png` });
  await tapInTime(page, 100);
  await expect(page, "twelve taps are enough to measure", comes(page.getByText(/^Saved\./).first()));
  const measured = await milliseconds(page);
  console.log(`taps 100 ms late measured as ${measured} ms`);
  await expect(page, `taps 100 ms after the beat measure as about +100 ms (${measured})`, measured > 60 && measured < 140);
  await page.screenshot({ path: `${OUT}/beat-timing-saved.png` });
  await page.reload();
  await ready(page);
  await expect(page, "the timing is kept", comes(id(page, "beat-open-timing").filter({ hasText: `+${measured} ms` })));
});

const speedIs = (page, speed) => holds(page, (words) => document.querySelector('[data-testid="beat-speed-value"]')?.textContent === words, `Speed ${speed}`);
const press = async (page, testId, times = 1) => {
  for (let i = 0; i < times; i++) await id(page, testId).getByRole("button").click();
};
const pace = (page, road) =>
  page.evaluate(
    (within) =>
      new Promise((done) => {
        const notes = () => [...document.querySelectorAll(`[data-testid="${within}"] [data-testid="beat-note"]`)];
        const down = (note) => Number(note.style.transform.match(/translateY\((-?[\d.]+)px\)/)?.[1]);
        const was = new Map();
        let moved = 0;
        let over = 0;
        let watched = 0;
        let last = null;
        const look = (now) => {
          if (last !== null && now - last < 100) {
            for (const note of notes()) {
              if (!was.has(note)) continue;
              moved += down(note) - was.get(note);
              over += now - last;
            }
            watched += now - last;
          }
          was.clear();
          for (const note of notes()) was.set(note, down(note));
          last = now;
          if (watched < 2000 || over < 2000) requestAnimationFrame(look);
          else done(moved / over);
        };
        requestAnimationFrame(look);
      }),
    road
  );

await run("speed", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games/beat`);
  await ready(page);
  await expect(page, "the speed starts at 1x", comes(id(page, "beat-open-speed").filter({ hasText: "1x" })));
  await id(page, "beat-open-speed").click();
  await expect(page, "notes come down the small road", comes(id(page, "beat-speed-road").getByTestId("beat-note").first()));
  await press(page, "beat-speed-faster", 8);
  await expect(page, "eight steps up is 3x, the fastest", speedIs(page, "3x"));
  await expect(page, "Faster stops at 3x", id(page, "beat-speed-faster").getByRole("button").isDisabled());
  const fast = await pace(page, "beat-speed-road");
  await page.screenshot({ path: `${OUT}/beat-speed-3x.png` });
  await press(page, "beat-speed-reset");
  await expect(page, "Reset goes back to 1x", speedIs(page, "1x"));
  await page.screenshot({ path: `${OUT}/beat-speed-1x.png` });
  await press(page, "beat-speed-slower", 2);
  await expect(page, "two steps down is 0.5x, the slowest", speedIs(page, "0.5x"));
  await expect(page, "Slower stops at 0.5x", id(page, "beat-speed-slower").getByRole("button").isDisabled());
  const slow = await pace(page, "beat-speed-road");
  await page.screenshot({ path: `${OUT}/beat-speed-0.5x.png` });
  await expect(page, `the small road is six times as fast at 3x as at 0.5x (${(fast / slow).toFixed(1)})`, fast / slow > 4 && fast / slow < 8);
  await page.reload();
  await ready(page);
  await expect(page, "the speed is kept", comes(id(page, "beat-open-speed").filter({ hasText: "0.5x" })));

  await id(page, "beat-song-beach").click();
  await playByEye(page);
  await expect(page, "notes tapped on the line count at 0.5x", comes(id(page, "beat-combo").filter({ hasText: /^1[0-9]$/ }), 40_000));
  await page.screenshot({ path: `${OUT}/beat-playing-0.5x.png` });
  const slowRun = await pace(page, "beat-board");
  await page.getByRole("button", { name: "Back to the games" }).click();
  await id(page, "beat-open-speed").waitFor();
  const held = await score(page);
  await id(page, "beat-open-speed").click();
  await press(page, "beat-speed-faster", 10);
  await expect(page, "the speed changes in a pause", speedIs(page, "3x"));
  await id(page, "beat-speed-done").getByRole("button").click();
  await expect(page, "changing it leaves the run's score as it was", (await score(page)) === held);
  await page.getByText("Continue", { exact: true }).first().click();
  const fastRun = await pace(page, "beat-board");
  await expect(page, `the run's own notes are six times as fast at 3x as at 0.5x (${(fastRun / slowRun).toFixed(1)})`, fastRun / slowRun > 4 && fastRun / slowRun < 8);
  await expect(
    page,
    "the run carries on after the change, and notes tapped on the line still count",
    holds(page, (was) => Number(document.querySelector('[data-testid="game-score"]').textContent.replace(/,/g, "")) > was + 500, held, 30_000)
  );
  await page.screenshot({ path: `${OUT}/beat-playing-3x.png` });
});

const focusIn = (page, testId) => page.evaluate((within) => document.activeElement?.closest(`[data-testid="${within}"]`) !== null, testId);

await run("keyboard", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games/beat`);
  await ready(page);
  for (const setting of ["speed", "timing"]) {
    await id(page, `beat-open-${setting}`).focus();
    await page.keyboard.press("Enter");
    await id(page, `beat-${setting}`).waitFor();
    await expect(page, `opening ${setting} moves focus into it`, focusIn(page, `beat-${setting}`));
    await page.keyboard.press("Tab");
    await expect(page, `Tab reaches a button in ${setting}`, focusIn(page, `beat-${setting}`));
    const behind = await page.evaluate(() => {
      const button = document.querySelector('[data-testid="beat-song-garden"]');
      button.focus();
      return document.activeElement === button;
    });
    await expect(page, `a song behind ${setting} can't take focus`, !behind);
    for (const key of ["Shift+Tab", "Shift+Tab", "Shift+Tab", "Enter"]) await page.keyboard.press(key);
    if (await id(page, `beat-${setting}`).isVisible()) await page.keyboard.press("Escape");
    await id(page, `beat-${setting}`).waitFor({ state: "detached" });
    await expect(page, `closing ${setting} gives focus back to its button`, focusIn(page, `beat-open-${setting}`));
    await expect(page, `no song started behind ${setting}`, id(page, "beat-song-garden").isVisible());
  }
});

await run("silent", { width: 390, height: 844 }, async (page) => {
  await page.addInitScript(() => {
    delete window.AudioContext;
    delete window.webkitAudioContext;
  });
  await page.goto(`${BASE}/games/beat`);
  await ready(page);
  await id(page, "beat-song-garden").click();
  await playByEye(page, "fingers");
  await expect(page, "with no sound the notes still fall, and fingers on the lanes hit them", comes(id(page, "beat-combo").filter({ hasText: /^1[0-9]$/ }), 40_000));
});

await run("misses", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games/beat`);
  await ready(page);
  await page.evaluate(() => {
    window.__lit = 0;
    window.__missed = 0;
    const look = () => {
      window.__lit += document.querySelectorAll('[data-testid="beat-beam"]').length;
      if (/Miss|Off beat/.test(document.querySelector('[data-testid="beat-mark"]')?.textContent ?? "")) window.__missed++;
      requestAnimationFrame(look);
    };
    look();
  });
  await id(page, "beat-song-beach").click();
  await expect(page, "a note let past says Miss", comes(id(page, "beat-mark").filter({ hasText: "Miss" }), 20_000));
  await page.screenshot({ path: `${OUT}/beat-miss.png` });
  await page.waitForFunction(() => window.__missed > 90, undefined, { timeout: 20_000 });
  const { lit, missed } = await page.evaluate(() => ({ lit: window.__lit, missed: window.__missed }));
  await expect(page, `misses light no column (${lit} lit over ${missed} frames of misses)`, missed > 0 && lit === 0);
});

const tapAround = (page, empties) =>
  page.evaluate(
    (count) =>
      new Promise((done) => {
        const shown = { empties: [], hit: null, key: null, tries: 0, retried: 0, error: null };
        const giveUp = setTimeout(() => {
          shown.error = "timed out";
          done(shown);
        }, 60_000);
        const busyUntil = [0, 0, 0, 0];
        const glowViews = () => [...document.querySelectorAll('[data-testid="beat-glow"]')];
        const glows = () => glowViews().map((one) => Number(getComputedStyle(one).opacity));
        const sinkOf = (lane) => {
          const matrix = getComputedStyle(glowViews()[lane]).transform;
          return matrix === "none" ? 1 : Number(matrix.match(/matrix\(([^)]+)\)/)?.[1].split(",")[3]);
        };
        const beams = () => document.querySelectorAll('[data-testid="beat-beam"]').length;
        const above = new Map();
        let next = performance.now() + 1500;
        let step = null;
        let id = 20;
        const press = (lane, board, line) => {
          const x = board.left + ((lane + 0.5) * board.width) / 4;
          const spot = { clientX: x, clientY: line + 20, bubbles: true, pointerId: ++id, pointerType: "touch", isPrimary: true };
          const target = document.elementFromPoint(x, line + 20);
          target?.dispatchEvent(new PointerEvent("pointerdown", spot));
          return (how = "pointerup") => target?.dispatchEvent(new PointerEvent(how, how === "pointerout" ? { ...spot, relatedTarget: document.body } : spot));
        };
        const watch = (lane, frames) => {
          if (performance.now() - frames.from < 350) {
            frames.seen.push({ glow: glows()[lane], sink: sinkOf(lane), after: performance.now() - frames.from });
            return false;
          }
          return true;
        };
        const look = (now) => {
          const board = document.querySelector('[data-testid="beat-board"]').getBoundingClientRect();
          const across = document.querySelector('[data-testid="beat-line"]').getBoundingClientRect();
          const line = across.top + across.height / 2;
          let crossing = null;
          for (const note of document.querySelectorAll('[data-testid="beat-note"]')) {
            const box = note.getBoundingClientRect();
            const middle = box.top + box.height / 2;
            const lane = Math.floor(((box.left + box.width / 2 - board.left) / board.width) * 4);
            if (Math.abs(middle - line) < 320) busyUntil[lane] = now + 450;
            const under = middle >= line - 6;
            if (under && above.get(note) === true && crossing === null) crossing = lane;
            above.set(note, !under);
          }
          if (step?.then !== undefined && now >= step.until) {
            step.then(now);
          } else if (step === null && shown.hit === null && crossing !== null && shown.tries < 4) {
            const lift = press(crossing, board, line);
            shown.tries += 1;
            step = { until: -1 };
            let waited = 0;
            const struck = () => {
              const seen = { lane: crossing, glow: glows()[crossing], beams: beams() };
              if (seen.beams === 0 && ++waited < 4) return requestAnimationFrame(struck);
              if (seen.beams > 0) shown.hit = seen;
              lift();
              step = null;
              next = performance.now() + 800;
            };
            requestAnimationFrame(struck);
          } else if (step === null && shown.hit !== null && now >= next) {
            const free = [3, 0, 2, 1].find((lane) => now > busyUntil[lane]);
            if (free !== undefined && shown.empties.length < count) {
              const lift = press(free, board, line);
              step = { until: -1 };
              requestAnimationFrame(() => {
                const first = glows();
                const beamsAt = beams();
                step = {
                  until: performance.now() + 250,
                  then: () => {
                    const held = glows()[free];
                    const how = shown.empties.length === count - 1 ? "pointerout" : "pointerup";
                    lift(how);
                    const frames = { from: performance.now(), seen: [] };
                    step = { until: -1 };
                    const fading = () => {
                      if (!watch(free, frames)) return requestAnimationFrame(fading);
                      const judged = frames.seen.filter(({ after }) => after < 120).length >= 3;
                      if (!judged && shown.retried < 3) {
                        shown.retried += 1;
                        step = null;
                        next = performance.now() + 900;
                        return;
                      }
                      shown.empties.push({ lane: free, first, held, beams: beamsAt, how, fade: frames.seen, after: glows()[free] });
                      step = null;
                      next = performance.now() + 900;
                    };
                    requestAnimationFrame(fading);
                  },
                };
              });
            } else if (free !== undefined && shown.key === null && shown.empties.length === count) {
              const key = ["d", "f", "j", "k"][free];
              window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
              step = { until: -1 };
              requestAnimationFrame(() => {
                const first = glows();
                window.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }));
                step = {
                  until: performance.now() + 350,
                  then: () => {
                    shown.key = { lane: free, first, after: glows()[free] };
                    step = null;
                  },
                };
              });
            }
          }
          if (shown.key !== null && shown.hit !== null && step === null) {
            clearTimeout(giveUp);
            return done(shown);
          }
          requestAnimationFrame(guarded);
        };
        const guarded = (now) => {
          try {
            look(now);
          } catch (error) {
            clearTimeout(giveUp);
            shown.error = String(error);
            done(shown);
          }
        };
        requestAnimationFrame(guarded);
      }),
    empties
  );

const lightsRun = (label, calm) =>
  run(label, { width: 390, height: 844 }, async (page) => {
    if (calm) await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${BASE}/games/beat`);
    await ready(page);
    await id(page, "beat-song-beach").click();
    await id(page, "beat-note").waitFor({ timeout: 20_000 });
    const empties = 4;
    const shown = await tapAround(page, empties);
    console.log(JSON.stringify({ ...shown, empties: shown.empties.map(({ fade, ...tap }) => ({ ...tap, fade: fade.length })) }));
    if (shown.error !== null || shown.hit === null) throw new Error(`the taps didn't finish: ${shown.error ?? "no tap on a note drew a beam"}`);
    for (const [i, tap] of shown.empties.entries()) {
      const others = tap.first.filter((_, lane) => lane !== tap.lane);
      const midway = tap.fade.find(({ glow }) => glow > 0.05 && glow < 0.9);
      await expect(page, `${label}: empty tap ${i + 1} lights its lane on the next frame (${tap.first[tap.lane]})`, tap.first[tap.lane] > 0.99);
      await expect(page, `${label}: empty tap ${i + 1} lights no other lane (${others})`, others.every((glow) => glow < 0.01));
      await expect(page, `${label}: empty tap ${i + 1} stays lit while the finger is down (${tap.held})`, tap.held > 0.99);
      await expect(page, `${label}: empty tap ${i + 1} fades after its ${tap.how === "pointerout" ? "finger slides off" : "lift"} rather than going out at once (${JSON.stringify(tap.fade.slice(0, 6))})`, midway !== undefined);
      await expect(page, `${label}: empty tap ${i + 1} ${calm ? "fades in place" : "sinks to the line as it fades"} (${midway?.sink})`, midway !== undefined && (calm ? midway.sink === 1 : midway.sink < 0.98));
      await expect(page, `${label}: empty tap ${i + 1} is out once it has faded (${tap.after})`, tap.after < 0.01);
      await expect(page, `${label}: empty tap ${i + 1} draws no hit beam (${tap.beams})`, tap.beams === 0);
    }
    await expect(page, `${label}: a lane's key lights it too (${shown.key.first[shown.key.lane]})`, shown.key.first[shown.key.lane] > 0.99);
    await expect(page, `${label}: and its light goes when the key comes up (${shown.key.after})`, shown.key.after < 0.01);
    await expect(page, `${label}: a hit lights its lane and draws its own beam on top (${JSON.stringify(shown.hit)})`, shown.hit.glow > 0.99 && shown.hit.beams > 0);
    await page.screenshot({ path: `${OUT}/beat-${label}.png` });
    await id(page, "game-over").waitFor({ timeout: 90_000 });
    const detail = (await id(page, "game-over-detail").textContent()) ?? "";
    console.log(detail);
    const strays = Number(detail.match(/(\d+) off beat/)?.[1] ?? 0);
    const late = shown.tries - 1;
    const tapped = empties + 1 + shown.retried;
    await expect(page, `${label}: each empty tap and key counts once off the beat, as before (${detail})`, strays >= tapped && strays <= tapped + late);
    await expect(page, `${label}: the tapped note counts (${detail})`, /: (1 perfect, 0 good|0 perfect, 1 good)/.test(detail));
  });

await lightsRun("lights", false);
await lightsRun("lights-calm", true);

await run("autoplay", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/games/beat?autoplay=2000`);
  await ready(page);
  await id(page, "beat-song-metro").click();
  await id(page, "game-over").waitFor({ timeout: 90_000 });
  const final = Number((await id(page, "game-final-score").textContent()).replace(/,/g, ""));
  await expect(page, `the self-playing run reached its score (${final})`, final >= 2_000 && final < 2_200);
  await expect(page, "a self-playing run isn't saved", comes(page.getByText("Practice run. Not saved.").first()));
});

const tabIsOpen = (page, song) =>
  holds(
    page,
    (key) =>
      [...document.querySelectorAll(`[data-testid="leaderboard-page-beat"] [data-testid="segment-${key}"]`)].some(
        (tab) => tab.getAttribute("aria-pressed") === "true" && tab.getBoundingClientRect().width > 0
      ),
    song,
    30_000
  );

await run("boards", { width: 390, height: 844 }, async (page) => {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/games/leaderboard?game=beat&song=metro`);
  await expect(page, "a link to Night Metro opens its tab", tabIsOpen(page, "metro"));
  const tabs = page.getByTestId("leaderboard-page-beat").getByTestId("leaderboard-songs");
  await expect(page, "every song has a tab", (await tabs.getByRole("button").allTextContents()).join() === "Garden Stroll,Night Metro,Beach Day");
  await page.screenshot({ path: `${OUT}/beat-boards.png` });
  await tabs.getByTestId("segment-beach").click();
  await expect(page, "tapping Beach Day opens its tab", tabIsOpen(page, "beach"));
  await expect(page, "only one tab is open", (await tabs.locator('[aria-pressed="true"]').count()) === 1);
});

await run("small", { width: 375, height: 667 }, async (page) => {
  await page.goto(`${BASE}/games/beat`);
  await ready(page);
  await page.screenshot({ path: `${OUT}/beat-small-start.png` });
  await id(page, "beat-open-timing").click();
  await id(page, "beat-timing-done").waitFor();
  await page.screenshot({ path: `${OUT}/beat-small-timing.png` });
  await id(page, "beat-timing-done").getByRole("button").click();
  await id(page, "beat-open-speed").click();
  await id(page, "beat-speed-done").waitFor();
  await page.screenshot({ path: `${OUT}/beat-small-speed.png` });
  await id(page, "beat-speed-done").getByRole("button").click();
  await id(page, "beat-song-garden").click();
  await id(page, "beat-note").waitFor({ timeout: 20_000 });
  await page.screenshot({ path: `${OUT}/beat-small-playing.png` });
});

await browser.close();
for (const error of pageErrors) failures.push(`page error: ${error}`);
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "Beat: notes tapped on the line score, the pause holds the song, it ends with Go back, each song has its leaderboard tab, tapping along sets the timing, the speed changes only how fast notes come down, every tap lights its lane without changing what counts, and it plays without sound."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
