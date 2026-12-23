import { useBoardReach } from "@/components/games/boardReach";
import { gradientStyle } from "@/components/ui/gradient";
import { GOOD, markLine, notesInView, PERFECT, songOf, type BeatState } from "@/lib/games/beat";
import { barsInView, comboTier, easeOut, milestoneOf, progressOf, roadFor, sparksAt, starsAt, type Road } from "@/lib/games/beatRoad";
import { BEAT } from "@/lib/games/beatTuning";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import { memo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { NO_TOUCH_ACTIONS, onTouchDown } from "./beatTouch";

const c = worldColours.beat;
const LANES = Array.from({ length: BEAT.lanes }, (_, lane) => lane);
export const LANE_KEYS = ["d", "f", "j", "k"] as const;
const NOTE_LENGTH = 50;
const SLOT_LENGTH = 60;
const NOTE_INSET = 8;
const LINE_UP = 128;
const ROAD_TOP = 112;
const FADE_IN = 0.12;
const FLASH_SECONDS = 0.22;
const RING_SECONDS = 0.38;
const SPARK_SECONDS = 0.5;
const BEAM_SECONDS = 0.32;
const WAVE_SECONDS = 0.8;
const POP_SECONDS = 0.18;
const STARS = 16;
const RING = 84;
const GLOW = 190;
const CORE = 72;
const softly = (colour: string) => gradientStyle(`radial-gradient(circle at center, ${colour} 0%, ${colour}88 25%, ${colour}00 70%)`);
const TIER_COLOURS = [c.text, c.good, c.perfect, c.miss] as const;

export type Pressed = readonly (number | null)[];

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

export const BeatStage = ({
  state,
  width,
  height,
  pressed,
  onLane,
}: {
  state: BeatState;
  width: number;
  height: number;
  pressed: Pressed;
  onLane: ((lane: number, at: number) => void) | null;
}) => {
  const reach = useBoardReach();
  const calm = useReducedMotion();
  const song = songOf(state.song);
  const { time } = state;
  const laneWidth = width / BEAT.lanes;
  const lineY = height - LINE_UP;
  const road = roadFor(lineY - ROAD_TOP, LINE_UP + reach.bottom);
  const line = markLine(state);
  const markPop = state.last ? progressOf(time, state.last.at, POP_SECONDS) : null;
  const pulse = time > 0 ? 1 - (((time * song.bpm) / 60) % 1) : 0;
  const tier = comboTier(state.combo);
  const milestone = milestoneOf(state);
  const wave = milestone ? progressOf(time, milestone.at, WAVE_SECONDS) : null;
  const markColour = line === "Perfect" ? c.perfect : line === "Good" ? c.good : c.miss;
  const placed = (along: number, size: number) => road.length * along - size / 2;
  return (
    <View testID="beat-board" style={{ width, height }}>
      <View pointerEvents="none" style={[styles.scene, { left: -reach.left, right: -reach.right, top: 0, bottom: -reach.bottom }]}>
        <View style={[styles.skyGlow, { opacity: 0.5 + tier * 0.12 + pulse * 0.12 }]} />
        {starsAt(STARS, calm ? 0 : time, width + reach.left + reach.right, height).map((star) => (
          <View key={star.id} style={[styles.star, { left: star.x, top: star.y, width: star.size, height: star.size, borderRadius: star.size, opacity: star.shine }]} />
        ))}
        <View
          style={[
            styles.road,
            {
              left: reach.left,
              width,
              top: lineY - road.length,
              height: road.length + road.near,
              transformOrigin: `50% ${road.length}px`,
              transform: [{ perspective: road.perspective }, { rotateX: road.tilt }],
            },
          ]}
        >
          <Floor road={road} laneWidth={laneWidth} />
          {barsInView(time, song.bpm, BEAT.fall).map((bar) => (
            <View key={bar.beat} style={[styles.bar, { height: bar.strong ? 6 : 3, opacity: (bar.strong ? 0.34 : 0.14) * bar.along, transform: [{ translateY: placed(bar.along, 4) }] }]} />
          ))}
          {LANES.map((lane) => {
            const at = pressed[lane];
            const touch = at === null ? null : progressOf(time, at, FLASH_SECONDS);
            const strike = state.struck.findLast((one) => one.lane === lane);
            const beam = strike ? progressOf(time, strike.at, BEAM_SECONDS) : null;
            const shine = Math.max(touch === null ? 0 : (1 - touch) * 0.45, beam === null ? 0 : (1 - beam) * (strike?.mark === PERFECT ? 0.9 : 0.6));
            if (shine <= 0) return null;
            const colour = strike && beam !== null && strike.mark !== PERFECT && strike.mark !== GOOD ? c.miss : c.lanes[lane];
            return (
              <View
                key={lane}
                style={[styles.beam, { left: lane * laneWidth, width: laneWidth, height: road.length, opacity: shine }, gradientStyle(`linear-gradient(to top, ${colour}, ${colour}00 75%)`)]}
              />
            );
          })}
          {wave !== null && !calm ? (
            <View style={[styles.wave, { opacity: 1 - wave, transform: [{ translateY: placed(1 - easeOut(wave), 60) }], backgroundColor: TIER_COLOURS[tier] }]} />
          ) : null}
          <View testID="beat-line" style={[styles.line, { top: road.length - 3, opacity: 0.55 + pulse * 0.45 }]} />
          {notesInView(state).map((note) => (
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
      </View>
      {LANES.map((lane) => (
        <View
          key={lane}
          testID={`beat-lane-${lane}`}
          accessibilityLabel={`Lane ${lane + 1}`}
          {...(onLane ? onTouchDown((stamp) => onLane(lane, stamp)) : null)}
          style={[styles.touch, NO_TOUCH_ACTIONS, { left: lane * laneWidth, width: laneWidth, bottom: -reach.bottom }]}
        />
      ))}
      {Platform.OS === "web"
        ? LANES.map((lane) => (
            <Text key={lane} style={[styles.key, { left: lane * laneWidth, width: laneWidth, top: lineY + 40, color: c.lanes[lane] }]}>
              {LANE_KEYS[lane].toUpperCase()}
            </Text>
          ))
        : null}
      {state.struck
        .filter((one) => (one.mark === PERFECT || one.mark === GOOD) && progressOf(time, one.at, SPARK_SECONDS) !== null)
        .map((one) => (
          <Burst key={`${one.lane}-${one.at}`} lane={one.lane} x={(one.lane + 0.5) * laneWidth} y={lineY} time={time} at={one.at} perfect={one.mark === PERFECT} calm={calm} />
        ))}
      <Combo state={state} calm={calm} />
      <View style={styles.progress} pointerEvents="none">
        <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(1, time / song.seconds)) * 100}%` }]} />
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
  star: { position: "absolute", backgroundColor: c.text },
  road: { position: "absolute" },
  lane: { position: "absolute", top: 0, bottom: 0, borderLeftWidth: 1.5, borderRightWidth: 1.5, borderColor: c.laneEdge },
  slot: { position: "absolute", height: SLOT_LENGTH, borderRadius: 18, borderWidth: 4 },
  fog: { position: "absolute", left: -8, right: -8, top: 0, ...gradientStyle(`linear-gradient(to bottom, ${c.horizon}, ${c.horizon}00)`) },
  bar: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: c.line },
  beam: { position: "absolute", top: 0 },
  wave: { position: "absolute", top: 0, left: 0, right: 0, height: 60, borderRadius: 30 },
  line: { position: "absolute", left: 0, right: 0, height: 6, backgroundColor: c.line },
  rail: { position: "absolute", top: 0, bottom: 0, width: 6 },
  note: { position: "absolute", top: 0, height: NOTE_LENGTH, borderRadius: 16, borderBottomWidth: 9 },
  shine: { position: "absolute", left: 10, right: 10, top: 6, height: 8, borderRadius: 4, backgroundColor: c.line, opacity: 0.65 },
  touch: { position: "absolute", top: 0 },
  key: { position: "absolute", fontFamily: fonts.display, fontSize: 18, textAlign: "center", pointerEvents: "none" },
  burst: { position: "absolute", width: 0, height: 0 },
  glow: { position: "absolute", left: -GLOW / 2, top: -GLOW / 2, width: GLOW, height: GLOW },
  core: { position: "absolute", left: -CORE, top: -CORE / 2, width: CORE * 2, height: CORE, ...gradientStyle(`radial-gradient(ellipse at center, ${c.line} 0%, ${c.line}99 25%, ${c.line}00 70%)`) },
  ring: { position: "absolute", left: -RING / 2, top: -RING / 2, width: RING, height: RING, borderRadius: RING / 2, borderWidth: 5 },
  spark: { position: "absolute", left: -8, top: -2.5, width: 16, height: 5, borderRadius: 3 },
  progress: { position: "absolute", left: 12, right: 12, top: 4, height: 5, borderRadius: 3, backgroundColor: c.laneEdge, overflow: "hidden" },
  progressFill: { height: 5, backgroundColor: c.perfect },
  words: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  combo: { position: "absolute", left: 0, right: 0, top: 14, alignItems: "center" },
  comboCount: { fontFamily: fonts.display, fontSize: 58, lineHeight: 64, textShadowRadius: 14, textShadowOffset: { width: 0, height: 0 }, paddingHorizontal: 20 },
  comboLabel: { fontFamily: fonts.display, fontSize: 14, letterSpacing: 3, color: c.muted, marginTop: -4 },
  mark: { fontFamily: fonts.display, fontSize: 34, lineHeight: 42, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 }, paddingHorizontal: 20 },
});
