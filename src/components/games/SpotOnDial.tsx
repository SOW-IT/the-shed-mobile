import Ionicons from "@expo/vector-icons/Ionicons";
import { BANDS, clampGuess, SCALE_MAX, type SpotOnPair } from "@/lib/games/spotOn";
import { endSize } from "@/lib/games/spotOnFit";
import { DIAL_BEZEL as BEZEL, DIAL_TOP as TOP, dialHeight, dialRadius } from "@/lib/games/spotOnLayout";
import { fonts } from "@/theme";
import * as Haptics from "expo-haptics";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import { memo, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Animated, type LayoutChangeEvent, Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { spotOnColours as c } from "./spotOnColours";

// Spot On's dial: a half circle like a speedometer (Daniel, 15 Dec 2026),
// drawn with plain views so it needs nothing native: each slice of colour is
// a thin triangle from the hub, turned to its place. The scale runs round
// the top from the left word (0) to the right word (SCALE_MAX).

/** Where the coloured rim starts, and the face inside it ends, as a share of the radius. */
const RIM_IN = 0.84;
/** Where the bands start, under the hub. */
const BAND_IN = 0.2;
/** Where the bands' numbers sit, between BAND_IN and the rim. */
const NUMBER_AT = 0.66;
const HUB = 0.17;
/** The rim's colour in slices of this many marks; the gold hold ring in HOLD_SLICES. */
const RIM_STEP = 2;
const HOLD_SLICES = 50;
/** The needle's width at the hub. */
const NEEDLE_BASE = 10;
/** A triangle's slices overlap their neighbours by this much, so no seam shows between them. */
const OVERLAP = 1.25;

const BAND_COLOURS: Record<number, string> = { 2: c.band2, 3: c.band3, 4: c.band4 };

/** A mark's turn from straight up, in degrees: the left end is -90, the right +90. */
const turnOf = (value: number) => (value / SCALE_MAX - 0.5) * 180;

/** A slice of colour from the hub out to `radius`, between marks `from` and `to`: a triangle, its point on the hub, turned into place. */
const Slice = ({ cx, cy, radius, from, to, colour, overlap = OVERLAP }: { cx: number; cy: number; radius: number; from: number; to: number; colour: string; overlap?: number }) => {
  // The slice's half-width at the rim: the scale's 100 marks share 180 degrees, so half the slice is (to - from) / 100 of a right angle.
  const half = radius * Math.tan(((to - from) / SCALE_MAX) * (Math.PI / 2)) * overlap;
  return (
    <View
      style={[
        styles.slice,
        {
          left: cx - half,
          top: cy - radius,
          borderLeftWidth: half,
          borderRightWidth: half,
          borderTopWidth: radius,
          borderTopColor: colour,
          transform: [{ rotate: `${turnOf((from + to) / 2)}deg` }],
        },
      ]}
    />
  );
};

/** A half disc of `radius` sitting on the hub: a pixel deeper, so rounding leaves no seam at its foot (the clip cuts it at the hub's line). */
const halfDisc = (cx: number, cy: number, radius: number) =>
  ({ position: "absolute", left: cx - radius, top: cy - radius, width: radius * 2, height: radius + 1, borderTopLeftRadius: radius, borderTopRightRadius: radius }) as const;

/** A point `radius` out from the hub at mark `value`. */
const pointAt = (cx: number, cy: number, radius: number, value: number) => {
  const turn = (turnOf(value) * Math.PI) / 180;
  return { x: cx + radius * Math.sin(turn), y: cy - radius * Math.cos(turn) };
};

/** The rim, cold to warm, and its ticks: the same for every turn, so drawn once per size. */
const Rim = memo(function Rim({ cx, cy, radius }: { cx: number; cy: number; radius: number }) {
  const slices = [];
  for (let from = 0; from < SCALE_MAX; from += RIM_STEP)
    slices.push(<Slice key={from} cx={cx} cy={cy} radius={radius} from={from} to={from + RIM_STEP} colour={alongScale(from + RIM_STEP / 2)} />);
  return (
    <>
      {/* The wheel's outer edge: what the turn's check reads to prove the dial never moves. */}
      <View style={[halfDisc(cx, cy, radius + BEZEL), { backgroundColor: c.bezel }]} testID="spot-on-wheel" />
      {slices}
      <View style={[halfDisc(cx, cy, radius * RIM_IN), { backgroundColor: c.face }]} />
      {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((tick) => (
        <View key={tick} style={[styles.tickArm, { left: cx - 1, top: cy - radius, height: radius, transform: [{ rotate: `${turnOf(tick)}deg` }] }]}>
          <View style={[styles.tick, tick === 50 && styles.tickMiddle]} />
        </View>
      ))}
    </>
  );
});

/**
 * Spot On's dial: a half circle from cold to warm with the pair's words in
 * coloured boxes under its two ends; the target's bands round the secret
 * spot (when `spot` is given) and the guess's needle (when `guess` is). With
 * `onGuess` the group drags anywhere on it to turn the needle, a tick every
 * 10 marks; VoiceOver and the web's arrow keys move it too. `hidden` covers
 * the face ("Spot hidden"); `hold` fills a gold ring round the top as Lock
 * it in is held. A turn draws the words itself (`ends={false}` and
 * SpotOnEnds), below the dial in its bottom band.
 */
export const SpotOnDial = ({
  pair,
  spot,
  guess,
  onGuess,
  revealing = false,
  keys = true,
  tellSpot = false,
  hidden = false,
  hold,
  small = false,
  ends = true,
}: {
  pair: SpotOnPair;
  spot?: number | null;
  guess?: number | null;
  onGuess?: (value: number) => void;
  /** The bands fade in, for the reveal. */
  revealing?: boolean;
  /** Whether the web's arrow keys move the needle (not while a question is up over it). */
  keys?: boolean;
  /** Says where the spot is to VoiceOver: the clue-giver's own look at it. */
  tellSpot?: boolean;
  /** The face covered: the spot is there, but not shown. */
  hidden?: boolean;
  /** How far Lock it in has been held, 0 to 1: a gold ring round the rim. */
  hold?: Animated.Value;
  /** The setup's smaller picture of it. */
  small?: boolean;
  /** Whether the pair's words are drawn under it. */
  ends?: boolean;
}) => {
  const calm = useReducedMotion();
  const [width, setWidth] = useState(0);
  const radius = dialRadius(width, small);
  const cx = width / 2;
  const cy = TOP + BEZEL + radius;
  const [show] = useState(() => new Animated.Value(revealing && !calm ? 0 : 1));
  useEffect(() => {
    if (!revealing || calm) return;
    Animated.timing(show, { toValue: 1, duration: 450, useNativeDriver: Platform.OS !== "web" }).start();
  }, [revealing, calm, show]);

  const move = (value: number) => {
    if (!onGuess || guess == null) return;
    const next = clampGuess(value);
    if (next === guess) return;
    if (Platform.OS !== "web" && Math.floor(next / 10) !== Math.floor(guess / 10)) Haptics.selectionAsync().catch(() => undefined);
    onGuess(next);
  };
  // The finger's angle round the hub is the guess: below the hub's line, the nearer end.
  const follow = (x: number, y: number) => {
    if (radius <= 0) return;
    const across = x - cx;
    const up = Math.max(0, cy - y);
    if (across === 0 && up === 0) return;
    move((1 - Math.atan2(up, across) / Math.PI) * SCALE_MAX);
  };
  const latest = useRef(follow);
  useEffect(() => {
    latest.current = follow;
  });
  // A Pan from the gesture handler: on iOS a plain responder's touch was taken away mid-drag (#950).
  /* eslint-disable react-hooks/refs -- the gesture reads the ref only when a touch arrives, never while rendering */
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((event) => latest.current(event.x, event.y))
        .onUpdate((event) => latest.current(event.x, event.y))
        .onEnd((event) => latest.current(event.x, event.y)),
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

  const face = radius * RIM_IN;
  const numberSize = small ? 12 : 14;
  const bands =
    spot == null || hidden || radius <= 0 ? null : (
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: show }]} pointerEvents="none" testID="spot-on-bands">
        {/* Each band a whole wedge as wide as it scores, the narrower ones on top: no seams, so no overlap, and its edges are where its points end. */}
        {/* Cut to the face's round edge: a wedge's far edge is straight, and its corners would stand on the rim. */}
        <View style={[halfDisc(cx, cy, face), styles.bandClip]}>
          {[...BANDS].reverse().map((band) => (
            <Slice
              key={band.points}
              cx={face}
              cy={face}
              radius={face}
              from={Math.max(0, spot - band.within - 0.5)}
              to={Math.min(SCALE_MAX, spot + band.within + 0.5)}
              colour={BAND_COLOURS[band.points]}
              overlap={1}
            />
          ))}
        </View>
        <View style={[halfDisc(cx, cy, radius * BAND_IN), { backgroundColor: c.face }]} />
        {BANDS.flatMap((band, i) => {
          const centre = i === 0 ? [spot] : [spot - (BANDS[i - 1].within + band.within + 1) / 2, spot + (BANDS[i - 1].within + band.within + 1) / 2];
          return centre
            .filter((value) => value >= 1 && value <= SCALE_MAX - 1)
            .map((value) => {
              const at = pointAt(cx, cy, BAND_IN * radius + (face - BAND_IN * radius) * NUMBER_AT, value);
              return (
                // A set size, not the phone's text size: they're drawn into the dial, five marks apart, and grown they ran into each other.
                <Text key={`${band.points}-${value}`} allowFontScaling={false} style={[styles.bandNumber, { left: at.x - 12, top: at.y - numberSize * 0.7, fontSize: numberSize, lineHeight: numberSize * 1.3 }]}>
                  {band.points}
                </Text>
              );
            });
        })}
      </Animated.View>
    );

  const lid = hidden ? (
    <View style={[halfDisc(cx, cy, face + 0.5), styles.lid]} pointerEvents="none" testID="spot-on-lid">
      <View style={[styles.lidInner, { paddingTop: face * 0.28 }]}>
        <Ionicons name="lock-closed" size={small ? 20 : 26} color={c.word} />
        <Text style={styles.lidText}>Spot hidden</Text>
      </View>
    </View>
  ) : null;

  // The gold ring round the top as Lock it in is held: one slice lights at a time, left to right.
  const ring = useMemo(
    () =>
      hold && radius > 0 ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {Array.from({ length: HOLD_SLICES }, (_, i) => {
              const arm = radius + BEZEL + 7;
              const along = (2 * Math.PI * arm) / (HOLD_SLICES * 2);
              return (
                <View key={i} style={[styles.ringArm, { left: cx - along / 2 - 0.5, top: cy - arm, width: along + 1, height: arm, transform: [{ rotate: `${turnOf(((i + 0.5) / HOLD_SLICES) * SCALE_MAX)}deg` }] }]}>
                  <Animated.View style={[styles.ringSlice, { opacity: hold.interpolate({ inputRange: [i / HOLD_SLICES, (i + 1) / HOLD_SLICES], outputRange: [0, 1], extrapolate: "clamp" }) }]} />
                </View>
              );
            })}
          </View>
        ) : null,
    [hold, radius, cx, cy]
  );

  // The needle, a plain needle from the hub (Daniel, 15 Dec), over the bands and their numbers.
  const needle =
    guess != null && radius > 0 ? (
      <View
        style={[styles.needleArm, { left: cx - NEEDLE_BASE, top: cy - radius + 4, width: NEEDLE_BASE * 2, height: radius - 4, transform: [{ rotate: `${turnOf(guess)}deg` }] }]}
        pointerEvents="none"
        testID="spot-on-needle"
      >
        <View style={[styles.needleShade, { borderBottomWidth: radius - 4, borderLeftWidth: NEEDLE_BASE / 2 + 1.5, borderRightWidth: NEEDLE_BASE / 2 + 1.5 }]} />
        <View style={[styles.needle, { borderBottomWidth: radius - 8, borderLeftWidth: NEEDLE_BASE / 2, borderRightWidth: NEEDLE_BASE / 2 }]} />
      </View>
    ) : null;

  return (
    <View style={styles.dial} testID="spot-on-dial">
      <View
        style={[styles.area, { height: dialHeight(width, small) }]}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        accessible={tellSpot && spot != null}
        accessibilityLabel={tellSpot && spot != null ? `The secret spot: ${nearer(spot, pair)}, at ${spot} of ${SCALE_MAX}` : undefined}
        testID={tellSpot ? "spot-on-spot-label" : undefined}
      >
        {/* Cut at the hub's line: the end slices and the needle lying flat would poke below it. */}
        <View style={[styles.clip, { height: cy }]} pointerEvents="none">
          {radius > 0 ? <Rim cx={cx} cy={cy} radius={radius} /> : null}
          {bands}
          {lid}
          {ring}
          {needle}
          {radius > 0 ? <View style={[halfDisc(cx, cy, radius * HUB), { backgroundColor: c.bezel }]} /> : null}
        </View>
        {draggable ? (
          <GestureDetector gesture={pan}>
            <View
              style={StyleSheet.absoluteFill}
              accessible
              // On the web, a stop for Tab, so a keyboard reaches the dial.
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
      {ends ? <SpotOnEnds pair={pair} small={small} /> : null}
    </View>
  );
};

/** The pair's words in their coloured boxes, the left word under the dial's left foot and the right under its right. */
export const SpotOnEnds = ({ pair, small = false }: { pair: SpotOnPair; small?: boolean }) => (
  <View style={styles.ends} testID="spot-on-pair">
    <End word={pair[0]} side="left" small={small} />
    <End word={pair[1]} side="right" small={small} />
  </View>
);

/**
 * One of the pair's words in its coloured box, as big as fits without
 * breaking a word. The phone's text size multiplies whatever size is set, so
 * the fit is made in the room left after it: with Larger Text the word starts
 * bigger but still shrinks to fit (down to the 13 px every bundled word fits at).
 */
const End = ({ word, side, small }: { word: string; side: "left" | "right"; small: boolean }) => {
  const [room, setRoom] = useState(0);
  const { fontScale } = useWindowDimensions();
  const size = endSize(word, room, fontScale, small);
  return (
    <View
      style={[styles.end, small && styles.endSmall, { backgroundColor: side === "left" ? c.cold : c.warm }]}
      onLayout={(event: LayoutChangeEvent) => setRoom(event.nativeEvent.layout.width - END_PADDING * 2)}
    >
      <Text style={[styles.endText, { fontSize: size, lineHeight: Math.round(size * 1.18), opacity: room > 0 ? 1 : 0 }]} testID={`spot-on-${side}`}>
        {word}
      </Text>
    </View>
  );
};
const END_PADDING = 12;

/** Which end a guess is nearer, in words: VoiceOver's label for the needle (and how the iOS check sees it move). */
const nearer = (guess: number, pair: SpotOnPair) =>
  guess <= 20 ? `right by ${pair[0]}` : guess < 45 ? `nearer ${pair[0]}` : guess >= 80 ? `right by ${pair[1]}` : guess > 55 ? `nearer ${pair[1]}` : `in the middle of ${pair[0]} and ${pair[1]}`;

const hex = (colour: string) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));

/** The scale's colour at `value`: cold, through the middle, to warm. */
const alongScale = (value: number): string => {
  const share = Math.max(0, Math.min(1, value / SCALE_MAX));
  const [from, to, t] = share < 0.5 ? [c.cold, c.middle, share * 2] : [c.middle, c.warm, share * 2 - 1];
  const a = hex(from);
  const b = hex(to);
  return `#${a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, "0")).join("")}`;
};

const styles = StyleSheet.create({
  dial: { width: "100%", gap: 10 },
  area: { width: "100%" },
  clip: { position: "absolute", left: 0, right: 0, top: 0, overflow: "hidden" },
  slice: { position: "absolute", width: 0, height: 0, borderLeftColor: "transparent", borderRightColor: "transparent", transformOrigin: "50% 100%" },
  tickArm: { position: "absolute", width: 2, alignItems: "center", transformOrigin: "50% 100%" },
  tick: { width: 2, height: 10, borderRadius: 1, backgroundColor: c.tick },
  tickMiddle: { height: 16 },
  bandNumber: { position: "absolute", width: 24, textAlign: "center", fontFamily: fonts.display, color: c.onBand, textShadowColor: c.band2, textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  bandClip: { overflow: "hidden" },
  lid: { backgroundColor: c.lid, alignItems: "center", overflow: "hidden" },
  lidInner: { alignItems: "center", gap: 6 },
  lidText: { fontFamily: fonts.display, fontSize: 18, color: c.word },
  ringArm: { position: "absolute", transformOrigin: "50% 100%" },
  ringSlice: { height: 6, backgroundColor: c.button },
  needleArm: { position: "absolute", alignItems: "center", transformOrigin: "50% 100%" },
  needleShade: { position: "absolute", top: 0, width: 0, height: 0, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: c.needleShade },
  needle: { position: "absolute", top: 4, width: 0, height: 0, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: c.needle },
  ends: { alignSelf: "stretch", flexDirection: "row", gap: 10 },
  end: { flex: 1, minWidth: 0, minHeight: 60, alignItems: "center", justifyContent: "center", paddingHorizontal: END_PADDING, paddingVertical: 8, borderRadius: 16 },
  endSmall: { minHeight: 48, borderRadius: 14 },
  endText: { fontFamily: fonts.display, color: c.onEnd, textAlign: "center" },
});
