import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import {
  autoStepTo,
  clearFirstStretch,
  inTurnWindow,
  newChase,
  ORIGINAL_RUNNER,
  previewChase,
  stepChase,
  straightOnStep,
  swipe,
  turnCue,
  warned,
  type ChaseEnd,
  type ChasePreview,
  type ChaseState,
  type Swipe,
  type Way,
} from "@/lib/games/chase";
import { CLEAN_TURN } from "@/lib/games/chaseCorners";
import { touchDown, touchMove } from "@/lib/games/chaseTouch";
import { newSeed } from "@/lib/games/random";
import { GAME_VIEWS } from "@/lib/games/playArea";
import type { Size } from "@/lib/games/fit";
import { fixedColours, fonts, radius, spacing, typography } from "@/theme";
import { FARMER, JOSH_QUEK, WILFRED, type Look } from "@shared/world";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PanResponder, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { hapticSelect } from "@/components/ui";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";
import { CharacterPicker, useAvatarArt, useGameLook } from "./GameCharacter";

const c = fixedColours.games.chase;
const PHONE_BOARD = { width: GAME_VIEWS.chase.size, height: 700 };
/** How long a clean turn's cue stays up, and its flash over the board. */
const CLEAN_CUE_SECONDS = 0.9;
const CLEAN_FLASH_SECONDS = 0.3;
/** The corner drill's course (test builds only): its first corner turns right. */
const CORNER_DRILL_SEED = 1;

const KEYS: Record<string, Swipe> = {
  ArrowLeft: "left",
  a: "left",
  A: "left",
  ArrowRight: "right",
  d: "right",
  D: "right",
  ArrowUp: "up",
  w: "up",
  W: "up",
  ArrowDown: "down",
  s: "down",
  S: "down",
};

const CHASERS: readonly { name: string; look: Look }[] = [
  { name: "Josh K.", look: FARMER.look },
  { name: "Wilfred T.", look: WILFRED.look },
  { name: "Josh Q.", look: JOSH_QUEK.look },
];

const ENDINGS: Record<ChaseEnd["kind"], string> = {
  gap: "Splash! You missed the jump over the stream.",
  pit: "Whoops! You fell in a pit.",
  branch: "Bonk! A low branch. Swipe down to slide under.",
  wall: "You ran into a hedge.",
  corner: "You missed the turn and met the hedge.",
  stumble: "You tripped twice.",
};

const endLine = (end: ChaseEnd | null) =>
  end ? `${ENDINGS[end.kind]} Josh K., Wilfred T. and Josh Q. ${end.kind === "pit" ? "pulled you out" : "caught you"} for a group hug.` : null;

const WAY_ICONS: Record<Way, keyof typeof Ionicons.glyphMap> = { [-1]: "arrow-back", 0: "arrow-up", 1: "arrow-forward" };
const WAY_NAMES: Record<Way, string> = { [-1]: "left", 0: "straight", 1: "right" };

/**
 * Over the board while you're in a turn zone: an arrow each way the path
 * goes, bright at the clean moment, the way you've swiped filled in. A coin
 * marks the way with more coins on it. Straight on needs no swipe.
 */
const TurnCue = ({ state }: { state: ChaseState }) => {
  const cue = turnCue(state);
  if (!cue) return null;
  return (
    <View style={styles.cue} pointerEvents="none" testID="chase-turn-cue">
      {cue.exits.map(({ way, flavour }) => {
        const picked = cue.queued === way;
        const lit = cue.clean && cue.queued === 0 && way !== 0;
        return (
          <View
            key={way}
            testID={`chase-turn-${WAY_NAMES[way]}`}
            accessibilityLabel={way === 0 ? "Straight on" : `Swipe ${WAY_NAMES[way]} to turn`}
            style={[styles.cueWay, way === 0 && styles.cueStraight, lit && styles.cueLit, picked && styles.cuePicked]}
          >
            {lit ? <View style={styles.laneMark} testID="chase-turn-clean" /> : null}
            <Ionicons name={picked ? "checkmark" : WAY_ICONS[way]} size={way === 0 ? 22 : 30} color={picked ? c.cue : c.cueInk} />
            {flavour === "coins" ? <View style={styles.cueCoin} /> : null}
          </View>
        );
      })}
    </View>
  );
};

/** A clean turn: a flash over the board, and its points. */
const CleanCue = ({ state }: { state: ChaseState }) => {
  const since = state.cleanAt === null ? Infinity : state.time - state.cleanAt;
  if (since > CLEAN_CUE_SECONDS || state.end) return null;
  return (
    <>
      {since < CLEAN_FLASH_SECONDS ? <View pointerEvents="none" style={[styles.flash, { opacity: 0.18 * (1 - since / CLEAN_FLASH_SECONDS) }]} /> : null}
      <View style={styles.cleanRow} pointerEvents="none">
        <Text style={styles.clean} testID="chase-clean">
          Clean turn! +{CLEAN_TURN.points}
        </Text>
      </View>
    </>
  );
};

const HOW_TO: readonly { icon: keyof typeof Ionicons.glyphMap; label: string; zone?: boolean }[] = [
  { icon: "swap-horizontal", label: "Lanes" },
  { icon: "arrow-up", label: "Jump" },
  { icon: "arrow-down", label: "Slide" },
  { icon: "return-up-forward", label: "Turn on yellow", zone: true },
];

/** How to play, on the start card: each swipe as its arrow, the turn on the zone's yellow. */
const HowTo = () => (
  <View style={styles.howTo} pointerEvents="none" testID="chase-how-to">
    {HOW_TO.map((item) => (
      <View key={item.label} style={styles.howItem}>
        <View style={[styles.howIcon, item.zone && styles.howZone]}>
          <Ionicons name={item.icon} size={18} color={item.zone ? c.cueInk : fixedColours.games.text} />
        </View>
        <Text style={styles.howLabel}>{item.label}</Text>
      </View>
    ))}
  </View>
);

type StageModule = typeof import("@/world/ChaseStage");
type Stage = StageModule["ChaseStage"];

let stageLoad: Promise<Stage> | null = null;
let loadedStage: Stage | null = null;

const loadStage = () =>
  (stageLoad ??= import("@/world/ChaseStage").then(
    ({ ChaseStage }) => (loadedStage = ChaseStage),
    (error: unknown) => {
      stageLoad = null;
      throw error;
    }
  ));

type StageProps = { state: ChaseState; width: number; height: number; look: Look };

/**
 * The scene's drawing, loaded on first use. A failed load can be tried
 * again (`retry`); one that worked is kept for every later visit.
 */
const useStageLoad = () => {
  const [stage, setStage] = useState<Stage | null>(() => loadedStage);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (stage) return;
    let live = true;
    loadStage().then(
      (loaded) => live && setStage(() => loaded),
      () => live && setFailed(true)
    );
    return () => {
      live = false;
    };
  }, [stage, attempt]);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  return { stage, failed, retry };
};

/** The stage once it's loaded: the sky until then. */
const StageSlot = ({ stage: LoadedStage, ...props }: StageProps & { stage: Stage | null }) =>
  LoadedStage ? <LoadedStage {...props} /> : <View style={[styles.loadingBoard, { width: props.width, height: props.height }]} />;

const LANE_NAMES = ["left", "middle", "right"] as const;

const Pills = ({ state }: { state: ChaseState }) => (
  <View style={styles.pills} pointerEvents="none">
    {/* Which lane you're heading for, for the checks: nothing to see. */}
    <View style={styles.laneMark} testID={`chase-lane-${LANE_NAMES[state.lane + 1]}`} />
    <View style={styles.pill} testID="chase-coins">
      <View style={styles.coinDot} />
      <Text style={styles.pillText}>{state.coins.toLocaleString()}</Text>
    </View>
    {warned(state) && !state.end ? (
      <View style={[styles.pill, styles.warn]} testID="chase-warned">
        <Text style={styles.pillText}>They&apos;re right behind you!</Text>
      </View>
    ) : null}
  </View>
);

export const ChaseGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  chaseScene,
  autoplay,
  chaseDrill,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  /** Test builds only: a still moment of a run. */
  chaseScene?: ChasePreview;
  /** Test builds only: a practice run that plays itself to this score, then misses a corner. */
  autoplay?: number;
  /** Test builds only: a practice run with the corners left to you, or in slow motion. */
  chaseDrill?: { corners: boolean; lanes?: boolean; slow: number };
}) => {
  const session = useGameSession<ChaseState>("chase");
  const picked = useGameLook("chase");
  const look = picked ?? ORIGINAL_RUNNER;
  const art = useAvatarArt(true);
  const { stage, failed: stageFailed, retry: retryStage } = useStageLoad();
  const { run, setRun, phase } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const preview = useMemo(() => (chaseScene ? previewChase(chaseScene) : newChase(1)), [chaseScene]);
  const practice = !!autoplay || !!chaseDrill;
  const latest = useLatest({ session, still: !!chaseScene, practice, lanes: !!chaseDrill?.lanes, cornerDrill: !!chaseDrill?.corners, stage, stageFailed, retryStage });
  const scene = run ?? preview;
  const running = phase === "playing" && active && !session.paused;

  const step = useMemo(() => (autoplay ? autoStepTo(autoplay) : chaseDrill?.corners ? straightOnStep : stepChase), [autoplay, chaseDrill?.corners]);
  // A drill's slow motion. In the corner drill it's only in the turn zones,
  // where the driver has to swipe in time; between corners the run goes at speed.
  const slow = chaseDrill?.slow ?? 1;
  const corners = !!chaseDrill?.corners;
  useGameLoop(running, (dt) => setRun((state) => state && advance(state, dt * (corners && !inTurnWindow(state) ? 1 : slow), step)));

  const start = () => {
    const { session: current, still, practice: unsaved, lanes, cornerDrill, stage: ready, stageFailed: failed, retryStage: retry } = latest.current;
    if (current.phase !== "ready" || still) return;
    // Not before the course can be drawn: a tap after a failed load tries it again.
    if (!ready) {
      if (failed) retry();
      return;
    }
    // A run that plays itself, or a drill, is never saved.
    // The corner drill is always the same course, so a check knows which way its first corner turns.
    const seed = cornerDrill ? CORNER_DRILL_SEED : newSeed();
    current.begin(lanes ? clearFirstStretch(newChase(seed)) : newChase(seed), unsaved);
  };

  const move = (way: Swipe) => {
    if (latest.current.session.phase !== "playing") return;
    setRun((state) => (state ? swipe(state, way) : state));
  };

  // One touch, one action (chaseTouch.ts): a finger that has swiped, or that
  // started the run, does nothing more until it lifts and comes down again.
  const [finger] = useState(() => ({ touch: touchDown(0, 0, true) }));
  const hands = useLatest({ start, move });
  const [responder] = useState(() => {
    const page = (event: GestureResponderEvent) => [event.nativeEvent.pageX, event.nativeEvent.pageY] as const;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onMoveShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onPanResponderGrant: (event) => {
        const starting = latest.current.session.phase !== "playing";
        hands.current.start();
        finger.touch = touchDown(...page(event), starting);
      },
      onPanResponderMove: (event) => {
        const moved = touchMove(finger.touch, ...page(event));
        finger.touch = moved.touch;
        if (moved.swipe) hands.current.move(moved.swipe);
      },
    });
  });

  // A clean turn is felt as well as seen.
  const cleanAt = run?.cleanAt ?? null;
  useEffect(() => {
    if (cleanAt !== null && !chaseScene) hapticSelect();
  }, [cleanAt, chaseScene]);

  useWebKeys(
    (key, down, event) => {
      const current = latest.current.session;
      if (key === " ") {
        event.preventDefault();
        if (!down || event.repeat) return;
        if (current.phase === "over") {
          if (current.canRestartByKey()) current.restart();
        } else if (current.phase === "ready") start();
        else move("up");
        return;
      }
      const way = KEYS[key];
      if (!way || current.phase === "over") return;
      event.preventDefault();
      if (!down || event.repeat) return;
      if (current.phase === "ready") start();
      else move(way);
    },
    undefined,
    active && !session.paused
  );

  // Their names straight away; their faces once the art has loaded.
  const faces = CHASERS.map((chaser) => (
    <View key={chaser.name} style={styles.chaser}>
      {art ? <art.CharacterHead look={chaser.look} size={30} /> : <View style={styles.loadingChaser} />}
      <Text style={styles.chaserName}>{chaser.name}</Text>
    </View>
  ));

  return (
    <GameFrame
      game="chase"
      background={c.sky}
      ink={c.ink}
      statusBar="dark"
      session={session}
      score={run?.score ?? (chaseScene ? scene.score : 0)}
      world={board}
      onBoard={setBoard}
      stageHandlers={responder.panHandlers}
      startHint={stage ? startHintFor("Tap", "press an arrow") : stageFailed ? "Couldn't load the garden. Tap to try again." : "Getting the garden ready…"}
      hideStartCard={!!chaseScene}
      overDetail={run?.over ? endLine(run.end) : null}
      startExtra={
        <View style={styles.extra} pointerEvents="box-none">
          <CharacterPicker
            game="chase"
            picture={(pick, loaded) => <loaded.CharacterHead look={pick} size={34} />}
            original={art ? <art.CharacterHead look={ORIGINAL_RUNNER} size={34} /> : <View style={styles.loading} />}
          />
          <HowTo />
          <Text style={styles.after} pointerEvents="none">
            On your heels
          </Text>
          <View style={styles.chasers} pointerEvents="none" testID="chase-chasers">
            {faces}
          </View>
        </View>
      }
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <StageSlot stage={stage} state={scene} width={width} height={height} look={look} />
      {phase === "playing" || chaseScene ? (
        <>
          <CleanCue state={scene} />
          <TurnCue state={scene} />
          <Pills state={scene} />
        </>
      ) : null}
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  extra: { alignItems: "center", gap: spacing.xs },
  after: { ...typography.caption, color: fixedColours.games.text, marginTop: spacing.sm, opacity: 0.8 },
  chasers: { flexDirection: "row", gap: spacing.md, minHeight: 50 },
  chaser: { alignItems: "center", gap: 2 },
  chaserName: { ...typography.caption, color: fixedColours.games.text },
  loading: { width: 34, height: 34, borderRadius: 17, backgroundColor: fixedColours.games.loadingFace },
  loadingChaser: { width: 30, height: 30, borderRadius: 15, backgroundColor: fixedColours.games.loadingFace },
  loadingBoard: { backgroundColor: c.sky },
  pills: { position: "absolute", left: spacing.sm, top: spacing.sm, right: spacing.sm, flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.lg,
    backgroundColor: c.pill,
  },
  warn: { backgroundColor: c.warn },
  pillText: { fontFamily: fonts.display, fontSize: 15, color: c.pillText },
  coinDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: c.coin },
  laneMark: { position: "absolute", left: 0, top: 0, width: 2, height: 2 },
  cue: { position: "absolute", left: 0, right: 0, top: "17%", flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.md },
  cueWay: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.cue,
    borderWidth: 3,
    borderColor: c.cueInk,
  },
  cueStraight: { width: 42, height: 42, borderRadius: 21, opacity: 0.85 },
  cueLit: { backgroundColor: c.cueClean, transform: [{ scale: 1.12 }] },
  cuePicked: { backgroundColor: c.cueInk },
  cueCoin: { position: "absolute", right: -5, top: -5, width: 18, height: 18, borderRadius: 9, backgroundColor: c.coin, borderWidth: 2, borderColor: c.cueInk },
  flash: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: c.flash },
  cleanRow: { position: "absolute", left: 0, right: 0, top: "30%", alignItems: "center" },
  clean: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: c.cueInk,
    backgroundColor: c.cueClean,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  howTo: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  howItem: { alignItems: "center", gap: 2, width: 64 },
  howIcon: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: c.pill },
  howZone: { backgroundColor: c.cueClean },
  howLabel: { ...typography.caption, fontSize: 11, color: fixedColours.games.text, textAlign: "center" },
});
