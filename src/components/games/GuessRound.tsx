import Ionicons from "@expo/vector-icons/Ionicons";
import {
  answer,
  currentWord,
  elapsedMs,
  FLASH_MS,
  type GuessClock,
  type GuessRound,
  type GuessTilt,
  pauseClock,
  phaseAt,
  resumeClock,
  roundScore,
  wordLayout,
} from "@/lib/games/guess";
import { playSound } from "@/lib/sound";
import { Btn, Muted, Row } from "@/components/ui";
import { fonts, typography, useAppTheme } from "@/theme";
import { requireOptionalNativeModule } from "expo";
import * as Haptics from "expo-haptics";
import { useEffect, useEffectEvent, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { FocusedStatusBar } from "./FocusedStatusBar";
import { guessColours as c } from "./guessColours";
import { Sideways, useSideways } from "./Sideways";
import { useGuessTilt } from "./useGuessTilt";

// Guess!'s turn: the phone held sideways on a forehead. Its own file, apart
// from the setup and summary: the screen opens and closes upright and only
// turns here, mid-screen, so it isn't one of the routes that open sideways
// (sidewaysGames.ts).

/** A turn in play: its words, its clock, and the flash after an answer. */
export type RoundStage = { kind: "round"; round: GuessRound; clock: GuessClock; flash: { tilt: GuessTilt; until: number } | null };

const GOT_SOUND = require("../../../assets/games/guess/got.wav") as number;
const PASS_SOUND = require("../../../assets/games/guess/pass.wav") as number;
const END_SOUND = require("../../../assets/games/guess/end.wav") as number;

// expo-keep-awake's native module, which comes with expo itself: a round has
// no touches for a minute, longer than the shortest auto-lock. Asked for
// directly, so a build without it simply lets the screen sleep.
type KeepAwake = { activate: (tag: string) => Promise<void>; deactivate: (tag: string) => Promise<void> };
const keepAwake = Platform.OS === "web" ? null : requireOptionalNativeModule<KeepAwake>("ExpoKeepAwake");

const useKeepAwake = (on: boolean) => {
  useEffect(() => {
    if (!on || !keepAwake) return;
    keepAwake.activate("guess").catch(() => undefined);
    return () => void keepAwake.deactivate("guess").catch(() => undefined);
  }, [on]);
};

/** The haptic tick and the sound for an answer, or the round's end. */
export const feel = (what: GuessTilt | "end", sound: boolean) => {
  void playSound(what === "got" ? GOT_SOUND : what === "pass" ? PASS_SOUND : END_SOUND, { always: sound });
  if (Platform.OS === "web") return;
  const done =
    what === "got"
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : what === "pass"
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  done.catch(() => undefined);
};

/** A tick while `on`, for the round's clock and the flash, and a way to bring it up to date at once. */
const useNow = (on: boolean) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [on]);
  return [now, setNow] as const;
};

/** Whether the app is in front: a call or a trip to the home screen stops the turn's clock. */
const useInFront = () => {
  const [inFront, setInFront] = useState(AppState.currentState === "active");
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setInFront(state === "active"));
    return () => subscription.remove();
  }, []);
  return inFront;
};

/** The round, sideways: the count of 3, 2, 1, then the words for a minute. */
export const RoundScreen = ({
  stage,
  seconds,
  player,
  running,
  sound,
  onStage,
  onEnd,
  onClose,
  asking,
  onStay,
  onLeave,
}: {
  stage: RoundStage;
  seconds: number;
  player: string;
  running: boolean;
  sound: boolean;
  onStage: (stage: RoundStage) => void;
  onEnd: () => void;
  onClose: () => void;
  /** The leave question, drawn over the turn while it's asked. */
  asking: boolean;
  onStay: () => void;
  onLeave: () => void;
}) => {
  const { turned, insets, screen } = useSideways(true);
  useKeepAwake(true);
  const inFront = useInFront();
  const live = running && inFront;
  const [now, setNow] = useNow(live);
  const { round, clock, flash } = stage;
  const phase = phaseAt(elapsedMs(clock, now), seconds);
  const playing = phase.kind === "playing";
  const flashing = flash !== null && now < flash.until;
  // The clock stops while the leave question is up, and goes on after.
  const paused = clock.pausedAt !== null;
  useEffect(() => {
    if (live === !paused) return;
    const at = Date.now();
    onStage({ ...stage, clock: live ? resumeClock(clock, at) : pauseClock(clock, at) });
    // The tick catches up in the same render, so the clock never reads the time from before the pause.
    setNow(at);
  }, [live, paused, stage, clock, onStage, setNow]);
  const ended = phase.kind === "over" && live;
  const end = useEffectEvent(onEnd);
  useEffect(() => {
    if (ended) end();
  }, [ended]);

  const respond = (tilt: GuessTilt) => {
    // The clock as it is now, not at the last tick: an answer just after time's up doesn't count.
    const at = Date.now();
    if (phaseAt(elapsedMs(clock, at), seconds).kind !== "playing" || flashing || !live) return;
    feel(tilt, sound);
    onStage({ kind: "round", round: answer(round, tilt === "got"), clock, flash: { tilt, until: at + FLASH_MS } });
  };
  useGuessTilt(playing && live, respond);
  const keyed = useEffectEvent(respond);
  // On the web, the arrow keys: left or up to pass, right or down for got it.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") keyed("pass");
      else if (event.key === "ArrowRight" || event.key === "ArrowDown") keyed("got");
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const width = turned ? screen.height : screen.width;
  const height = turned ? screen.width : screen.height;
  const pad = { top: (insets?.top ?? 0) + 12, right: (insets?.right ?? 0) + 16, bottom: (insets?.bottom ?? 0) + 12, left: (insets?.left ?? 0) + 16 };
  const word = currentWord(round);
  // The room between the bar and the hints, less a little either side.
  const layout = wordLayout(word, width - pad.left - pad.right - 24, height - pad.top - pad.bottom - 96);
  const background = flashing ? (flash.tilt === "got" ? c.got : c.pass) : c.play;
  return (
    <Sideways turned={turned}>
      <FocusedStatusBar hidden />
      <View style={[styles.round, { backgroundColor: background, paddingTop: pad.top, paddingRight: pad.right, paddingBottom: pad.bottom, paddingLeft: pad.left }]} testID="guess-round">
        {playing ? (
          // The halves start under the bar: over it, on an iPhone, the left half took the close button's taps as passes.
          <View style={[StyleSheet.absoluteFill, { top: pad.top + BAR_HEIGHT }]}>
            <View style={styles.halves}>
              {/* Each half holds its own hint, along the bottom. */}
              <Pressable
                style={[styles.half, { paddingLeft: pad.left, paddingBottom: pad.bottom }]}
                onPress={() => respond("pass")}
                accessibilityRole="button"
                accessibilityLabel="Pass"
                testID="guess-pass"
              >
                <Text style={styles.hint}>‹ Pass: tip up or tap here</Text>
              </Pressable>
              <Pressable
                style={[styles.half, styles.halfRight, { paddingRight: pad.right, paddingBottom: pad.bottom }]}
                onPress={() => respond("got")}
                accessibilityRole="button"
                accessibilityLabel="Got it"
                testID="guess-got"
              >
                <Text style={styles.hint}>Got it: tip down or tap here ›</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        <View style={styles.roundBar}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Go back" testID="guess-close" hitSlop={10} style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
            <Ionicons name="close" size={22} color={c.word} />
          </Pressable>
          {playing ? (
            <Text style={styles.timer} testID="guess-timer">
              {phase.secondsLeft}
            </Text>
          ) : null}
          <View style={[styles.chip, styles.scoreChip]}>
            <Ionicons name="checkmark" size={18} color={c.word} />
            <Text style={styles.scoreText} testID="guess-round-score">
              {roundScore(round)}
            </Text>
          </View>
        </View>
        <View style={styles.middle} pointerEvents="none">
          {phase.kind === "countdown" ? (
            <>
              <Text style={styles.prompt}>{player}, put it on your forehead</Text>
              <Text style={styles.count} testID="guess-countdown">
                {phase.count}
              </Text>
              <Text style={styles.prompt}>Screen facing out</Text>
            </>
          ) : flashing ? (
            <Text style={styles.flash} testID={flash.tilt === "got" ? "guess-flash-got" : "guess-flash-pass"}>
              {flash.tilt === "got" ? "Got it!" : "Pass"}
            </Text>
          ) : playing ? (
            <Text
              style={[styles.word, { fontSize: layout.fontSize, lineHeight: Math.round(layout.fontSize * 1.12) }]}
              testID="guess-word"
              accessibilityLiveRegion="polite"
            >
              {layout.lines.join("\n")}
            </Text>
          ) : (
            <Text style={styles.flash}>Time&apos;s up!</Text>
          )}
        </View>
        {/* The hints' line, kept clear under the word. */}
        <View style={styles.hintSpace} />
      </View>
      {asking ? <LeaveQuestion onStay={onStay} onLeave={onLeave} /> : null}
    </Sideways>
  );
};

/**
 * "Are you sure you want to leave?" over the turn, drawn in place as the
 * sideways arcade games' is (LeaveGameDialog): a modal is a window of its
 * own, upright, and on an iPhone it didn't show over the turn at all.
 */
const LeaveQuestion = ({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) => {
  const t = useAppTheme();
  return (
    <View style={[StyleSheet.absoluteFill, styles.askScreen]} accessibilityViewIsModal>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]} onPress={onStay} accessibilityLabel="Stay" />
      <View style={[styles.askCard, { backgroundColor: t.card }]} accessibilityRole="alert" testID="guess-leave-question">
        <Text style={[typography.headline, { color: t.text }]}>Are you sure you want to leave?</Text>
        <Muted>This round ends, and its words won&apos;t count.</Muted>
        <Row spread>
          <Btn title="Stay" variant="ghost" onPress={onStay} />
          <Btn title="Leave" variant="danger" onPress={onLeave} />
        </Row>
      </View>
    </View>
  );
};

/** The bar along the top: the close button, the seconds left and the score. */
const BAR_HEIGHT = 44;

const styles = StyleSheet.create({
  askScreen: { alignItems: "center", justifyContent: "center", padding: 20, zIndex: 20 },
  askCard: { width: "100%", maxWidth: 420, borderRadius: 24, padding: 20, gap: 12 },
  pressed: { opacity: 0.75 },
  round: { flex: 1 },
  halves: { flex: 1, flexDirection: "row" },
  half: { flex: 1, justifyContent: "flex-end", alignItems: "flex-start" },
  halfRight: { alignItems: "flex-end" },
  hintSpace: { height: 20 },
  roundBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: BAR_HEIGHT },
  chip: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, minWidth: 44, height: 44, paddingHorizontal: 10, borderRadius: 22, backgroundColor: c.chip },
  scoreChip: { paddingHorizontal: 14 },
  scoreText: { fontFamily: fonts.display, fontSize: 20, color: c.word, fontVariant: ["tabular-nums"] },
  timer: { fontFamily: fonts.display, fontSize: 34, color: c.word, fontVariant: ["tabular-nums"] },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  word: { fontFamily: fonts.display, color: c.word, textAlign: "center", letterSpacing: -0.5 },
  prompt: { fontFamily: fonts.display, fontSize: 24, color: c.hint, textAlign: "center" },
  count: { fontFamily: fonts.display, fontSize: 150, lineHeight: 168, color: c.word, fontVariant: ["tabular-nums"] },
  flash: { fontFamily: fonts.display, fontSize: 96, lineHeight: 110, color: c.word, textAlign: "center" },
  hint: { fontSize: 14, fontWeight: "700", color: c.hint },
});
