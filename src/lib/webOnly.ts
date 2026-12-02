// The few places where web code needs a type React Native doesn't know.
// react-native-web renders views as DOM elements and passes CSS through, but
// React Native's types describe only the native side. Each helper here makes
// that one step, so a screen never needs a cast of its own (lint bans
// `as unknown as`).
import { Platform, type ViewStyle } from "react-native";

type WebCss = Record<string, string | number | Record<string, unknown>>;

/**
 * A style made of CSS that react-native-web understands and React Native's
 * types don't list (backdropFilter, touchAction, animationKeyframes...).
 * Pass `{}` for native: the keys mean nothing there.
 */
export const webStyle = (css: WebCss): ViewStyle => css;

/**
 * The DOM element behind a view or text input's ref on web, or null on
 * native (and before it mounts).
 */
export const domNode = <E extends HTMLElement = HTMLElement>(node: unknown): E | null =>
  Platform.OS === "web" && typeof HTMLElement !== "undefined" && node instanceof HTMLElement ? (node as E) : null;

/**
 * A 4x4 matrix transform. react-native-web reads the `matrix3d` key; React
 * Native's types only know `matrix`.
 */
export const webMatrix3d = (matrix: number[]): { matrix: number[] } =>
  // eslint-disable-next-line no-restricted-syntax -- react-native-web's transform key that React Native's types don't list
  ({ matrix3d: matrix }) as unknown as { matrix: number[] };
