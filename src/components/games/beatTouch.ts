import { Platform, type ViewProps } from "react-native";
import { laneAt, tappedAt } from "@/lib/games/beatLanes";
import { webStyle } from "@/lib/webOnly";

export const onTouchDown = (down: (at: number) => void): Pick<ViewProps, "onPointerDown" | "onTouchStart"> =>
  Platform.OS === "web"
    ? { onPointerDown: ({ timeStamp }) => down(tappedAt(timeStamp, performance.now())) }
    : { onTouchStart: ({ nativeEvent }) => down(tappedAt(nativeEvent.timestamp, performance.now())) };

export const onLaneDown = (width: number, down: (lane: number, at: number) => void): Pick<ViewProps, "onPointerDown" | "onTouchStart"> => {
  const land = (x: number, stamp: number) => {
    const lane = laneAt(x, width);
    if (lane !== null) down(lane, tappedAt(stamp, performance.now()));
  };
  return Platform.OS === "web"
    ? { onPointerDown: ({ nativeEvent, timeStamp }) => land(nativeEvent.offsetX, timeStamp) }
    : { onTouchStart: ({ nativeEvent }) => nativeEvent.changedTouches.forEach((touch) => land(touch.locationX, touch.timestamp)) };
};

export const NO_TOUCH_ACTIONS = webStyle(Platform.OS === "web" ? { touchAction: "none", userSelect: "none", cursor: "pointer" } : {});
