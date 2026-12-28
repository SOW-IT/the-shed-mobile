import { useEffect, useSyncExternalStore } from "react";
import { storedValue } from "./deviceStorage";

export const frameRateShown = storedValue<boolean>({
  key: "frameRateShown",
  initial: false,
  restore: (saved) => (saved === "on" ? true : saved === "off" ? false : null),
  serialize: (shown) => (shown ? "on" : "off"),
});

export const useFrameRateShown = () => useSyncExternalStore(frameRateShown.subscribe, frameRateShown.get, frameRateShown.get);

let worldPlace: string | null = null;

export const useWorldFramePlace = (title: string) => {
  useEffect(() => {
    worldPlace = title;
    return () => {
      worldPlace = null;
    };
  }, [title]);
};

export const framePlaceOf = (pathname: string, inWorld = worldPlace) => {
  if (pathname === "/world") return inWorld ?? "The World";
  const game = pathname.match(/^\/games\/([^/]+)/)?.[1];
  return game ? `Game: ${game}` : pathname;
};

type FrameSecond = { screen: readonly number[]; code: readonly number[]; work: readonly number[] };
type Reading = { fps: number; slowMs: number };
type FrameReading = { screen: Reading | null; code: Reading | null; workMs: number | null };
export type LiveReading = FrameReading & { place: string; topRate: number | null };

const BUCKET_MS = 0.5;
const SETTLE_SECONDS = 3;
const LIVE_SECONDS = 2;
const WORST_SECONDS = 5;

type Tally = { counts: Map<number, number>; frames: number; ms: number };
const newTally = (): Tally => ({ counts: new Map(), frames: 0, ms: 0 });
const count = (tally: Tally, gaps: readonly number[]) => {
  for (const gap of gaps) {
    const bucket = Math.round(gap / BUCKET_MS);
    tally.counts.set(bucket, (tally.counts.get(bucket) ?? 0) + 1);
    tally.frames += 1;
    tally.ms += gap;
  }
};
const readTally = ({ counts, frames, ms }: Tally): Reading | null => {
  if (frames === 0 || ms === 0) return null;
  let left = frames - Math.ceil(frames * 0.95) + 1;
  for (const bucket of [...counts.keys()].sort((a, b) => b - a)) {
    left -= counts.get(bucket) ?? 0;
    if (left <= 0) return { fps: (1000 * frames) / ms, slowMs: bucket * BUCKET_MS };
  }
  return null;
};

type Tallies = { screen: Tally; code: Tally; work: Tally };
const newTallies = (): Tallies => ({ screen: newTally(), code: newTally(), work: newTally() });
const countSecond = (tallies: Tallies, second: FrameSecond) => {
  count(tallies.screen, second.screen);
  count(tallies.code, second.code);
  count(tallies.work, second.work);
};
const readTallies = ({ screen, code, work }: Tallies): FrameReading => ({
  screen: readTally(screen),
  code: readTally(code),
  workMs: work.frames === 0 ? null : work.ms / work.frames,
});
const readSeconds = (seconds: readonly FrameSecond[]) => {
  const tallies = newTallies();
  for (const second of seconds) countSecond(tallies, second);
  return readTallies(tallies);
};
const slowerFps = ({ screen, code }: FrameReading) => Math.min(screen?.fps ?? Infinity, code?.fps ?? Infinity);

const words = (name: string, reading: Reading | null) => (reading ? `${name} ${Math.round(reading.fps)} fps, slowest 5% ${reading.slowMs} ms` : `${name} not read`);
const timeWords = (seconds: number) => (seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`);

const SCREEN_RATES = [
  { hz: 120, slowestMs: 9.5 },
  { hz: 90, slowestMs: 12.5 },
  { hz: 60, slowestMs: 18 },
] as const;
const screenRateOf = (gaps: readonly number[]) => {
  const quick = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 4)];
  return quick === undefined ? 0 : (SCREEN_RATES.find(({ slowestMs }) => quick <= slowestMs)?.hz ?? 0);
};

export const newFrameLog = () => {
  let topRate = 0;
  const places = new Map<string, { seconds: number; all: Tallies; worst: FrameReading | null }>();
  let here: { place: string; settling: number; recent: FrameSecond[] } | null = null;
  return {
    rest: () => {
      here = null;
    },
    topRate: () => (topRate === 0 ? null : topRate),
    second: (place: string, second: FrameSecond): LiveReading | null => {
      topRate = Math.max(topRate, screenRateOf(second.screen));
      if (here?.place !== place) here = { place, settling: SETTLE_SECONDS, recent: [] };
      if (here.settling > 0) {
        here.settling -= 1;
        return null;
      }
      here.recent = [...here.recent, second].slice(-WORST_SECONDS);
      const kept = places.get(place) ?? { seconds: 0, all: newTallies(), worst: null };
      kept.seconds += 1;
      countSecond(kept.all, second);
      if (here.recent.length === WORST_SECONDS) {
        const reading = readSeconds(here.recent);
        if (kept.worst === null || slowerFps(reading) < slowerFps(kept.worst)) kept.worst = reading;
      }
      places.set(place, kept);
      return { ...readSeconds(here.recent.slice(-LIVE_SECONDS)), place, topRate: topRate === 0 ? null : topRate };
    },
    report: (): string[] =>
      [...places].map(([place, { seconds, all, worst }]) => {
        const { screen, code, workMs } = readTallies(all);
        const parts = [words("screen", screen), words("game", code), ...(workMs === null ? [] : [`work ${workMs.toFixed(1)} ms a frame`])];
        const worstPart = worst ? ` Worst ${WORST_SECONDS} s: ${words("screen", worst.screen)}; ${words("game", worst.code)}.` : "";
        return `${place} (${timeWords(seconds)}): ${parts.join("; ")}.${worstPart}`;
      }),
  };
};

export const frameLog = newFrameLog();
