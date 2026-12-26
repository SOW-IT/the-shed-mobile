import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import {
  autoStepTo,
  dawdling,
  newCrossing,
  ORIGINAL_GARDENER,
  press,
  previewCrossing,
  rowAt,
  stepCrossing,
  touchDown,
  touchMoved,
  touchUp,
  type CrossingEnd,
  type CrossingPreview,
  type CrossingState,
  type Move,
} from "@/lib/games/crossing";
import { newSeed } from "@/lib/games/random";
import { GAME_VIEWS } from "@/lib/games/playArea";
import type { Size } from "@/lib/games/fit";
import { fixedColours, fonts, radius, spacing } from "@/theme";
import { worldColours } from "@/worldColours";
import type { Look } from "@shared/world";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PanResponder, StyleSheet, Text, View } from "react-native";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";
import { CharacterPicker, useAvatarArt, useGameLook } from "./GameCharacter";
import { Preload } from "./Sprite";
import { CROSSING_PIECES } from "./crossingArt";

const c = worldColours.crossing;
const PHONE_BOARD = { width: GAME_VIEWS.crossing.size, height: 700 };
/** A new run, to check a run kept on the phone against (useGameSession). */
const FRESH_CROSSING = () => newCrossing(1);

const KEYS: Record<string, Move> = {
  ArrowLeft: "left",
  a: "left",
  A: "left",
  ArrowRight: "right",
  d: "right",
  D: "right",
  ArrowUp: "up",
  w: "up",
  W: "up",
  " ": "up",
  ArrowDown: "down",
  s: "down",
  S: "down",
};

const VEHICLE_NAMES = { tractor: "a tractor", excavator: "an excavator", ute: "the garden ute", cart: "a barrow cart", mower: "a ride-on mower" } as const;

const JOSH = "Josh K. rode over on his mower and shooed you off the lawn.";

const endLine = (state: CrossingState, end: CrossingEnd | null) => {
  if (!end) return null;
  const row = rowAt(state, end.row);
  switch (end.kind) {
    case "hit":
      return `Bump! You hopped into the way of ${row?.kind === "road" ? VEHICLE_NAMES[row.vehicle] : "something"}.`;
    case "train":
      return "Toot toot! The garden train came through.";
    case "splash":
      return row?.kind === "lilies" ? "Splash! You missed the lily pad." : "Splash! You missed the plank.";
    case "swept":
      return "Splash! The plank carried you off the side.";
    case "idle":
      return `You didn't get any further for 7 seconds. ${JOSH}`;
    case "behind":
      return `You fell behind. ${JOSH}`;
  }
};

type StageModule = typeof import("@/world/CrossingStage");
type Stage = StageModule["CrossingStage"];

let stageLoad: Promise<Stage> | null = null;
let loadedStage: Stage | null = null;

const loadStage = () =>
  (stageLoad ??= import("@/world/CrossingStage").then(
    ({ CrossingStage }) => (loadedStage = CrossingStage),
    (error: unknown) => {
      stageLoad = null;
      throw error;
    }
  ));

type StageProps = { state: CrossingState; width: number; height: number; look: Look };

/**
 * The garden's drawing, loaded on first use. A failed load can be tried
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

/** The stage once it's loaded: the lawn until then. */
const StageSlot = ({ stage: LoadedStage, ...props }: StageProps & { stage: Stage | null }) =>
  LoadedStage ? <LoadedStage {...props} /> : <View style={[styles.loadingBoard, { width: props.width, height: props.height }]} />;

const Pills = ({ state }: { state: CrossingState }) => (
  <View style={styles.pills} pointerEvents="none">
    <View style={styles.pill} testID="crossing-coins">
      <View style={styles.coinDot} />
      <Text style={styles.pillText}>{state.coins.toLocaleString()}</Text>
    </View>
    {dawdling(state) ? (
      <View style={[styles.pill, styles.warn]} testID="crossing-dawdling">
        <Text style={styles.pillText}>Hop on! Josh is coming.</Text>
      </View>
    ) : null}
  </View>
);

export const CrossingGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  crossingScene,
  autoplay,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  /** Test builds only: a still moment of a run. */
  crossingScene?: CrossingPreview;
  /** Test builds only: a practice run that plays itself to this score, then stands still for Josh. */
  autoplay?: number;
}) => {
  const session = useGameSession<CrossingState>("crossing", { fresh: FRESH_CROSSING });
  const picked = useGameLook("crossing");
  const look = picked ?? ORIGINAL_GARDENER;
  const art = useAvatarArt(true);
  const { stage, failed: stageFailed, retry: retryStage } = useStageLoad();
  const { run, setRun, phase, begin } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const preview = useMemo(() => (crossingScene ? previewCrossing(crossingScene) : newCrossing(1)), [crossingScene]);
  // The game-over preview is a finished run: its card shows, and it isn't saved.
  const finished = crossingScene === "over";
  useEffect(() => {
    if (finished) begin(preview, true);
  }, [finished, begin, preview]);
  const latest = useLatest({ session, still: !!crossingScene, autoplay, stage, stageFailed, retryStage });
  const scene = run ?? preview;
  const running = phase === "playing" && active && !session.paused;

  const step = useMemo(() => (autoplay ? autoStepTo(autoplay) : stepCrossing), [autoplay]);
  useGameLoop(running, (dt) => setRun((state) => state && advance(state, dt, step)));

  /** Starts a run if one can start. True when a run is on, so a hop can follow. */
  const start = () => {
    const { session: current, still, autoplay: auto, stage: ready, stageFailed: failed, retryStage: retry } = latest.current;
    if (still || current.phase === "over") return false;
    if (current.phase === "playing") return true;
    // Not before the garden can be drawn: a tap after a failed load tries it again.
    if (!ready) {
      if (failed) retry();
      return false;
    }
    // A run that plays itself is never saved.
    current.begin(newCrossing(newSeed()), !!auto);
    return true;
  };

  const hop = (way: Move) => setRun((state) => (state && !state.over ? press(state, way) : state));

  // One touch, one hop: a swipe as soon as it has gone far enough, or a tap
  // (forward) when the finger lifts. The touch that starts a run hops too.
  const [touch] = useState(() => ({ x: 0, y: 0, on: false, hop: touchDown() }));
  const hands = useLatest({ start, hop });
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onMoveShouldSetPanResponder: () => latest.current.session.phase === "playing",
      onPanResponderGrant: (event) => {
        touch.x = event.nativeEvent.pageX;
        touch.y = event.nativeEvent.pageY;
        touch.hop = touchDown();
        touch.on = hands.current.start();
      },
      onPanResponderMove: (event) => {
        if (!touch.on) return;
        const way = touchMoved(touch.hop, event.nativeEvent.pageX - touch.x, event.nativeEvent.pageY - touch.y);
        if (way) hands.current.hop(way);
      },
      onPanResponderRelease: () => {
        if (!touch.on) return;
        const way = touchUp(touch.hop);
        if (way) hands.current.hop(way);
      },
    })
  );

  useWebKeys(
    (key, down, event) => {
      const current = latest.current.session;
      const way = KEYS[key];
      if (!way) return;
      event.preventDefault();
      if (!down || event.repeat) return;
      if (current.phase === "over") {
        if (key === " " && current.canRestartByKey()) current.restart();
        return;
      }
      if (start()) hop(way);
    },
    undefined,
    active && !session.paused
  );

  return (
    <GameFrame
      game="crossing"
      background={worldColours.lawn}
      ink={c.ink}
      statusBar="dark"
      session={session}
      score={run?.score ?? (crossingScene ? scene.score : 0)}
      world={board}
      onBoard={setBoard}
      stageHandlers={responder.panHandlers}
      startHint={stage ? startHintFor("Tap", "press an arrow") : stageFailed ? "Couldn't load the garden. Tap to try again." : "Getting the garden ready…"}
      hideStartCard={!!crossingScene}
      overDetail={run?.over ? endLine(run, run.end) : null}
      startExtra={
        <View style={styles.extra} pointerEvents="box-none">
          <CharacterPicker
            game="crossing"
            picture={(pick, loaded) => <loaded.CharacterHead look={pick} size={34} />}
            original={art ? <art.CharacterHead look={ORIGINAL_GARDENER} size={34} /> : <View style={styles.loading} />}
          />
        </View>
      }
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <Preload sources={CROSSING_PIECES} />
      <StageSlot stage={stage} state={scene} width={width} height={height} look={look} />
      {phase === "playing" || (crossingScene && !finished) ? <Pills state={scene} /> : null}
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  extra: { alignItems: "center", gap: spacing.xs },
  loading: { width: 34, height: 34, borderRadius: 17, backgroundColor: fixedColours.games.loadingFace },
  loadingBoard: { backgroundColor: worldColours.lawn },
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
});
