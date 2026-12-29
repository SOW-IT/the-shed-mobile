type Frame = (at: number) => void;

const WINDOW = 30;
const STEADY_WINDOW = 10;
const IDLE_GAP_MS = 100;
const TOO_SLOW_MS = 1000 / 80;
const ALREADY_SIXTY_MS = 1000 / 65;
const BELOW_SIXTY_MS = 1000 / 50;
const FIRST_REST_MS = 5000;
const LONGEST_REST_MS = 40_000;

export const newPaceKeeper = () => {
  let gaps = 0;
  let total = 0;
  let restMs = FIRST_REST_MS;
  let steadyUntil = 0;
  let wasSteady = false;
  let last: number | null = null;
  const startWindow = () => {
    gaps = 0;
    total = 0;
  };
  return {
    rest: () => {
      last = null;
      restMs = FIRST_REST_MS;
      steadyUntil = 0;
      startWindow();
    },
    screensToWait: (at: number): 1 | 2 => {
      const gap = last === null ? null : at - last;
      last = at;
      const steady = at < steadyUntil;
      if (wasSteady !== steady) {
        wasSteady = steady;
        startWindow();
        return steady ? 2 : 1;
      }
      const wait = steady ? 2 : 1;
      if (gap === null || gap > IDLE_GAP_MS) {
        startWindow();
        return wait;
      }
      gaps += 1;
      total += gap;
      if (gaps < (steady ? STEADY_WINDOW : WINDOW)) return wait;
      const mean = total / gaps;
      startWindow();
      if (steady) {
        if (mean < BELOW_SIXTY_MS) return 2;
        steadyUntil = 0;
        return 1;
      }
      if (mean > TOO_SLOW_MS && mean < ALREADY_SIXTY_MS) {
        steadyUntil = at + restMs;
        restMs = Math.min(LONGEST_REST_MS, restMs * 2);
        return 2;
      }
      restMs = FIRST_REST_MS;
      return 1;
    },
  };
};

export const newFramePacer = (askScreen: (flush: () => void, screens: 1 | 2) => void, clock = () => performance.now()) => {
  let lastId = 0;
  let asked = false;
  let waiting = new Map<number, Frame>();
  let due = new Map<number, Frame>();
  let pace = newPaceKeeper();
  const ask = (screens: 1 | 2) => {
    asked = true;
    askScreen(flush, screens);
  };
  const flush = () => {
    asked = false;
    if (waiting.size === 0) return pace.rest();
    due = waiting;
    waiting = new Map();
    const at = clock();
    ask(pace.screensToWait(at));
    const thrown: unknown[] = [];
    for (const [id, run] of due) {
      if (!due.delete(id)) continue;
      try {
        run(at);
      } catch (error) {
        thrown.push(error);
      }
    }
    if (thrown.length > 0) throw thrown[0];
  };
  return {
    next: (run: Frame) => {
      lastId += 1;
      waiting.set(lastId, run);
      if (!asked) ask(1);
      return lastId;
    },
    startFresh: () => {
      pace = newPaceKeeper();
    },
    drop: (id: number) => {
      waiting.delete(id);
      due.delete(id);
    },
  };
};
