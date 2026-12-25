import { E2E_BUILD } from "../../env";

const LAG_MS = 150;
const JITTER_MS = 50;
const SPIKE_MS = 300;
const SPIKE_CHANCE = 0.04;

type LagFlag = { plainsLag?: boolean; plainsTrace?: (frame: unknown, ground: unknown) => void };

/** A dev build, or one CI builds for its checks. False in the app people get. */
const testBuild = () => __DEV__ || E2E_BUILD;

const lagging = () => testBuild() && (globalThis as LagFlag).plainsLag === true;

/**
 * In a test build, hands each frame the field draws to `globalThis.plainsTrace`, to measure what the phone drew against
 * what the room sent. `ground`: the map's edges, gates, crystals, lamps, art box, blocks, layout round and trees, so a check
 * needn't keep its own copy of them.
 */
export const traceFrame = (frame: unknown, ground: unknown) => {
  if (testBuild()) (globalThis as LagFlag).plainsTrace?.(frame, ground);
};

export const lagFor = (random: () => number = Math.random) => LAG_MS + (random() * 2 - 1) * JITTER_MS + (random() < SPIKE_CHANCE ? SPIKE_MS : 0);

export const laggedLine = (wait: (run: () => void, ms: number) => void = (run, ms) => setTimeout(run, ms), random: () => number = Math.random) => {
  let last = 0;
  const queued: (() => void)[] = [];
  const next = () => queued.shift()?.();
  return (run: () => void, now = Date.now()) => {
    if (!lagging()) {
      if (last <= now && queued.length === 0) return run();
      last = Math.max(last, now);
    } else last = Math.max(last, now + lagFor(random));
    queued.push(run);
    wait(next, last - now);
  };
};
