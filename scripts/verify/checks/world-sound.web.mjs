#!/usr/bin/env node
// The World's sound in a browser. Nothing can be heard on CI, so the page's
// Web Audio is watched from inside (an init script wraps AudioContext): every
// buffer source started, whether it loops, and every gain it's sent to.
//
// - Opening the World starts no sound until the page is pressed (a
//   browser's rule, which the watcher enforces: headless Chromium doesn't);
//   the first press starts the area music, looping, at the default Music
//   level (60% of 100%: a gain of 0.36).
// - Settings has a Sound section: the switch, and Master, Music and Effects
//   at 100%, 60% and 80%.
// - Sound off pauses the music (no track left playing silently), and on
//   brings it back at the same gain.
// - Dragging the Music slider changes its percentage (also to a screen
//   reader: aria-valuenow) and the music's gain.
// - Letting go of the Effects slider plays its sample once, not looping.
// - The settings are still there after a reload.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-world-sound";
const seed = JSON.parse(readFileSync(arg("seed") ?? "sweep-seed.json", "utf8"));
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const TIMEOUT_MS = 60_000;
// The Plains theme renders to 45.7 s; any loop over 20 s is area music, not an effect.
const MUSIC_MIN_SECONDS = 20;

// Wraps Web Audio before the app loads, keeping a record in window.__sound. The app makes each
// sound's gain node just before starting it, so a source's gain is the last one made.
const watchAudio = () => {
  const record = { contexts: [], sources: [], lastGain: null };
  window.__sound = record;
  // Headless Chromium lets any page play sound. A browser people use doesn't: a context starts suspended
  // and resumes only during a press. These contexts do the same, so the app's unlock-on-press is what's tested.
  const Real = window.AudioContext;
  window.AudioContext = class extends Real {
    constructor(...args) {
      super(...args);
      record.contexts.push(this);
      void super.suspend();
    }
    resume() {
      return navigator.userActivation?.isActive ? super.resume() : Promise.reject(new DOMException("not allowed to start", "NotAllowedError"));
    }
  };
  const createGain = BaseAudioContext.prototype.createGain;
  BaseAudioContext.prototype.createGain = function (...args) {
    record.lastGain = createGain.apply(this, args);
    return record.lastGain;
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    const source = { seconds: this.buffer?.duration ?? 0, loop: this.loop, gain: record.lastGain, stopped: false };
    record.sources.push(source);
    const stop = this.stop;
    this.stop = function (...stopArgs) {
      source.stopped = true;
      return stop.apply(this, stopArgs);
    };
    return start.apply(this, args);
  };
  // What the check reads: whether sound is running, the looping music and its gain now, and one-off sounds started.
  window.__soundState = () => {
    const music = record.sources.filter((s) => s.loop && !s.stopped && s.seconds > 20);
    const latest = music.at(-1);
    return {
      running: record.contexts.some((c) => c.state === "running"),
      music: music.length,
      musicSeconds: latest ? latest.seconds : 0,
      musicGain: latest?.gain ? latest.gain.gain.value : null,
      once: record.sources.filter((s) => !s.loop).length,
    };
  };
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];
const context = await browser.newContext({ ...PINNED, viewport: { width: 1280, height: 800 } });
await context.addInitScript(watchAudio);
const page = await context.newPage();
page.setDefaultTimeout(TIMEOUT_MS);

const state = () => page.evaluate(() => window.__soundState());
/** Waits until the music's gain is near `gain`; says what it was if it never got there. */
const musicGainNear = async (gain, step) => {
  const reached = await page
    .waitForFunction((want) => Math.abs((window.__soundState().musicGain ?? -1) - want) < 0.01, gain, { timeout: 10_000 })
    .then(() => true, () => false);
  if (!reached) failures.push(`${step}: the music's gain is ${JSON.stringify((await state()).musicGain)}, not ${gain}`);
};
const percentOf = async (id) => (await page.getByTestId(`world-setting-volume-${id}-value`).textContent())?.trim();
const openSettings = async () => {
  await page.getByTestId("world-title").click();
  await page.getByTestId("world-menu").waitFor();
  await page.getByTestId("world-menu-settings").click();
  await page.getByTestId("world-settings").waitFor();
  await page.getByTestId("world-setting-volume-music").waitFor();
};
const closeSettings = async () => {
  await page.getByTestId("world-settings-x").click();
  await page.getByTestId("world-settings").waitFor({ state: "detached" });
};

try {
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(seed.people.admin)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("__convexAuthJWT_")));
  await page.goto(`${BASE}/world`);
  await page.getByTestId("world-title").waitFor();
  await page.getByTestId("world-me").waitFor({ state: "attached" });

  // The music is asked for as soon as the World is in, but a browser holds it until a press.
  await page.waitForFunction(() => window.__soundState().music > 0, null, { timeout: 30_000 });
  if ((await state()).running) failures.push("sound was running before anything on the page was pressed");

  await openSettings(); // the click that opens the menu is the press
  await page.waitForFunction(() => window.__soundState().running, null, { timeout: 10_000 }).catch(() => failures.push("the first press didn't start the sound"));
  const first = await state();
  if (first.music !== 1) failures.push(`${first.music} music tracks are playing, not 1`);
  if (first.musicSeconds < MUSIC_MIN_SECONDS) failures.push(`the music is ${first.musicSeconds} s long`);
  await musicGainNear(0.36, "at the defaults (Master 100%, Music 60%)");

  const shown = { master: await percentOf("master"), music: await percentOf("music"), effects: await percentOf("effects") };
  if (shown.master !== "100%" || shown.music !== "60%" || shown.effects !== "80%") failures.push(`the sliders start at ${JSON.stringify(shown)}, not Master 100%, Music 60%, Effects 80%`);
  if ((await page.getByTestId("world-setting-sound").getAttribute("aria-checked")) !== "true") failures.push("the Sound switch doesn't start on");
  await page.getByTestId("world-settings").screenshot({ path: `${OUT}/world-sound-settings.png` });

  await page.getByTestId("world-setting-sound").click();
  await page.waitForFunction(() => window.__soundState().music === 0, null, { timeout: 10_000 }).catch(() => failures.push("Sound off left the music playing"));
  await page.getByTestId("world-settings").screenshot({ path: `${OUT}/world-sound-off.png` });
  await page.getByTestId("world-setting-sound").click();
  await musicGainNear(0.36, "Sound back on");

  // Drag the Music slider from its thumb to a fifth of the way along.
  const track = await page.getByTestId("world-setting-volume-music").boundingBox();
  const y = track.y + track.height / 2;
  await page.mouse.move(track.x + 12 + (track.width - 24) * 0.6, y);
  await page.mouse.down();
  await page.mouse.move(track.x + 12 + (track.width - 24) * 0.4, y, { steps: 6 });
  await page.mouse.move(track.x + 12 + (track.width - 24) * 0.2, y, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('[data-testid="world-setting-volume-music-value"]')?.textContent !== "60%");
  const dragged = Number.parseInt((await percentOf("music")) ?? "", 10);
  if (!(Math.abs(dragged - 20) <= 3)) failures.push(`the Music slider went to ${dragged}%, not about 20%`);
  const told = await page.getByTestId("world-setting-volume-music").getAttribute("aria-valuenow");
  if (told !== String(dragged)) failures.push(`the Music slider tells a screen reader ${told}, not ${dragged}`);
  else await musicGainNear((dragged / 100) ** 2, `Music at ${dragged}%`);

  const before = (await state()).once;
  await page.getByTestId("world-setting-volume-effects").click();
  await page.waitForFunction((n) => window.__soundState().once > n, before, { timeout: 10_000 }).catch(() => failures.push("letting go of the Effects slider played no sample"));
  await page.getByTestId("world-settings").screenshot({ path: `${OUT}/world-sound-moved.png` });
  const effects = await percentOf("effects");

  // The settings are kept: after a reload the sliders show the same.
  const want = { music: dragged, effects: Number.parseInt(effects ?? "", 10) };
  await page
    .waitForFunction(
      (target) => {
        try {
          const saved = JSON.parse(localStorage.getItem("soundSettings") ?? "null");
          return Math.round(saved.music * 100) === target.music && Math.round(saved.effects * 100) === target.effects;
        } catch {
          return false;
        }
      },
      want,
      { timeout: 5_000 }
    )
    .catch(() => failures.push(`the settings weren't saved as Music ${want.music}% and Effects ${want.effects}%`));
  await page.reload();
  await page.getByTestId("world-title").waitFor();
  await openSettings();
  const kept = { music: await percentOf("music"), effects: await percentOf("effects") };
  if (kept.music !== `${dragged}%` || kept.effects !== effects) failures.push(`after a reload the sliders show ${JSON.stringify(kept)}, not Music ${dragged}% and Effects ${effects}`);
  await closeSettings();
} catch (error) {
  failures.push(failureLine(error));
  await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => {});
} finally {
  // The settings live in this browser only; nothing else to put back. The World was opened in the Garden and left there.
  await browser.close();
}

for (const failure of failures) console.log(`✘ ${failure}`);
console.log(
  failures.length === 0
    ? "World sound: no sound before a press, then the area music loops at Music 60% (gain 0.36); Settings' Sound switch pauses and restores it, the Music slider drags, says its level to a screen reader and sets the gain, the Effects slider plays its sample, and the settings survive a reload."
    : `${failures.length} check(s) failed.`
);
process.exit(failures.length === 0 ? 0 : 1);
