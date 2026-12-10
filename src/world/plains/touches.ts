import { Platform } from "react-native";
import type { GestureTouchEvent } from "react-native-gesture-handler";

export type Touch = { id: number; x: number; y: number };

export const touchOf = (touches: Touch[][], id: number) => touches.flat().find((t) => t.id === id) ?? null;

export const unturnedTouches = (event: GestureTouchEvent, turned: boolean, height: number) => {
  const unturn = (touch: Touch): Touch => (turned && Platform.OS === "web" ? { id: touch.id, x: touch.y, y: height - touch.x } : touch);
  return { all: event.allTouches.map(unturn), changed: event.changedTouches.map(unturn) };
};
