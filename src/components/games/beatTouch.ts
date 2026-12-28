import { Platform, type ViewProps } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import { makeMutable, withTiming, type SharedValue } from "react-native-reanimated";
import { laneAt, tappedAt } from "@/lib/games/beatLanes";
import { BEAT } from "@/lib/games/beatTuning";
import { webStyle } from "@/lib/webOnly";

const LIGHT_FADE_MS = 140;

export type LaneLight = { levels: readonly SharedValue<number>[]; fingers: SharedValue<Record<string, number>> };

export const newLaneLight = (): LaneLight => ({
  levels: Array.from({ length: BEAT.lanes }, () => makeMutable(0)),
  fingers: makeMutable<Record<string, number>>({}),
});

export const lightLane = (light: LaneLight, finger: string, lane: number) => {
  "worklet";
  light.fingers.value = { ...light.fingers.value, [finger]: lane };
  light.levels[lane].value = 1;
};

export const dimLane = (light: LaneLight, finger: string) => {
  "worklet";
  const held = light.fingers.value;
  const lane = held[finger];
  if (lane === undefined) return;
  const rest: Record<string, number> = {};
  for (const key of Object.keys(held)) if (key !== finger) rest[key] = held[key];
  light.fingers.value = rest;
  if (!Object.values(rest).includes(lane)) light.levels[lane].value = withTiming(0, { duration: LIGHT_FADE_MS });
};

export const dimLanes = (light: LaneLight) => {
  "worklet";
  for (const finger of Object.keys(light.fingers.value)) dimLane(light, finger);
};

export const laneLightGesture = (light: LaneLight, width: number, enabled: boolean) =>
  Gesture.Manual()
    .enabled(enabled)
    .onTouchesDown((event) => {
      for (const touch of event.changedTouches) {
        const lane = laneAt(touch.x, width);
        if (lane !== null) lightLane(light, String(touch.id), lane);
      }
    })
    .onTouchesUp((event, manager) => {
      for (const touch of event.changedTouches) dimLane(light, String(touch.id));
      if (event.numberOfTouches === 0) manager.fail();
    })
    .onTouchesCancelled((_event, manager) => {
      dimLanes(light);
      manager.fail();
    });

export const onTouchDown = (down: (at: number) => void): Pick<ViewProps, "onPointerDown" | "onTouchStart"> => {
  const land = (stamp: number) => {
    const at = tappedAt(stamp, performance.now());
    if (at !== null) down(at);
  };
  return Platform.OS === "web" ? { onPointerDown: ({ timeStamp }) => land(timeStamp) } : { onTouchStart: ({ nativeEvent }) => land(nativeEvent.timestamp) };
};

type LaneHandlers = Pick<ViewProps, "onPointerDown" | "onPointerUp" | "onPointerCancel" | "onPointerLeave" | "onTouchStart">;

export const onLaneDown = (width: number, down: (lane: number, at: number) => void, light: LaneLight): LaneHandlers => {
  const land = (x: number, stamp: number) => {
    const lane = laneAt(x, width);
    const at = tappedAt(stamp, performance.now());
    if (lane !== null && at !== null) down(lane, at);
  };
  if (Platform.OS !== "web") return { onTouchStart: ({ nativeEvent }) => nativeEvent.changedTouches.forEach((touch) => land(touch.locationX, touch.timestamp)) };
  const lift: LaneHandlers["onPointerUp"] = ({ nativeEvent }) => dimLane(light, String(nativeEvent.pointerId));
  return {
    onPointerDown: ({ nativeEvent, timeStamp }) => {
      const lane = laneAt(nativeEvent.offsetX, width);
      if (lane !== null) lightLane(light, String(nativeEvent.pointerId), lane);
      land(nativeEvent.offsetX, timeStamp);
    },
    onPointerUp: lift,
    onPointerCancel: lift,
    onPointerLeave: lift,
  };
};

export const NO_TOUCH_ACTIONS = webStyle(Platform.OS === "web" ? { touchAction: "none", userSelect: "none", cursor: "pointer" } : {});
