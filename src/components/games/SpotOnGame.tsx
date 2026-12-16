import Ionicons from "@expo/vector-icons/Ionicons";
import { ConfirmDialog, Screen } from "@/components/ui";
import { storedValue } from "@/lib/deviceStorage";
import { newSeed } from "@/lib/games/random";
import {
  addSpotPlayer,
  BULLSEYE,
  callIsRight,
  CALL_POINTS,
  DEFAULT_SPOT_PLAYERS,
  lapOrder,
  NAME_MAX,
  nextPair,
  type CallScores,
  NO_CALLS,
  pairKey,
  PLAYERS_MAX,
  pointCount,
  pointsFor,
  removeSpotPlayer,
  renameSpotPlayer,
  resetScores,
  restoreSpotPlayers,
  saveSpotPlayers,
  scoreTurn,
  secretSpot,
  shuffleTeams,
  type SpotOnCall,
  type SpotOnMode,
  type SpotOnPlayer,
  type SpotOnStage,
  type SpotOnTurn,
  type SpotOnTurnStep,
  restoreSpotOnSitting,
  spotStandings,
  startBlock,
  switchTeam,
  TEAM_NAMES,
  type TeamScore,
  teamScores,
  teamTotal,
  winningTeam,
} from "@/lib/games/spotOn";
import { nameSize } from "@/lib/games/spotOnFit";
import { bandOverflows, type Box, DIAL_BEZEL, dialRadius, turnLayout } from "@/lib/games/spotOnLayout";
import { SPOT_ON_PAIRS } from "@/lib/games/spotOnPairs";
import { fonts, typography, useAppTheme } from "@/theme";
import { type ComponentRef, type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Animated, type LayoutChangeEvent, Platform, Pressable, ScrollView, type StyleProp, StyleSheet, Text, TextInput, useWindowDimensions, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FocusedStatusBar } from "./FocusedStatusBar";
import { feel, partySoundStore } from "./partyFeel";
import { SpotOnDial, SpotOnEnds } from "./SpotOnDial";
import { SpotOnHold } from "./SpotOnHold";
import { spotOnColours as c } from "./spotOnColours";
import { type BackGuard, useLeaveAsk } from "./useLeaveAsk";
import { useRestartHold } from "@/hooks/useRestartHold";
import { dropKept, readKept } from "@/lib/games/keptGameStore";
import { useKeepGame } from "./useKeptGame";
import { UpdateWaitingNote } from "./UpdateWaitingNote";

const playersStore = storedValue<readonly SpotOnPlayer[]>({
  key: "spotOnPlayers",
  initial: DEFAULT_SPOT_PLAYERS,
  restore: (saved) => restoreSpotPlayers(saved),
  serialize: saveSpotPlayers,
});

const modeStore = storedValue<SpotOnMode>({
  key: "spotOnMode",
  initial: "everyone",
  restore: (saved) => (saved === "everyone" || saved === "teams" ? saved : null),
  serialize: (mode) => mode,
});

/** Teams mode's left-or-right call: on unless turned off (Daniel, 14 Dec). */
const bonusStore = storedValue<boolean>({
  key: "spotOnBonus",
  initial: true,
  restore: (saved) => (saved === "on" ? true : saved === "off" ? false : null),
  serialize: (on) => (on ? "on" : "off"),
});

const useStored = <T,>(store: { subscribe: (fn: () => void) => () => void; get: () => T; set: (value: T) => void }) =>
  [useSyncExternalStore(store.subscribe, store.get, store.get), store.set] as const;

/**
 * How far the phone's text size may grow a turn's words: further, and the
 * bands round the fixed dial would have to scroll on most phones. The buttons
 * keep their size; their labels shrink to fit them instead.
 */
const TEXT_SCALE_MAX = 1.35;
/** How long a turn's new step ignores taps, so a double tap doesn't carry on through it. */
const STEP_TAP_GUARD_MS = 600;

type TurnStep = SpotOnTurnStep;
type Turn = SpotOnTurn;
type Stage = SpotOnStage;

/** Test builds only: Spot On opened on a still moment, for screenshots. */
type SpotOnPreview = "pass" | "secret" | "hidden" | "guess" | "call" | "reveal" | "scores" | "team-scores";
const PREVIEWS: readonly SpotOnPreview[] = ["pass", "secret", "hidden", "guess", "call", "reveal", "scores", "team-scores"];
export const isSpotOnPreview = (value: string): value is SpotOnPreview => (PREVIEWS as readonly string[]).includes(value);

const PREVIEW_PLAYERS: SpotOnPlayer[] = [
  { name: "Sam", team: 0, score: 7 },
  { name: "Ali", team: 1, score: 3 },
  { name: "Jo", team: 0, score: 4 },
  { name: "Mei", team: 1, score: 6 },
];
const PREVIEW_CALLS: CallScores = [1, 2];

const previewStage = (preview: SpotOnPreview | undefined): Stage => {
  if (!preview) return { kind: "setup" };
  if (preview === "scores") return { kind: "scores", mode: "everyone" };
  if (preview === "team-scores") return { kind: "scores", mode: "teams" };
  const step: TurnStep = preview === "hidden" ? "guess" : preview;
  // The reveal is a bullseye; the others any spot.
  const guess = preview === "hidden" ? 50 : 58;
  const spot = preview === "reveal" ? 59 : 64;
  return {
    kind: "turn",
    order: [0, 1, 2, 3],
    at: 0,
    pair: ["Cold", "Hot"],
    spot,
    step,
    guess,
    moved: preview !== "hidden",
    skipped: false,
    call: preview === "reveal" ? "right" : null,
    result: preview === "reveal" ? { points: pointsFor(spot, guess), callRight: callIsRight(spot, guess, "right") } : null,
    mode: preview === "call" || preview === "reveal" ? "teams" : "everyone",
  };
};

const keptSitting = () => {
  const kept = readKept("spot-on");
  const sitting = restoreSpotOnSitting(kept);
  if (kept && !sitting) dropKept("spot-on");
  return sitting;
};

/**
 * Spot On: a party game for a room around one phone. The clue-giver alone
 * sees a secret spot on a scale between two words, hides it, says a clue
 * and passes the phone; the group sets the needle where they think the spot
 * is. Within 2 scores 4, within 7 scores 3, within 12 scores 2. Everyone
 * plays together, or two teams take turns, the other team calling left or
 * right for a point. Played without a connection: the pairs come with the app.
 */
export const SpotOnGame = ({ onExit, guard, preview }: { onExit: () => void; guard?: BackGuard; preview?: SpotOnPreview }) => {
  const [saved, setSaved] = useStored(playersStore);
  const [storedMode, setMode] = useStored(modeStore);
  const [bonus, setBonus] = useStored(bonusStore);
  const [sound, setSound] = useStored(partySoundStore);
  // The saved names until this sitting changes them or plays a turn: on a cold
  // launch they arrive a moment after the first render.
  // Or the sitting the app last closed in, carried on.
  const [kept] = useState(() => (preview ? null : keptSitting()));
  const [sitting, setSitting] = useState<SpotOnPlayer[] | null>(preview ? PREVIEW_PLAYERS : (kept?.players ?? null));
  const players = sitting ?? saved.map((p) => ({ ...p, score: 0 }));
  const [calls, setCalls] = useState<CallScores>(preview ? PREVIEW_CALLS : (kept?.calls ?? NO_CALLS));
  const teams = teamScores(players, calls);
  // Laps begun this sitting, so the extra clue of uneven teams moves round (lapOrder).
  const [laps, setLaps] = useState(kept?.laps ?? 0);
  // A lap left mid-turn: Start carries it on from that turn, while the same players are on the same teams.
  const [paused, setPaused] = useState<{ order: readonly number[]; at: number; mode: SpotOnMode } | null>(kept?.paused ?? null);
  // A lap left part way is played in its own mode: one carried on after the
  // app closed is, before the saved mode has loaded, and Start carries it on.
  // Changing the mode lets the lap go (changeMode).
  const mode: SpotOnMode =
    preview === "team-scores" || preview === "call" || preview === "reveal" ? "teams" : preview === "scores" ? "everyone" : (paused?.mode ?? storedMode);
  const [used, setUsed] = useState<readonly string[]>(kept?.used ?? []);
  const [stage, setStage] = useState<Stage>(() => kept?.stage ?? previewStage(preview));
  const leaveAsk = useLeaveAsk(guard);
  // An update waits for Spot On to be left; a sitting with something to lose
  // (a lap under way, or scores) is kept on the phone meanwhile.
  useRestartHold(true, { game: true });
  const keep = useMemo(() => {
    // A lap played at all (even one where every guess missed) has its scales to keep from coming round again.
    const underWay = stage.kind !== "setup" || paused !== null || laps > 0 || calls[0] + calls[1] > 0 || (sitting?.some((p) => p.score > 0) ?? false);
    return sitting !== null && underWay ? { players: sitting, calls, laps, paused, used, stage } : null;
  }, [sitting, calls, laps, paused, used, stage]);
  useKeepGame("spot-on", preview ? null : keep);

  const changePlayers = (next: SpotOnPlayer[]) => {
    // A rename keeps the lap that was left; anyone added, taken off or moved starts a new one.
    if (next.length !== players.length || next.some((p, i) => p.team !== players[i]?.team)) setPaused(null);
    setSitting(next);
    setSaved(next);
  };

  // Everyone and Teams score differently, so switching starts the scores again (the setup says so).
  const changeMode = (next: SpotOnMode) => {
    if (next === mode) return;
    setMode(next);
    setSitting(resetScores(players));
    setCalls(NO_CALLS);
    setPaused(null);
  };

  const turnAt = (order: readonly number[], at: number, seen: readonly string[], lapMode: SpotOnMode): Turn => {
    // Never the scale just played, even once every scale has had a turn: the last one shown is the last used.
    const last = SPOT_ON_PAIRS.find((pair) => pairKey(pair) === seen.at(-1));
    const pair = nextPair(SPOT_ON_PAIRS, seen, newSeed(), last);
    setUsed([...seen, pairKey(pair)]);
    return { kind: "turn", order, at, pair, spot: secretSpot(newSeed()), step: "pass", guess: 50, moved: false, skipped: false, call: null, result: null, mode: lapMode };
  };

  const startLap = () => {
    setSitting(players);
    if (paused?.mode === mode) {
      setPaused(null);
      setStage(turnAt(paused.order, paused.at, used, mode));
      return;
    }
    setPaused(null);
    setLaps(laps + 1);
    setStage(turnAt(lapOrder(players, mode, laps), 0, used, mode));
  };

  const reveal = (turn: Turn, call: SpotOnCall | null) => {
    const points = pointsFor(turn.spot, turn.guess);
    const callRight = call !== null && callIsRight(turn.spot, turn.guess, call);
    const giver = turn.order[turn.at];
    const next = scoreTurn({ players, calls }, { giver, points, callRight });
    setSitting(next.players);
    setCalls(next.calls);
    feel(points === 0 ? "pass" : "got", sound);
    setStage({ ...turn, step: "reveal", call, result: { points, callRight } });
  };

  const afterTurn = (turn: Turn) => {
    if (turn.at + 1 < turn.order.length) setStage(turnAt(turn.order, turn.at + 1, used, turn.mode));
    else {
      feel("end", sound);
      setStage({ kind: "scores", mode: turn.mode });
    }
  };

  const scored = players.some((p) => p.score > 0) || calls[0] + calls[1] > 0;
  const leave = () => {
    if (stage.kind === "setup") return onExit();
    // A turn left before its reveal is played again; one left on its reveal has counted, so the lap carries on after it.
    if (stage.kind === "turn") {
      const at = stage.step === "reveal" ? stage.at + 1 : stage.at;
      setPaused(at < stage.order.length ? { order: stage.order, at, mode: stage.mode } : null);
    }
    setStage({ kind: "setup" });
  };

  return (
    <>
      {stage.kind === "turn" ? (
        <TurnScreen
          turn={stage}
          players={players}
          teams={teams}
          mode={stage.mode}
          asking={leaveAsk.asking}
          onClose={leaveAsk.ask}
          onSkip={() => {
            const pair = nextPair(SPOT_ON_PAIRS, used, newSeed(), stage.pair);
            setUsed([...used, pairKey(pair)]);
            setStage({ ...stage, pair, skipped: true });
          }}
          onShow={() => setStage({ ...stage, step: "secret" })}
          onHide={() => setStage({ ...stage, step: "guess" })}
          onGuess={(guess) => setStage({ ...stage, guess, moved: true })}
          onLock={() => (stage.mode === "teams" && bonus ? setStage({ ...stage, step: "call" }) : reveal(stage, null))}
          onCall={(call) => reveal(stage, call)}
          onNext={() => afterTurn(stage)}
        />
      ) : stage.kind === "scores" ? (
        <Scores
          mode={stage.mode}
          players={players}
          teams={teams}
          bonus={bonus}
          onAgain={startLap}
          onSetup={() => setStage({ kind: "setup" })}
          onBack={leaveAsk.ask}
        />
      ) : (
        <Setup
          players={players}
          mode={mode}
          bonus={bonus}
          sound={sound}
          onPlayers={changePlayers}
          onMode={changeMode}
          scored={scored}
          resume={paused?.mode === mode}
          onBonus={setBonus}
          onSound={setSound}
          onStart={startLap}
          onBack={leaveAsk.ask}
        />
      )}
      <ConfirmDialog
        visible={leaveAsk.asking}
        title="Are you sure you want to leave?"
        message={
          stage.kind === "turn"
            ? stage.step === "reveal"
              ? "Start carries on the lap from the next clue."
              : "This turn won't count. Start carries on the lap from it."
            : stage.kind === "setup" && scored
              ? "The scores start again when you come back."
              : undefined
        }
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={() => {
          leaveAsk.stay();
          leave();
        }}
        onClose={leaveAsk.stay}
      />
      <UpdateWaitingNote />
    </>
  );
};

// The setup: how to play, Everyone or Teams, the players, and the switches.

const Setup = ({
  players,
  mode,
  bonus,
  sound,
  onPlayers,
  onMode,
  onBonus,
  onSound,
  onStart,
  onBack,
  scored,
  resume,
}: {
  players: SpotOnPlayer[];
  mode: SpotOnMode;
  bonus: boolean;
  sound: boolean;
  /** Whether anyone has points this sitting (a mode switch starts them again). */
  scored: boolean;
  /** Whether Start carries on a lap that was left mid-way. */
  resume: boolean;
  onPlayers: (players: SpotOnPlayer[]) => void;
  onMode: (mode: SpotOnMode) => void;
  onBonus: (on: boolean) => void;
  onSound: (on: boolean) => void;
  onStart: () => void;
  onBack: () => void;
}) => {
  const t = useAppTheme();
  const insets = useSafeAreaInsets();
  const blocked = startBlock(players, mode);
  // Scores show once anyone has some: before that a column of noughts is only noise.
  const showScores = players.some((p) => p.score > 0);
  return (
    <Screen
      title="Spot On"
      onBack={onBack}
      maxWidth={560}
      footer={
        <View style={[styles.footer, { paddingBottom: insets.bottom + 10, backgroundColor: t.background, borderTopColor: t.separator }]}>
          <Pressable
            onPress={onStart}
            disabled={blocked !== null}
            accessibilityRole="button"
            aria-disabled={blocked !== null}
            testID="spot-on-start"
            style={({ pressed }) => [styles.start, { backgroundColor: blocked ? t.ghost : t.primary }, pressed && styles.pressed]}
          >
            <Text style={[styles.startText, { color: blocked ? t.muted : t.onPrimary }]} numberOfLines={1}>
              {blocked ?? (resume ? "Carry on" : "Start")}
            </Text>
          </Pressable>
        </View>
      }
    >
      <View style={styles.page} testID="spot-on-setup">
        <View style={[styles.hero, { backgroundColor: c.play }]}>
          <Text style={styles.heroTitle}>How to play</Text>
          <SpotOnDial pair={["Cold", "Hot"]} spot={66} guess={64} small />
          <HowLine n={1}>The clue-giver alone sees the secret spot, then hides it.</HowLine>
          <HowLine n={2}>They say a clue, like &quot;soup&quot;, and pass the phone.</HowLine>
          <HowLine n={3}>Everyone else turns the dial to the spot. Closer scores more: 4, 3 or 2.</HowLine>
        </View>

        <View style={[styles.segment, { backgroundColor: t.ghost }]} accessibilityRole="radiogroup">
          {(["everyone", "teams"] as const).map((m) => {
            const on = m === mode;
            return (
              <Pressable
                key={m}
                onPress={() => onMode(m)}
                accessibilityRole="radio"
                aria-checked={on}
                testID={`spot-on-mode-${m}`}
                style={[styles.segmentOption, on && { backgroundColor: c.play }]}
              >
                <Ionicons name={m === "everyone" ? "people" : "flag"} size={18} color={on ? c.word : t.muted} />
                <Text style={[styles.segmentText, { color: on ? c.word : t.text }]}>{m === "everyone" ? "Everyone" : "Teams"}</Text>
              </Pressable>
            );
          })}
        </View>
        {scored ? (
          <Text style={[typography.caption, { color: t.muted }]} testID="spot-on-mode-resets">
            Switching between Everyone and Teams starts the scores again.
          </Text>
        ) : null}
        <Text style={[typography.caption, { color: t.muted }]}>
          {mode === "everyone"
            ? "Everyone guesses together. Each player gives one clue a lap, and keeps the points it scores."
            : "Two teams take turns. Only the clue-giver's team guesses; the lap ends when both teams have had the same number of clues."}
        </Text>

        <View style={styles.headRow}>
          <Text style={[typography.section, styles.grow, { color: t.text }]} accessibilityRole="header">
            Players
          </Text>
          {mode === "teams" ? (
            <Pressable
              onPress={() => onPlayers(shuffleTeams(players, newSeed()))}
              accessibilityRole="button"
              testID="spot-on-shuffle"
              style={({ pressed }) => [styles.smallButton, { borderColor: t.border }, pressed && styles.pressed]}
            >
              <Ionicons name="shuffle" size={18} color={t.primary} />
              <Text style={[styles.smallButtonText, { color: t.primary }]}>Shuffle teams</Text>
            </Pressable>
          ) : null}
        </View>
        {mode === "teams" ? <Text style={[typography.caption, { color: t.muted }]}>Tap a player&apos;s number to move them to the other team.</Text> : null}
        <View style={styles.list}>
          {players.map((player, i) => (
            <PlayerRow
              // eslint-disable-next-line react/no-array-index-key -- a row is a seat: names change as they're typed
              key={i}
              index={i}
              player={player}
              teams={mode === "teams"}
              showScore={showScores}
              canRemove={players.length > 1}
              onRename={(name) => onPlayers(renameSpotPlayer(players, i, name))}
              onTeam={() => onPlayers(switchTeam(players, i))}
              onRemove={() => onPlayers(removeSpotPlayer(players, i))}
            />
          ))}
          {players.length < PLAYERS_MAX ? (
            <Pressable
              onPress={() => onPlayers(addSpotPlayer(players))}
              accessibilityRole="button"
              testID="spot-on-add-player"
              style={({ pressed }) => [styles.addRow, { borderColor: t.border }, pressed && styles.pressed]}
            >
              <Ionicons name="add" size={20} color={t.primary} />
              <Text style={[styles.addText, { color: t.primary }]}>Add a player</Text>
            </Pressable>
          ) : null}
        </View>

        {mode === "teams" ? (
          <Toggle
            icon="swap-horizontal"
            label="Left or right bonus"
            detail="After a guess, the other team calls whether the spot is left or right of it, for a point."
            on={bonus}
            onChange={onBonus}
            testID="spot-on-bonus"
          />
        ) : null}
        <Toggle icon={sound ? "volume-high-outline" : "volume-mute-outline"} label="Sounds" on={sound} onChange={onSound} testID="spot-on-sounds" />
      </View>
    </Screen>
  );
};

const HowLine = ({ n, children }: { n: number; children: ReactNode }) => (
  <View style={styles.howRow}>
    <View style={styles.howNumber}>
      <Text style={styles.howNumberText}>{n}</Text>
    </View>
    <Text style={styles.howText}>{children}</Text>
  </View>
);

/** A setting's row: the whole row is the switch, a big target, and the knob is drawn. */
const Toggle = ({
  icon,
  label,
  detail,
  on,
  onChange,
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  detail?: string;
  on: boolean;
  onChange: (on: boolean) => void;
  testID: string;
}) => {
  const t = useAppTheme();
  return (
    <Pressable
      onPress={() => onChange(!on)}
      accessibilityRole="switch"
      aria-checked={on}
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.toggleRow, { backgroundColor: t.card, borderColor: t.border }, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color={t.text} />
      <View style={styles.grow}>
        <Text style={[typography.body, { color: t.text }]}>{label}</Text>
        {detail ? <Text style={[typography.caption, { color: t.muted }]}>{detail}</Text> : null}
      </View>
      <View style={[styles.track, { backgroundColor: on ? c.play : t.border }]}>
        <View style={[styles.knob, on && styles.knobOn]} />
      </View>
    </Pressable>
  );
};

const PlayerRow = ({
  index,
  player,
  teams,
  showScore,
  canRemove,
  onRename,
  onTeam,
  onRemove,
}: {
  index: number;
  player: SpotOnPlayer;
  teams: boolean;
  showScore: boolean;
  canRemove: boolean;
  onRename: (name: string) => void;
  onTeam: () => void;
  onRemove: () => void;
}) => {
  const t = useAppTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    if (draft !== null) onRename(draft);
    setDraft(null);
  };
  const teamColour = c.teams[player.team];
  return (
    <View style={[styles.player, { backgroundColor: teams ? c.teamTint[player.team] : t.card, borderColor: teams ? teamColour : t.border }]} testID={`spot-on-player-${index}`}>
      {teams ? (
        <Pressable
          onPress={onTeam}
          accessibilityRole="button"
          accessibilityLabel={`${player.name} is on ${TEAM_NAMES[player.team]}. Move to ${TEAM_NAMES[1 - player.team]}`}
          testID={`spot-on-team-${index}`}
          // A 44-point target round a smaller disc, so the row keeps its margin.
          style={({ pressed }) => [styles.teamTarget, pressed && styles.pressed]}
        >
          <View style={[styles.teamChip, { backgroundColor: teamColour }]}>
            <Text style={styles.teamChipText}>{player.team + 1}</Text>
          </View>
        </Pressable>
      ) : (
        <View style={styles.seat}>
          <Text style={[styles.seatText, { color: t.muted }]}>{index + 1}</Text>
        </View>
      )}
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
        testID={`spot-on-name-${index}`}
        style={[styles.nameInput, { color: t.text }]}
      />
      {showScore ? (
        <Text style={[styles.points, { color: t.text }]} testID={`spot-on-score-${index}`}>
          {player.score}
        </Text>
      ) : null}
      {canRemove ? (
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${player.name}`} testID={`spot-on-remove-${index}`} style={styles.remove}>
          <Ionicons name="close" size={18} color={t.muted} />
        </Pressable>
      ) : null}
    </View>
  );
};

// A turn: full screen, its colour saying who should be looking. The dial
// never moves (Daniel, 16 Dec 2026): it sits at one place, centred, on every
// step, and what a step says goes in the band above it or the band below.

const TurnScreen = ({
  turn,
  players,
  teams,
  mode,
  asking,
  onClose,
  onSkip,
  onShow,
  onHide,
  onGuess,
  onLock,
  onCall,
  onNext,
}: {
  turn: Turn;
  players: SpotOnPlayer[];
  teams: readonly [TeamScore, TeamScore];
  mode: SpotOnMode;
  /** The leave question is up: the arrow keys leave the needle alone. */
  asking: boolean;
  onClose: () => void;
  onSkip: () => void;
  onShow: () => void;
  onHide: () => void;
  onGuess: (guess: number) => void;
  onLock: () => void;
  onCall: (call: SpotOnCall) => void;
  onNext: () => void;
}) => {
  const insets = useSafeAreaInsets();
  // The screen's size: every box of the turn is worked out from it alone, so no step's words can move the dial.
  const [screen, setScreen] = useState<{ width: number; height: number } | null>(null);
  const layout = screen ? turnLayout(screen, insets) : null;
  // Each step's main button sits where the last one did: a double tap on Next
  // would open the next player's secret spot to the whole room, and one on
  // Hide it would land on Lock it in (VoiceOver's activate locks at once). So
  // a step ignores taps for a moment after it opens.
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, [turn.step, turn.at]);
  const once =
    <A extends unknown[]>(action: (...args: A) => void) =>
    (...args: A) => {
      if (Date.now() - openedAt.current >= STEP_TAP_GUARD_MS) action(...args);
    };
  // How far Lock it in has been held (the hold's bar and the dial's gold ring), and whether it is held now: the dial stays still under it.
  const [progress] = useState(() => new Animated.Value(0));
  const stepKey = `${turn.at}-${turn.step}`;
  const [heldAt, setHeldAt] = useState<string | null>(null);
  const holding = heldAt === stepKey;
  const setHolding = (on: boolean) => setHeldAt(on ? stepKey : null);
  useEffect(() => {
    progress.setValue(0);
  }, [stepKey, progress]);
  const giver = players[turn.order[turn.at]] ?? players[0];
  const name = giver?.name ?? "";
  const team = giver?.team ?? 0;
  const other = (1 - team) as 0 | 1;
  const teamsMode = mode === "teams";
  // Each step's own colour, so a glance across the room says whose screen it is.
  const background =
    turn.step === "secret"
      ? c.secret
      : turn.step === "pass"
        ? c.cover
        : teamsMode && turn.step === "guess"
          ? c.teamDark[team]
          : teamsMode && turn.step === "call"
            ? c.teamDark[other]
            : c.play;
  const nextGiver = turn.at + 1 < turn.order.length ? players[turn.order[turn.at + 1]]?.name : undefined;

  // The pass screen's name, as big as fits the band: a long one on two lines, smaller, not broken.
  // Fitted in the room the phone's text size leaves, as the scale's words are (the size set is multiplied by it, up to TEXT_SCALE_MAX).
  const { fontScale } = useWindowDimensions();
  const passName = nameSize(name, (layout?.top.width ?? 0) / Math.min(TEXT_SCALE_MAX, Math.max(1, fontScale)));
  // Each step: what goes above the dial, the dial, and what goes below it (the scale's words first, the step's button last).
  const step = ((): { above: ReactNode; dial: ReactNode; below: ReactNode; button: ReactNode } => {
    switch (turn.step) {
      case "pass":
        return {
          above: (
            <>
              <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.kicker}>Pass the phone to</Text>
              <Text
                maxFontSizeMultiplier={TEXT_SCALE_MAX}
                style={[styles.bigName, { fontSize: passName, lineHeight: Math.round(passName * 1.12) }]}
                numberOfLines={2}
                testID="spot-on-pass-name"
              >
                {name}
              </Text>
              {teamsMode ? <TeamBadge team={team} /> : null}
              <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.note}>Only {name} looks at the next screen.</Text>
            </>
          ),
          // This turn's scale, its words in their boxes, with the spot covered until they ask for it.
          dial: <SpotOnDial pair={turn.pair} spot={turn.spot} hidden ends={false} />,
          below: turn.skipped ? null : (
            <Pressable onPress={once(onSkip)} accessibilityRole="button" testID="spot-on-new-pair" style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
              <Ionicons name="refresh" size={16} color={c.word} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.pillText}>New scale (once a turn)</Text>
            </Pressable>
          ),
          button: <BigButton label={`I'm ${name}: show me the spot`} icon="eye" onPress={once(onShow)} testID="spot-on-show" />,
        };
      case "secret":
        return {
          above: (
            <>
              <View style={styles.secretTag}>
                <Ionicons name="lock-closed" size={14} color={c.word} />
                <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.secretTagText}>Only {name} should see this</Text>
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.headline}>Give a clue for the 4</Text>
            </>
          ),
          dial: <SpotOnDial pair={turn.pair} spot={turn.spot} tellSpot ends={false} />,
          below: (
            <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.rule} testID="spot-on-rule">
              One word or a short phrase.{"\n"}No numbers, pointing or scale words.
            </Text>
          ),
          button: <BigButton label="Hide it" icon="eye-off" onPress={once(onHide)} testID="spot-on-hide" />,
        };
      case "guess":
        return {
          above: (
            <>
              {teamsMode ? <TeamBadge team={team} /> : null}
              {turn.moved ? (
                <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.headline} numberOfLines={2}>
                  Where is {name}&apos;s spot?
                </Text>
              ) : (
                <View style={styles.banner} testID="spot-on-say-clue">
                  <Ionicons name="chatbubble" size={22} color={c.onButton} />
                  <View style={styles.grow}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.bannerTitle}>{name}: say your clue</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.bannerText}>Then pass the phone{teamsMode ? ` to ${TEAM_NAMES[team]}` : ""}. This hides once the dial moves.</Text>
                  </View>
                </View>
              )}
            </>
          ),
          dial: <SpotOnDial pair={turn.pair} guess={turn.guess} onGuess={holding ? undefined : onGuess} keys={!asking && !holding} hold={progress} ends={false} />,
          below: (
            <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.note}>
              Turn the dial and agree on one spot.{"\n"}
              {name} stays quiet!
            </Text>
          ),
          button: <SpotOnHold key={turn.at} progress={progress} onLock={onLock} onHolding={setHolding} keys={!asking} canActivate={() => Date.now() - openedAt.current >= STEP_TAP_GUARD_MS} />,
        };
      case "call":
        return {
          above: (
            <>
              <TeamBadge team={other} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.headline} testID="spot-on-call-question">
                Is the spot left or right of their guess?
              </Text>
            </>
          ),
          dial: <SpotOnDial pair={turn.pair} guess={turn.guess} ends={false} />,
          below: (
            <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.note}>
              Correct call: +{CALL_POINTS} for {TEAM_NAMES[other]}.
            </Text>
          ),
          button: (
            <View style={styles.callRow}>
              <BigButton label="Left" icon="arrow-back" onPress={once(() => onCall("left"))} testID="spot-on-call-left" flex />
              <BigButton label="Right" icon="arrow-forward" onPress={once(() => onCall("right"))} testID="spot-on-call-right" flex iconAfter />
            </View>
          ),
        };
      case "reveal": {
        const points = turn.result?.points ?? 0;
        return {
          above: (
            <>
              <Pop>
                <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.resultTitle} testID="spot-on-result">
                  {points === BULLSEYE ? "Spot on!" : points === 0 ? "Missed it" : points === 3 ? "So close!" : "Not bad!"}
                </Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.resultPoints} testID="spot-on-result-points">
                  {points === 0 ? "No points" : `+${pointCount(points)} for ${name}`}
                </Text>
              </Pop>
              {turn.call ? (
                <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={[styles.callResult, { color: turn.result?.callRight ? c.right : c.hint }]} testID="spot-on-call-result">
                  {TEAM_NAMES[other]} said {turn.call}.{" "}
                  {turn.result?.callRight ? `Correct call, +${CALL_POINTS}!` : points === BULLSEYE ? "No side to call on a bullseye." : "Wrong call."}
                </Text>
              ) : null}
            </>
          ),
          // Its own key, so it mounts afresh and the bands fade in: otherwise React keeps the guess step's dial.
          dial: <SpotOnDial key="reveal" pair={turn.pair} spot={turn.spot} guess={turn.guess} revealing ends={false} />,
          below: teamsMode ? (
            <>
              <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.tallyLabel}>Scores so far</Text>
              <View style={styles.tally}>
                {([0, 1] as const).map((tm) => (
                  <View key={tm} style={[styles.tallyChip, { backgroundColor: c.teams[tm] }]}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.tallyText}>
                      {TEAM_NAMES[tm]}: {teamTotal(teams[tm])}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : null,
          button: (
            <BigButton
              label={nextGiver ? `Next: pass to ${nextGiver}` : "See the scores"}
              icon={nextGiver ? "arrow-forward" : "trophy"}
              onPress={once(onNext)}
              testID="spot-on-next"
              iconAfter={nextGiver !== undefined}
            />
          ),
        };
      }
    }
  })();

  return (
    <View
      style={[styles.turn, { backgroundColor: background }]}
      testID={`spot-on-step-${turn.step}`}
      onLayout={(event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        if (screen?.width !== width || screen?.height !== height) setScreen({ width, height });
      }}
    >
      <FocusedStatusBar style="light" />
      {layout ? (
        <>
          <View style={[styles.turnBar, at(layout.bar)]}>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Go back" testID="spot-on-close" hitSlop={10} style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
              <Ionicons name="close" size={22} color={c.word} />
            </Pressable>
            <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} style={styles.turnCount} testID="spot-on-turn-count">
              Clue {turn.at + 1} of {turn.order.length}
            </Text>
            <View style={styles.chipSpace} />
          </View>
          <Band box={layout.top} testID="spot-on-band-top" style={styles.bandTop}>
            {step.above}
          </Band>
          <View style={at(layout.dial)} testID="spot-on-dial-frame">
            {step.dial}
          </View>
          <Band box={layout.bottom} testID="spot-on-band-bottom" style={styles.bandBottom} still={holding}>
            {/* The words as wide as the dial, each under its foot. */}
            <View style={{ width: Math.min(layout.dial.width, 2 * (dialRadius(layout.dial.width) + DIAL_BEZEL)) }}>
              <SpotOnEnds pair={turn.pair} />
            </View>
            <View style={styles.bandMiddle}>{step.below}</View>
            <View style={styles.buttonSlot}>{step.button}</View>
          </Band>
        </>
      ) : null}
    </View>
  );
};

/** A box of the turn's layout as an absolute place on the screen. */
const at = (box: Box) => ({ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height }) as const;

/**
 * One of the turn's bands: its own fixed box, above or below the dial. Its
 * content wraps inside it; if it's still taller (a short window, or large
 * text on a small phone), the band scrolls inside its box, cut to it, so it
 * never covers the dial or the close button or takes their touches. Never
 * while `still` (Lock it in held): a thumb drifting would start a scroll and
 * take the hold away.
 */
const Band = ({ box, style, testID, still = false, children }: { box: Box; style: StyleProp<ViewStyle>; testID: string; still?: boolean; children: ReactNode }) => {
  const [content, setContent] = useState(0);
  const scrolls = bandOverflows(content, box.height);
  // Flashed once it overflows, so it's plain there's more to see.
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (scrolls) scroller.current?.flashScrollIndicators();
  }, [scrolls]);
  return (
    <ScrollView
      ref={scroller}
      style={at(box)}
      contentContainerStyle={[styles.bandContent, style, { minHeight: box.height }]}
      onContentSizeChange={(_, height) => setContent(height)}
      scrollEnabled={scrolls && !still}
      showsVerticalScrollIndicator={scrolls}
      bounces={false}
      keyboardShouldPersistTaps="handled"
      testID={testID}
    >
      {children}
    </ScrollView>
  );
};

/** Its children spring in, a little small to full size: the reveal's points. */
const Pop = ({ children }: { children: ReactNode }) => {
  const [grow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(grow, { toValue: 1, friction: 5, tension: 120, useNativeDriver: Platform.OS !== "web" }).start();
  }, [grow]);
  return (
    <Animated.View style={[styles.pop, { opacity: grow, transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
};

const TeamBadge = ({ team }: { team: 0 | 1 }) => (
  <View style={[styles.teamBadge, { backgroundColor: c.teams[team] }]} testID={`spot-on-team-badge-${team}`}>
    <Ionicons name="flag" size={14} color={c.onTeam} />
    <Text style={styles.teamBadgeText}>{TEAM_NAMES[team]}</Text>
  </View>
);

const BigButton = ({
  label,
  icon,
  onPress,
  testID,
  flex = false,
  iconAfter = false,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  testID: string;
  flex?: boolean;
  iconAfter?: boolean;
}) => (
  <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => [styles.bigButton, flex && styles.grow, pressed && styles.pressed]}>
    {iconAfter ? null : <Ionicons name={icon} size={22} color={c.onButton} />}
    <Text style={styles.bigButtonText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={TEXT_SCALE_MAX}>
      {label}
    </Text>
    {iconAfter ? <Ionicons name={icon} size={22} color={c.onButton} /> : null}
  </Pressable>
);

// The scores after a lap.

const Scores = ({
  mode,
  players,
  teams,
  bonus,
  onAgain,
  onSetup,
  onBack,
}: {
  mode: SpotOnMode;
  players: SpotOnPlayer[];
  teams: readonly [TeamScore, TeamScore];
  bonus: boolean;
  onAgain: () => void;
  onSetup: () => void;
  onBack: () => void;
}) => {
  const t = useAppTheme();
  const winner = winningTeam(teams);
  const group = players.reduce((sum, p) => sum + p.score, 0);
  // Everyone on the top score is highlighted, so a tie doesn't look like a win.
  const top = Math.max(0, ...players.map((p) => p.score));
  return (
    <Screen title="Spot On" onBack={onBack} maxWidth={560}>
      <View style={styles.page} testID="spot-on-scores">
        {mode === "teams" ? (
          <>
            <Text style={[typography.title, { color: t.text }]} testID="spot-on-scores-title">
              {winner === null ? "It's a draw!" : `${TEAM_NAMES[winner]} wins!`}
            </Text>
            {([0, 1] as const)
              .slice()
              .sort((a, b) => (winner === null ? a - b : a === winner ? -1 : b === winner ? 1 : 0))
              .map((tm) => (
                <View key={tm} style={[styles.teamCard, { borderColor: c.teams[tm], backgroundColor: t.card }]} testID={`spot-on-team-score-${tm}`}>
                  <View style={styles.teamCardHead}>
                    <TeamBadge team={tm} />
                    <Text style={[styles.teamTotal, { color: t.text }]}>{teamTotal(teams[tm])}</Text>
                  </View>
                  {players
                    .filter((p) => p.team === tm)
                    .map((p, i) => (
                      // eslint-disable-next-line react/no-array-index-key -- two players can share a name
                      <View key={i} style={styles.scoreRow}>
                        <Text style={[typography.body, styles.grow, { color: t.text }]} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={[styles.points, { color: t.text }]}>{p.score}</Text>
                      </View>
                    ))}
                  {bonus || teams[tm].calls > 0 ? (
                    <View style={styles.scoreRow}>
                      <Text style={[typography.body, styles.grow, { color: t.muted }]}>Left or right calls</Text>
                      <Text style={[styles.points, { color: t.muted }]}>{teams[tm].calls}</Text>
                    </View>
                  ) : null}
                </View>
              ))}
          </>
        ) : (
          <>
            <Text style={[typography.title, { color: t.text }]} testID="spot-on-scores-title">
              Together you scored {pointCount(group)}
            </Text>
            <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]} testID="spot-on-standings">
              {spotStandings(players).map((p, i) => (
                // eslint-disable-next-line react/no-array-index-key -- two players can share a name
                <View key={i} style={[styles.scoreRow, top > 0 && p.score === top && styles.leader]}>
                  <Text style={[styles.rank, { color: t.muted }]}>{i + 1}</Text>
                  <Text style={[typography.body, styles.grow, { color: t.text }]} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={[styles.points, { color: t.text }]}>{p.score}</Text>
                </View>
              ))}
              <Text style={[typography.caption, { color: t.muted }]}>Each player keeps the points their own clues scored.</Text>
            </View>
          </>
        )}
        <Pressable onPress={onAgain} accessibilityRole="button" testID="spot-on-again" style={({ pressed }) => [styles.start, { backgroundColor: t.primary }, pressed && styles.pressed]}>
          <Text style={[styles.startText, { color: t.onPrimary }]}>Play another lap</Text>
        </Pressable>
        <Pressable onPress={onSetup} accessibilityRole="button" testID="spot-on-change" style={({ pressed }) => [styles.secondary, { backgroundColor: t.ghost }, pressed && styles.pressed]}>
          <Text style={[styles.secondaryText, { color: t.text }]}>{mode === "teams" ? "Change teams" : "Change players"}</Text>
        </Pressable>
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  grow: { flex: 1 },
  page: { gap: 14, paddingBottom: 24 },
  card: { gap: 10, padding: 16, borderRadius: 20, borderWidth: 1 },
  hero: { gap: 14, padding: 18, borderRadius: 24 },
  heroTitle: { fontFamily: fonts.display, fontSize: 20, color: c.word },
  howRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  howNumber: { width: 24, height: 24, borderRadius: 12, backgroundColor: c.button, alignItems: "center", justifyContent: "center" },
  howNumberText: { fontFamily: fonts.display, fontSize: 14, color: c.onButton },
  howText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: "600", color: c.hint },
  segment: { flexDirection: "row", padding: 4, borderRadius: 18, gap: 4 },
  segmentOption: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, borderRadius: 14 },
  segmentText: { fontFamily: fonts.display, fontSize: 16 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  smallButton: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1.5 },
  smallButtonText: { fontFamily: fonts.display, fontSize: 14 },
  list: { gap: 8 },
  player: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 56, paddingLeft: 4, paddingRight: 4, borderRadius: 16, borderWidth: 1.5 },
  teamTarget: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  teamChip: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  teamChipText: { fontFamily: fonts.display, fontSize: 17, color: c.onTeam },
  seat: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  seatText: { fontFamily: fonts.display, fontSize: 16 },
  nameInput: { flex: 1, minHeight: 44, fontFamily: fonts.display, fontSize: 16, paddingVertical: 10 },
  points: { minWidth: 24, textAlign: "right", fontFamily: fonts.display, fontSize: 20, fontVariant: ["tabular-nums"] },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  addRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 48, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed" },
  addText: { fontFamily: fonts.display, fontSize: 15 },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderWidth: 1 },
  track: { width: 46, height: 28, borderRadius: 14, padding: 3, justifyContent: "center" },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.word },
  knobOn: { alignSelf: "flex-end" },
  footer: { width: "100%", maxWidth: 560, alignSelf: "center", paddingTop: 10, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
  start: { minHeight: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  startText: { fontFamily: fonts.display, fontSize: 18 },
  secondary: { minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  secondaryText: { fontFamily: fonts.display, fontSize: 15.5 },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 28 },
  leader: { marginHorizontal: -8, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12, borderWidth: 2, borderColor: c.band3, backgroundColor: c.leaderTint },
  rank: { width: 20, fontFamily: fonts.display, fontSize: 15, fontVariant: ["tabular-nums"] },
  teamCard: { gap: 8, padding: 16, borderRadius: 20, borderWidth: 2 },
  teamCardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  teamTotal: { fontFamily: fonts.display, fontSize: 40, fontVariant: ["tabular-nums"] },
  turn: { flex: 1 },
  turnBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 },
  chip: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: c.chip },
  chipSpace: { width: 44 },
  turnCount: { fontFamily: fonts.display, fontSize: 15, color: c.hint },
  /** A band's content: as tall as its band at least, scrolling inside it when taller. */
  bandContent: { flexGrow: 1, alignItems: "center", gap: 12 },
  /** Above the dial: the step's heading, centred in the band. */
  bandTop: { justifyContent: "center", gap: 8 },
  /** Below the dial: the scale's words at the top, the step's button at the foot, and its note between. */
  bandBottom: { justifyContent: "space-between" },
  buttonSlot: { alignSelf: "stretch" },
  bandMiddle: { flex: 1, alignSelf: "stretch", alignItems: "center", justifyContent: "center", gap: 12 },
  kicker: { fontFamily: fonts.display, fontSize: 18, color: c.hint, textAlign: "center" },
  bigName: { fontFamily: fonts.display, fontSize: 52, lineHeight: 58, color: c.word, textAlign: "center" },
  headline: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: c.word, textAlign: "center" },
  prompt: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: c.word, textAlign: "center" },
  note: { fontSize: 15, lineHeight: 21, fontWeight: "600", color: c.hint, textAlign: "center" },
  rule: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: c.hint, textAlign: "center", paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, backgroundColor: c.chip, overflow: "hidden" },
  secretTag: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: c.chip },
  secretTagText: { fontFamily: fonts.display, fontSize: 14, color: c.word },
  banner: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 12, minHeight: 76, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, backgroundColor: c.button },
  bannerTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 23, color: c.onButton },
  bannerText: { fontSize: 13.5, lineHeight: 18, fontWeight: "600", color: c.onButton },
  bigButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 60, paddingHorizontal: 20, borderRadius: 30, backgroundColor: c.button },
  bigButtonText: { flexShrink: 1, fontFamily: fonts.display, fontSize: 19, color: c.onButton },
  callRow: { alignSelf: "stretch", flexDirection: "row", gap: 12 },
  teamBadge: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
  teamBadgeText: { fontFamily: fonts.display, fontSize: 15, color: c.onTeam },
  resultTitle: { fontFamily: fonts.display, fontSize: 44, lineHeight: 50, color: c.button, textAlign: "center" },
  resultPoints: { fontFamily: fonts.display, fontSize: 28, color: c.word, textAlign: "center" },
  callResult: { fontFamily: fonts.display, fontSize: 17, textAlign: "center" },
  tallyLabel: { fontSize: 12.5, fontWeight: "700", color: c.faint, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: -6 },
  tally: { flexDirection: "row", gap: 10 },
  tallyChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16 },
  tallyText: { fontFamily: fonts.display, fontSize: 17, color: c.onTeam },
  pop: { alignItems: "center", gap: 4 },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1, borderColor: c.pillEdge, backgroundColor: c.card },
  pillText: { fontSize: 14.5, fontWeight: "700", color: c.word },
});
