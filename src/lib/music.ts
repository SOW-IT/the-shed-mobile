import { AppState } from "react-native";
import { audioOut, type LoopVoice } from "./audioOut";
import { fadeGain, fadeToward, groupGain, resumeFrom, settled, stepLayers, wantTrack, type Layer } from "./soundMix";
import { soundSettingsStore } from "./soundSettings";

/**
 * Area music: one looping track at a time, crossfading over FADE_SECONDS
 * when it changes. `setMusic` says which track is wanted (null for none);
 * `holdMusic` fades it all out and back while something covers the World (a
 * game). The Music slider and the Sound switch apply at once. A track that
 * can't be heard (held, Sound off, or the slider at 0) isn't started, or is
 * paused where it is, not left playing silently; it all stops while the app
 * is in the background, and a track that fails to start is tried again.
 * A change waits for the new track to be ready (a browser decodes it first),
 * so it crossfades rather than leaving a gap, and a track wanted again soon
 * after it stopped carries on from where it was.
 */

const TICK_MS = 50;

type Voice = { voice: LoopVoice | null; stopped: boolean; paused: boolean; since: number; retry?: ReturnType<typeof setTimeout> };

let layers: Layer<number>[] = [];
const voices = new Map<number, Voice>();
/** Where each stopped track was, and when it stopped (`resumeFrom`). */
const places = new Map<number, { at: number; when: number }>();
let held = 0; // how far the hold has faded the music out (1: silent)
let holding = false;
let timer: ReturnType<typeof setInterval> | null = null;
let last = 0;

/** How loud the music can be now, before any fade: 0 while held, with Sound off or Music at 0. */
const reach = () => (1 - held) * groupGain(soundSettingsStore.get(), "music");
const gainOf = (layer: Layer<number>) => fadeGain(layer.level) * reach();

/** A track that couldn't start (a dropped connection, say) is tried again this long after. */
const RETRY_MS = 3000;

/** The longest a change waits for its new track before fading anyway: one that won't load doesn't hold the old one for good. */
const READY_WAIT_MS = 6000;

const ready = (track: number) => {
  const entry = voices.get(track);
  return entry !== undefined && (entry.voice !== null || Date.now() - entry.since > READY_WAIT_MS);
};

const apply = () => {
  for (const layer of layers) {
    let entry = voices.get(layer.track);
    const gain = gainOf(layer);
    if (!entry) {
      // Nothing starts that nobody would hear: it starts when the music can be heard again.
      if (layer.target === 0 || reach() <= 0) continue;
      entry = { voice: null, stopped: false, paused: false, since: Date.now() };
      voices.set(layer.track, entry);
      const starting = entry;
      const from = resumeFrom(places.get(layer.track), Date.now());
      places.delete(layer.track);
      void audioOut.startLoop(layer.track, gain, from).then((voice) => {
        if (starting.stopped) voice?.stop();
        else if (voice) {
          starting.voice = voice;
          apply();
        } else {
          // It stays in `voices` with no voice, so nothing starts it again until the back-off is over.
          const track = layer.track;
          starting.retry = setTimeout(() => {
            if (voices.get(track) !== starting) return;
            voices.delete(track);
            apply();
          }, RETRY_MS);
        }
      });
      continue;
    }
    if (!entry.voice) continue;
    if (gain <= 0 && !entry.paused) {
      entry.paused = true;
      entry.voice.pause();
    } else if (gain > 0) {
      // A paused track on its way out (left the World under a game) stays silent until it stops.
      if (entry.paused && layer.target === 0) continue;
      if (entry.paused) {
        entry.paused = false;
        entry.voice.resume();
      }
      entry.voice.setVolume(gain);
    }
  }
  // A track that has left the mix stops, keeping its place for a while.
  for (const [track, entry] of voices) {
    if (layers.some((layer) => layer.track === track)) continue;
    entry.stopped = true;
    if (entry.retry) clearTimeout(entry.retry);
    if (entry.voice) places.set(track, { at: entry.voice.position(), when: Date.now() });
    entry.voice?.stop();
    voices.delete(track);
  }
};

const tick = () => {
  const now = Date.now();
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  layers = stepLayers(layers, dt, undefined, ready);
  held = fadeToward(held, holding ? 1 : 0, dt);
  apply();
  if (settled(layers) && held === (holding ? 1 : 0) && timer) {
    clearInterval(timer);
    timer = null;
  }
};

const run = () => {
  apply();
  if (timer) return;
  last = Date.now();
  timer = setInterval(tick, TICK_MS);
};

/** The track to play now (a `require`d file), or null for none. The same track again carries on. */
export const setMusic = (track: number | null) => {
  const next = wantTrack(layers, track);
  if (next.length === layers.length && next.every((layer, i) => layer.target === layers[i]?.target)) return;
  layers = next;
  run();
};

/** Fades the music out while something covers the World, and back in after. */
export const holdMusic = (hold: boolean) => {
  if (hold === holding) return;
  holding = hold;
  run();
};

soundSettingsStore.subscribe(apply);
AppState.addEventListener("change", (state) => audioOut.setActive(state === "active"));
