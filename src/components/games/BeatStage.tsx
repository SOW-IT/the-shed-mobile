import { useBoardReach } from "@/components/games/boardReach";
import { gradientStyle } from "@/components/ui/gradient";
import { markLine, PERFECT, songOf, type BeatState } from "@/lib/games/beat";
import { comboTier, easeOut, progressOf, roadFor, sparksAt, starsAt } from "@/lib/games/beatRoad";
import { BEAT } from "@/lib/games/beatTuning";
import { fonts } from "@/theme";
import { E2E_BUILD } from "@/env";
import { worldColours } from "@/worldColours";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { runOnJS, useAnimatedReaction, useReducedMotion } from "react-native-reanimated";
import { BeatRoad, isLanded, TIER_COLOURS } from "./BeatRoad";
import { clearLanes, laneLightGesture, NO_TOUCH_ACTIONS, onLaneDown, type LaneLight } from "./beatTouch";

const c = worldColours.beat;
const LANES = Array.from({ length: BEAT.lanes }, (_, lane) => lane);
export const LANE_KEYS = ["d", "f", "j", "k"] as const;
const LINE_UP = 128;
const ROAD_TOP = 112;
const FLASH_SECONDS = 0.22;
const RING_SECONDS = 0.38;
const SPARK_SECONDS = 0.5;
const POP_SECONDS = 0.18;
const STARS = 16;
const STAR = 4;
const RING = 84;
const GLOW = 190;
const CORE = 72;
const COUNTS_LIGHTS = __DEV__ || E2E_BUILD;
const softly = (colour: string) => gradientStyle(`radial-gradient(circle at center, ${colour} 0%, ${colour}88 25%, ${colour}00 70%)`);

const Ring = ({ through, colour }: { through: number; colour: string }) => (
  <View style={[styles.ring, { borderColor: colour, opacity: 1 - through, transform: [{ scaleX: 0.5 + easeOut(through) * 1.3 }, { scaleY: 0.3 + easeOut(through) * 0.8 }] }]} />
);

const Burst = ({ lane, x, y, time, at, perfect, calm }: { lane: number; x: number; y: number; time: number; at: number; perfect: boolean; calm: boolean }) => {
  const flash = progressOf(time, at, FLASH_SECONDS);
  const ring = progressOf(time, at, RING_SECONDS);
  const echo = perfect && !calm ? progressOf(time, at + 0.08, RING_SECONDS) : null;
  const spark = calm ? null : progressOf(time, at, SPARK_SECONDS);
  const colour = perfect ? c.perfect : c.lanes[lane];
  return (
    <View testID="beat-burst" pointerEvents="none" style={[styles.burst, { left: x, top: y }]}>
      {flash !== null ? (
        <>
          <View style={[styles.glow, softly(colour), { opacity: 0.8 * (1 - flash), transform: [{ scale: 0.6 + easeOut(flash) * 0.6 }] }]} />
          <View style={[styles.core, { opacity: 1 - flash, transform: [{ scale: 0.6 + easeOut(flash) * 0.8 }] }]} />
        </>
      ) : null}
      {ring !== null ? <Ring through={ring} colour={colour} /> : null}
      {echo ? <Ring through={echo} colour={c.lanes[lane]} /> : null}
      {spark !== null
        ? sparksAt(perfect ? 10 : 6, lane + Math.round(at * 10), spark, perfect ? 74 : 52).map((one) => (
            <View
              key={one.id}
              style={[
                styles.spark,
                { backgroundColor: one.id % 2 === 0 ? c.lanes[lane] : perfect ? c.perfect : c.text, transform: [{ translateX: one.x }, { translateY: one.y }, { rotate: `${one.turn}deg` }, { scale: one.scale }] },
              ]}
            />
          ))
        : null}
    </View>
  );
};

const Combo = ({ state, calm }: { state: BeatState; calm: boolean }) => {
  if (state.combo < 2 || !state.last) return null;
  const pop = calm ? null : progressOf(state.time, state.last.at, POP_SECONDS);
  const colour = TIER_COLOURS[comboTier(state.combo)];
  return (
    <View style={styles.combo} pointerEvents="none">
      <Text
        style={[styles.comboCount, { color: colour, textShadowColor: colour, transform: [{ scale: pop === null ? 1 : 1.28 - easeOut(pop) * 0.28 }] }]}
        testID="beat-combo"
      >
        {state.combo}
      </Text>
      <Text style={styles.comboLabel}>COMBO</Text>
    </View>
  );
};

const useLightCount = (light: LaneLight): readonly number[] => {
  const [counts, setCounts] = useState<readonly number[]>(() => LANES.map(() => 0));
  const countUp = useCallback((lane: number) => setCounts((now) => now.map((count, i) => (i === lane ? count + 1 : count))), []);
  useAnimatedReaction(
    () => {
      if (!COUNTS_LIGHTS) return null;
      const lit: boolean[] = [];
      for (const level of light.levels) lit.push(level.value >= 1);
      return lit;
    },
    (lit, was) => {
      if (!lit || !was) return;
      for (let lane = 0; lane < lit.length; lane++) if (lit[lane] && !was[lane]) runOnJS(countUp)(lane);
    },
    [light, countUp]
  );
  return counts;
};

const LaneTouch = memo(function LaneTouch({ width, bottom, light, onLane }: { width: number; bottom: number; light: LaneLight; onLane: BeatStageProps["onLane"] }) {
  const playing = onLane !== null;
  const touched = useMemo(() => laneLightGesture(light, width, playing && Platform.OS !== "web"), [light, width, playing]);
  const handlers = useMemo(() => (onLane ? onLaneDown(width, onLane, light) : null), [onLane, width, light]);
  const lit = useLightCount(light);
  useEffect(() => clearLanes(light), [playing, light]);
  return (
    <GestureDetector gesture={touched}>
      <View
        testID="beat-lanes"
        accessibilityLabel={COUNTS_LIGHTS ? `Lit ${lit.join(" ")}` : undefined}
        {...handlers}
        style={[styles.touch, NO_TOUCH_ACTIONS, { width, bottom }]}
      />
    </GestureDetector>
  );
});

type BeatStageProps = {
  state: BeatState;
  width: number;
  height: number;
  fall: number;
  onLane: ((lane: number, at: number) => void) | null;
  light: LaneLight;
};

export const BeatStage = ({
  state,
  width,
  height,
  fall,
  onLane,
  light,
}: BeatStageProps) => {
  const reach = useBoardReach();
  const calm = useReducedMotion();
  const song = songOf(state.song);
  const { time } = state;
  const laneWidth = width / BEAT.lanes;
  const lineY = height - LINE_UP;
  const road = roadFor(lineY - ROAD_TOP, LINE_UP + reach.bottom);
  const line = markLine(state);
  const markPop = state.last ? progressOf(time, state.last.at, POP_SECONDS) : null;
  const pulse = time > 0 && !calm ? 1 - (((time * song.bpm) / 60) % 1) : 0;
  const tier = comboTier(state.combo);
  const markColour = line === "Perfect" ? c.perfect : line === "Good" ? c.good : c.text;
  return (
    <View testID="beat-board" style={{ width, height }}>
      <View pointerEvents="none" style={[styles.scene, { left: -reach.left, right: -reach.right, top: 0, bottom: -reach.bottom }]}>
        <View style={[styles.skyGlow, { opacity: 0.5 + tier * 0.12 + pulse * 0.12 }]} />
        {starsAt(STARS, calm ? 0 : time, width + reach.left + reach.right, height).map((star) => (
          <View key={star.id} style={[styles.star, { opacity: star.shine, transform: [{ translateX: star.x }, { translateY: star.y }, { scale: star.size / STAR }] }]} />
        ))}
        <BeatRoad state={state} road={road} width={width} left={reach.left} lineY={lineY} fall={fall} pulse={pulse} calm={calm} light={light} />
      </View>
      <LaneTouch width={width} bottom={-reach.bottom} light={light} onLane={onLane} />
      {Platform.OS === "web"
        ? LANES.map((lane) => (
            <Text key={lane} style={[styles.key, { left: lane * laneWidth, width: laneWidth, top: lineY + 40, color: c.lanes[lane] }]}>
              {LANE_KEYS[lane].toUpperCase()}
            </Text>
          ))
        : null}
      {state.struck
        .filter((one) => isLanded(one) && progressOf(time, one.at, SPARK_SECONDS) !== null)
        .map((one) => (
          <Burst key={`${one.lane}-${one.at}`} lane={one.lane} x={(one.lane + 0.5) * laneWidth} y={lineY} time={time} at={one.at} perfect={one.mark === PERFECT} calm={calm} />
        ))}
      <Combo state={state} calm={calm} />
      <View style={styles.progress} pointerEvents="none">
        <View style={[styles.progressFill, { transform: [{ scaleX: Math.max(0, Math.min(1, time / song.seconds)) }] }]} />
      </View>
      {line ? (
        <View style={[styles.words, { top: lineY - 128 }]} pointerEvents="none">
          <Text
            style={[styles.mark, { color: markColour, textShadowColor: markColour, transform: [{ scale: markPop === null || calm ? 1 : 1.35 - easeOut(markPop) * 0.35 }] }]}
            testID="beat-mark"
          >
            {line}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  scene: { position: "absolute", overflow: "hidden" },
  skyGlow: { position: "absolute", left: 0, right: 0, top: 0, height: "45%", ...gradientStyle(`linear-gradient(to bottom, ${c.horizon}, ${c.horizon}00)`) },
  star: { position: "absolute", left: 0, top: 0, width: STAR, height: STAR, borderRadius: STAR, backgroundColor: c.text },
  touch: { position: "absolute", left: 0, top: 0 },
  key: { position: "absolute", fontFamily: fonts.display, fontSize: 18, textAlign: "center", pointerEvents: "none" },
  burst: { position: "absolute", width: 0, height: 0 },
  glow: { position: "absolute", left: -GLOW / 2, top: -GLOW / 2, width: GLOW, height: GLOW },
  core: { position: "absolute", left: -CORE, top: -CORE / 2, width: CORE * 2, height: CORE, ...gradientStyle(`radial-gradient(ellipse at center, ${c.line} 0%, ${c.line}99 25%, ${c.line}00 70%)`) },
  ring: { position: "absolute", left: -RING / 2, top: -RING / 2, width: RING, height: RING, borderRadius: RING / 2, borderWidth: 5 },
  spark: { position: "absolute", left: -8, top: -2.5, width: 16, height: 5, borderRadius: 3 },
  progress: { position: "absolute", left: 12, right: 12, top: 4, height: 5, borderRadius: 3, backgroundColor: c.laneEdge, overflow: "hidden" },
  progressFill: { height: 5, width: "100%", transformOrigin: "left", backgroundColor: c.perfect },
  words: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  combo: { position: "absolute", left: 0, right: 0, top: 14, alignItems: "center" },
  comboCount: { fontFamily: fonts.display, fontSize: 58, lineHeight: 64, textShadowRadius: 14, textShadowOffset: { width: 0, height: 0 }, paddingHorizontal: 20 },
  comboLabel: { fontFamily: fonts.display, fontSize: 14, letterSpacing: 3, color: c.muted, marginTop: -4 },
  mark: { fontFamily: fonts.display, fontSize: 34, lineHeight: 42, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 }, paddingHorizontal: 20 },
});
