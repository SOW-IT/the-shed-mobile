import { Btn, hapticSelect } from "@/components/ui";
import { audioOut } from "@/lib/audioOut";
import { CLICK } from "@/lib/games/beatCharts";
import { tappedAt } from "@/lib/games/beatLanes";
import { keepBeatOffset, saveBeatOffset, useBeatOffset } from "@/lib/games/beatOffset";
import { clampOffset, lateBy, measure, offsetLabel, OFFSET_STEP_MS, TAPS_ASKED } from "@/lib/games/beatTiming";
import { createSongPlayer, type SongPlayer } from "@/lib/games/songPlayer";
import { groupGain } from "@/lib/soundMix";
import { soundSettingsStore, useSoundSettings } from "@/lib/soundSettings";
import { fonts, radius, spacing, typography } from "@/theme";
import { worldColours } from "@/worldColours";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NO_TOUCH_ACTIONS, onTouchDown } from "./beatTouch";
import { useGameLoop, useWebKeys } from "./useGameLoop";
import { useForeground } from "./usePlayingNow";

const c = worldColours.beat;
const CLICK_TRACK = require("../../../assets/games/beat/click.m4a") as number;
const CLICKS_END = CLICK.first + CLICK.interval * CLICK.count - 0.1;
const FLASH_SECONDS = 0.12;

type Round = "idle" | "tapping" | "measured" | "uneven" | "unsaved";

const NOTES: Record<Round, string> = {
  idle: "Notes too early or too late for the music? Play the beat, close your eyes and tap along with what you hear.",
  tapping: "Tap along with the beat.",
  measured: "Saved. The notes now land when you hear them.",
  uneven: "Those taps were too uneven to use, so nothing changed. Try once more.",
  unsaved: "That couldn't be saved on this device, so nothing changed. Try once more.",
};

const TapPad = ({ left, lit, onTap }: { left: number; lit: boolean; onTap: (stamp: number) => void }) => (
  <View
    testID="beat-timing-pad"
    accessibilityRole="button"
    accessibilityLabel="Tap with the beat"
    {...onTouchDown(onTap)}
    style={[styles.pad, NO_TOUCH_ACTIONS, lit && styles.padLit]}
  >
    <Text style={styles.count} testID="beat-timing-count">
      {left}
    </Text>
    <Text style={styles.padText}>{left === 1 ? "tap to go" : "taps to go"}</Text>
  </View>
);

export const BeatTiming = ({ onDone }: { onDone: () => void }) => {
  const insets = useSafeAreaInsets();
  const inFront = useForeground();
  const offset = useBeatOffset();
  const muted = groupGain(useSoundSettings(), "music") === 0;
  const [round, setRound] = useState<Round>("idle");
  const [taps, setTaps] = useState<readonly number[]>([]);
  const [flash, setFlash] = useState(false);
  const player = useRef<SongPlayer | null>(null);
  const tapping = round === "tapping" && inFront;

  useEffect(() => () => player.current?.stop(), []);

  useEffect(() => {
    if (!tapping) return;
    player.current?.begin(0, performance.now());
    return () => player.current?.pause(performance.now());
  }, [tapping]);

  useGameLoop(tapping, () => {
    const playing = player.current;
    if (!playing) return;
    const now = performance.now();
    const at = playing.tick(now);
    if (at >= CLICKS_END) playing.begin(0, now);
    const since = (at - CLICK.first) % CLICK.interval;
    setFlash((muted || playing.silent()) && since >= 0 && since < FLASH_SECONDS);
  });

  const listen = () => {
    player.current ??= createSongPlayer(() => audioOut.loadTrack(CLICK_TRACK, groupGain(soundSettingsStore.get(), "music")));
    setTaps([]);
    setRound("tapping");
  };

  const tap = (stamp: number) => {
    if (!tapping || !player.current) return;
    const late = lateBy(player.current.at(stamp));
    if (late === null) return;
    hapticSelect();
    const next = [...taps, late];
    setTaps(next);
    if (next.length < TAPS_ASKED) return;
    const measured = measure(next);
    if (!measured?.steady) return setRound("uneven");
    void keepBeatOffset(measured.offsetMs).then((kept) => setRound(kept ? "measured" : "unsaved"));
  };

  const nudge = (by: number) => void saveBeatOffset(clampOffset(offset + by));

  useWebKeys((key, down, event) => {
    if (!down || event.repeat) return;
    if (key === "Escape") return onDone();
    if (key === " " && round === "tapping") {
      event.preventDefault();
      const at = tappedAt(event.timeStamp, performance.now());
      if (at !== null) tap(at);
    }
  });

  return (
    <View style={[StyleSheet.absoluteFill, styles.screen]} testID="beat-timing" accessibilityViewIsModal>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}>
        <Text style={styles.title} accessibilityRole="header">
          Timing
        </Text>
        <Text style={styles.body} testID="beat-timing-note">
          {round === "tapping" && muted ? "Music is off, so tap each time the pad lights up." : NOTES[round]}
        </Text>
        {round === "tapping" ? (
          <TapPad left={TAPS_ASKED - taps.length} lit={flash} onTap={tap} />
        ) : (
          <View testID="beat-timing-listen">
            <Btn title={round === "idle" ? "Play the beat" : "Measure again"} icon="musical-notes-outline" tint={{ bg: c.perfect, text: c.sky, onDark: false }} onPress={listen} />
          </View>
        )}
        <View style={styles.panel}>
          <Text style={styles.offset} testID="beat-timing-offset">
            {offsetLabel(offset)}
          </Text>
          <Text style={styles.body}>{offset > 0 ? "Notes land later, for sound that reaches you late." : offset < 0 ? "Notes land earlier." : "No change to the notes."}</Text>
          <View style={styles.nudges}>
            <View testID="beat-timing-less">
              <Btn title={`− ${OFFSET_STEP_MS} ms`} tint={{ bg: c.rowPressed, text: c.text, onDark: true }} onPress={() => nudge(-OFFSET_STEP_MS)} />
            </View>
            <View testID="beat-timing-more">
              <Btn title={`+ ${OFFSET_STEP_MS} ms`} tint={{ bg: c.rowPressed, text: c.text, onDark: true }} onPress={() => nudge(OFFSET_STEP_MS)} />
            </View>
            <View testID="beat-timing-reset">
              <Btn title="Reset" tint={{ bg: c.rowPressed, text: c.text, onDark: true }} disabled={offset === 0} onPress={() => void saveBeatOffset(0)} />
            </View>
          </View>
        </View>
        <View testID="beat-timing-done">
          <Btn title="Done" icon="checkmark" tint={c.goBack} onPress={onDone} />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { backgroundColor: c.sky, zIndex: 30 },
  page: { flexGrow: 1, width: "100%", maxWidth: 420, alignSelf: "center", justifyContent: "center", gap: spacing.lg, paddingHorizontal: spacing.xl },
  title: { ...typography.title, color: c.text, textAlign: "center" },
  body: { ...typography.body, color: c.muted, textAlign: "center" },
  pad: { height: 220, borderRadius: radius.xl, borderWidth: 4, borderColor: c.lanes[2], backgroundColor: c.panel, alignItems: "center", justifyContent: "center" },
  padLit: { backgroundColor: c.lanesDark[2] },
  count: { fontFamily: fonts.display, fontSize: 64, lineHeight: 72, color: c.text },
  padText: { ...typography.headline, color: c.muted },
  panel: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: c.panel },
  offset: { fontFamily: fonts.display, fontSize: 36, lineHeight: 42, color: c.text, textAlign: "center", fontVariant: ["tabular-nums"] },
  nudges: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm },
});
