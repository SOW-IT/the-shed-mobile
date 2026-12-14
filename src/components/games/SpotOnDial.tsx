import { gradientStyle } from "@/components/ui/gradient";
import { BANDS, clampGuess, SCALE_MAX, type SpotOnPair } from "@/lib/games/spotOn";
import { fonts } from "@/theme";
import * as Haptics from "expo-haptics";
import { useEffect, useEffectEvent, useState } from "react";
import { Animated, type GestureResponderEvent, type LayoutChangeEvent, Platform, StyleSheet, Text, View } from "react-native";
import { spotOnColours as c } from "./spotOnColours";

/** How tall the target's strip is, above the scale's bar. */
const TARGET_HEIGHT = 72;
const TRACK_HEIGHT = 26;
const KNOB = 40;

const BAND_COLOURS: Record<number, string> = { 2: c.band2, 3: c.band3, 4: c.band4 };

/** Where on the scale, as a share of its width. */
const at = (value: number) => `${(value / SCALE_MAX) * 100}%` as const;

/**
 * Spot On's scale: the pair's words at each end, a bar from cold to warm,
 * and above it the target's bands round the secret spot (when `spot` is
 * given) and the guess's needle (when `guess` is). With `onGuess` the group
 * drags anywhere on it to move the needle, a tick every 10 marks; VoiceOver
 * and the web's arrow keys move it too.
 */
export const SpotOnDial = ({
  pair,
  spot,
  guess,
  onGuess,
  revealing = false,
}: {
  pair: SpotOnPair;
  spot?: number | null;
  guess?: number | null;
  onGuess?: (value: number) => void;
  /** The bands slide in, for the reveal. */
  revealing?: boolean;
}) => {
  const [width, setWidth] = useState(0);
  const [show] = useState(() => new Animated.Value(revealing ? 0 : 1));
  useEffect(() => {
    if (!revealing) return;
    Animated.spring(show, { toValue: 1, useNativeDriver: Platform.OS !== "web", friction: 7, tension: 60 }).start();
  }, [revealing, show]);

  const move = (value: number) => {
    if (!onGuess || guess == null) return;
    const next = clampGuess(value);
    if (next === guess) return;
    if (Platform.OS !== "web" && Math.floor(next / 10) !== Math.floor(guess / 10)) Haptics.selectionAsync().catch(() => undefined);
    onGuess(next);
  };
  // The finger's spot on the scale: the touch layer has nothing in it, so its locationX is along the scale.
  const follow = (event: GestureResponderEvent) => {
    if (width > 0) move((event.nativeEvent.locationX / width) * SCALE_MAX);
  };
  const draggable = onGuess !== undefined && guess != null;

  // The web's arrow keys nudge the needle: 1 a press, 10 with Shift.
  const nudge = useEffectEvent((by: number) => {
    if (guess != null) move(guess + by);
  });
  useEffect(() => {
    if (!draggable || Platform.OS !== "web" || typeof window === "undefined") return;
    const onKey = (event: KeyboardEvent) => {
      const step = event.shiftKey ? 10 : 1;
      if (event.key === "ArrowLeft") nudge(-step);
      else if (event.key === "ArrowRight") nudge(step);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draggable]);

  const bands = spot == null ? null : (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity: show, transform: [{ translateY: show.interpolate({ inputRange: [0, 1], outputRange: [TARGET_HEIGHT, 0] }) }] }]}
      pointerEvents="none"
      testID="spot-on-bands"
    >
      {[...BANDS].reverse().map((band) => {
        const from = Math.max(0, spot - band.within);
        const to = Math.min(SCALE_MAX, spot + band.within);
        return (
          <View
            key={band.points}
            style={[styles.band, { left: at(from), width: at(to - from), backgroundColor: BAND_COLOURS[band.points] }, band.points === 4 && styles.bandCentre]}
          />
        );
      })}
      {BANDS.flatMap((band, i) => {
        const inner = i === 0 ? 0 : BANDS[i - 1].within;
        const middle = i === 0 ? [spot] : [spot - (inner + band.within) / 2, spot + (inner + band.within) / 2];
        return middle
          .filter((x) => x > 2 && x < SCALE_MAX - 2)
          .map((x) => (
            <Text key={`${band.points}-${x}`} style={[styles.bandLabel, { left: at(x) }]}>
              {band.points}
            </Text>
          ));
      })}
    </Animated.View>
  );

  return (
    <View style={styles.dial} testID="spot-on-dial">
      <View style={styles.ends}>
        <View style={[styles.end, { borderColor: c.cold }]}>
          <Text style={styles.arrow}>‹</Text>
          <Text style={styles.endText} numberOfLines={3} testID="spot-on-left">
            {pair[0]}
          </Text>
        </View>
        <View style={[styles.end, styles.endRight, { borderColor: c.warm }]}>
          <Text style={[styles.endText, styles.endTextRight]} numberOfLines={3} testID="spot-on-right">
            {pair[1]}
          </Text>
          <Text style={styles.arrow}>›</Text>
        </View>
      </View>
      <View
        style={styles.area}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        accessible={draggable}
        accessibilityRole={draggable ? "adjustable" : undefined}
        accessibilityLabel={draggable ? `Your guess, between ${pair[0]} and ${pair[1]}` : undefined}
        accessibilityValue={draggable && guess != null ? { min: 0, max: SCALE_MAX, now: guess } : undefined}
        accessibilityActions={draggable ? [{ name: "increment" }, { name: "decrement" }] : undefined}
        onAccessibilityAction={(event) => {
          if (guess == null) return;
          move(guess + (event.nativeEvent.actionName === "increment" ? 5 : -5));
        }}
      >
        <View style={styles.target}>
          <View style={styles.targetWell} />
          {bands}
        </View>
        <View style={[styles.track, gradientStyle(`linear-gradient(90deg, ${c.cold}, ${c.middle} 50%, ${c.warm})`)]}>
          {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((tick) => (
            <View key={tick} style={[styles.tick, tick === 50 && styles.tickMiddle, { left: at(tick) }]} />
          ))}
        </View>
        {guess != null ? (
          <View style={[styles.needleAt, { left: at(guess) }]} pointerEvents="none" testID="spot-on-needle">
            <View style={styles.needle} />
            <View style={styles.knob}>
              <View style={styles.knobDot} />
            </View>
          </View>
        ) : null}
        {draggable ? (
          <View
            style={styles.touch}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={follow}
            onResponderMove={follow}
            testID="spot-on-slider"
          />
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  dial: { width: "100%", gap: 18 },
  ends: { flexDirection: "row", gap: 12 },
  end: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 64, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 2, backgroundColor: c.card },
  endRight: { justifyContent: "flex-end" },
  endText: { flexShrink: 1, fontFamily: fonts.display, fontSize: 19, lineHeight: 23, color: c.word },
  endTextRight: { textAlign: "right" },
  arrow: { fontFamily: fonts.display, fontSize: 26, color: c.faint },
  area: { width: "100%", height: TARGET_HEIGHT + TRACK_HEIGHT + KNOB / 2 + 8, marginHorizontal: 0 },
  target: { height: TARGET_HEIGHT, borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: "hidden" },
  targetWell: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.card },
  band: { position: "absolute", top: 0, bottom: 0 },
  bandCentre: { borderLeftWidth: 1.5, borderRightWidth: 1.5, borderColor: c.bandEdge },
  bandLabel: { position: "absolute", bottom: 8, width: 24, marginLeft: -12, textAlign: "center", fontFamily: fonts.display, fontSize: 18, color: c.onBand },
  track: { height: TRACK_HEIGHT, borderBottomLeftRadius: 13, borderBottomRightRadius: 13, overflow: "hidden" },
  tick: { position: "absolute", top: 0, width: 2, marginLeft: -1, height: 9, backgroundColor: c.tick },
  tickMiddle: { height: 14 },
  needleAt: { position: "absolute", top: 0, bottom: 0, width: KNOB, marginLeft: -KNOB / 2, alignItems: "center" },
  needle: { width: 4, height: TARGET_HEIGHT + TRACK_HEIGHT / 2, borderRadius: 2, backgroundColor: c.needle, shadowColor: c.shadow, shadowOpacity: 0.35, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  knob: { width: KNOB, height: KNOB, marginTop: -KNOB / 2, borderRadius: KNOB / 2, backgroundColor: c.needle, alignItems: "center", justifyContent: "center", shadowColor: c.shadow, shadowOpacity: 0.35, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  knobDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: c.play },
  touch: { position: "absolute", left: 0, right: 0, top: -24, bottom: -12 },
});
