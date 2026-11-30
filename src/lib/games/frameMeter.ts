// A frame meter for test builds: how long each frame of a run took on the
// device, grouped by what the run was doing, so a check can read whether a
// game holds its frame rate (at the start, in each world, through turns, and
// late in a fast run) and compare one build with another.

/** A frame at 60 a second. Longer than this and frames were dropped. */
const FRAME_MS = 1000 / 60;

type FrameMeter = { frames: Map<string, number[]>; last: number | null };

export const newFrameMeter = (): FrameMeter => ({ frames: new Map(), last: null });

/** Notes a frame that began at `now` (ms), under each of `groups`. The first frame only starts the clock. */
export const noteFrame = (meter: FrameMeter, now: number, groups: readonly string[]) => {
  const last = meter.last;
  meter.last = now;
  if (last === null) return;
  const ms = now - last;
  for (const group of ["all", ...groups]) {
    const list = meter.frames.get(group);
    if (list) list.push(ms);
    else meter.frames.set(group, [ms]);
  }
};

/** A new run: its readings start from nothing, so one run's frames never mix with the last's. */
export const resetMeter = (meter: FrameMeter) => {
  meter.frames.clear();
  meter.last = null;
};

/** A pause (the leave dialog, the app in the background) isn't a slow frame: the next frame starts the clock again. */
export const pauseMeter = (meter: FrameMeter) => {
  meter.last = null;
};

type FrameStats = { group: string; frames: number; average: number; p95: number; worst: number; dropped: number };

/** Each group's frames: the average and 95th-percentile frame time, the worst, and the share of frames dropped. */
export const frameStats = (meter: FrameMeter): FrameStats[] =>
  [...meter.frames].map(([group, list]) => {
    const sorted = [...list].sort((a, b) => a - b);
    const missed = list.reduce((n, ms) => n + Math.max(0, Math.round(ms / FRAME_MS) - 1), 0);
    return {
      group,
      frames: list.length,
      average: list.reduce((sum, ms) => sum + ms, 0) / list.length,
      p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
      worst: sorted[sorted.length - 1],
      dropped: missed / (missed + list.length),
    };
  });

/** One line a group, for the screen: "garden 16.9 ms, p95 18, worst 34, 2% dropped (1,203)". */
export const frameLines = (meter: FrameMeter): string[] =>
  frameStats(meter).map(
    (s) => `${s.group} ${s.average.toFixed(1)} ms, p95 ${Math.round(s.p95)}, worst ${Math.round(s.worst)}, ${Math.round(s.dropped * 100)}% dropped (${s.frames})`
  );
