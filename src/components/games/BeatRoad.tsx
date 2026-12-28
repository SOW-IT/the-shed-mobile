import { gradientStyle } from "@/components/ui/gradient";
import { GOOD, notesInView, PERFECT, songOf, type BeatState } from "@/lib/games/beat";
import { barsInView, comboTier, easeOut, milestoneOf, NOTE_LENGTH, noteLengthAt, progressOf, type Road } from "@/lib/games/beatRoad";
import { BEAT } from "@/lib/games/beatTuning";
import { worldColours } from "@/worldColours";
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import type { LaneLight } from "./beatTouch";

const c = worldColours.beat;
const LANES = Array.from({ length: BEAT.lanes }, (_, lane) => lane);
const SLOT_LENGTH = 60;
const NOTE_INSET = 8;
const FADE_IN = 0.12;
const BEAM_SECONDS = 0.32;
const WAVE_SECONDS = 0.8;
const GLOW = 0.5;
const GLOW_PAD = 0.55;
const GLOW_SINK = 0.5;
export const TIER_COLOURS = [c.text, c.good, c.perfect, c.lanes[2]] as const;

export const isLanded = ({ mark }: BeatState["struck"][number]) => mark === PERFECT || mark === GOOD;

const Floor = memo(function Floor({ road, laneWidth }: { road: Road; laneWidth: number }) {
  return (
    <>
      {LANES.map((lane) => (
        <View key={lane} style={[styles.lane, { left: lane * laneWidth, width: laneWidth, backgroundColor: lane % 2 === 0 ? c.lane : c.laneAlt }]} />
      ))}
      {LANES.map((lane) => (
        <View
          key={lane}
          style={[styles.slot, { left: lane * laneWidth + 5, width: laneWidth - 10, top: road.length - SLOT_LENGTH / 2, borderColor: c.lanes[lane], backgroundColor: `${c.lanes[lane]}26` }]}
        />
      ))}
      <View style={[styles.fog, { height: road.length * 0.6 }]} />
    </>
  );
});

const LaneGlow = ({ level, lane, laneWidth, length, still }: { level: SharedValue<number>; lane: number; laneWidth: number; length: number; still: boolean }) => {
  const lit = useAnimatedStyle(() => ({ opacity: level.value, transform: [{ scaleY: still ? 1 : GLOW_SINK + (1 - GLOW_SINK) * level.value }] }));
  return (
    <Animated.View
      testID="beat-glow"
      pointerEvents="none"
      style={[styles.glow, { left: lane * laneWidth, width: laneWidth, height: length + SLOT_LENGTH / 2, transformOrigin: `50% ${length}px` }, lit]}
    >
      <View style={[styles.glowRoad, { height: length }, gradientStyle(`linear-gradient(to top, ${c.lanes[lane]}, ${c.lanes[lane]}59 40%, ${c.lanes[lane]}1a)`)]} />
      <View style={[styles.glowPad, { width: laneWidth - 10, top: length - SLOT_LENGTH / 2, backgroundColor: c.lanes[lane] }]} />
    </Animated.View>
  );
};

const LaneGlows = memo(function LaneGlows({ light, laneWidth, length, still }: { light: LaneLight; laneWidth: number; length: number; still: boolean }) {
  return (
    <>
      {LANES.map((lane) => (
        <LaneGlow key={lane} level={light.levels[lane]} lane={lane} laneWidth={laneWidth} length={length} still={still} />
      ))}
    </>
  );
});

export const BeatRoad = ({
  state,
  road,
  width,
  left,
  lineY,
  fall,
  pulse,
  calm,
  light,
}: {
  state: BeatState;
  road: Road;
  width: number;
  left: number;
  lineY: number;
  fall: number;
  pulse: number;
  calm: boolean;
  light?: LaneLight;
}) => {
  const { time } = state;
  const laneWidth = width / BEAT.lanes;
  const tier = comboTier(state.combo);
  const milestone = milestoneOf(state);
  const wave = milestone ? progressOf(time, milestone.at, WAVE_SECONDS) : null;
  const placed = (along: number, size: number) => road.length * along - size / 2;
  return (
    <View
      style={[
        styles.road,
        {
          left,
          width,
          top: lineY - road.length,
          height: road.length + road.near,
          transformOrigin: `50% ${road.length}px`,
          transform: [{ perspective: road.perspective }, { rotateX: road.tilt }],
        },
      ]}
    >
      <Floor road={road} laneWidth={laneWidth} />
      {barsInView(time, songOf(state.song).bpm, fall).map((bar) => (
        <View key={bar.beat} style={[styles.bar, { height: bar.strong ? 6 : 3, opacity: (bar.strong ? 0.34 : 0.14) * bar.along, transform: [{ translateY: placed(bar.along, 4) }] }]} />
      ))}
      {light ? <LaneGlows light={light} laneWidth={laneWidth} length={road.length} still={calm} /> : null}
      {LANES.map((lane) => {
        const strike = state.struck.findLast((one) => one.lane === lane && isLanded(one));
        const beam = strike ? progressOf(time, strike.at, BEAM_SECONDS) : null;
        if (!strike || beam === null) return null;
        const shine = (1 - beam) * (strike.mark === PERFECT ? 0.9 : 0.6);
        return (
          <View
            key={lane}
            testID="beat-beam"
            style={[styles.beam, { left: lane * laneWidth, width: laneWidth, height: road.length, opacity: shine }, gradientStyle(`linear-gradient(to top, ${c.lanes[lane]}, ${c.lanes[lane]}00 75%)`)]}
          />
        );
      })}
      {wave !== null && !calm ? (
        <View style={[styles.wave, { opacity: 1 - wave, transform: [{ translateY: placed(1 - easeOut(wave), 60) }], backgroundColor: TIER_COLOURS[tier] }]} />
      ) : null}
      <View testID="beat-line" style={[styles.line, { top: road.length - 3, opacity: 0.55 + pulse * 0.45 }]} />
      {notesInView(state, fall).map((note) => (
        <View
          key={note.index}
          testID="beat-note"
          style={[
            styles.note,
            {
              left: note.lane * laneWidth + NOTE_INSET,
              width: laneWidth - NOTE_INSET * 2,
              backgroundColor: c.lanes[note.lane],
              borderBottomColor: c.lanesDark[note.lane],
              top: (NOTE_LENGTH - noteLengthAt(road, note.along)) / 2,
              height: noteLengthAt(road, note.along),
              opacity: Math.min(1, note.along / FADE_IN),
              transform: [{ translateY: placed(note.along, NOTE_LENGTH) }],
            },
          ]}
        >
          <View style={styles.shine} />
        </View>
      ))}
      {["left", "right"].map((side) => (
        <View key={side} style={[styles.rail, side === "left" ? { left: -5 } : { right: -5 }, { backgroundColor: TIER_COLOURS[tier], opacity: 0.45 + pulse * 0.5 }]} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  road: { position: "absolute" },
  lane: { position: "absolute", top: 0, bottom: 0, borderLeftWidth: 1.5, borderRightWidth: 1.5, borderColor: c.laneEdge },
  slot: { position: "absolute", height: SLOT_LENGTH, borderRadius: 18, borderWidth: 4 },
  fog: { position: "absolute", left: -8, right: -8, top: 0, ...gradientStyle(`linear-gradient(to bottom, ${c.horizon}, ${c.horizon}00)`) },
  bar: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: c.line },
  beam: { position: "absolute", top: 0 },
  glow: { position: "absolute", top: 0 },
  glowRoad: { position: "absolute", top: 0, left: 0, right: 0, opacity: GLOW },
  glowPad: { position: "absolute", left: 5, height: SLOT_LENGTH, borderRadius: 18, opacity: GLOW_PAD },
  wave: { position: "absolute", top: 0, left: 0, right: 0, height: 60, borderRadius: 30 },
  line: { position: "absolute", left: 0, right: 0, height: 6, backgroundColor: c.line },
  rail: { position: "absolute", top: 0, bottom: 0, width: 6 },
  note: { position: "absolute", borderRadius: 16, borderBottomWidth: 9 },
  shine: { position: "absolute", left: 10, right: 10, top: 6, height: 8, borderRadius: 4, backgroundColor: c.line, opacity: 0.65 },
});
