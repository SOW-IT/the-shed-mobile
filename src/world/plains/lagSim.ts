const LAG_MS = 150;
const JITTER_MS = 50;
const SPIKE_MS = 300;
const SPIKE_CHANCE = 0.04;

type LagFlag = { plainsLag?: boolean; plainsTrace?: (frame: unknown) => void };

const lagging = () => __DEV__ && (globalThis as LagFlag).plainsLag === true;

/** In a dev build, hands each frame the field draws to `globalThis.plainsTrace`, to measure what the phone drew against what the room sent. */
export const traceFrame = (frame: unknown) => {
  if (__DEV__) (globalThis as LagFlag).plainsTrace?.(frame);
};

export const lagFor = (random: () => number = Math.random) => LAG_MS + (random() * 2 - 1) * JITTER_MS + (random() < SPIKE_CHANCE ? SPIKE_MS : 0);

export const laggedLine = (wait: (run: () => void, ms: number) => void = (run, ms) => setTimeout(run, ms), random: () => number = Math.random) => {
  let last = 0;
  return (run: () => void, now = Date.now()) => {
    if (!lagging()) {
      if (last <= now) return run();
      last = Math.max(last, now);
      return wait(run, last - now);
    }
    last = Math.max(last, now + lagFor(random));
    wait(run, last - now);
  };
};
