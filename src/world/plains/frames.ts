import { useEffect, useRef, useState } from "react";

export type Frames<T> = { get: () => T | null; set: (next: T | null) => void; subscribe: (heard: () => void) => () => void };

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

export const gatedFrames = <T extends { now: number }>(source: Frames<T>) => {
  const hearers = new Set<() => void>();
  let gated: number | null = null;
  let step = Number.NaN;
  let stop: (() => void) | null = null;
  const hear = () => {
    const frame = source.get();
    if (gated !== null && frame) {
      const now = Math.floor(frame.now / gated);
      if (now === step) return;
      step = now;
    }
    for (const heard of [...hearers]) heard();
  };
  const frames: Frames<T> = {
    get: source.get,
    set: source.set,
    subscribe: (heard) => {
      hearers.add(heard);
      if (!stop) stop = source.subscribe(hear);
      return () => {
        hearers.delete(heard);
        if (hearers.size === 0 && stop) {
          stop();
          stop = null;
        }
      };
    },
  };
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

export const useFrame = <T, S>(frames: Frames<T>, pick: (frame: T | null) => S, same: (a: S, b: S) => boolean = Object.is): S => {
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
    return frames.subscribe(hear);
  }, [frames]);
  return picked.value;
};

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
