import { useEffect, useLayoutEffect, useRef } from "react";
import { Platform } from "react-native";
import { cancelAnimation, Easing, ReduceMotion, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnUI } from "react-native-worklets";
import { sameEntries, type Frames } from "./frames";

type Ticking<T> = Pick<Frames<T>, "get" | "subscribe">;

const EASING = { duration: 250, easing: Easing.inOut(Easing.ease), reduceMotion: ReduceMotion.Never };

type Drawn = { value: object };
let values: Drawn[] = [];
let nexts: object[] = [];

const showAll = (into: Drawn[], shown: object[]) => {
  "worklet";
  for (let n = 0; n < into.length; n++) into[n].value = shown[n];
};

const send = () => {
  scheduleOnUI(showAll, values, nexts);
  values = [];
  nexts = [];
};

const showAtOnce = (value: Drawn, next: object) => {
  value.value = next;
};

const showTogether = (value: Drawn, next: object) => {
  if (values.push(value) === 1) queueMicrotask(send);
  nexts.push(next);
};

const show = Platform.OS === "web" ? showAtOnce : showTogether;

export const useDrawn = <T, S extends object>(frames: Ticking<T>, draw: (frame: T | null) => S, same: (a: S, b: S) => boolean = sameEntries): SharedValue<S> => {
  const value = useSharedValue<S>(draw(frames.get()));
  const drawRef = useRef(draw);
  const sameRef = useRef(same);
  const hearRef = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    drawRef.current = draw;
    sameRef.current = same;
    hearRef.current?.();
  });
  useEffect(() => {
    let shown: S | null = null;
    const hear = () => {
      const next = drawRef.current(frames.get());
      if (shown !== null && sameRef.current(shown, next)) return;
      shown = next;
      show(value, next);
    };
    hear();
    hearRef.current = hear;
    const stop = frames.subscribe(hear);
    return () => {
      hearRef.current = null;
      stop();
    };
  }, [frames, value]);
  return value;
};

export const useEasedFrame = <T,>(frames: Ticking<T>, target: (frame: T | null) => number): SharedValue<number> => {
  const value = useSharedValue(target(frames.get()));
  const targetRef = useRef(target);
  const hearRef = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    targetRef.current = target;
    hearRef.current?.();
  });
  useEffect(() => {
    let aimed = Number.NaN;
    const hear = () => {
      const next = targetRef.current(frames.get());
      if (next === aimed) return;
      aimed = next;
      value.value = withTiming(next, EASING);
    };
    hear();
    hearRef.current = hear;
    const stop = frames.subscribe(hear);
    return () => {
      hearRef.current = null;
      stop();
      cancelAnimation(value);
    };
  }, [frames, value]);
  return value;
};

export const useTicked = <T,>(frames: Ticking<T>, tick: (frame: T | null) => number): SharedValue<number> => {
  const value = useSharedValue(tick(frames.get()));
  const tickRef = useRef(tick);
  const hearRef = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    tickRef.current = tick;
    hearRef.current?.();
  });
  useEffect(() => {
    let shown = Number.NaN;
    const hear = () => {
      const next = tickRef.current(frames.get());
      if (next === shown) return;
      shown = next;
      value.value = next;
    };
    hear();
    hearRef.current = hear;
    const stop = frames.subscribe(hear);
    return () => {
      hearRef.current = null;
      stop();
    };
  }, [frames, value]);
  return value;
};
