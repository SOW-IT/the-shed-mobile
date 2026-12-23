import { createContext, use, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Animated, Easing, Platform, View, type StyleProp, type ViewStyle } from "react-native";
import { domNode } from "@/lib/webOnly";
import { loopAt, type LoopStep } from "./loopSteps";

const WEB = Platform.OS === "web";
/** How often the web moves its loops: as often as the field's small art always has. */
const WEB_STEP_MS = 33;

/** What time it is, in ms, or null to hold the loop where it is at time nought. */
export type LoopTime = (() => number) | null;

/** Set round a field held at one moment, for two shots of it: every loop in it stays where it is at this time, in ms. */
export const LoopsHeldAt = createContext<number | null>(null);

export type LoopClock = { ms: number; time: LoopTime; /** How far round it is at time nought, or all the time if `time` is null. */ begin: number; value: Animated.Value; /** A phone's `Loop` on this clock is on the field; the answer takes it off again. */ show: () => () => void };

/**
 * Runs `value` round every `ms` while any `Loop` shows it. React Native stops a value for good when the last view it
 * moves is gone, so one begun once would leave every butterfly still after a walk to where there are none. Each start
 * is from the time, so it comes back to where it would have been.
 */
const loopClock = (value: Animated.Value, ms: number, time: LoopTime, begin: number): LoopClock => {
  let shown = 0;
  let run: Animated.CompositeAnimation | null = null;
  const lap = (from: number) => {
    value.setValue(from);
    return Animated.timing(value, { toValue: 1, duration: (1 - from) * ms, easing: Easing.linear, useNativeDriver: true });
  };
  const start = () => {
    if (!time) return value.setValue((begin % ms) / ms);
    const first = lap(((time() + begin) % ms) / ms);
    run = first;
    first.start(({ finished }) => {
      if (!finished || run !== first) return;
      run = Animated.loop(lap(0));
      run.start();
    });
  };
  const stop = () => {
    const running = run;
    run = null;
    running?.stop();
  };
  const show = () => {
    shown += 1;
    if (shown === 1) start();
    return () => {
      shown -= 1;
      if (shown === 0) stop();
    };
  };
  return { ms, time, begin, value, show };
};

/**
 * A clock that goes round every `ms`, for any number of `Loop`s. The phone's native driver runs it: once it has begun
 * it costs no JavaScript, and its views are not Reanimated's, which places every one of its views again on each React
 * commit. In a fight that is every frame, so what only drifts or sways belongs here and not in an animated style.
 * `begin` is how far round it is at time nought.
 */
export const useLoopClock = (ms: number, time: LoopTime, begin = 0): LoopClock => {
  const held = use(LoopsHeldAt);
  const holds = time !== null && held !== null;
  const from = holds ? begin + held : begin;
  const runs = holds ? null : time;
  const [value] = useState(() => new Animated.Value((from % ms) / ms));
  return useMemo(() => loopClock(value, ms, runs, from), [value, ms, runs, from]);
};

const cssOf = ({ x = 0, y = 0, turn = 0, wide = 1 }: LoopStep) => `translate(${x}px, ${y}px) rotate(${turn}deg) scaleX(${wide})`;

type LoopProps = { clock: LoopClock; /** Kept by the caller (`useMemo`). */ steps: readonly LoopStep[]; style?: StyleProp<ViewStyle>; testID?: string; children?: ReactNode };

/** Moves what's in it round `steps`, over and over. */
export const Loop = WEB ? WebLoop : NativeLoop;

/** The web's loops, moved together by one timer. The browser's own animations would each make a layer, and one of everything drawn over them: slower in a crowd than this. */
const webLoops = new Set<() => void>();
let webTimer: ReturnType<typeof setInterval> | null = null;
const onWebStep = (move: () => void) => {
  webLoops.add(move);
  webTimer ??= setInterval(() => webLoops.forEach((each) => each()), WEB_STEP_MS);
  return () => {
    webLoops.delete(move);
    if (webLoops.size > 0 || webTimer === null) return;
    clearInterval(webTimer);
    webTimer = null;
  };
};

function WebLoop({ clock: { ms, time, begin }, steps, style, testID, children }: LoopProps) {
  const box = useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(() => {
    const node = domNode(box.current);
    if (!node) return;
    const start = (time?.() ?? 0) + begin - performance.now();
    const move = () => {
      const at = time ? start + performance.now() : begin;
      node.style.transform = cssOf(loopAt(steps, (at % ms) / ms));
    };
    move();
    return time ? onWebStep(move) : undefined;
  }, [ms, time, begin, steps]);
  return (
    <View ref={box} pointerEvents="none" style={style} testID={testID}>
      {children}
    </View>
  );
}

function NativeLoop({ clock: { value, show }, steps, style, testID, children }: LoopProps) {
  // After its view is on the value: this effect runs once the animated view inside has attached.
  useEffect(show, [show]);
  const transform = useMemo(() => {
    const inputRange = steps.map((_, i) => i / (steps.length - 1));
    const along = (pick: (step: LoopStep) => number) => value.interpolate({ inputRange, outputRange: steps.map(pick) });
    const [first] = steps;
    return [
      ...(first.x === undefined ? [] : [{ translateX: along((step) => step.x ?? 0) }]),
      ...(first.y === undefined ? [] : [{ translateY: along((step) => step.y ?? 0) }]),
      ...(first.turn === undefined ? [] : [{ rotate: value.interpolate({ inputRange, outputRange: steps.map((step) => `${step.turn ?? 0}deg`) }) }]),
      ...(first.wide === undefined ? [] : [{ scaleX: along((step) => step.wide ?? 1) }]),
    ];
  }, [steps, value]);
  return (
    <Animated.View pointerEvents="none" style={[style, { transform }]} testID={testID}>
      {children}
    </Animated.View>
  );
}
