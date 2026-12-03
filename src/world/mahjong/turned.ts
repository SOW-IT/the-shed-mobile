import { Platform } from "react-native";

/** Whether the main pointer is a finger (a phone or tablet browser), as Sideways asks. */
const touchScreen = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

/**
 * Whether the table, set to "On its side", has to be drawn turned: the
 * window is still upright (the phone hasn't turned yet, or this build can't
 * turn it), on a phone or a phone browser. A tall desktop window is left as
 * it is. The arcade's sideways games decide the same way (see Sideways).
 */
export const drawnTurned = (screen: { width: number; height: number }) => screen.height > screen.width && (Platform.OS !== "web" || touchScreen());

/** The safe area in the directions of a screen turned a quarter turn clockwise: the notch is on its left. */
export const turnedInsets = (safe: { top: number; right: number; bottom: number; left: number }) => ({ top: safe.right, right: safe.bottom, bottom: safe.left, left: safe.top });
