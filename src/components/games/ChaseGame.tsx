import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import {
  autoStepTo,
  newChase,
  ORIGINAL_RUNNER,
  previewChase,
  stepChase,
  swipe,
  warned,
  type ChaseEnd,
  type ChasePreview,
  type ChaseState,
  type Swipe,
} from "@/lib/games/chase";
import { newSeed } from "@/lib/games/random";
import { GAME_VIEWS } from "@/lib/games/playArea";
import type { Size } from "@/lib/games/fit";
import { fixedColours, fonts, radius, spacing, typography } from "@/theme";
import { FARMER, JOSH_QUEK, WILFRED, type Look } from "@shared/world";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PanResponder, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";
import { CharacterPicker, useAvatarArt, useGameLook } from "./GameCharacter";

const c = fixedColours.games.chase;
const PHONE_BOARD = { width: GAME_VIEWS.chase.size, height: 700 };
/** A finger moving this far (board pixels) is a swipe. */
const SWIPE_MIN = 22;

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
  branch: "Bonk! A low branch. Swipe down to slide under.",
  wall: "You ran into a hedge.",
  corner: "You missed the turn.",
  stumble: "You tripped twice.",
};

const endLine = (end: ChaseEnd | null) =>
  end ? `${ENDINGS[end.kind]} Josh K., Wilfred T. and Josh Q. caught you for a group hug.` : null;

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

const Pills = ({ state }: { state: ChaseState }) => (
  <View style={styles.pills} pointerEvents="none">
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
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  /** Test builds only: a still moment of a run. */
  chaseScene?: ChasePreview;
  /** Test builds only: a practice run that plays itself to this score, then misses a corner. */
  autoplay?: number;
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
  const latest = useLatest({ session, still: !!chaseScene, autoplay, stage, stageFailed, retryStage });
  const scene = run ?? preview;
  const running = phase === "playing" && active && !session.paused;

  const step = useMemo(() => (autoplay ? autoStepTo(autoplay) : stepChase), [autoplay]);
  useGameLoop(running, (dt) => setRun((state) => state && advance(state, dt, step)));

  const start = () => {
    const { session: current, still, autoplay: auto, stage: ready, stageFailed: failed, retryStage: retry } = latest.current;
    if (current.phase !== "ready" || still) return;
    // Not before the course can be drawn: a tap after a failed load tries it again.
    if (!ready) {
      if (failed) retry();
      return;
    }
    // A run that plays itself is never saved.
    current.begin(newChase(newSeed()), !!auto);
  };

  const move = (way: Swipe) => {
    if (latest.current.session.phase !== "playing") return;
    setRun((state) => (state ? swipe(state, way) : state));
  };

  // A touch: where it went down, and whether it has swiped since. After a
  // swipe the same finger can swipe again from where it is.
  const [touch] = useState(() => ({ x: 0, y: 0 }));
  const hands = useLatest({ start, move });
  const [responder] = useState(() => {
    const down = (event: GestureResponderEvent) => {
      touch.x = event.nativeEvent.pageX;
      touch.y = event.nativeEvent.pageY;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onMoveShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onPanResponderGrant: (event) => {
        hands.current.start();
        down(event);
      },
      onPanResponderMove: (event) => {
        const dx = event.nativeEvent.pageX - touch.x;
        const dy = event.nativeEvent.pageY - touch.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
        hands.current.move(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down");
        down(event);
      },
    });
  });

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
      {phase === "playing" || chaseScene ? <Pills state={scene} /> : null}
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
});
