import { Platform, type GestureResponderEvent, type ViewProps } from "react-native";
import { webStyle } from "@/lib/webOnly";

const OLDEST_TOUCH_MS = 100;

const touchedAt = (stamp: number): number => {
  const now = performance.now();
  const age = now - stamp;
  return age >= 0 && age < OLDEST_TOUCH_MS ? stamp : now;
};

export const onTouchDown = (down: (at: number) => void): Pick<ViewProps, "onPointerDown" | "onTouchStart"> =>
  Platform.OS === "web"
    ? { onPointerDown: (event) => down(touchedAt(event.timeStamp)) }
    : { onTouchStart: (event: GestureResponderEvent) => down(touchedAt(event.nativeEvent.timestamp)) };

export const NO_TOUCH_ACTIONS = webStyle(Platform.OS === "web" ? { touchAction: "none", userSelect: "none", cursor: "pointer" } : {});
