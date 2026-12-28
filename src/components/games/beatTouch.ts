import { Platform, type ViewProps } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import { makeMutable, runOnUI, withTiming, type SharedValue } from "react-native-reanimated";
import { holdLane, laneAt, liftFinger, tappedAt, type HeldLanes } from "@/lib/games/beatLanes";
import { BEAT } from "@/lib/games/beatTuning";
import { webStyle } from "@/lib/webOnly";

const LIGHT_FADE_MS = 140;

export type LaneLight = {
  levels: readonly SharedValue<number>[];
  lit: readonly SharedValue<number>[];
  touches: SharedValue<number>;
  starts: SharedValue<number>;
  fingers: SharedValue<HeldLanes>;
};

export const newLaneLight = (): LaneLight => ({
  levels: Array.from({ length: BEAT.lanes }, () => makeMutable(0)),
  lit: Array.from({ length: BEAT.lanes }, () => makeMutable(0)),
  touches: makeMutable(0),
  starts: makeMutable(0),
  fingers: makeMutable<HeldLanes>({}),
});

const fadeLane = (light: LaneLight, lane: number) => {
  "worklet";
  light.levels[lane].value = withTiming(0, { duration: LIGHT_FADE_MS });
};

export const lightLane = (light: LaneLight, finger: string, lane: number) => {
  "worklet";
  const { held, fade } = holdLane(light.fingers.value, finger, lane);
  light.fingers.value = held;
  light.levels[lane].value = 1;
  light.lit[lane].value += 1;
  if (fade !== null) fadeLane(light, fade);
};

export const dimLane = (light: LaneLight, finger: string) => {
  "worklet";
  const { held, fade } = liftFinger(light.fingers.value, finger);
  light.fingers.value = held;
  if (fade !== null) fadeLane(light, fade);
};

const dimLanes = (light: LaneLight) => {
  "worklet";
  light.fingers.value = {};
  for (let lane = 0; lane < light.levels.length; lane++) fadeLane(light, lane);
};

export const clearLanes = (light: LaneLight) => runOnUI(dimLanes)(light);

export const laneLightGesture = (light: LaneLight, width: number, enabled: boolean) =>
  Gesture.Manual()
    .enabled(enabled)
    .onTouchesDown((event) => {
      for (const touch of event.changedTouches) {
        light.touches.value += 1;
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
  if (Platform.OS !== "web")
    return {
      onTouchStart: ({ nativeEvent }) =>
        nativeEvent.changedTouches.forEach((touch) => {
          light.starts.value += 1;
          land(touch.locationX, touch.timestamp);
        }),
    };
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
