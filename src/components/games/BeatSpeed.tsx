import { Btn } from "@/components/ui";
import { autoPlay, newBeat, songOf, type BeatState } from "@/lib/games/beat";
import { fallAt, roadFor, speedLabel } from "@/lib/games/beatRoad";
import { resetBeatSpeed, stepBeatSpeed, useBeatSpeed } from "@/lib/games/beatSpeed";
import { BEAT } from "@/lib/games/beatTuning";
import { fonts, radius, spacing } from "@/theme";
import { worldColours } from "@/worldColours";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { BeatSongId } from "../../../shared/games";
import { BeatCover } from "./BeatCover";
import { BeatRoad } from "./BeatRoad";
import { useGameLoop } from "./useGameLoop";
import { useForeground } from "./usePlayingNow";

const c = worldColours.beat;
const FROM = 8;
const SIZE = { width: 390, height: 560 };
const SHRINK = 0.5;
const BELOW = 80;
const ROAD = roadFor(460, BELOW);
const button = { bg: c.rowPressed, text: c.text, onDark: true };

const demoAt = (state: BeatState, time: number): BeatState => autoPlay(state, time, Infinity);
const demoOf = (song: BeatSongId): BeatState => demoAt(newBeat(song), FROM);

const SmallRoad = ({ song, speed }: { song: BeatSongId; speed: number }) => {
  const calm = useReducedMotion();
  const [state, setState] = useState(() => demoOf(song));
  useGameLoop(useForeground(), (dt) => setState((now) => (now.over ? demoOf(song) : demoAt(now, now.time + dt))));
  const pulse = calm ? 0 : 1 - (((state.time * songOf(song).bpm) / 60) % 1);
  return (
    <View style={styles.window} testID="beat-speed-road" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.board}>
        <BeatRoad state={state} road={ROAD} width={SIZE.width} left={0} lineY={SIZE.height - BELOW} fall={fallAt(speed)} pulse={pulse} calm={calm} />
      </View>
    </View>
  );
};

export const BeatSpeed = ({ song, onDone }: { song: BeatSongId; onDone: () => void }) => {
  const speed = useBeatSpeed();
  const words = `Speed ${speedLabel(speed)}`;
  const said = useRef(words);
  useEffect(() => {
    if (said.current === words) return;
    said.current = words;
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(words);
  }, [words]);
  return (
    <BeatCover title="Speed" testID="beat-speed" onDone={onDone}>
      <SmallRoad song={song} speed={speed} />
      <View style={styles.panel}>
        <Text style={styles.value} testID="beat-speed-value" accessibilityLiveRegion="polite">
          {words}
        </Text>
        <View style={styles.buttons}>
          <View testID="beat-speed-slower">
            <Btn title="Slower" tint={button} disabled={speed <= BEAT.slowest} onPress={() => void stepBeatSpeed(-1)} />
          </View>
          <View testID="beat-speed-faster">
            <Btn title="Faster" tint={button} disabled={speed >= BEAT.fastest} onPress={() => void stepBeatSpeed(1)} />
          </View>
          <View testID="beat-speed-reset">
            <Btn title="Reset" tint={button} disabled={speed === 1} onPress={() => void resetBeatSpeed()} />
          </View>
        </View>
      </View>
    </BeatCover>
  );
};

const styles = StyleSheet.create({
  window: { alignSelf: "center", width: SIZE.width * SHRINK, height: SIZE.height * SHRINK, borderRadius: radius.lg, overflow: "hidden", backgroundColor: c.horizon },
  board: { ...SIZE, transformOrigin: "0% 0%", transform: [{ scale: SHRINK }] },
  panel: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: c.panel },
  value: { fontFamily: fonts.display, fontSize: 32, lineHeight: 38, color: c.text, textAlign: "center", fontVariant: ["tabular-nums"] },
  buttons: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm },
});
