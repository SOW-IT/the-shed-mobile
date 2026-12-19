import { useSyncExternalStore } from "react";
import { storedValue, writeStored } from "./deviceStorage";
import { restoreSoundSettings, SOUND_DEFAULTS, type SoundSettings } from "./soundMix";

/** A slider sends a value every frame of a drag: the phone keeps the last one once the drag rests this long. */
const SAVE_AFTER_MS = 400;

let pending: ReturnType<typeof setTimeout> | null = null;
const saveSoon = (key: string, value: string) => {
  if (pending) clearTimeout(pending);
  return new Promise<void>((resolve) => {
    pending = setTimeout(() => {
      pending = null;
      void writeStored(key, value).then(resolve);
    }, SAVE_AFTER_MS);
  });
};

/** The World's Sound settings, kept on this phone (not the account). */
export const soundSettingsStore = storedValue<SoundSettings>({
  key: "soundSettings",
  initial: SOUND_DEFAULTS,
  restore: (saved) => restoreSoundSettings(saved),
  serialize: (settings) => JSON.stringify(settings),
  save: saveSoon,
});

/** Changes some of the settings. */
export const setSoundSettings = (change: Partial<SoundSettings>) => soundSettingsStore.set({ ...soundSettingsStore.get(), ...change });

export const useSoundSettings = () => useSyncExternalStore(soundSettingsStore.subscribe, soundSettingsStore.get, soundSettingsStore.get);
