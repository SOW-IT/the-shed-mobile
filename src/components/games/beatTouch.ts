import { Platform, type ViewProps } from "react-native";
import { laneAt, tappedAt } from "@/lib/games/beatLanes";
import { webStyle } from "@/lib/webOnly";

export const onTouchDown = (down: (at: number) => void): Pick<ViewProps, "onPointerDown" | "onTouchStart"> => {
  const land = (stamp: number) => {
    const at = tappedAt(stamp, performance.now());
    if (at !== null) down(at);
  };
  return Platform.OS === "web" ? { onPointerDown: ({ timeStamp }) => land(timeStamp) } : { onTouchStart: ({ nativeEvent }) => land(nativeEvent.timestamp) };
};

export const onLaneDown = (width: number, down: (lane: number, at: number) => void): Pick<ViewProps, "onPointerDown" | "onTouchStart"> => {
  const land = (x: number, stamp: number) => {
    const lane = laneAt(x, width);
    const at = tappedAt(stamp, performance.now());
    if (lane !== null && at !== null) down(lane, at);
  };
  return Platform.OS === "web"
    ? { onPointerDown: ({ nativeEvent, timeStamp }) => land(nativeEvent.offsetX, timeStamp) }
    : { onTouchStart: ({ nativeEvent }) => nativeEvent.changedTouches.forEach((touch) => land(touch.locationX, touch.timestamp)) };
};

export const NO_TOUCH_ACTIONS = webStyle(Platform.OS === "web" ? { touchAction: "none", userSelect: "none", cursor: "pointer" } : {});
