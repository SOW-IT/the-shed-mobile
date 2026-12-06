import { AccessibilityInfo, AppState } from "react-native";

let current: boolean | null = null;
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

const set = (value: boolean) => {
  if (value === current) return;
  current = value;
  for (const listener of listeners) listener();
};

const keepLast = () => undefined;

const refresh = () => {
  void AccessibilityInfo.isReduceMotionEnabled().then(set, keepLast);
};

const start = () => {
  const changed = AccessibilityInfo.addEventListener("reduceMotionChanged", set);
  const woke = AppState.addEventListener("change", (state) => {
    if (state === "active") refresh();
  });
  refresh();
  return () => {
    changed.remove();
    woke.remove();
  };
};

export const subscribeReduceMotion = (listener: () => void) => {
  listeners.add(listener);
  stop ??= start();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0 || !stop) return;
    stop();
    stop = null;
  };
};

export const reduceMotionNow = () => current;
