import { audioOut } from "./audioOut";
import { admitEffect, groupGain, openGate, type SoundGroup } from "./soundMix";
import { soundSettingsStore } from "./soundSettings";

/**
 * One-off sounds: the World's effects and the party games' sounds. Each
 * plays at its group's gain from the World's Sound settings (`groupGain`),
 * so the Sound switch and Master cover them all, and effects keep to the
 * limits in `admitEffect`. Area music is `music.ts`.
 */

/** Whether this phone or browser can play sounds at all. */
export const soundAvailable = () => audioOut.available;

// The settings load from the phone on their first subscriber: this one, so a sound played before the World
// opens (a party game's) already keeps to them.
soundSettingsStore.subscribe(() => undefined);

let gate = openGate<number>();

/**
 * Plays a bundled sound (`require("…/x.wav")`), once each time, at its
 * group's gain times `volume` (others' attacks play quieter). Does nothing
 * while that gain is 0 or without an audio module, unless `always` (the test
 * screen's button, to prove the module works). `lengthMs` is how long the
 * sound plays, so the effects limit counts it until it ends; a `priority`
 * one plays over the limit (`admitEffect`). Never rejects: it says whether
 * the sound played.
 */
export const playSound = async (
  source: number,
  { always = false, group = "effects", volume = 1, lengthMs, priority = false }: { always?: boolean; group?: SoundGroup; volume?: number; lengthMs?: number; priority?: boolean } = {}
): Promise<boolean> => {
  const gain = always ? 1 : groupGain(soundSettingsStore.get(), group) * volume;
  if (gain <= 0) return false;
  if (group === "effects" && !always) {
    const admitted = admitEffect(gate, source, Date.now(), lengthMs, priority);
    gate = admitted.gate;
    if (!admitted.play) return false;
  }
  return audioOut.playOnce(source, gain);
};

/** Gets sounds ready to play, so the first of each isn't late (the field's combat sounds, as it opens). */
export const preloadSounds = (sources: readonly number[]) => {
  for (const source of sources) audioOut.preload(source);
};

/** Lets go of every one-off sound kept ready (leaving the World); each is made again when next played. */
export const releaseSounds = () => {
  audioOut.releaseOnce();
  // What they were playing went with them, so it no longer counts against the limit.
  gate = openGate<number>();
};
