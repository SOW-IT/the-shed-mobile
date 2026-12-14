import { gradientStyle } from "@/components/ui/gradient";
import { BANDS, clampGuess, SCALE_MAX, type SpotOnPair } from "@/lib/games/spotOn";
import { fonts } from "@/theme";
import * as Haptics from "expo-haptics";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Animated, type LayoutChangeEvent, Platform, StyleSheet, Text, View } from "react-native";
import { spotOnColours as c } from "./spotOnColours";

/** How tall the target's strip is, above the scale's bar. */
const TARGET_HEIGHT = 72;
const TRACK_HEIGHT = 26;
const KNOB = 40;
/** The needle starts below the bands' numbers, so it never runs through one. */
const NEEDLE_TOP = 30;
/** The narrowest slice of a band, on the scale, that shows its number. */
const LABEL_ROOM = 3;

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
  celebrate = false,
  keys = true,
  tellSpot = false,
}: {
  pair: SpotOnPair;
  spot?: number | null;
  guess?: number | null;
  onGuess?: (value: number) => void;
  /** The bands slide in, for the reveal. */
  revealing?: boolean;
  /** Rings ripple out from the needle: a bullseye. */
  celebrate?: boolean;
  /** Whether the web's arrow keys move the needle (not while a question is up over it). */
  keys?: boolean;
  /** Says where the spot is to VoiceOver: the clue-giver's own look at it. */
  tellSpot?: boolean;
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
  // The finger's spot on the scale, as a Pan from the gesture handler: on iOS a
  // plain responder's touch was taken away mid-drag and the needle stopped short (#950).
  const follow = (x: number) => {
    if (width > 0) move((x / width) * SCALE_MAX);
  };
  const latest = useRef(follow);
  useEffect(() => {
    latest.current = follow;
  });
  /* eslint-disable react-hooks/refs -- the gesture reads the ref only when a touch arrives, never while rendering */
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((event) => latest.current(event.x))
        .onUpdate((event) => latest.current(event.x))
        .onEnd((event) => latest.current(event.x)),
    []
  );
  /* eslint-enable react-hooks/refs */
  const draggable = onGuess !== undefined && guess != null;

  // The web's arrow keys nudge the needle: 1 a press, 10 with Shift.
  const nudge = useEffectEvent((by: number) => {
    if (guess != null) move(guess + by);
  });
  useEffect(() => {
    if (!draggable || !keys || Platform.OS !== "web" || typeof window === "undefined") return;
    const onKey = (event: KeyboardEvent) => {
      const step = event.shiftKey ? 10 : 1;
      if (event.key === "ArrowLeft") nudge(-step);
      else if (event.key === "ArrowRight") nudge(step);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draggable, keys]);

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
    </Animated.View>
  );

  // With the bands up, the needle starts below their numbers; without, it runs the strip's height.
  const needleTop = spot == null ? 6 : NEEDLE_TOP;
  // The bands' points, over the needle so it never hides one.
  const labels =
    spot == null ? null : (
      <Animated.View style={[styles.labels, { opacity: show }]} pointerEvents="none">
        {BANDS.flatMap((band, i) => {
          const inner = i === 0 ? 0 : BANDS[i - 1].within;
          // Each side's slice of the band, as much of it as is on the scale; a number in any slice wide enough to hold one.
          const slices: [number, number][] = i === 0 ? [[spot - band.within, spot + band.within]] : [[spot - band.within, spot - inner], [spot + inner, spot + band.within]];
          return slices
            .map(([from, to]) => [Math.max(0, from), Math.min(SCALE_MAX, to)] as const)
            .filter(([from, to]) => to - from >= LABEL_ROOM)
            .map(([from, to]) => (
              <Text key={`${band.points}-${from}`} style={[styles.bandLabel, { left: at((from + to) / 2) }]}>
                {band.points}
              </Text>
            ));
        })}
      </Animated.View>
    );

  return (
    <View style={styles.dial} testID="spot-on-dial">
      <View style={styles.ends}>
        <View style={[styles.end, { borderColor: c.cold, backgroundColor: c.coldTint }]}>
          <Text style={styles.arrow}>←</Text>
          <Text style={styles.endText} numberOfLines={3} testID="spot-on-left">
            {pair[0]}
          </Text>
        </View>
        <View style={[styles.end, styles.endRight, { borderColor: c.warm, backgroundColor: c.warmTint }]}>
          <Text style={[styles.endText, styles.endTextRight]} numberOfLines={3} testID="spot-on-right">
            {pair[1]}
          </Text>
          <Text style={styles.arrow}>→</Text>
        </View>
      </View>
      <View style={styles.area} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
        <View
          style={styles.target}
          accessible={tellSpot && spot != null}
          accessibilityLabel={tellSpot && spot != null ? `The secret spot: ${nearer(spot, pair)}, at ${spot} of ${SCALE_MAX}` : undefined}
          testID={tellSpot ? "spot-on-spot-label" : undefined}
        >
          <View style={styles.targetWell} />
          {bands}
        </View>
        <View style={[styles.track, gradientStyle(`linear-gradient(90deg, ${c.cold}, ${c.middle} 50%, ${c.warm})`)]}>
          {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((tick) => (
            <View key={tick} style={[styles.tick, tick === 50 && styles.tickMiddle, { left: at(tick) }]} />
          ))}
        </View>
        {guess != null ? (
          <View style={[styles.needleAt, { left: at(guess), top: needleTop }]} pointerEvents="none" testID="spot-on-needle">
            <View style={[styles.needle, { height: TARGET_HEIGHT - needleTop + TRACK_HEIGHT / 2 }]} />
            {celebrate ? <Rings top={TARGET_HEIGHT - needleTop + TRACK_HEIGHT / 2 - KNOB / 2} /> : null}
            <View style={styles.knob}>
              <View style={[styles.knobDot, { backgroundColor: alongScale(guess) }]} />
            </View>
          </View>
        ) : null}
        {labels}
        {draggable ? (
          <GestureDetector gesture={pan}>
            <View
              style={styles.touch}
              accessible
              // On the web, a stop for Tab, so a keyboard reaches the slider.
              focusable
              accessibilityRole="adjustable"
              accessibilityLabel={`Your guess, ${nearer(guess, pair)}`}
              accessibilityValue={{ min: 0, max: SCALE_MAX, now: guess }}
              accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
              onAccessibilityAction={(event) => move(guess + (event.nativeEvent.actionName === "increment" ? 5 : -5))}
              testID="spot-on-slider"
            />
          </GestureDetector>
        ) : null}
      </View>
    </View>
  );
};

/** Which end a guess is nearer, in words: VoiceOver's label for the needle (and how the iOS check sees it move). */
const nearer = (guess: number, pair: SpotOnPair) =>
  guess <= 20 ? `right by ${pair[0]}` : guess < 45 ? `nearer ${pair[0]}` : guess >= 80 ? `right by ${pair[1]}` : guess > 55 ? `nearer ${pair[1]}` : `in the middle of ${pair[0]} and ${pair[1]}`;

const hex = (colour: string) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));

/** The bar's colour at `value`: cold, through the middle, to warm. */
const alongScale = (value: number): string => {
  const share = Math.max(0, Math.min(1, value / SCALE_MAX));
  const [from, to, t] = share < 0.5 ? [c.cold, c.middle, share * 2] : [c.middle, c.warm, share * 2 - 1];
  const a = hex(from);
  const b = hex(to);
  return `#${a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, "0")).join("")}`;
};

/** Two gold rings rippling out from the needle's knob, once. */
const Rings = ({ top }: { top: number }) => {
  const [rings] = useState(() => [new Animated.Value(0), new Animated.Value(0)]);
  useEffect(() => {
    Animated.stagger(
      220,
      rings.map((ring) => Animated.timing(ring, { toValue: 1, duration: 900, useNativeDriver: Platform.OS !== "web" }))
    ).start();
  }, [rings]);
  return (
    <>
      {rings.map((ring, i) => (
        <Animated.View
          // eslint-disable-next-line react/no-array-index-key -- two fixed rings, never reordered
          key={i}
          style={[
            styles.ring,
            { top },
            { opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 3] }) }] },
          ]}
        />
      ))}
    </>
  );
};

const styles = StyleSheet.create({
  dial: { width: "100%", gap: 14, padding: 12, borderRadius: 22, backgroundColor: c.backdrop },
  ends: { flexDirection: "row", gap: 12 },
  end: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 72, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderWidth: 2 },
  endRight: { justifyContent: "flex-end" },
  endText: { flexShrink: 1, fontFamily: fonts.display, fontSize: 19, lineHeight: 23, color: c.word },
  endTextRight: { textAlign: "right" },
  arrow: { fontSize: 16, fontWeight: "700", color: c.hint },
  area: { width: "100%", height: TARGET_HEIGHT + TRACK_HEIGHT + KNOB / 2 + 8, marginHorizontal: 0 },
  target: { height: TARGET_HEIGHT, borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: "hidden" },
  targetWell: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.card },
  band: { position: "absolute", top: 0, bottom: 0 },
  bandCentre: { borderLeftWidth: 1.5, borderRightWidth: 1.5, borderColor: c.bandEdge },
  labels: { position: "absolute", left: 0, right: 0, top: 0, height: TARGET_HEIGHT },
  bandLabel: { position: "absolute", top: 8, width: 24, marginLeft: -12, textAlign: "center", fontFamily: fonts.display, fontSize: 18, color: c.onBand },
  track: { height: TRACK_HEIGHT, borderBottomLeftRadius: 13, borderBottomRightRadius: 13, overflow: "hidden" },
  tick: { position: "absolute", top: 0, width: 2, marginLeft: -1, height: 9, backgroundColor: c.tick },
  tickMiddle: { height: 14 },
  needleAt: { position: "absolute", bottom: 0, width: KNOB, marginLeft: -KNOB / 2, alignItems: "center" },
  needle: { width: 4, borderRadius: 2, backgroundColor: c.needle, shadowColor: c.shadow, shadowOpacity: 0.35, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  knob: { width: KNOB, height: KNOB, marginTop: -KNOB / 2, borderRadius: KNOB / 2, backgroundColor: c.needle, alignItems: "center", justifyContent: "center", shadowColor: c.shadow, shadowOpacity: 0.35, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  knobDot: { width: 16, height: 16, borderRadius: 8 },
  ring: { position: "absolute", width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: 3, borderColor: c.band3 },
  touch: { position: "absolute", left: 0, right: 0, top: -24, bottom: -12 },
});
