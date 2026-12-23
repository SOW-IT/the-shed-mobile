import { createElement, useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Loop, LoopsHeldAt, useLoopClock, type LoopTime } from "./Loop";
import { loopSteps } from "./loopSteps";

// A phone, with React Native's own Animated (the copy that runs without a phone): it stops a value when its last view goes.
vi.mock("react-native", async () => {
  // In a test it would hand over a stand-in that never moves.
  vi.stubEnv("NODE_ENV", "production");
  const { Animated, Easing } = await vi.importActual<typeof import("react-native")>("react-native-web");
  vi.unstubAllEnvs();
  const Box = (props: object) => createElement("box", props);
  // With no phone there is no native driver, and a loop left to it would stop after a lap.
  const timing: typeof Animated.timing = (value, config) => Animated.timing(value, { ...config, useNativeDriver: false });
  return { Animated: { ...Animated, timing, View: Animated.createAnimatedComponent(Box) }, Easing, Platform: { OS: "ios" }, View: "box" };
});

vi.mock("@/lib/webOnly", () => ({ domNode: () => null }));

const none = () => {};
type Renderer = { createContainer: (...options: unknown[]) => unknown; updateContainerSync: (tree: ReactNode, root: unknown, parent: null, done: null) => void; flushSyncWork: () => void; flushPassiveEffects: () => boolean };
// React itself, drawing to nothing. It comes with Skia.
const { default: reconciler } = await vi.importActual<{ default: (host: object) => Renderer }>("react-reconciler");
const phone = reconciler({
  supportsMutation: true,
  isPrimaryRenderer: true,
  createInstance: () => ({ setNativeProps: none }),
  createTextInstance: none,
  appendInitialChild: none,
  appendChild: none,
  appendChildToContainer: none,
  insertBefore: none,
  insertInContainerBefore: none,
  removeChild: none,
  removeChildFromContainer: none,
  clearContainer: none,
  commitUpdate: none,
  detachDeletedInstance: none,
  finalizeInitialChildren: () => false,
  shouldSetTextContent: () => false,
  getRootHostContext: () => ({}),
  getChildHostContext: () => ({}),
  getPublicInstance: (instance: unknown) => instance,
  prepareForCommit: () => null,
  resetAfterCommit: none,
  preparePortalMount: none,
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  setCurrentUpdatePriority: none,
  getCurrentUpdatePriority: () => 2,
  resolveUpdatePriority: () => 2,
  shouldAttemptEagerTransition: () => false,
  trackSchedulerEvent: none,
  resolveEventType: () => null,
  resolveEventTimeStamp: () => 0,
  requestPostPaintCallback: none,
  maySuspendCommit: () => false,
  NotPendingTransition: null,
  HostTransitionContext: { $$typeof: Symbol.for("react.context"), _currentValue: null, _currentValue2: null },
});

const LAP_MS = 4000;
const STEPS = loopSteps(1, (share) => ({ x: share * 100 }));
const time = () => performance.now();
/** How far round it last was, and so where the views on it are. */
let share = Number.NaN;
const Field = ({ shown, now }: { shown: readonly string[]; now: LoopTime }): ReactNode => {
  const clock = useLoopClock(LAP_MS, now);
  useEffect(() => {
    const heard = clock.value.addListener(({ value }) => {
      share = value;
    });
    return () => clock.value.removeListener(heard);
  }, [clock.value]);
  return shown.map((key) => createElement(Loop, { key, clock, steps: STEPS }));
};

let root: unknown;
const show = (shown: readonly string[], now: LoopTime = time, held: number | null = null) => {
  phone.updateContainerSync(createElement(LoopsHeldAt, { value: held }, createElement(Field, { shown, now })), root, null, null);
  phone.flushSyncWork();
  phone.flushPassiveEffects();
};
/** How far round it should be by the clock on the wall. */
const due = () => (performance.now() % LAP_MS) / LAP_MS;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
  vi.stubGlobal("requestAnimationFrame", (draw: () => void) => setTimeout(draw, 16));
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  root = phone.createContainer({}, 1, null, false, null, "", console.error, console.error, console.error, null);
});
afterEach(() => {
  show([]);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("a loop goes round and round, in time", () => {
  show(["a"]);
  for (const ms of [500, 1700, 3000, 6100]) {
    vi.advanceTimersByTime(ms);
    expect(Math.abs(share - due())).toBeLessThan(0.02);
  }
});

test("the last one gone and one come back, it moves again, from where it would have been", () => {
  show(["a", "b"]);
  vi.advanceTimersByTime(500);
  show([]);
  vi.advanceTimersByTime(700);
  const still = share;
  vi.advanceTimersByTime(700);
  expect(share).toBe(still);
  show(["b"]);
  vi.advanceTimersByTime(100);
  expect(Math.abs(share - due())).toBeLessThan(0.02);
  vi.advanceTimersByTime(5000);
  expect(Math.abs(share - due())).toBeLessThan(0.02);
});

test("one swapped for another keeps it going", () => {
  show(["a"]);
  vi.advanceTimersByTime(900);
  show(["b"]);
  vi.advanceTimersByTime(900);
  expect(Math.abs(share - due())).toBeLessThan(0.02);
});

test("battery saver holds it at its first place, and lets it go again", () => {
  show(["a"]);
  vi.advanceTimersByTime(900);
  show(["a"], null);
  vi.advanceTimersByTime(900);
  expect(share).toBe(0);
  show(["a"]);
  vi.advanceTimersByTime(900);
  expect(Math.abs(share - due())).toBeLessThan(0.02);
});

test("a field held at a moment holds it where it is then, and lets it go again", () => {
  show(["a"]);
  vi.advanceTimersByTime(700);
  show(["a"], time, 5000);
  for (const ms of [0, 900, 5000]) {
    vi.advanceTimersByTime(ms);
    expect(share).toBe(0.25);
  }
  show(["a"]);
  vi.advanceTimersByTime(900);
  expect(Math.abs(share - due())).toBeLessThan(0.02);
});
