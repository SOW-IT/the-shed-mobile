import { hapticSelect } from "@/components/ui";
import { useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import { touchDown, touchMove } from "@/lib/games/chaseTouch";
import {
  advanceTo,
  autoTick,
  newSnakes,
  nextStepAt,
  previewSnakes,
  previewTrail,
  tick,
  turn,
  type Dir,
  type SnakesEnd,
  type SnakesPreview,
  type SnakesState,
} from "@/lib/games/snakes";
import { newSeed } from "@/lib/games/random";
import { GAME_VIEWS } from "@/lib/games/playArea";
import type { Size } from "@/lib/games/fit";
import { spacing } from "@/theme";
import { worldColours } from "@/worldColours";
import type { Look } from "@shared/world";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, View } from "react-native";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";
import { CharacterPicker, useGameLook } from "./GameCharacter";
import { BADGE, SNAKES_PIECES } from "./snakesArt";
import { Preload, Sprite } from "./Sprite";

const c = worldColours.snakes;
const PHONE_BOARD = { width: GAME_VIEWS.snakes.size, height: 640 };
/** A new run, to check a run kept on the phone against (useGameSession). */
const FRESH_SNAKES = () => newSnakes(1);

const KEYS: Record<string, Dir> = {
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

const OBSTACLE_NAMES = { rock: "a rock", pot: "a flowerpot", scarecrow: "the scarecrow" } as const;

const endLine = (end: SnakesEnd | null) => {
  if (!end) return null;
  switch (end.kind) {
    case "wall":
      return "Bonk! You ran into the hedge.";
    case "self":
      return "Ouch! You ran into your own tail.";
    case "obstacle":
      return `Bonk! You ran into ${OBSTACLE_NAMES[end.obstacle]}.`;
    case "full":
      return "You filled the whole garden!";
  }
};

type StageModule = typeof import("@/world/SnakesStage");
type Stage = StageModule["SnakesStage"];

let stageLoad: Promise<Stage> | null = null;
let loadedStage: Stage | null = null;

const loadStage = () =>
  (stageLoad ??= import("@/world/SnakesStage").then(
    ({ SnakesStage }) => (loadedStage = SnakesStage),
    (error: unknown) => {
      stageLoad = null;
      throw error;
    }
  ));

/** The garden's drawing, loaded on first use; a failed load can be tried again. */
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

/** A small garden snake for the picker's "just the snake". */
const SnakeBadge = () => (
  <View testID="snakes-badge">
    <Sprite source={BADGE} style={styles.badge} plain={styles.badgePlain} />
  </View>
);

export const SnakesGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  snakesScene,
  autoplay,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  /** Test builds only: a still moment of a run. */
  snakesScene?: SnakesPreview;
  /** Test builds only: a practice run that steers itself to this score, then into the hedge. */
  autoplay?: number;
}) => {
  // The run's clock, in seconds. A frame only adds to it; a step happens
  // (and the board redraws) only when one falls due.
  const clock = useRef(0);
  // A run carried on goes on from its own time, not from a clock at 0.
  const session = useGameSession<SnakesState>("snakes", {
    fresh: FRESH_SNAKES,
    carryOn: (kept) => {
      clock.current = kept.time;
      return kept;
    },
  });
  const look: Look | null = useGameLook("snakes");
  const { stage: LoadedStage, failed: stageFailed, retry: retryStage } = useStageLoad();
  const { run, setRun, phase, begin } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const preview = useMemo(() => (snakesScene ? previewSnakes(snakesScene) : newSnakes(1)), [snakesScene]);
  // The game-over preview is a finished run: its card shows, and it isn't saved.
  const finished = snakesScene === "over";
  useEffect(() => {
    if (finished) begin(preview, true);
  }, [finished, begin, preview]);
  const scene = run ?? preview;
  const running = phase === "playing" && active && !session.paused;
  const step = useMemo(() => (autoplay ? autoTick(autoplay) : tick), [autoplay]);

  const runRef = useLatest(run);
  useGameLoop(running, (dt) => {
    clock.current += dt;
    const current = runRef.current;
    if (!current || current.over || clock.current < nextStepAt(current)) return;
    const at = clock.current;
    setRun((state) => state && advanceTo(state, at, step));
  });

  // A bite is felt as well as seen (the crash is the game-over card's).
  const bites = run?.bites ?? 0;
  useEffect(() => {
    if (bites > 0 && !snakesScene) hapticSelect();
  }, [bites, snakesScene]);

  const latest = useLatest({ session, still: !!snakesScene, autoplay, stage: LoadedStage, stageFailed, retryStage });

  /** Starts a run if one can start. True when a run is on, so a turn can follow. */
  const start = () => {
    const { session: current, still, autoplay: auto, stage: ready, stageFailed: failed, retryStage: retry } = latest.current;
    if (still || current.phase === "over") return false;
    if (current.phase === "playing") return true;
    // Not before the garden can be drawn: a tap after a failed load tries it again.
    if (!ready) {
      if (failed) retry();
      return false;
    }
    clock.current = 0;
    // A run that steers itself is never saved.
    current.begin(newSnakes(newSeed()), auto !== undefined);
    return true;
  };

  const steer = (dir: Dir) => setRun((state) => (state && !state.over ? turn(state, dir) : state));

  // One touch, one turn: a swipe as soon as it has gone far enough (Garden
  // Dash's rule, src/lib/games/chaseTouch.ts). The touch that starts a run
  // can be its first turn too.
  const [finger] = useState(() => ({ touch: touchDown(0, 0, true), on: false }));
  const hands = useLatest({ start, steer });
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onMoveShouldSetPanResponder: () => latest.current.session.phase === "playing",
      onPanResponderGrant: (event) => {
        finger.on = hands.current.start();
        finger.touch = touchDown(event.nativeEvent.pageX, event.nativeEvent.pageY);
      },
      onPanResponderMove: (event) => {
        if (!finger.on) return;
        const moved = touchMove(finger.touch, event.nativeEvent.pageX, event.nativeEvent.pageY);
        finger.touch = moved.touch;
        if (moved.swipe) hands.current.steer(moved.swipe);
      },
    })
  );

  useWebKeys(
    (key, down, event) => {
      const current = latest.current.session;
      if (key === " ") {
        event.preventDefault();
        if (!down || event.repeat) return;
        if (current.phase === "over") {
          if (current.canRestartByKey()) current.restart();
        } else start();
        return;
      }
      const dir = KEYS[key];
      if (!dir) return;
      event.preventDefault();
      if (!down || event.repeat || current.phase === "over") return;
      if (start()) steer(dir);
    },
    undefined,
    active && !session.paused
  );

  return (
    <GameFrame
      game="snakes"
      background={worldColours.lawn}
      ink={c.ink}
      statusBar="dark"
      session={session}
      score={run?.score ?? (snakesScene ? scene.score : 0)}
      world={board}
      onBoard={setBoard}
      stageHandlers={responder.panHandlers}
      startHint={LoadedStage ? startHintFor("Swipe", "press an arrow") : stageFailed ? "Couldn't load the garden. Tap to try again." : "Getting the garden ready…"}
      hideStartCard={!!snakesScene}
      overDetail={run?.over ? endLine(run.end) : null}
      startExtra={
        <View style={styles.extra} pointerEvents="box-none">
          <CharacterPicker game="snakes" picture={(pick, loaded) => <loaded.CharacterHead look={pick} size={34} />} original={<SnakeBadge />} />
        </View>
      }
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <Preload sources={SNAKES_PIECES} />
      {LoadedStage ? (
        <LoadedStage state={scene} width={width} height={height} look={look} trail={previewTrail(snakesScene)} still={!!snakesScene} />
      ) : (
        <View style={[styles.loadingBoard, { width, height }]} />
      )}
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  extra: { alignItems: "center", gap: spacing.xs },
  loadingBoard: { backgroundColor: worldColours.lawn },
  badge: { width: 40, height: 34 },
  badgePlain: { borderRadius: 17, backgroundColor: c.goBack.bg },
});
