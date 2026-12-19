import { AppState } from "react-native";
import { audioOut, type LoopVoice } from "./audioOut";
import { fadeGain, fadeToward, groupGain, settled, stepLayers, wantTrack, type Layer } from "./soundMix";
import { soundSettingsStore } from "./soundSettings";

/**
 * Area music: one looping track at a time, crossfading over FADE_SECONDS
 * when it changes. `setMusic` says which track is wanted (null for none);
 * `holdMusic` fades it all out and back while something covers the World (a
 * game). The Music slider and the Sound switch apply at once. A track that
 * can't be heard (held, or the slider at 0) is paused, not left playing
 * silently, and it all stops while the app is in the background.
 */

const TICK_MS = 50;

type Voice = { voice: LoopVoice | null; starting: boolean; stopped: boolean; paused: boolean };

let layers: Layer<number>[] = [];
const voices = new Map<number, Voice>();
let held = 0; // how far the hold has faded the music out (1: silent)
let holding = false;
let timer: ReturnType<typeof setInterval> | null = null;
let last = 0;

const gainOf = (layer: Layer<number>) => fadeGain(layer.level) * (1 - held) * groupGain(soundSettingsStore.get(), "music");

const apply = () => {
  for (const layer of layers) {
    let entry = voices.get(layer.track);
    const gain = gainOf(layer);
    if (!entry) {
      if (gain <= 0 && layer.target === 0) continue;
      entry = { voice: null, starting: true, stopped: false, paused: false };
      voices.set(layer.track, entry);
      const starting = entry;
      void audioOut.startLoop(layer.track, gain).then((voice) => {
        starting.starting = false;
        if (starting.stopped) voice?.stop();
        else {
          starting.voice = voice;
          apply();
        }
      });
      continue;
    }
    if (!entry.voice) continue;
    if (gain <= 0 && !entry.paused) {
      entry.paused = true;
      entry.voice.pause();
    } else if (gain > 0) {
      if (entry.paused) {
        entry.paused = false;
        entry.voice.resume();
      }
      entry.voice.setVolume(gain);
    }
  }
  // A track that has left the mix stops, and one wanted again later starts from its beginning.
  for (const [track, entry] of voices) {
    if (layers.some((layer) => layer.track === track)) continue;
    entry.stopped = true;
    entry.voice?.stop();
    voices.delete(track);
  }
};

const tick = () => {
  const now = Date.now();
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  layers = stepLayers(layers, dt);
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
