import { usePathname } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { runOnJS, useFrameCallback, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useForeground } from "@/components/games/usePlayingNow";
import { frameLog, framePlaceOf, useFrameRateShown, type FrameReading } from "@/lib/frameRate";
import { radius, spacing, useAppTheme } from "@/theme";

const HANDED_OVER_AT = 20;
const SECOND_MS = 1000;

export const FrameRateReadout = () => (useFrameRateShown() ? <Counting /> : null);

const Counting = () => {
  const t = useAppTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const foreground = useForeground();
  const [reading, setReading] = useState<FrameReading | null>(null);
  const now = useRef({ pathname, foreground });
  const screenGaps = useRef<number[]>([]);
  const took = useCallback((gaps: number[]) => {
    screenGaps.current.push(...gaps);
  }, []);
  const waiting = useSharedValue<number[]>([]);
  const screen = useFrameCallback(({ timeSincePreviousFrame: gap }) => {
    "worklet";
    if (gap === null) return;
    const gaps = [...waiting.get(), gap];
    if (gaps.length >= HANDED_OVER_AT) runOnJS(took)(gaps);
    waiting.set(gaps.length >= HANDED_OVER_AT ? [] : gaps);
  }, false);
  useEffect(() => {
    now.current = { pathname, foreground };
    screen.setActive(foreground);
  }, [pathname, foreground, screen]);
  useEffect(() => {
    let frame = 0;
    let last: number | null = null;
    let since = 0;
    let code: number[] = [];
    let work: number[] = [];
    let timing = false;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const at = performance.now();
      if (!now.current.foreground) {
        frameLog.rest();
        last = null;
        return;
      }
      if (last === null) {
        since = at;
        code = [];
        work = [];
        screenGaps.current = [];
      } else code.push(at - last);
      last = at;
      if (!timing && typeof requestIdleCallback === "function") {
        timing = true;
        requestIdleCallback(() => {
          timing = false;
          work.push(performance.now() - at);
        });
      }
      if (at - since < SECOND_MS) return;
      setReading(frameLog.second(framePlaceOf(now.current.pathname), { screen: screenGaps.current, code, work }));
      since = at;
      code = [];
      work = [];
      screenGaps.current = [];
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      frameLog.rest();
    };
  }, []);
  const ms = (value: number | null | undefined) => (value == null ? "" : `${value.toFixed(1)} ms`);
  const fps = (value: number | undefined) => (value === undefined ? "" : String(Math.round(value)));
  const columns = [
    { name: "", screen: "Screen", code: "Game" },
    { name: "fps", screen: fps(reading?.screen?.fps), code: fps(reading?.code?.fps) },
    { name: "slowest 5%", screen: ms(reading?.screen?.slowMs), code: ms(reading?.code?.slowMs) },
    { name: "work", screen: "", code: ms(reading?.workMs) },
  ];
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + spacing.xs }]} testID="frame-rate">
      <View style={[styles.pill, { backgroundColor: t.card, borderColor: t.border }]}>
        {columns.map(({ name, screen: top, code: bottom }) => (
          <View key={name}>
            <Text style={[styles.text, { color: t.muted }]}>{name}</Text>
            <Text style={[styles.text, { color: t.text }]} testID={name === "fps" ? "frame-rate-screen-fps" : undefined}>{top}</Text>
            <Text style={[styles.text, { color: t.text }]} testID={name === "fps" ? "frame-rate-game-fps" : undefined}>{bottom}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center", opacity: 0.85 },
  pill: { flexDirection: "row", gap: spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  text: { height: 13, fontSize: 10, lineHeight: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
