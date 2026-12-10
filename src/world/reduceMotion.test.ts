import { beforeEach, expect, test, vi } from "vitest";

const phone = vi.hoisted(() => ({
  reduce: false,
  fails: false,
  motionListeners: new Set<(value: boolean) => void>(),
  appListeners: new Set<(state: string) => void>(),
}));

vi.mock("react-native", () => ({
  AccessibilityInfo: {
    isReduceMotionEnabled: () => (phone.fails ? Promise.reject(new Error("no answer")) : Promise.resolve(phone.reduce)),
    addEventListener: (_event: string, listener: (value: boolean) => void) => {
      phone.motionListeners.add(listener);
      return { remove: () => phone.motionListeners.delete(listener) };
    },
  },
  AppState: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      phone.appListeners.add(listener);
      return { remove: () => phone.appListeners.delete(listener) };
    },
  },
}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const fresh = async () => {
  vi.resetModules();
  return import("./reduceMotion");
};

beforeEach(() => {
  phone.reduce = false;
  phone.fails = false;
  phone.motionListeners.clear();
  phone.appListeners.clear();
});

test("nothing is known about the system setting until someone listens", async () => {
  const { reduceMotionNow } = await fresh();
  expect(reduceMotionNow()).toBeNull();
});

test("listening reads the system's Reduce Motion and follows it when it changes", async () => {
  phone.reduce = true;
  const { subscribeReduceMotion, reduceMotionNow } = await fresh();
  const heard = vi.fn();
  subscribeReduceMotion(heard);
  await settle();
  expect(reduceMotionNow()).toBe(true);
  expect(heard).toHaveBeenCalledTimes(1);
  for (const listener of phone.motionListeners) listener(false);
  expect(reduceMotionNow()).toBe(false);
  expect(heard).toHaveBeenCalledTimes(2);
  for (const listener of phone.motionListeners) listener(false);
  expect(heard).toHaveBeenCalledTimes(2);
});

test("coming back to the foreground reads the setting again", async () => {
  const { subscribeReduceMotion, reduceMotionNow } = await fresh();
  subscribeReduceMotion(() => undefined);
  await settle();
  expect(reduceMotionNow()).toBe(false);
  phone.reduce = true;
  for (const listener of phone.appListeners) listener("background");
  await settle();
  expect(reduceMotionNow()).toBe(false);
  for (const listener of phone.appListeners) listener("active");
  await settle();
  expect(reduceMotionNow()).toBe(true);
});

test("a failed read keeps what was known", async () => {
  phone.fails = true;
  const { subscribeReduceMotion, reduceMotionNow } = await fresh();
  subscribeReduceMotion(() => undefined);
  await settle();
  expect(reduceMotionNow()).toBeNull();
});

test("the system is listened to once, and let go when the last listener leaves", async () => {
  const { subscribeReduceMotion } = await fresh();
  const first = subscribeReduceMotion(() => undefined);
  const second = subscribeReduceMotion(() => undefined);
  expect(phone.motionListeners.size).toBe(1);
  expect(phone.appListeners.size).toBe(1);
  first();
  expect(phone.motionListeners.size).toBe(1);
  second();
  expect(phone.motionListeners.size).toBe(0);
  expect(phone.appListeners.size).toBe(0);
  second();
  expect(phone.motionListeners.size).toBe(0);
});
