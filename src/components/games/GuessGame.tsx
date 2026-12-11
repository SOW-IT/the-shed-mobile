import Ionicons from "@expo/vector-icons/Ionicons";
import { ConfirmDialog, Screen } from "@/components/ui";
import { storedValue } from "@/lib/deviceStorage";
import {
  addPlayer,
  addScore,
  answer,
  currentWord,
  DEFAULT_PLAYERS,
  elapsedMs,
  FLASH_MS,
  type GuessClock,
  type GuessPlayer,
  type GuessRound,
  type GuessTilt,
  NAME_MAX,
  nextTurn,
  pauseClock,
  phaseAt,
  PLAYERS_MAX,
  removePlayer,
  renamePlayer,
  restorePlayers,
  resumeClock,
  ROUND_SECONDS,
  roundScore,
  standings,
  startClock,
  startRound,
  turnAfterRemoving,
  wordCount,
  wordLayout,
  wordsUp,
} from "@/lib/games/guess";
import { GUESS_DECKS, guessDeck, type GuessDeckId, isGuessDeckId } from "@/lib/games/guessDecks";
import { newSeed } from "@/lib/games/random";
import { playSound } from "@/lib/sound";
import { fonts, typography, useAppTheme } from "@/theme";
import { requireOptionalNativeModule } from "expo";
import * as Haptics from "expo-haptics";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { AppState, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FocusedStatusBar } from "./FocusedStatusBar";
import { guessColours as c } from "./guessColours";
import { Sideways, useSideways } from "./Sideways";
import { useGuessTilt } from "./useGuessTilt";
import { type BackGuard, useLeaveAsk } from "./useLeaveAsk";

const GOT_SOUND = require("../../../assets/games/guess/got.wav") as number;
const PASS_SOUND = require("../../../assets/games/guess/pass.wav") as number;
const END_SOUND = require("../../../assets/games/guess/end.wav") as number;

const namesStore = storedValue<string[]>({
  key: "guessPlayers",
  initial: DEFAULT_PLAYERS.map((p) => p.name),
  restore: (saved) => restorePlayers(saved)?.map((p) => p.name) ?? null,
  serialize: (names) => JSON.stringify(names),
});

const deckStore = storedValue<GuessDeckId>({
  key: "guessDeck",
  initial: GUESS_DECKS[0].id,
  restore: (saved) => (isGuessDeckId(saved) ? saved : null),
  serialize: (id) => id,
});

const soundStore = storedValue<boolean>({
  key: "guessSounds",
  initial: true,
  restore: (saved) => (saved === "on" ? true : saved === "off" ? false : null),
  serialize: (on) => (on ? "on" : "off"),
});

const useStored = <T,>(store: { subscribe: (fn: () => void) => () => void; get: () => T; set: (value: T) => void }) =>
  [useSyncExternalStore(store.subscribe, store.get, store.get), store.set] as const;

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
const feel = (what: GuessTilt | "end", sound: boolean) => {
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

/** Test builds only: Guess! opened on a still moment, for screenshots. */
type GuessPreview = "play" | "got" | "summary";
export const isGuessPreview = (value: string): value is GuessPreview => value === "play" || value === "got" || value === "summary";

type Stage =
  | { kind: "setup" }
  | { kind: "round"; round: GuessRound; clock: GuessClock; flash: { tilt: GuessTilt; until: number } | null }
  | { kind: "summary"; round: GuessRound; player: number };

const previewStage = (preview: GuessPreview | undefined): Stage => {
  if (!preview) return { kind: "setup" };
  let round = startRound(guessDeck("animals").words, [], 11);
  for (const got of [true, false, true, true]) round = answer(round, got);
  if (preview === "summary") return { kind: "summary", round, player: 0 };
  // Held 18 s into the round, never moving on.
  const clock = { startedAt: 0, pausedAt: 21_000, pausedMs: 0 };
  return { kind: "round", round, clock, flash: preview === "got" ? { tilt: "got", until: Number.POSITIVE_INFINITY } : null };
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

/**
 * Guess!: a party game for a room. One player holds the phone to their
 * forehead, screen out; the others give clues for the word without saying
 * it. Tip the phone down (or tap the right half) when you get it, up (or the
 * left half) to pass. A minute a turn, then the phone goes to the next
 * player. Played without a connection: the decks come with the app.
 */
export const GuessGame = ({
  onExit,
  guard,
  preview,
  seconds = ROUND_SECONDS,
}: {
  onExit: () => void;
  guard?: BackGuard;
  preview?: GuessPreview;
  /** Test builds only: a shorter round, for the checks. */
  seconds?: number;
}) => {
  const [names, setNames] = useStored(namesStore);
  const [deckId, setDeckId] = useStored(deckStore);
  const [sound, setSound] = useStored(soundStore);
  const [players, setPlayers] = useState<GuessPlayer[]>(() => names.map((name) => ({ name, score: 0 })));
  const [turn, setTurn] = useState(0);
  const [used, setUsed] = useState<Record<string, readonly string[]>>({});
  const [stage, setStage] = useState<Stage>(() => previewStage(preview));
  const leaveAsk = useLeaveAsk(guard);
  const frozen = preview !== undefined;

  // Names are kept on the phone for next time; scores are only for now.
  const changePlayers = (next: GuessPlayer[]) => {
    setPlayers(next);
    setNames(next.map((p) => p.name));
  };
  // Taking off a player above the one up next keeps the same person up next.
  const removeAt = (index: number) => {
    const next = removePlayer(players, index);
    if (next.length === players.length) return;
    changePlayers(next);
    setTurn((current) => turnAfterRemoving(current, index, next.length));
  };

  const begin = (player: number) => {
    setTurn(player);
    setStage({ kind: "round", round: startRound(guessDeck(deckId).words, used[deckId] ?? [], newSeed()), clock: startClock(Date.now()), flash: null });
  };

  const finish = (round: GuessRound) => {
    feel("end", sound);
    setPlayers((current) => addScore(current, turn, roundScore(round)));
    setUsed((current) => ({ ...current, [deckId]: [...(current[deckId] ?? []), ...wordsUp(round)] }));
    setStage({ kind: "summary", round, player: turn });
  };

  const scored = players.some((p) => p.score > 0);
  const leave = () => {
    if (stage.kind === "setup") onExit();
    else setStage({ kind: "setup" });
  };

  return (
    <>
      {stage.kind === "round" ? (
        <RoundScreen
          stage={stage}
          seconds={seconds}
          player={players[turn]?.name ?? ""}
          running={!leaveAsk.asking && !frozen}
          sound={sound}
          onStage={setStage}
          onEnd={finish}
          onClose={leaveAsk.ask}
        />
      ) : stage.kind === "summary" ? (
        <Summary
          round={stage.round}
          player={players[stage.player]?.name ?? ""}
          players={players}
          next={players[nextTurn(stage.player, players.length)]?.name ?? ""}
          onNext={() => begin(nextTurn(stage.player, players.length))}
          onSetup={() => {
            setTurn(nextTurn(stage.player, players.length));
            setStage({ kind: "setup" });
          }}
          onBack={leaveAsk.ask}
        />
      ) : (
        <Setup
          players={players}
          turn={turn}
          deckId={deckId}
          sound={sound}
          onPlayers={changePlayers}
          onRemove={removeAt}
          onTurn={setTurn}
          onDeck={setDeckId}
          onSound={setSound}
          onStart={() => begin(turn)}
          onBack={leaveAsk.ask}
        />
      )}
      {/* After the screens, so it draws over the round on the web. */}
      <ConfirmDialog
        visible={leaveAsk.asking}
        title="Are you sure you want to leave?"
        message={
          stage.kind === "round"
            ? "This round ends, and its words won't count."
            : stage.kind === "setup" && scored
              ? "The scores start again when you come back."
              : undefined
        }
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={leave}
        onClose={leaveAsk.stay}
      />
    </>
  );
};

const Setup = ({
  players,
  turn,
  deckId,
  sound,
  onPlayers,
  onRemove,
  onTurn,
  onDeck,
  onSound,
  onStart,
  onBack,
}: {
  players: GuessPlayer[];
  turn: number;
  deckId: GuessDeckId;
  sound: boolean;
  onPlayers: (players: GuessPlayer[]) => void;
  onRemove: (index: number) => void;
  onTurn: (turn: number) => void;
  onDeck: (id: GuessDeckId) => void;
  onSound: (on: boolean) => void;
  onStart: () => void;
  onBack: () => void;
}) => {
  const t = useAppTheme();
  const up = players[turn]?.name ?? players[0]?.name ?? "";
  const insets = useSafeAreaInsets();
  return (
    <Screen
      title="Guess!"
      onBack={onBack}
      maxWidth={560}
      // Start stays at the foot of the screen, so a host never scrolls past the decks to find it.
      footer={
        <View style={[styles.footer, { paddingBottom: insets.bottom + 10, backgroundColor: t.background, borderTopColor: t.separator }]}>
          <Pressable
            onPress={onStart}
            accessibilityRole="button"
            testID="guess-start"
            style={({ pressed }) => [styles.start, { backgroundColor: t.primary }, pressed && styles.pressed]}
          >
            <Text style={[styles.startText, { color: t.onPrimary }]} numberOfLines={1}>
              Start: {up}&apos;s turn
            </Text>
          </Pressable>
        </View>
      }
    >
      <View style={styles.page} testID="guess-setup">
        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={[typography.section, { color: t.text }]}>How to play</Text>
          <Text style={[typography.body, { color: t.muted }]}>
            Hold the phone sideways on your forehead, screen facing out. Everyone else gives clues for the word on it, without saying it.
          </Text>
          <View style={styles.howRow}>
            <Ionicons name="arrow-down-circle" size={20} color={c.got} />
            <Text style={[typography.body, styles.howText, { color: t.text }]}>Got it? Tip the phone down, or tap the right half.</Text>
          </View>
          <View style={styles.howRow}>
            <Ionicons name="arrow-up-circle" size={20} color={c.pass} />
            <Text style={[typography.body, styles.howText, { color: t.text }]}>Stuck? Tip it up to pass, or tap the left half.</Text>
          </View>
          <Text style={[typography.caption, { color: t.muted }]}>A minute a turn, then pass the phone on.</Text>
        </View>

        <Text style={[typography.section, { color: t.text }]} accessibilityRole="header">
          Players
        </Text>
        <View style={styles.list}>
          {players.map((player, i) => (
            <PlayerRow
              // eslint-disable-next-line react/no-array-index-key -- a row is a seat: names change as they're typed
              key={i}
              index={i}
              player={player}
              up={i === turn}
              canRemove={players.length > 1}
              onRename={(name) => onPlayers(renamePlayer(players, i, name))}
              onRemove={() => onRemove(i)}
              onUp={() => onTurn(i)}
            />
          ))}
          {players.length < PLAYERS_MAX ? (
            <Pressable
              onPress={() => onPlayers(addPlayer(players))}
              accessibilityRole="button"
              testID="guess-add-player"
              style={({ pressed }) => [styles.addRow, { borderColor: t.border }, pressed && styles.pressed]}
            >
              <Ionicons name="add" size={20} color={t.primary} />
              <Text style={[styles.addText, { color: t.primary }]}>Add a player</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={[typography.section, { color: t.text }]} accessibilityRole="header">
          Deck
        </Text>
        <View style={styles.decks} accessibilityRole="radiogroup">
          {GUESS_DECKS.map((deck) => {
            const on = deck.id === deckId;
            return (
              <Pressable
                key={deck.id}
                onPress={() => onDeck(deck.id)}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityLabel={`${deck.title}. ${deck.blurb}`}
                testID={`guess-deck-${deck.id}`}
                style={({ pressed }) => [
                  styles.deck,
                  { backgroundColor: on ? c.pick : t.card, borderColor: on ? c.pick : t.border },
                  pressed && !on && styles.pressed,
                ]}
              >
                <Text style={[styles.deckTitle, { color: on ? c.onPick : t.text }]} numberOfLines={1}>
                  {deck.title}
                </Text>
                <Text style={[styles.deckBlurb, { color: on ? c.onPick : t.muted }]} numberOfLines={2}>
                  {deck.blurb}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* The whole row is the switch: a big target, and the knob is drawn. */}
        <Pressable
          onPress={() => onSound(!sound)}
          accessibilityRole="switch"
          aria-checked={sound}
          accessibilityLabel="Sounds"
          testID="guess-sounds"
          style={({ pressed }) => [styles.soundRow, { backgroundColor: t.card, borderColor: t.border }, pressed && styles.pressed]}
        >
          <Ionicons name={sound ? "volume-high-outline" : "volume-mute-outline"} size={20} color={t.text} />
          <Text style={[typography.body, styles.howText, { color: t.text }]}>Sounds</Text>
          <View style={[styles.track, { backgroundColor: sound ? c.pick : t.border }]}>
            <View style={[styles.knob, { backgroundColor: c.onPick }, sound && styles.knobOn]} />
          </View>
        </Pressable>

      </View>
    </Screen>
  );
};

const PlayerRow = ({
  index,
  player,
  up,
  canRemove,
  onRename,
  onRemove,
  onUp,
}: {
  index: number;
  player: GuessPlayer;
  up: boolean;
  canRemove: boolean;
  onRename: (name: string) => void;
  onRemove: () => void;
  onUp: () => void;
}) => {
  const t = useAppTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    if (draft !== null) onRename(draft);
    setDraft(null);
  };
  return (
    <View style={[styles.player, { backgroundColor: t.card, borderColor: up ? c.pick : t.border }]} testID={`guess-player-${index}`}>
      <Pressable
        onPress={onUp}
        accessibilityRole="radio"
        aria-checked={up}
        accessibilityLabel={`${player.name} goes next`}
        testID={`guess-up-${index}`}
        style={styles.upTarget}
      >
        <View style={[styles.upDot, { borderColor: up ? c.pick : t.faint, backgroundColor: up ? c.pick : "transparent" }]}>
          {up ? <Ionicons name="play" size={12} color={c.onPick} /> : null}
        </View>
      </Pressable>
      <TextInput
        value={draft ?? player.name}
        onFocus={() => setDraft(player.name)}
        onChangeText={setDraft}
        onBlur={save}
        onSubmitEditing={save}
        maxLength={NAME_MAX}
        selectTextOnFocus
        returnKeyType="done"
        accessibilityLabel={`Name for player ${index + 1}`}
        testID={`guess-name-${index}`}
        style={[styles.nameInput, { color: t.text }]}
      />
      <Text style={[styles.points, { color: t.text }]} testID={`guess-score-${index}`}>
        {player.score}
      </Text>
      {canRemove ? (
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${player.name}`} testID={`guess-remove-${index}`} style={styles.remove}>
          <Ionicons name="close" size={18} color={t.muted} />
        </Pressable>
      ) : null}
    </View>
  );
};

/** The round, sideways: the count of 3, 2, 1, then the words for a minute. */
const RoundScreen = ({
  stage,
  seconds,
  player,
  running,
  sound,
  onStage,
  onEnd,
  onClose,
}: {
  stage: Extract<Stage, { kind: "round" }>;
  seconds: number;
  player: string;
  running: boolean;
  sound: boolean;
  onStage: (stage: Stage) => void;
  onEnd: (round: GuessRound) => void;
  onClose: () => void;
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
  const end = useEffectEvent(() => onEnd(round));
  useEffect(() => {
    if (ended) end();
  }, [ended]);

  const respond = (tilt: GuessTilt) => {
    if (!playing || flashing || !live) return;
    feel(tilt, sound);
    onStage({ kind: "round", round: answer(round, tilt === "got"), clock, flash: { tilt, until: Date.now() + FLASH_MS } });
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
          <View style={StyleSheet.absoluteFill}>
            <View style={styles.halves}>
              <Pressable style={styles.half} onPress={() => respond("pass")} accessibilityRole="button" accessibilityLabel="Pass" testID="guess-pass" />
              <Pressable style={styles.half} onPress={() => respond("got")} accessibilityRole="button" accessibilityLabel="Got it" testID="guess-got" />
            </View>
          </View>
        ) : null}
        <View style={styles.roundBar} pointerEvents="box-none">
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
        {playing ? (
          <View style={styles.hints} pointerEvents="none">
            <Text style={styles.hint}>‹ Pass: tip up or tap here</Text>
            <Text style={styles.hint}>Got it: tip down or tap here ›</Text>
          </View>
        ) : null}
      </View>
    </Sideways>
  );
};

const Summary = ({
  round,
  player,
  players,
  next,
  onNext,
  onSetup,
  onBack,
}: {
  round: GuessRound;
  player: string;
  players: GuessPlayer[];
  next: string;
  onNext: () => void;
  onSetup: () => void;
  onBack: () => void;
}) => {
  const t = useAppTheme();
  const got = roundScore(round);
  const ranked = standings(players);
  return (
    <Screen title="Guess!" onBack={onBack} maxWidth={560}>
      <View style={styles.page} testID="guess-summary">
        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={[typography.title, { color: t.text }]} testID="guess-summary-title">
            {player} got {wordCount(got)}
          </Text>
          {round.answers.length === 0 ? (
            <Text style={[typography.body, { color: t.muted }]}>No words this time.</Text>
          ) : (
            <View style={styles.answers}>
              {round.answers.map((a, i) => (
                <View
                  // eslint-disable-next-line react/no-array-index-key -- the deck can come round again in a long round
                  key={i}
                  style={styles.answer}
                >
                  <Ionicons name={a.got ? "checkmark-circle" : "arrow-redo-circle"} size={20} color={a.got ? c.got : c.pass} />
                  <Text style={[typography.body, styles.howText, { color: a.got ? t.text : t.muted }]}>{a.word}</Text>
                  {a.got ? null : <Text style={[typography.caption, { color: t.muted }]}>passed</Text>}
                </View>
              ))}
            </View>
          )}
        </View>

        <Text style={[typography.section, { color: t.text }]} accessibilityRole="header">
          Scores
        </Text>
        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]} testID="guess-standings">
          {ranked.map((p, i) => (
            <View
              // eslint-disable-next-line react/no-array-index-key -- two players can share a name
              key={i}
              style={styles.answer}
            >
              <Text style={[styles.rank, { color: t.muted }]}>{i + 1}</Text>
              <Text style={[typography.body, styles.howText, { color: t.text }]} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={[styles.points, { color: t.text }]}>{p.score}</Text>
            </View>
          ))}
        </View>

        <Pressable onPress={onNext} accessibilityRole="button" testID="guess-next" style={({ pressed }) => [styles.start, { backgroundColor: t.primary }, pressed && styles.pressed]}>
          <Text style={[styles.startText, { color: t.onPrimary }]} numberOfLines={1}>
            Next player: {next}
          </Text>
        </Pressable>
        <Pressable onPress={onSetup} accessibilityRole="button" testID="guess-change" style={({ pressed }) => [styles.secondary, { backgroundColor: t.ghost }, pressed && styles.pressed]}>
          <Text style={[styles.secondaryText, { color: t.text }]}>Change players or deck</Text>
        </Pressable>
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  page: { gap: 14, paddingBottom: 24 },
  card: { gap: 10, padding: 16, borderRadius: 20, borderWidth: 1 },
  howRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  howText: { flex: 1 },
  list: { gap: 8 },
  player: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 56, paddingLeft: 4, paddingRight: 4, borderRadius: 16, borderWidth: 1.5 },
  upTarget: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  upDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  nameInput: { flex: 1, minHeight: 44, fontFamily: fonts.display, fontSize: 16, paddingVertical: 10 },
  points: { minWidth: 24, textAlign: "right", fontFamily: fonts.display, fontSize: 17, fontVariant: ["tabular-nums"] },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  addRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 48, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed" },
  addText: { fontFamily: fonts.display, fontSize: 15 },
  decks: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  deck: { flexGrow: 1, flexBasis: "45%", minHeight: 72, gap: 2, padding: 12, borderRadius: 16, borderWidth: 1.5 },
  deckTitle: { fontFamily: fonts.display, fontSize: 16 },
  deckBlurb: { fontSize: 12.5, fontWeight: "600" },
  soundRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1 },
  track: { width: 46, height: 28, borderRadius: 14, padding: 3, justifyContent: "center" },
  knob: { width: 22, height: 22, borderRadius: 11 },
  knobOn: { alignSelf: "flex-end" },
  footer: { width: "100%", maxWidth: 560, alignSelf: "center", paddingTop: 10, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
  start: { minHeight: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  startText: { fontFamily: fonts.display, fontSize: 18 },
  secondary: { minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  secondaryText: { fontFamily: fonts.display, fontSize: 15.5 },
  answers: { gap: 6 },
  answer: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 28 },
  rank: { width: 20, fontFamily: fonts.display, fontSize: 15, fontVariant: ["tabular-nums"] },
  round: { flex: 1 },
  halves: { flex: 1, flexDirection: "row" },
  half: { flex: 1 },
  roundBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 },
  chip: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, minWidth: 44, height: 44, paddingHorizontal: 10, borderRadius: 22, backgroundColor: c.chip },
  scoreChip: { paddingHorizontal: 14 },
  scoreText: { fontFamily: fonts.display, fontSize: 20, color: c.word, fontVariant: ["tabular-nums"] },
  timer: { fontFamily: fonts.display, fontSize: 34, color: c.word, fontVariant: ["tabular-nums"] },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  word: { fontFamily: fonts.display, color: c.word, textAlign: "center", letterSpacing: -0.5 },
  prompt: { fontFamily: fonts.display, fontSize: 24, color: c.hint, textAlign: "center" },
  count: { fontFamily: fonts.display, fontSize: 150, lineHeight: 168, color: c.word, fontVariant: ["tabular-nums"] },
  flash: { fontFamily: fonts.display, fontSize: 96, lineHeight: 110, color: c.word, textAlign: "center" },
  hints: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  hint: { fontSize: 14, fontWeight: "700", color: c.hint },
});
