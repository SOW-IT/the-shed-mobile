import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { storedValue, writeStored } from "./deviceStorage";
import { restoreSoundSettings, SOUND_DEFAULTS, type SoundSettings } from "./soundMix";

/** A slider sends a value every frame of a drag: the phone keeps the last one once the drag rests this long. */
const SAVE_AFTER_MS = 400;

/** The change waiting out SAVE_AFTER_MS, if any. */
let pending: { timer: ReturnType<typeof setTimeout>; write: () => void } | null = null;
const saveSoon = (key: string, value: string) =>
  new Promise<void>((resolve) => {
    if (pending) clearTimeout(pending.timer);
    const write = () => {
      pending = null;
      void writeStored(key, value).then(resolve);
    };
    pending = { timer: setTimeout(write, SAVE_AFTER_MS), write };
  });

/** Saves a waiting change now: when a drag ends, the switch flips, or the page goes away. */
export const saveSoundSettingsNow = () => {
  if (!pending) return;
  clearTimeout(pending.timer);
  pending.write();
};
// A reload or a closed tab would drop a change still waiting.
if (Platform.OS === "web" && typeof window !== "undefined") window.addEventListener("pagehide", saveSoundSettingsNow);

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
