import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { fonts } from "@/theme";
import { mahjong as m } from "../palette";
import { useTicking } from "./clock";
import { ringHalves, ringLow, ringSize, timeLeft } from "./ring";
import { secondsLeft } from "./tableWords";
import { wallThick } from "./wall";

/** One beat of the red pulse, dim and back. */
const PULSE_MS = 450;

/**
 * Half a ring, its right half (the top and right borders, turned an eighth), or its left (the bottom and left), turned
 * `turn` degrees about the ring's middle. Its side's clip (Half) hides whatever is turned out of it.
 */
const HalfRing = ({ size, line, colour, side, turn }: { size: number; line: number; colour: string; side: "right" | "left"; turn: number }) => (
  <View
    style={[
      styles.halfRing,
      { width: size, height: size, borderRadius: size / 2, borderWidth: line, left: side === "right" ? -size / 2 : 0 },
      side === "right" ? { borderTopColor: colour, borderRightColor: colour } : { borderBottomColor: colour, borderLeftColor: colour },
      { transform: [{ rotate: `${turn + 45}deg` }] },
    ]}
  />
);

/**
 * The turn's countdown in the middle of the wall: a ring of the time left, running down clockwise from the top, with the
 * seconds in its centre; yellow on your turn (or your claim), the muted ivory for someone else's. With a quarter of the
 * time left it goes red and pulses, or stays a steady red with `calm` (battery saver, reduce motion). It has its own clock,
 * so nothing else at the table renders for it, and a screen reader hears the seconds and whose turn it is.
 */
export const TurnRing = ({ deadline, total, serverNow, who, mine, wall, calm }: { deadline: number; total: number; serverNow: () => number; who: string; mine: boolean; wall: number; calm: boolean }) => {
  const now = useTicking(serverNow);
  const left = timeLeft(deadline, now, total);
  const seconds = secondsLeft(deadline, now);
  const low = ringLow(left);
  const { size, line, font } = ringSize(wall, wallThick(wall));
  const halves = ringHalves(left);
  const colour = low ? m.timerLow : mine ? m.lit : m.muted;
  const pulse = useSharedValue(1);
  const flashing = low && !calm;
  useEffect(() => {
    if (flashing) pulse.set(withRepeat(withTiming(0.35, { duration: PULSE_MS, easing: Easing.inOut(Easing.quad) }), -1, true));
    else {
      cancelAnimation(pulse);
      pulse.set(1);
    }
  }, [flashing, pulse]);
  const beat = useAnimatedStyle(() => ({ opacity: pulse.get() }));
  return (
    <View
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]}
      pointerEvents="none"
      accessible
      accessibilityLabel={`${seconds} seconds left, ${who}`}
      accessibilityLiveRegion={mine && seconds <= 3 ? "polite" : "none"}
      testID="mahjong-timer"
    >
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: line, borderColor: m.timerTrack }]} />
      <Reanimated.View style={[StyleSheet.absoluteFill, beat]} testID={low ? "mahjong-timer-low" : undefined}>
        <View style={[styles.half, { left: size / 2, width: size / 2, height: size }]}>
          <HalfRing size={size} line={line} colour={colour} side="right" turn={halves.right} />
        </View>
        <View style={[styles.half, { left: 0, width: size / 2, height: size }]}>
          <HalfRing size={size} line={line} colour={colour} side="left" turn={halves.left} />
        </View>
        <View style={[StyleSheet.absoluteFill, styles.middle]}>
          <Text style={[styles.seconds, { fontSize: font, lineHeight: Math.round(font * 1.15), color: low ? m.timerLow : mine ? m.lit : m.text }]} testID="mahjong-timer-seconds">
            {`${seconds}`}
          </Text>
        </View>
      </Reanimated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  ring: { backgroundColor: m.timerBacking },
  half: { position: "absolute", top: 0, overflow: "hidden" },
  halfRing: { position: "absolute", top: 0, borderColor: "transparent" },
  middle: { alignItems: "center", justifyContent: "center" },
  seconds: { fontFamily: fonts.display, fontVariant: ["tabular-nums"], textAlign: "center" },
});
