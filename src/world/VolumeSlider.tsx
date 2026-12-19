import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { percent } from "@/lib/soundMix";
import { menu } from "./palette";

const THUMB = 24;
const STEP = 0.05;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/**
 * A 0-100% slider: drag or tap along it. A drag that goes up or down is let
 * go, so the panel scrolls. `onDone` follows the last change of a drag or a
 * tap (the Effects slider plays a sound there).
 */
export const VolumeSlider = ({
  label,
  value,
  dim = false,
  onChange,
  onDone,
  testID,
}: {
  label: string;
  value: number;
  /** Drawn faded while Sound is off; it still moves. */
  dim?: boolean;
  onChange: (value: number) => void;
  onDone?: (value: number) => void;
  testID: string;
}) => {
  const [width, setWidth] = useState(0);
  const at = (x: number) => (width > 0 ? clamp(Math.round((x - THUMB / 2) / Math.max(1, width - THUMB) / 0.01) * 0.01) : value);
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onUpdate((e) => onChange(at(e.x)))
    .onEnd((e) => onDone?.(at(e.x)));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e) => {
      const next = at(e.x);
      onChange(next);
      onDone?.(next);
    });
  const step = (by: number) => {
    const next = clamp(Math.round((value + by) * 100) / 100);
    onChange(next);
    onDone?.(next);
  };
  const keys =
    Platform.OS === "web"
      ? ({
          tabIndex: 0,
          onKeyDown: (e: { key: string; preventDefault: () => void }) => {
            const by = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP, Home: -1, End: 1 }[e.key];
            if (by === undefined) return;
            e.preventDefault();
            step(by);
          },
        } as object) // react-native-web passes tabIndex and onKeyDown to the DOM; React Native's View types don't have them
      : {};
  const fill = value * Math.max(0, width - THUMB);
  return (
    <View style={[styles.row, dim && styles.dim]}>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      <GestureDetector gesture={Gesture.Race(pan, tap)} touchAction="pan-y">
        <View
          style={styles.track}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min: 0, max: 100, now: percent(value), text: `${percent(value)}%` }}
          // react-native-web reads these, not accessibilityValue: without them a browser's screen reader hears no level.
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent(value)}
          aria-valuetext={`${percent(value)}%`}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === "increment" ? STEP : -STEP)}
          testID={testID}
          {...keys}
        >
          <View style={styles.rail} pointerEvents="none">
            <View style={[styles.filled, { width: fill + THUMB / 2 }]} />
          </View>
          <View style={[styles.thumb, { left: fill }]} pointerEvents="none" />
        </View>
      </GestureDetector>
      <Text style={styles.value} numberOfLines={1} testID={`${testID}-value`}>
        {percent(value)}%
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  dim: { opacity: 0.45 },
  label: { width: 62, color: menu.ink, fontWeight: "600", fontSize: 13 },
  // The 24pt thumb in a 44pt-tall track, so the whole row height takes the touch.
  track: { flex: 1, height: 44, justifyContent: "center" },
  rail: { height: 8, borderRadius: 4, backgroundColor: menu.raised, overflow: "hidden" },
  // The same green as a switch that is on (the Settings panel, palette.ts menu).
  filled: { height: 8, backgroundColor: menu.green },
  thumb: { position: "absolute", top: (44 - THUMB) / 2, width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: menu.ink, borderWidth: 2, borderColor: menu.green },
  value: { width: 46, textAlign: "right", color: menu.ink, fontWeight: "700", fontSize: 13, fontVariant: ["tabular-nums"] },
});
