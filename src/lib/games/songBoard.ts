import { useSyncExternalStore } from "react";
import { BEAT_SONG_IDS, type BeatSongId } from "../../../shared/games";

let shown: BeatSongId = BEAT_SONG_IDS[0];
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const get = () => shown;

export const showSong = (song: BeatSongId) => {
  if (song === shown) return;
  shown = song;
  listeners.forEach((listener) => listener());
};

export const useShownSong = (): BeatSongId => useSyncExternalStore(subscribe, get, get);

export const isBeatSong = (value: string | undefined): value is BeatSongId => (BEAT_SONG_IDS as readonly (string | undefined)[]).includes(value);
