import { storedValue } from "@/lib/deviceStorage";
import { rollOf, smooth, towardGround } from "@/lib/games/tilt";
import { screenUpright } from "./landscape";
import { requireOptionalNativeModule } from "expo";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Dimensions, Platform } from "react-native";

type Sensors = typeof import("expo-sensors"); // native-guarded: a type only, nothing loads

// expo-sensors' JS throws on import without its native module (an app built
// before it), so it's only imported once the module is known to be there.
// Web has no tilt: a browser asks for motion permission its own way, and
// the games there have keys and touch.
const native = Platform.OS !== "web" && requireOptionalNativeModule("ExponentAccelerometer") !== null;
let sensors: Promise<Sensors | null> | null = null;
/** expo-sensors once it's known to be there, or null (web, an app built without it). */
export const loadSensors = () =>
  (sensors ??= native
    ? import("expo-sensors").then( // native-guarded: only once ExponentAccelerometer is known to be there
        (module) => module,
        () => null
      )
    : Promise.resolve(null));

/** Whether this build has the motion sensors module (not whether the phone has the sensor). */
export const tiltAvailable = () => native;

/** Whether tilt can steer here: the module, and a phone with an accelerometer (the simulator has none). */
export const useTiltAvailable = () => {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let live = true;
    loadSensors()
      .then((module) => module?.Accelerometer.isAvailableAsync() ?? false)
      .then(
        (yes) => live && setAvailable(yes === true),
        () => undefined
      );
    return () => {
      live = false;
    };
  }, []);
  return available;
};

/** How a game is steered: by touch (holding or swiping), or by tilting the phone. */
export type Controls = "touch" | "tilt";

const controlsStore = (key: string) =>
  storedValue<Controls>({
    key,
    initial: "touch",
    restore: (saved) => (saved === "tilt" || saved === "touch" ? saved : null),
    serialize: (value) => value,
  });

const CONTROLS = { hop: controlsStore("hopControls"), chase: controlsStore("chaseControls") };

/** This game's controls on this phone (touch to start with), and a way to change them. */
export const useControls = (game: keyof typeof CONTROLS) => {
  const store = CONTROLS[game];
  const controls = useSyncExternalStore(store.subscribe, store.get, store.get);
  return [controls, store.set] as const;
};

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** A reading with three real numbers, or null for anything else the sensor sends. */
const gravityOf = (reading: unknown): { x: number; y: number; z: number } | null => {
  if (!reading || typeof reading !== "object") return null;
  const { x, y, z } = reading as Record<string, unknown>;
  return finite(x) && finite(y) && finite(z) ? { x, y, z } : null;
};

/**
 * The phone's sideways lean from true level in degrees (rollOf), smoothed,
 * read from the accelerometer while `on` and the app is in front; the
 * sensor stops otherwise, to save the battery. The game reads `.current`
 * each frame: null until the sensor's first reading (the games hold the
 * middle until then), and null while the screen isn't the right way up.
 *
 * The sensor can never take the game down: a reading that isn't three
 * numbers is skipped, a reading with no gravity in it (free fall) or a roll
 * that isn't a number is dropped, keeping the last good one, and if the
 * sensor won't start (no module, no permission, an error) the roll stays
 * null and `onFail` is called, so the game can go back to touch. Pass a
 * stable `onFail` (useCallback): a new one restarts the sensor.
 */
export const useTilt = (on: boolean, onFail?: () => void) => {
  const roll = useRef<number | null>(null);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!on || !foreground) return;
    let live = true;
    let subscription: { remove: () => void } | null = null;
    let last: number | null = null;
    // Tilt reads the phone's own x axis as the screen's right, which holds
    // only with the screen the right way up. Any other way (an iPad kept in
    // landscape by multitasking), tilt steers nothing until it's upright.
    let upright = false;
    const checkUpright = () =>
      void screenUpright(Dimensions.get("window")).then((yes) => {
        if (!live) return;
        upright = yes;
        if (!yes) {
          roll.current = null;
          last = null;
        }
      });
    checkUpright();
    const turns = Dimensions.addEventListener("change", checkUpright);
    const fail = () => {
      if (!live) return;
      roll.current = null;
      last = null;
      onFail?.();
    };
    loadSensors().then((module) => {
      if (!live) return;
      if (!module) {
        fail();
        return;
      }
      module.Accelerometer.setUpdateInterval(16);
      subscription = module.Accelerometer.addListener((reading) => {
        try {
          if (!upright) return;
          const gravity = gravityOf(reading);
          if (!gravity) return;
          const now = Date.now();
          const next = rollOf(towardGround(gravity, Platform.OS));
          if (!finite(next)) return;
          // The first reading is taken as it is, so the lean is right from the first frame it arrives.
          const smoothed = last === null || roll.current === null ? next : smooth(roll.current, next, (now - last) / 1000);
          roll.current = finite(smoothed) ? smoothed : next;
          last = now;
        } catch {
          roll.current = null;
          last = null;
        }
      });
    }).catch(fail);
    return () => {
      live = false;
      turns.remove();
      try {
        subscription?.remove();
      } catch {
        // Already gone with the sensor.
      }
      roll.current = null;
    };
  }, [on, foreground, onFail]);
  return roll;
};
