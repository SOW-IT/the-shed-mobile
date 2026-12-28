import { usePathname } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { runOnJS, useFrameCallback, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useForeground } from "@/components/games/usePlayingNow";
import { frameLog, framePlaceOf, useFrameRateShown, type LiveReading } from "@/lib/frameRate";
import { dropFrame, nextFrame } from "@/lib/nextFrame";
import { radius, spacing, useAppTheme } from "@/theme";

const HANDED_OVER_MS = 250;
const SECOND_MS = 1000;

export const FrameRateReadout = () => (useFrameRateShown() ? <Counting /> : null);

const Counting = () => {
  const t = useAppTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const foreground = useForeground();
  const [reading, setReading] = useState<LiveReading | null>(null);
  const latestPath = useRef(pathname);
  const screenGaps = useRef<number[]>([]);
  const took = useCallback((gaps: number[]) => {
    screenGaps.current.push(...gaps);
  }, []);
  const waiting = useSharedValue<{ gaps: number[]; ms: number }>({ gaps: [], ms: 0 });
  const screen = useFrameCallback(({ timeSincePreviousFrame: gap }) => {
    "worklet";
    if (!gap) return;
    const held = waiting.get();
    const gaps = [...held.gaps, gap];
    const ms = held.ms + gap;
    if (ms >= HANDED_OVER_MS) runOnJS(took)(gaps);
    waiting.set(ms >= HANDED_OVER_MS ? { gaps: [], ms: 0 } : { gaps, ms });
  }, false);
  useEffect(() => {
    latestPath.current = pathname;
  }, [pathname]);
  useEffect(() => {
    if (!foreground) return;
    let frame = 0;
    let last: number | null = null;
    let since = 0;
    let code: number[] = [];
    let work: number[] = [];
    let busy: { from: number; frames: number } | null = null;
    let stopped = false;
    const share = (spell: { from: number }, until: number, frames: number) => {
      for (let counted = 0; counted < frames; counted += 1) work.push((until - spell.from) / frames);
    };
    const startSecond = (at: number) => {
      since = at;
      code = [];
      work = [];
      screenGaps.current = [];
    };
    const tick = () => {
      frame = nextFrame(tick);
      const at = performance.now();
      if (last === null) startSecond(at);
      else code.push(at - last);
      last = at;
      if (busy !== null) busy.frames += 1;
      else if (typeof requestIdleCallback === "function") {
        const spell = { from: at, frames: 1 };
        busy = spell;
        requestIdleCallback(() => {
          if (stopped) return;
          busy = null;
          share(spell, performance.now(), spell.frames);
        });
      }
      if (at - since < SECOND_MS) return;
      if (busy !== null && busy.frames > 1) {
        share(busy, at, busy.frames - 1);
        busy.from = at;
        busy.frames = 1;
      }
      setReading(frameLog.second(framePlaceOf(latestPath.current), { screen: screenGaps.current, code, work }));
      startSecond(at);
    };
    waiting.set({ gaps: [], ms: 0 });
    screen.setActive(true);
    frame = nextFrame(tick);
    return () => {
      stopped = true;
      dropFrame(frame);
      screen.setActive(false);
      frameLog.rest();
      setReading(null);
    };
  }, [foreground, screen, waiting]);
  const ms = (value: number | null | undefined) => (value == null ? "" : `${value.toFixed(1)} ms`);
  const fps = (value: number | undefined) => (value === undefined ? "" : String(Math.round(value)));
  const columns = [
    { name: reading?.topRate ? `max ${reading.topRate}` : "", screen: "Screen", code: "Game" },
    { name: "fps", screen: fps(reading?.screen?.fps), code: fps(reading?.code?.fps) },
    { name: "slowest 5%", screen: ms(reading?.screen?.slowMs), code: ms(reading?.code?.slowMs) },
    { name: "work", screen: "", code: ms(reading?.workMs) },
  ];
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + spacing.xs }]} testID="frame-rate" accessibilityLabel={reading?.place}>
      <View testID={reading ? `frame-rate-at ${reading.place}` : undefined} style={[styles.pill, { backgroundColor: t.card, borderColor: t.border }]}>
        {columns.map(({ name, screen, code }) => (
          <View key={name}>
            <Text style={[styles.text, { color: t.muted }]}>{name}</Text>
            <Text style={[styles.text, { color: t.text }]} testID={name === "fps" ? "frame-rate-screen-fps" : undefined}>{screen}</Text>
            <Text style={[styles.text, { color: t.text }]} testID={name === "fps" ? "frame-rate-game-fps" : undefined}>{code}</Text>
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
