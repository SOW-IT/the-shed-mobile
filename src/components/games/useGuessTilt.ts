import { faceTiltOf, readTilt, type GuessTilt } from "@/lib/games/guess";
import { towardGround } from "@/lib/games/tilt";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { loadSensors } from "./useTilt";

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/**
 * Guess!'s nod: while `on` and the app is in front, reads the accelerometer
 * and calls `onTilt` once for each clear tip of the phone, down for got it
 * and up for pass (readTilt). Each time `on` turns true it starts disarmed,
 * so the phone must be upright on a forehead before the first nod counts.
 * Web, and a phone without the sensor, read nothing: the taps still work.
 */
export const useGuessTilt = (on: boolean, onTilt: (tilt: GuessTilt) => void) => {
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const armed = useRef(false);
  const tilted = useEffectEvent(onTilt);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!on || !foreground) return;
    let live = true;
    let subscription: { remove: () => void } | null = null;
    armed.current = false;
    loadSensors()
      .then((module) => {
        if (!live || !module) return;
        module.Accelerometer.setUpdateInterval(50);
        subscription = module.Accelerometer.addListener((reading) => {
          try {
            const { x, y, z }: { x: unknown; y: unknown; z: unknown } = reading;
            if (!finite(x) || !finite(y) || !finite(z)) return;
            const read = readTilt(armed.current, faceTiltOf(towardGround({ x, y, z }, Platform.OS)));
            armed.current = read.armed;
            if (read.tilt && live) tilted(read.tilt);
          } catch {
            // A reading that can't be read is skipped; the taps still work.
          }
        });
      })
      .catch(() => undefined);
    return () => {
      live = false;
      try {
        subscription?.remove();
      } catch {
        // Already gone with the sensor.
      }
    };
  }, [on, foreground]);
};
