import { requireOptionalNativeModule } from "expo";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

type OrientationModule = { lockAsync: (lock: number) => Promise<void>; getOrientationAsync?: () => Promise<number> };
type EdgesModule = { setDeferred: (deferred: boolean) => void };

/**
 * expo-screen-orientation's `OrientationLock` values. Its own JS throws on
 * import when the app was built without it, so the native module is asked
 * for here instead: an app built before it keeps drawing the games turned.
 */
const LOCK = { DEFAULT: 0, PORTRAIT_UP: 3, LANDSCAPE: 5 } as const;

// iOS only. Android isn't supported and stays portrait, with the games drawn
// turned; a browser tab can't be turned by the page.
const orientation = Platform.OS === "ios" ? requireOptionalNativeModule<OrientationModule>("ExpoScreenOrientation") : null;
// modules/game-edges: iOS's edge swipes held back to a second swipe.
const edges = Platform.OS === "ios" ? requireOptionalNativeModule<EdgesModule>("GameEdges") : null;

/** Everywhere but a sideways game: upright on a phone, any way on an iPad (as before). */
const HOME = Platform.OS === "ios" && Platform.isPad ? LOCK.DEFAULT : LOCK.PORTRAIT_UP;

let holds = 0;
let uprightHolds = 0;
let anyWayHolds = 0;

const apply = () => {
  // Not while the app is in the background or on its way there: the field (or a game) can unmount meanwhile and
  // turn the lock upright, and the app would come back portrait under a landscape field. The return applies it.
  if (orientation && AppState.currentState !== "active") return;
  const landscape = holds > 0;
  // LOCK.DEFAULT lets iOS turn portrait or sideways, leaving out upside down on an iPhone.
  orientation?.lockAsync(landscape ? LOCK.LANDSCAPE : uprightHolds > 0 ? LOCK.PORTRAIT_UP : anyWayHolds > 0 ? LOCK.DEFAULT : HOME).catch(() => undefined);
  edges?.setDeferred(landscape);
};

// Coming back from the background, iOS can bring the app up the way the phone
// is held, not the way it was locked: lock it again, so the Plains and the
// sideways games stay landscape and their keyboards come up landscape too
// (Daniel, 4 Dec: "the app stays portrait while it shows landscape so when i
// chat it shows as portrait chat sometimes").
let relocks: { remove: () => void } | null = null;
const RELOCK_AGAIN_MS = 600;
const relockOnReturn = () => {
  if (relocks || !orientation) return;
  relocks = AppState.addEventListener("change", (state) => {
    if (state !== "active") return;
    apply();
    // iOS can ignore a turn asked for as the app comes back: ask again once it has settled.
    setTimeout(apply, RELOCK_AGAIN_MS);
  });
};

/** Locks the app to its usual orientation once it starts (an iPad is locked upright until then). */
export const useHomeOrientation = () =>
  useEffect(() => {
    relockOnReturn();
    apply();
  }, []);

/**
 * While `on`, the phone turns to landscape (either way round, following the
 * phone) and iOS holds back its edge swipes; it turns back upright when `on`
 * goes false or the screen unmounts.
 */
export const useLandscape = (on: boolean) => {
  useEffect(() => {
    if (!on) return;
    holds += 1;
    apply();
    return () => {
      holds -= 1;
      apply();
    };
  }, [on]);
};

/**
 * While `on`, an iPad is held upright too (a phone already is), so tilt reads
 * the screen's left and right from the device's own x axis.
 */
export const useUpright = (on: boolean) => {
  useEffect(() => {
    if (!on) return;
    uprightHolds += 1;
    apply();
    return () => {
      uprightHolds -= 1;
      apply();
    };
  }, [on]);
};

/**
 * While `on`, the phone may be held either way: upright or on either side
 * (iOS's DEFAULT lock, which leaves out upside down on an iPhone). It
 * turns back upright when `on` goes false or the screen unmounts. A build
 * without the module stays upright, as before.
 */
export const useAnyWayUp = (on: boolean) => {
  useEffect(() => {
    if (!on) return;
    anyWayHolds += 1;
    apply();
    return () => {
      anyWayHolds -= 1;
      apply();
    };
  }, [on]);
};

/** expo-screen-orientation's `Orientation.PORTRAIT_UP`. */
const PORTRAIT_UP = 1;

/**
 * Whether the screen is the right way up, as iOS has it: an iPad in
 * multitasking can stay in landscape (or upside down) through useUpright.
 * Without the module, an upright window counts.
 */
export const screenUpright = async (window: { width: number; height: number }) => {
  if (!orientation?.getOrientationAsync) return window.height >= window.width;
  try {
    return (await orientation.getOrientationAsync()) === PORTRAIT_UP;
  } catch {
    return window.height >= window.width;
  }
};
