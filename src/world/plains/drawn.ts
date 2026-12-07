import { useEffect, useRef } from "react";
import { cancelAnimation, Easing, ReduceMotion, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { sameEntries, type Frames } from "./frames";

export type Ticking<T> = Pick<Frames<T>, "get" | "subscribe">;

const EASING = { duration: 250, easing: Easing.inOut(Easing.ease), reduceMotion: ReduceMotion.Never };

export const useDrawn = <T, S extends object>(frames: Ticking<T>, draw: (frame: T | null) => S, same: (a: S, b: S) => boolean = sameEntries): SharedValue<S> => {
  const value = useSharedValue<S>(draw(frames.get()));
  const drawRef = useRef(draw);
  const sameRef = useRef(same);
  useEffect(() => {
    drawRef.current = draw;
    sameRef.current = same;
  });
  useEffect(() => {
    let shown: S | null = null;
    const hear = () => {
      const next = drawRef.current(frames.get());
      if (shown !== null && sameRef.current(shown, next)) return;
      shown = next;
      value.value = next;
    };
    hear();
    return frames.subscribe(hear);
  }, [frames, value]);
  return value;
};

export const useEasedFrame = <T,>(frames: Ticking<T>, target: (frame: T | null) => number): SharedValue<number> => {
  const value = useSharedValue(target(frames.get()));
  const targetRef = useRef(target);
  useEffect(() => {
    targetRef.current = target;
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
    const stop = frames.subscribe(hear);
    return () => {
      stop();
      cancelAnimation(value);
    };
  }, [frames, value]);
  return value;
};

export const useTicked = <T,>(frames: Ticking<T>, tick: (frame: T | null) => number): SharedValue<number> => {
  const value = useSharedValue(tick(frames.get()));
  const tickRef = useRef(tick);
  useEffect(() => {
    tickRef.current = tick;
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
    return frames.subscribe(hear);
  }, [frames, value]);
  return value;
};
