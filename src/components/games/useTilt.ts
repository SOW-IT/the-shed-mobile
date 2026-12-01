import { storedValue } from "@/lib/deviceStorage";
import { rollOf, smooth } from "@/lib/games/tilt";
import { requireOptionalNativeModule } from "expo";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

type Sensors = typeof import("expo-sensors"); // native-guarded: a type only, nothing loads

// expo-sensors' JS throws on import without its native module (an app built
// before it), so it's only imported once the module is known to be there.
// Web has no tilt: a browser asks for motion permission its own way, and
// the games there have keys and touch.
const native = Platform.OS !== "web" && requireOptionalNativeModule("ExponentAccelerometer") !== null;
let sensors: Promise<Sensors | null> | null = null;
const loadSensors = () =>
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
        (yes) => live && setAvailable(yes),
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

/**
 * The phone's sideways roll in degrees, smoothed, read from the accelerometer
 * while `on` and the app is in front; the sensor stops otherwise, to save the
 * battery. The game reads `.current` each frame: null until the sensor's
 * first reading, so a level is never taken from a reading that wasn't made.
 */
export const useTilt = (on: boolean) => {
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
    void loadSensors().then((module) => {
      if (!module || !live) return;
      module.Accelerometer.setUpdateInterval(16);
      subscription = module.Accelerometer.addListener((gravity) => {
        const now = Date.now();
        const next = rollOf(gravity);
        // The first reading is taken as it is, so the level taken at a run's start is right away true.
        roll.current = last === null || roll.current === null ? next : smooth(roll.current, next, (now - last) / 1000);
        last = now;
      });
    });
    return () => {
      live = false;
      subscription?.remove();
      roll.current = null;
    };
  }, [on, foreground]);
  return roll;
};
