import Ionicons from "@expo/vector-icons/Ionicons";
import { ConfirmDialog, Screen } from "@/components/ui";
import { storedValue } from "@/lib/deviceStorage";
import {
  addPlayer,
  addScore,
  answer,
  DEFAULT_PLAYERS,
  type GuessPlayer,
  type GuessRound,
  NAME_MAX,
  nextTurn,
  PLAYERS_MAX,
  removePlayer,
  renamePlayer,
  restoreGuessSitting,
  restorePlayers,
  ROUND_SECONDS,
  roundScore,
  standings,
  startClock,
  startRound,
  turnAfterRemoving,
  wordCount,
  wordsUp,
} from "@/lib/games/guess";
import { GUESS_DECKS, guessDeck } from "@/lib/games/guessDecks";
import { useAddedDecks, useMyDecks } from "@/lib/games/guessDeckStore";
import { type DeckChoice, deckChoices, fallbackNote, playableChoice } from "@/lib/games/guessLibrary";
import { useSharedDeckSync } from "./useSharedDeckSync";
import { newSeed } from "@/lib/games/random";
import { fonts, typography, useAppTheme } from "@/theme";
import { useRouter } from "expo-router";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { guessColours as c } from "./guessColours";
import { RoundScreen, type RoundStage } from "./GuessRound";
import { feel, partySoundStore } from "./partyFeel";
import { type BackGuard, useLeaveAsk } from "./useLeaveAsk";
import { useRestartHold } from "@/hooks/useRestartHold";
import { dropKept, readKept } from "@/lib/games/keptGameStore";
import { useKeepGame } from "./useKeptGame";
import { UpdateWaitingNote } from "./UpdateWaitingNote";


const namesStore = storedValue<string[]>({
  key: "guessPlayers",
  initial: DEFAULT_PLAYERS.map((p) => p.name),
  restore: (saved) => restorePlayers(saved)?.map((p) => p.name) ?? null,
  serialize: (names) => JSON.stringify(names),
});

// A built-in deck's id, or one of your own (guessLibrary): one that's gone plays the first deck.
const deckStore = storedValue<string>({
  key: "guessDeck",
  initial: GUESS_DECKS[0].id,
  restore: (saved) => (saved.length > 0 ? saved : null),
  serialize: (id) => id,
});

const useStored = <T,>(store: { subscribe: (fn: () => void) => () => void; get: () => T; set: (value: T) => void }) =>
  [useSyncExternalStore(store.subscribe, store.get, store.get), store.set] as const;


/** Test builds only: Guess! opened on a still moment, for screenshots. */
type GuessPreview = "play" | "got" | "summary";
export const isGuessPreview = (value: string): value is GuessPreview => value === "play" || value === "got" || value === "summary";

type Stage = { kind: "setup" } | RoundStage | { kind: "summary"; round: GuessRound; player: number };

const previewStage = (preview: GuessPreview | undefined): Stage => {
  if (!preview) return { kind: "setup" };
  let round = startRound(guessDeck("animals").words, [], 11);
  for (const got of [true, false, true, true]) round = answer(round, got);
  if (preview === "summary") return { kind: "summary", round, player: 0 };
  // Held 18 s into the round, never moving on.
  const clock = { startedAt: 0, pausedAt: 21_000, pausedMs: 0 };
  return { kind: "round", round, clock, flash: preview === "got" ? { tilt: "got", until: Number.POSITIVE_INFINITY } : null };
};


const keptSitting = () => {
  const kept = readKept("guess");
  const sitting = restoreGuessSitting(kept, Date.now());
  if (kept && !sitting) dropKept("guess");
  return sitting;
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
  const [myDecks] = useMyDecks();
  const [addedDecks] = useAddedDecks();
  const choices = useMemo(() => deckChoices(myDecks, addedDecks), [myDecks, addedDecks]);
  const deck = playableChoice(deckId, choices);
  const [sound, setSound] = useStored(partySoundStore);
  // The saved names until this sitting changes them or plays a turn: on a cold
  // launch they arrive a moment after the first render.
  // Or the sitting the app last closed in, carried on (a turn opens paused, on the leave question).
  const [kept] = useState(() => (preview ? null : keptSitting()));
  const [sitting, setPlayers] = useState<GuessPlayer[] | null>(kept?.players ?? null);
  const players = sitting ?? names.map((name) => ({ name, score: 0 }));
  const [turn, setTurn] = useState(kept?.turn ?? 0);
  const [used, setUsed] = useState<Record<string, readonly string[]>>(kept?.used ?? {});
  const [stage, setStage] = useState<Stage>(() => kept?.stage ?? previewStage(preview));
  const leaveAsk = useLeaveAsk(guard, kept?.stage.kind === "round");
  const frozen = preview !== undefined;
  // An update waits for Guess! to be left; a sitting with something to lose
  // (a turn, or scores) is kept on the phone meanwhile.
  useRestartHold(true, { game: true });
  // Played at all: a score, a turn gone by (even one scoring nothing), or words seen.
  const playedSoFar = sitting !== null && (sitting.some((p) => p.score > 0) || turn > 0 || Object.values(used).some((words) => words.length > 0));
  const keep = useMemo(
    () => (sitting !== null && (stage.kind !== "setup" || playedSoFar) ? { players: sitting, turn, used, stage } : null),
    [sitting, stage, playedSoFar, turn, used]
  );
  // A turn's clock runs between answers: kept as it goes, a turn carried on after a crash gets no time back.
  useKeepGame("guess", frozen ? null : keep, null, { ticking: stage.kind === "round" });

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
    setPlayers(players);
    setTurn(player);
    setStage({ kind: "round", round: startRound(deck.words, used[deck.id] ?? [], newSeed()), clock: startClock(Date.now()), flash: null });
  };

  // Words people have seen don't come up again this sitting, even when the turn is left.
  const retire = (round: RoundStage) => {
    const up = wordsUp(round, Date.now(), seconds);
    setUsed((current) => ({ ...current, [deck.id]: [...(current[deck.id] ?? []), ...up] }));
  };

  const finish = (ended: RoundStage) => {
    feel("end", sound);
    setPlayers(addScore(players, turn, roundScore(ended.round)));
    retire(ended);
    setStage({ kind: "summary", round: ended.round, player: turn });
  };

  const scored = players.some((p) => p.score > 0);
  const leave = () => {
    if (stage.kind === "setup") return onExit();
    if (stage.kind === "round") retire(stage);
    setStage({ kind: "setup" });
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
          onEnd={() => finish(stage)}
          onClose={leaveAsk.ask}
          asking={leaveAsk.asking}
          onStay={leaveAsk.stay}
          onLeave={() => {
            // Answers the question, as the dialog's Leave does, then goes back to the setup.
            leaveAsk.stay();
            leave();
          }}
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
          choices={choices}
          deckId={deck.id}
          deckNote={fallbackNote(deckId, choices)}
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
      {/* The turn asks in place (GuessRound): a modal is an upright window of its own, and doesn't show over it on an iPhone. */}
      <ConfirmDialog
        visible={leaveAsk.asking && stage.kind !== "round"}
        title="Leave this game?"
        message={stage.kind === "setup" && scored ? "The scores start again when you come back." : undefined}
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={leave}
        onClose={leaveAsk.stay}
      />
      {/* Not over a turn: the phone is on someone's forehead. */}
      {stage.kind !== "round" ? <UpdateWaitingNote /> : null}
    </>
  );
};

const Setup = ({
  players,
  turn,
  choices,
  deckId,
  deckNote,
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
  choices: readonly DeckChoice[];
  deckId: string;
  /** Why the deck you picked isn't the one playing, when it isn't. */
  deckNote: string | null;
  sound: boolean;
  onPlayers: (players: GuessPlayer[]) => void;
  onRemove: (index: number) => void;
  onTurn: (turn: number) => void;
  onDeck: (id: string) => void;
  onSound: (on: boolean) => void;
  onStart: () => void;
  onBack: () => void;
}) => {
  const t = useAppTheme();
  const up = players[turn]?.name ?? players[0]?.name ?? "";
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // Shared decks you added, and your own public ones, brought up to date while online.
  useSharedDeckSync();
  const ownDecks = choices.filter((deck) => deck.kind !== "added");
  const sharedDecks = choices.filter((deck) => deck.kind === "added");
  const sharedPicked = sharedDecks.find((deck) => deck.id === deckId);
  const [sharedOpen, setSharedOpen] = useState(false);
  const tile = (deck: DeckChoice) => {
    const on = deck.id === deckId;
    // One of yours too short to play opens its page, to add the words it needs. A shared one hidden for now can't be picked.
    const toFill = !deck.playable && deck.kind === "mine";
    return (
      <Pressable
        key={deck.id}
        onPress={() =>
          toFill ? router.push({ pathname: "/games/guess-words/[deck]", params: { deck: deck.id } }) : onDeck(deck.id)
        }
        disabled={!deck.playable && !toFill}
        accessibilityRole={toFill ? "button" : "radio"}
        aria-checked={toFill ? undefined : on}
        aria-disabled={!deck.playable && !toFill}
        accessibilityLabel={`${deck.title}. ${deck.blurb}`}
        testID={`guess-deck-${deck.id}`}
        style={({ pressed }) => [
          styles.deck,
          { backgroundColor: on ? c.pick : t.card, borderColor: on ? c.pick : t.border },
          deck.kind !== "built-in" && !on && styles.deckOwn,
          !deck.playable && styles.deckShort,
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
  };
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
        {/* Above the decks: with your own and added ones there can be a hundred tiles to scroll past. */}
        <Pressable
          onPress={() => router.push("/games/guess-words")}
          accessibilityRole="button"
          testID="guess-library"
          style={({ pressed }) => [styles.addRow, { borderColor: t.border }, pressed && styles.pressed]}
        >
          <Ionicons name="book-outline" size={20} color={t.primary} />
          <Text style={[styles.addText, { color: t.primary }]}>See the words, or make your own deck</Text>
        </Pressable>
        {deckNote ? (
          <Text style={[typography.caption, { color: t.muted }]} testID="guess-deck-note">
            {deckNote}
          </Text>
        ) : null}
        <View style={styles.decks} accessibilityRole="radiogroup" testID="guess-decks">
          {ownDecks.map(tile)}
        </View>
        {/* Shared decks you added sit in their own list, closed until opened (Daniel, 19 Dec 2026), so the built-in decks and yours come first. */}
        {sharedDecks.length > 0 ? (
          <>
            <Pressable
              onPress={() => setSharedOpen((open) => !open)}
              accessibilityRole="button"
              aria-expanded={sharedOpen}
              accessibilityLabel={`Shared decks, ${sharedDecks.length}${!sharedOpen && sharedPicked ? `, playing ${sharedPicked.title}` : ""}`}
              testID="guess-shared-toggle"
              style={({ pressed }) => [styles.sharedRow, { backgroundColor: t.card, borderColor: t.border }, pressed && styles.pressed]}
            >
              <Ionicons name="people-outline" size={20} color={t.text} />
              <Text style={[typography.body, styles.howText, { color: t.text }]}>
                Shared decks ({sharedDecks.length}){!sharedOpen && sharedPicked ? `: playing ${sharedPicked.title}` : ""}
              </Text>
              <Ionicons name={sharedOpen ? "chevron-up" : "chevron-down"} size={20} color={t.muted} />
            </Pressable>
            {sharedOpen ? (
              <View style={styles.decks} accessibilityRole="radiogroup" testID="guess-shared-decks">
                {sharedDecks.map(tile)}
              </View>
            ) : null}
          </>
        ) : null}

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
            <Text style={[typography.body, { color: t.muted }]}>No words this turn.</Text>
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
  sharedRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1 },
  addRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 48, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed" },
  addText: { fontFamily: fonts.display, fontSize: 15 },
  decks: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  deck: { flexGrow: 1, flexBasis: "45%", minHeight: 72, gap: 2, padding: 12, borderRadius: 16, borderWidth: 1.5 },
  deckTitle: { fontFamily: fonts.display, fontSize: 16 },
  deckBlurb: { fontSize: 12.5, fontWeight: "600" },
  deckOwn: { borderStyle: "dashed" },
  deckShort: { opacity: 0.55 },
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
});
