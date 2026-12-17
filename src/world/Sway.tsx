import { memo, useEffect, useState, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle, useFrameCallback, useSharedValue } from "react-native-reanimated";
import type { Camera } from "./camera";
import { garden } from "./palette";
import { AMBIENT_FRAME_MS } from "./frameClock";
import { paddleAlong } from "./paddleClock";
import { swayTransform, type SwayFrame } from "./swayTransform";

/**
 * The clock people standing about breathe and sway to, in seconds, on the UI
 * thread. It steps at the gentle ambient rate (15 a second), as the React
 * clock it replaces did, and stops while `live` is off (paused, or battery
 * saver), so the stage doesn't render at all while nothing else moves.
 */
export const useSwayClock = (live: boolean): SharedValue<number> => {
  const clock = useSharedValue(0);
  const frames = useFrameCallback(({ timestamp }) => {
    const at = (Math.floor(timestamp / AMBIENT_FRAME_MS) * AMBIENT_FRAME_MS) / 1000;
    if (at !== clock.value) clock.value = at;
  }, false);
  useEffect(() => {
    frames.setActive(live);
    return () => frames.setActive(false);
  }, [frames, live]);
  return clock;
};

// Two short reflections ride the same clock as the people on the bank.
// Only their opacity and width move, so the projected pond stays cached.
export const PondLight = memo(function PondLight({ clock, cam }: { clock: SharedValue<number>; cam: Camera }) {
  const a = cam.project([-3.08, 0, 2.24]);
  const b = cam.project([-2.36, 0, 1.82]);
  const shimmer = useAnimatedStyle(() => {
    const wave = Math.sin(clock.value * 2);
    return { opacity: 0.7 + 0.25 * wave, transform: [{ scaleX: 1 + 0.3 * wave }] };
  });
  const line = { position: "absolute", borderRadius: 4, backgroundColor: garden.glint } as const;
  return (
    <>
      <Animated.View style={[line, { left: a.x, top: a.y, width: a.scale * 0.54, height: 2 }, shimmer]} />
      <Animated.View style={[line, { left: b.x, top: b.y, width: b.scale * 0.31, height: 2 }, shimmer]} />
    </>
  );
});

const STILL_FRAME: SwayFrame = { width: 0, height: 0, footX: 0, footY: 0, s: 0, up: 0, bodyHeight: 0 };

/**
 * One avatar, drawn at rest, breathing and swaying on the clock. Its view
 * covers the stage, like the avatar's own parts, so it changes nothing about
 * where they're drawn or what's in front of what.
 */
export const Sway = memo(function Sway({
  clock,
  seed,
  weight,
  frame,
  children,
}: {
  clock: SharedValue<number>;
  seed: number;
  /** How much of the sway shows: 1 standing, fading in from 0 as a stride stops. */
  weight: number;
  frame: SwayFrame;
  children: ReactNode;
}) {
  // Someone walking (no weight) keeps the same numbers every frame, so their
  // style isn't built again as they move.
  const { width, height, footX, footY, s, up, bodyHeight } = weight > 0 ? frame : STILL_FRAME;
  const style = useAnimatedStyle(
    () => ({ transform: swayTransform(clock.value, seed, weight, { width, height, footX, footY, s, up, bodyHeight }) }),
    [seed, weight, width, height, footX, footY, s, up, bodyHeight]
  );
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {children}
    </Animated.View>
  );
});

const ambientSeconds = (at: number) => (Math.floor(at / AMBIENT_FRAME_MS) * AMBIENT_FRAME_MS) / 1000;

/**
 * Something in the water moving in place: someone paddling (their arms
 * stroke) or the beach ball floating (it bobs). It moves on a clock of its
 * own, at the ambient rate and shared with everything else paddling, so only
 * they draw again, not the stage. While `live` is off (walking, rolling, or
 * the World is still) it draws at the stage's `t`.
 */
export const Paddle = ({ live, t, serverNow, children }: { live: boolean; t: number; serverNow: () => number; children: (t: number) => ReactNode }) => {
  const [own, setOwn] = useState(() => ambientSeconds(serverNow()));
  // Going live again, it starts from now, not where it stopped: set while rendering, so the old time never shows.
  const [wasLive, setWasLive] = useState(live);
  if (live !== wasLive) {
    setWasLive(live);
    if (live) setOwn(ambientSeconds(serverNow()));
  }
  useEffect(() => (live ? paddleAlong(() => setOwn(ambientSeconds(serverNow()))) : undefined), [live, serverNow]);
  return children(live ? own : t);
};
