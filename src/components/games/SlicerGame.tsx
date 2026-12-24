import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import {
  autoStepTo,
  bladeDown,
  bladeMove,
  bladesUp,
  bladeUp,
  boardPoint,
  fromWave,
  hangingStart,
  newSlicer,
  previewSlicer,
  stepSlicer,
  type SlicerEnd,
  type SlicerPreview,
  type SlicerState,
} from "@/lib/games/slicer";
import { newSeed } from "@/lib/games/random";
import { GAME_VIEWS } from "@/lib/games/playArea";
import type { Size } from "@/lib/games/fit";
import { fixedColours } from "@/theme";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Platform, StyleSheet, View, type GestureResponderEvent, type NativeTouchEvent, type ViewInstance } from "react-native";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";
import { Sideways, useSideways } from "./Sideways";
import { Preload } from "./Sprite";
import { SLICER_PIECES } from "./slicerArt";

const c = fixedColours.games.slicer;
/** Until the frame has measured: an iPhone held sideways. */
const PHONE_BOARD = { width: 760, height: GAME_VIEWS.slicer.size };
/** A new run, to check a run kept on the phone against (useGameSession). */
const FRESH_SLICER = () => newSlicer(PHONE_BOARD.width, PHONE_BOARD.height, 1);
/** Haptics no closer together than this (ms), so a combo is a ripple, not a buzz. */
const HAPTIC_GAP_MS = 45;

const ENDINGS: Record<SlicerEnd, string> = {
  misses: "Your last life went on a piece that fell.",
  hive: "Your last life went on a beehive. Bzzz!",
  gnome: "Your last life went on Josh K.'s garden gnome.",
};

type StageModule = typeof import("@/world/SlicerStage");
type Stage = StageModule["SlicerStage"];

let stageLoad: Promise<Stage> | null = null;
let loadedStage: Stage | null = null;

const loadStage = () =>
  (stageLoad ??= import("@/world/SlicerStage").then(
    ({ SlicerStage }) => (loadedStage = SlicerStage),
    (error: unknown) => {
      stageLoad = null;
      throw error;
    }
  ));

/** The board's drawing, loaded on first use. A failed load can be tried again. */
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

/** Seconds, on the clock touches are stamped with. */
const touchSeconds = (touch: { timestamp?: number }, fallback: number) =>
  (typeof touch.timestamp === "number" && Number.isFinite(touch.timestamp) && touch.timestamp > 0 ? touch.timestamp : fallback) / 1000;

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** The touches still down in an event, or the mouse as touch 0 when there are none listed. */
const touchesOf = (event: GestureResponderEvent): readonly Pick<NativeTouchEvent, "identifier" | "pageX" | "pageY" | "timestamp">[] => {
  const { touches } = event.nativeEvent;
  return touches.length > 0 ? touches : [event.nativeEvent];
};

/** Slicer: swipe across the Garden's produce as it's tossed up. */
export const SlicerGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  slicerScene,
  autoplay,
  hang = false,
  slicerWave,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  /** Test builds only: a still moment of a run. */
  slicerScene?: SlicerPreview;
  /** Test builds only: a practice run that slices on its own to this score, then lets three pieces fall. */
  autoplay?: number;
  /** Test builds only: a practice run that opens with three tomatoes hanging still, to slice in one swipe. */
  hang?: boolean;
  /** Test builds only: a practice run that starts at this wave, logging how long its frames take. */
  slicerWave?: number;
}) => {
  // The run itself, changed in place; `run` is a fresh shallow copy each frame, so the board draws it.
  const sim = useRef<SlicerState | null>(null);
  // Haptics on a slice and on a hazard, where the phone has them.
  const felt = useRef({ sliced: 0, hazards: 0, at: 0 });
  const session = useGameSession<SlicerState>("slicer", {
    fresh: FRESH_SLICER,
    // A run carried on is the simulation again, and what it's sliced so far isn't felt again.
    carryOn: (kept) => {
      sim.current = kept;
      felt.current = { sliced: kept.sliced, hazards: kept.hazardsHit, at: 0 };
      return { ...kept };
    },
  });
  const { stage: LoadedStage, failed: stageFailed, retry: retryStage } = useStageLoad();
  const { run, setRun, phase } = session;
  const [board, setBoard] = useState<Size | null>(null);
  // A run keeps the board it started on, fitted to the screen if the screen
  // changes (as Flap's does); only between runs does the board follow it.
  const { width, height } = run ? { width: run.width, height: run.height } : (board ?? PHONE_BOARD);
  // Played sideways, like Mystic Man: an iPhone turns to landscape, elsewhere it's drawn turned.
  const { turned, insets } = useSideways(active);
  const preview = useMemo(() => previewSlicer(slicerScene ?? "start", width, height), [slicerScene, width, height]);
  const scene = run ?? preview;
  const running = phase === "playing" && active && !session.paused;

  const feel = useCallback((state: SlicerState) => {
    const last = felt.current;
    const slicedNow = state.sliced > last.sliced;
    const hitNow = state.hazardsHit > last.hazards;
    last.sliced = state.sliced;
    last.hazards = state.hazardsHit;
    if (Platform.OS === "web" || (!slicedNow && !hitNow)) return;
    const at = Date.now();
    if (!hitNow && at - last.at < HAPTIC_GAP_MS) return;
    last.at = at;
    const done = hitNow
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    done.catch(() => undefined);
  }, []);

  const step = useMemo(() => (autoplay ? autoStepTo(autoplay) : stepSlicer), [autoplay]);
  // Test builds, on a late-wave run: each 5 s, how long frames took, for a
  // check to read from the log (Metro shows the phone's).
  const frames = useRef({ n: 0, sum: 0, worst: 0, slow: 0, since: 0 });
  const timeFrame = (dt: number, state: SlicerState) => {
    const f = frames.current;
    f.n++;
    f.sum += dt;
    f.worst = Math.max(f.worst, dt);
    if (dt > 1 / 50) f.slow++;
    if (state.time - f.since < 5) return;
    const flying = state.items.filter((item) => item.active).length;
    console.log(`[slicer frames] wave ${state.wave}, ${flying} in the air: ${f.n} frames, mean ${((1000 * f.sum) / f.n).toFixed(1)} ms, slowest ${(1000 * f.worst).toFixed(1)} ms, ${f.slow} over 20 ms`);
    frames.current = { n: 0, sum: 0, worst: 0, slow: 0, since: state.time };
  };
  useGameLoop(running, (dt) => {
    const state = sim.current;
    if (!state) return;
    if (slicerWave !== undefined) timeFrame(dt, state);
    advance(state, dt, step);
    feel(state);
    setRun({ ...state });
  });

  // Where the board is on screen (its box there, which is turned when the
  // game is), to turn a touch into board pixels.
  const boardView = useRef<ViewInstance>(null);
  const rect = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const measure = useCallback(() => {
    boardView.current?.measureInWindow((x, y, w, h) => {
      if (w > 0 && h > 0) rect.current = { x, y, w, h };
    });
  }, []);
  useEffect(measure, [measure, phase, turned]);
  const toBoard = (pageX: number, pageY: number) => boardPoint(rect.current, turned, width, pageX, pageY);

  const latest = useLatest({ session, still: !!slicerScene, autoplay, hang, slicerWave, ready: !!LoadedStage, stageFailed, retryStage, width, height });

  const start = () => {
    const { session: current, still, autoplay: auto, hang: hanging, slicerWave: late, ready, stageFailed: failed, retryStage: retry, width: w, height: h } = latest.current;
    if (current.phase !== "ready" || still) return false;
    if (!ready) {
      if (failed) retry();
      return false;
    }
    felt.current = { sliced: 0, hazards: 0, at: 0 };
    const state = newSlicer(w, h, newSeed());
    if (hanging) hangingStart(state);
    if (late !== undefined) fromWave(state, late);
    frames.current = { n: 0, sum: 0, worst: 0, slow: 0, since: 0 };
    sim.current = state;
    // A run that plays itself, opens on hanging tomatoes or starts late is never saved.
    current.begin({ ...state }, !!auto || hanging || late !== undefined);
    return true;
  };

  // Each finger is its own blade; a finger lifting ends its swipe.
  const track = (event: GestureResponderEvent, ended: boolean) => {
    const state = sim.current;
    const current = latest.current.session;
    // Nothing slices while the run is paused (the leave dialog is up).
    if (!state || current.phase !== "playing" || current.paused) return;
    const fallback = now();
    const native = event.nativeEvent;
    const gone = ended ? native.changedTouches.map((touch) => touch.identifier) : [];
    const down = touchesOf(event).filter((touch) => !gone.includes(touch.identifier));
    for (const touch of down) {
      const at = toBoard(touch.pageX, touch.pageY);
      const t = touchSeconds(touch, fallback);
      if (state.strokes.some((stroke) => stroke.touch === touch.identifier)) bladeMove(state, touch.identifier, at.x, at.y, t);
      else bladeDown(state, touch.identifier, at.x, at.y, t);
    }
    for (const stroke of state.strokes) {
      if (stroke.touch !== null && !down.some((touch) => touch.identifier === stroke.touch)) bladeUp(state, stroke.touch);
    }
    feel(state);
  };
  const lift = () => {
    if (sim.current) bladesUp(sim.current);
  };

  // Made once, so the handlers it calls are read fresh each time.
  const hands = useLatest({ start, track, lift, measure });
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onMoveShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onPanResponderGrant: (event) => {
        hands.current.measure();
        // A touch starts the run, and the same finger can slice straight away.
        if (latest.current.session.phase === "ready" && !hands.current.start()) return;
        hands.current.track(event, false);
      },
      onPanResponderStart: (event) => hands.current.track(event, false),
      onPanResponderMove: (event) => hands.current.track(event, false),
      onPanResponderEnd: (event) => hands.current.track(event, true),
      onPanResponderRelease: () => hands.current.lift(),
      onPanResponderTerminate: () => hands.current.lift(),
      onPanResponderTerminationRequest: () => false,
    })
  );

  useWebKeys(
    (key, down, event) => {
      if (key !== " " && key !== "Enter") return;
      event.preventDefault();
      if (!down || event.repeat) return;
      const current = latest.current.session;
      if (current.phase === "ready") start();
      else if (current.phase === "over" && key === " " && current.canRestartByKey()) current.restart();
    },
    undefined,
    active && !session.paused
  );

  return (
    <Sideways turned={turned}>
    <GameFrame
      game="slicer"
      background={c.sky}
      ink={c.ink}
      statusBar="dark"
      session={session}
      score={run?.score ?? (slicerScene ? scene.score : 0)}
      world={run ? { width: run.width, height: run.height } : board}
      onBoard={setBoard}
      stageHandlers={responder.panHandlers}
      startHint={LoadedStage ? startHintFor("Tap", "press space") : stageFailed ? "Couldn't load the garden. Tap to try again." : "Getting the garden ready…"}
      hideStartCard={!!slicerScene}
      overDetail={run?.over && run.end ? ENDINGS[run.end] : null}
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
      insets={insets}
    >
      <Preload sources={SLICER_PIECES} />
      {LoadedStage ? <LoadedStage state={scene} width={width} height={height} /> : <View style={[styles.loadingBoard, { width, height }]} />}
      <View ref={boardView} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={measure} testID="slicer-touch-area" />
    </GameFrame>
    </Sideways>
  );
};

const styles = StyleSheet.create({
  loadingBoard: { backgroundColor: c.sky },
});
