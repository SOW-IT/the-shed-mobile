import { useEffect, useRef, useState } from "react";

type Subscribe = (heard: () => void) => () => void;
export type Frames<T> = { get: () => T | null; set: (next: T | null) => void; subscribe: Subscribe; subscribeArt?: Subscribe };

const ART_GAP_MS = 10;

export const newFrames = <T,>(): Frames<T> => {
  let latest: T | null = null;
  const hearers = new Set<() => void>();
  return {
    get: () => latest,
    set: (next) => {
      latest = next;
      for (const heard of [...hearers]) heard();
    },
    subscribe: (heard) => {
      hearers.add(heard);
      return () => {
        hearers.delete(heard);
      };
    },
  };
};

const nothingNew = () => false;
const tooSoon = (shown: { now: number }, next: { now: number }) => next.now >= shown.now && next.now - shown.now < ART_GAP_MS;

export const gatedFrames = <T extends { now: number }>(source: Frames<T>, hasNews: (shown: T, next: T) => boolean = nothingNew) => {
  const hearers = new Set<() => void>();
  const artHearers = new Set<() => void>();
  let gated: number | null = null;
  let step = Number.NaN;
  let drawn: T | null = null;
  let stop: (() => void) | null = null;
  const hear = () => {
    const frame = source.get();
    if (gated !== null && frame) {
      const now = Math.floor(frame.now / gated);
      if (now === step) return;
      step = now;
    }
    for (const heard of [...hearers]) heard();
    if (frame && drawn && tooSoon(drawn, frame) && !hasNews(drawn, frame)) return;
    drawn = frame;
    for (const heard of [...artHearers]) heard();
  };
  const listen =
    (to: Set<() => void>): Subscribe =>
    (heard) => {
      to.add(heard);
      if (!stop) stop = source.subscribe(hear);
      return () => {
        to.delete(heard);
        if (hearers.size + artHearers.size === 0 && stop) {
          stop();
          stop = null;
        }
      };
    };
  const frames: Frames<T> = { get: source.get, set: source.set, subscribe: listen(hearers), subscribeArt: listen(artHearers) };
  const gate = (stepMs: number | null) => {
    if (stepMs === gated) return;
    gated = stepMs;
    step = Number.NaN;
    if (stepMs === null) hear();
  };
  return { frames, gate };
};

export const sameEntries = <T extends object>(a: T | undefined, b: T | undefined) => {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a) as (keyof T)[];
  return keys.length === Object.keys(b).length && keys.every((key) => Object.is(a[key], b[key]));
};

export const everyMs = (ms: number) => (a: { now: number } | null, b: { now: number } | null) => a !== null && b !== null && Math.floor(a.now / ms) === Math.floor(b.now / ms);

const useHeard = <T, S>(frames: Frames<T>, subscribe: Subscribe, pick: (frame: T | null) => S, same: (a: S, b: S) => boolean): S => {
  const [picked, setPicked] = useState(() => ({ value: pick(frames.get()) }));
  const shown = useRef(picked.value);
  const pickRef = useRef(pick);
  const sameRef = useRef(same);
  useEffect(() => {
    pickRef.current = pick;
    sameRef.current = same;
  });
  useEffect(() => {
    const hear = () => {
      const next = pickRef.current(frames.get());
      if (sameRef.current(shown.current, next)) return;
      shown.current = next;
      setPicked({ value: next });
    };
    hear();
    return subscribe(hear);
  }, [frames, subscribe]);
  return picked.value;
};

export const useFrame = <T, S>(frames: Frames<T>, pick: (frame: T | null) => S, same: (a: S, b: S) => boolean = Object.is): S => useHeard(frames, frames.subscribeArt ?? frames.subscribe, pick, same);

export const useEveryFrame = <T, S>(frames: Frames<T>, pick: (frame: T | null) => S, same: (a: S, b: S) => boolean = Object.is): S => useHeard(frames, frames.subscribe, pick, same);

export const sameList = <T,>(a: readonly T[], b: readonly T[]) => a === b || (a.length === b.length && a.every((item, n) => Object.is(item, b[n])));

export const perFrame = <F extends object, R>(make: (frame: F) => R) => {
  const made = new WeakMap<F, R>();
  return (frame: F): R => {
    const known = made.get(frame);
    if (known !== undefined || made.has(frame)) return known as R;
    const fresh = make(frame);
    made.set(frame, fresh);
    return fresh;
  };
};
