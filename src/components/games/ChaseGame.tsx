import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import {
  autoStepTo,
  clearFirstStretch,
  distanceAtSpeed,
  inTurnWindow,
  newChase,
  ORIGINAL_RUNNER,
  previewChase,
  stepChase,
  straightOnStep,
  swipe,
  withDrift,
  turnCue,
  warned,
  type ChaseEnd,
  type ChasePreview,
  type ChaseState,
  type Swipe,
  type Way,
  type ChaseWorld,
  worldAt,
} from "@/lib/games/chase";
import { touchDown, touchMove } from "@/lib/games/chaseTouch";
import { positionOf } from "@/lib/games/tilt";
import { frameLines, newFrameMeter, noteFrame, pauseMeter, resetMeter } from "@/lib/games/frameMeter";
import { newSeed } from "@/lib/games/random";
import { GAME_VIEWS } from "@/lib/games/playArea";
import type { Size } from "@/lib/games/fit";
import { fixedColours, fonts, radius, spacing, typography } from "@/theme";
import { FARMER, JOSH_QUEK, WILFRED, type Look } from "@shared/world";
import { hasSkia } from "@/lib/skia";
import { chaseStageKind, type StageKind } from "@/lib/games/chaseRenderer";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { PanResponder, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { hapticSelect } from "@/components/ui";
import { ControlsChoice } from "./ControlsChoice";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";
import { useUpright } from "./landscape";
import { useControls, useTilt, useTiltAvailable } from "./useTilt";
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

const WAY_NAMES: Record<Way, string> = { [-1]: "left", 0: "straight", 1: "right" };

/**
 * Nothing to see while you're in a turn zone: the paving's colour is the
 * cue. These markers say which ways the path goes, and when it's the clean
 * moment, for the checks and for screen readers.
 */
const TurnCue = ({ state }: { state: ChaseState }) => {
  const cue = turnCue(state);
  if (!cue) return null;
  return (
    <View style={styles.cue} pointerEvents="none" testID="chase-turn-cue">
      {cue.exits.map(({ way }) => (
        <View key={way} style={styles.laneMark} testID={`chase-turn-${WAY_NAMES[way]}`} accessibilityLabel={way === 0 ? "Straight on" : `The path turns ${WAY_NAMES[way]}`} />
      ))}
      {cue.clean && cue.queued === 0 ? <View style={styles.laneMark} testID="chase-turn-clean" /> : null}
    </View>
  );
};

/** Entering a new world: its name, briefly, over the board. */
const WORLD_NAMES: Record<ChaseWorld, string> = { garden: "The Garden", forest: "The Forest", farm: "The Farm" };
const WORLD_SECONDS = 1.8;
const WorldBanner = ({ state }: { state: ChaseState }) => {
  const world = worldAt(state.segments[0].from);
  // Just past the junction where the world changed: the first moments along the new world's first stretch.
  const entered = state.passed !== null && worldAt(state.passed.from) !== world;
  if (!entered || state.end || state.s > state.speed * WORLD_SECONDS) return null;
  return (
    <View style={styles.worldRow} pointerEvents="none">
      <Text style={styles.world} testID="chase-world">
        {WORLD_NAMES[world]}
      </Text>
    </View>
  );
};

/** A clean turn, and only a clean turn: a flash over the board, and "Nice!". (Its points go on the score.) */
const CleanCue = ({ state }: { state: ChaseState }) => {
  const since = state.cleanAt === null ? Infinity : state.time - state.cleanAt;
  if (since > CLEAN_CUE_SECONDS || state.end) return null;
  return (
    <>
      {since < CLEAN_FLASH_SECONDS ? <View pointerEvents="none" style={[styles.flash, { opacity: 0.18 * (1 - since / CLEAN_FLASH_SECONDS) }]} /> : null}
      <View style={styles.cleanRow} pointerEvents="none">
        <Text style={styles.clean} testID="chase-clean">
          Nice!
        </Text>
      </View>
    </>
  );
};

/** How to play, in words: no arrows anywhere in the game. */
const HOW_TO: readonly { label: string; how: string; zone?: boolean }[] = [
  { label: "Lanes", how: "swipe sideways" },
  { label: "Jump", how: "swipe up" },
  { label: "Slide", how: "swipe down" },
  { label: "Turn on the colour", how: "swipe the way it bends", zone: true },
];

/** Tilting: the tilt is where you are across the path, instead of changing lanes; the rest is the same. */
const HOW_TO_TILT = HOW_TO.map((item) => (item.label === "Lanes" ? { label: "Across the path", how: "tilt the phone" } : item));

/** How to play, on the start card: each move in plain words, and the turn zone's colours, warm to the perfect green. */
const HowTo = ({ tilting }: { tilting: boolean }) => (
  <View style={styles.howTo} pointerEvents="none" testID="chase-how-to">
    {(tilting ? HOW_TO_TILT : HOW_TO).map((item) => (
      <View key={item.label} style={styles.howItem}>
        {item.zone ? (
          <View style={styles.howZone}>
            {c.zone.map((colour) => (
              <View key={colour} style={[styles.howSwatch, { backgroundColor: colour }]} />
            ))}
          </View>
        ) : null}
        <Text style={styles.howLabel}>{item.label}</Text>
        <Text style={styles.howWhat}>{item.how}</Text>
      </View>
    ))}
  </View>
);

type StageProps = { state: ChaseState; width: number; height: number; look: Look; calm?: boolean };
type Stage = ComponentType<StageProps>;

/** Each renderer's stage, loaded once (chaseRenderer.ts says which one draws). */
const stageLoads: { views: Promise<Stage> | null; skia: Promise<Stage> | null } = { views: null, skia: null };
const loadedStages: { views: Stage | null; skia: Stage | null } = { views: null, skia: null };

const stageKind = (renderer: StageKind | undefined): StageKind => chaseStageKind(renderer, hasSkia());

const importStage = (kind: StageKind): Promise<Stage> =>
  kind === "skia"
    ? // If Skia's stage won't load, the views draw the run instead.
      import("@/world/ChaseSkiaStage").then(({ ChaseSkiaStage }) => ChaseSkiaStage, () => loadStage("views"))
    : import("@/world/ChaseStage").then(({ ChaseStage }) => ChaseStage);

const loadStage = (kind: StageKind): Promise<Stage> =>
  (stageLoads[kind] ??= importStage(kind).then(
    (stage) => (loadedStages[kind] = stage),
    (error: unknown) => {
      stageLoads[kind] = null;
      throw error;
    }
  ));


/**
 * The scene's drawing, loaded on first use. A failed load can be tried
 * again (`retry`); one that worked is kept for every later visit.
 */
const useStageLoad = (renderer: StageKind | undefined) => {
  const kind = stageKind(renderer);
  const [loaded, setLoaded] = useState<{ kind: StageKind; stage: Stage } | null>(() => {
    const stage = loadedStages[kind];
    return stage ? { kind, stage } : null;
  });
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // A test build switching between Skia and the views loads the other.
  const stage = loaded?.kind === kind ? loaded.stage : null;
  useEffect(() => {
    if (stage) return;
    let live = true;
    loadStage(kind).then(
      (next) => live && setLoaded({ kind, stage: next }),
      () => live && setFailed(true)
    );
    return () => {
      live = false;
    };
  }, [stage, attempt, kind]);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  return { stage, failed, retry };
};

/** The stage once it's loaded: the sky until then. */
const StageSlot = ({ stage: LoadedStage, ...props }: StageProps & { stage: Stage | null }) =>
  LoadedStage ? <LoadedStage {...props} /> : <View style={[styles.loadingBoard, { width: props.width, height: props.height }]} />;

/** What a frame of the run was showing, for the frame meter: the start, its world, a turn, a split, a chain, late on. */
const meterGroups = (state: ChaseState): string[] => {
  const seg = state.segments[0];
  const groups = [state.time < 10 ? "start" : worldAt(seg.from)];
  if (inTurnWindow(state)) groups.push(seg.exits.length > 1 ? "fork" : "turn");
  if (seg.rows.some((row) => row.chain && row.s > state.s && row.s - state.s < state.speed * 1.5)) groups.push("chain");
  if (state.time > 90) groups.push("late");
  return groups;
};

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
  chaseMeter = false,
  chaseRenderer,
  chaseSpeed,
  chaseCalm,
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
  /** Test builds only: time every frame, and show how they went when the run ends. */
  chaseMeter?: boolean;
  /** Test builds only: draw with Skia (where the build has it) or with views, to compare the two. */
  chaseRenderer?: StageKind;
  /** Test builds only: a practice run that starts this far in, where the run goes at this speed. */
  chaseSpeed?: number;
  /** Test builds only: the less-animation scene (the World's battery saver), whatever the setting. */
  chaseCalm?: boolean;
}) => {
  const session = useGameSession<ChaseState>("chase");
  const picked = useGameLook("chase");
  const look = picked ?? ORIGINAL_RUNNER;
  const art = useAvatarArt(true);
  const { stage, failed: stageFailed, retry: retryStage } = useStageLoad(chaseRenderer);
  const { run, setRun, phase } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const preview = useMemo(() => (chaseScene ? previewChase(chaseScene) : newChase(1)), [chaseScene]);
  const practice = !!autoplay || !!chaseDrill || chaseSpeed !== undefined;
  // A run that starts further in counts its score from there too, so it plays itself `autoplay` points on from its start.
  const startAt = chaseSpeed === undefined ? 0 : distanceAtSpeed(chaseSpeed);

  // Tilt to steer, if chosen and the phone can: the tilt is where you are across the path
  // (turns, jumps and slides stay on swipes). Level is taken as each run
  // starts, and the sensor runs only while the game is on screen.
  const tiltReady = useTiltAvailable();
  const [controls, setControls] = useControls("chase");
  // A sensor that won't start (no permission, an error) leaves this visit on touch.
  const [tiltFailed, setTiltFailed] = useState(false);
  const onTiltFail = useCallback(() => setTiltFailed(true), []);
  const tilting = tiltReady && !tiltFailed && controls === "tilt" && !practice && !chaseScene;
  const roll = useTilt(tilting && active, onTiltFail);
  useUpright(tilting && active);
  const level = useRef<number | null>(null);
  const latest = useLatest({ session, still: !!chaseScene, practice, from: startAt, lanes: !!chaseDrill?.lanes, cornerDrill: !!chaseDrill?.corners, stage, stageFailed, retryStage });
  const scene = run ?? preview;
  const running = phase === "playing" && active && !session.paused;

  const step = useMemo(
    () => (autoplay ? autoStepTo(autoplay + Math.floor(startAt)) : chaseDrill?.corners ? straightOnStep : stepChase),
    [autoplay, startAt, chaseDrill?.corners]
  );
  // A drill's slow motion. In the corner drill it's only in the turn zones,
  // where the driver has to swipe in time; between corners the run goes at speed.
  const slow = chaseDrill?.slow ?? 1;
  const corners = !!chaseDrill?.corners;
  const [meter] = useState(newFrameMeter);
  useEffect(() => {
    if (!running) pauseMeter(meter);
  }, [running, meter]);
  useGameLoop(running, (dt) => {
    if (chaseMeter && run) noteFrame(meter, performance.now(), meterGroups(run));
    setRun((state) => {
      if (!state) return state;
      let steered = state;
      if (tilting) {
        // Where the tilt holds you: level (taken as the run started, or at the
        // sensor's first reading) is the middle. Before any reading, the middle.
        // Only a real number steers: anything else holds the middle, and is never kept as the level.
        const reading = Number.isFinite(roll.current) ? roll.current : null;
        if (reading !== null && !Number.isFinite(level.current)) level.current = reading;
        const middle = Number.isFinite(level.current) ? level.current : null;
        const at = reading === null || middle === null ? 0 : positionOf(reading, middle);
        steered = withDrift(state, Number.isFinite(at) ? at : 0);
      } else if (state.drift !== null) {
        // The sensor has stopped mid-run: swipes steer again from the lane the tilt held.
        steered = withDrift(state, null);
      }
      return advance(steered, dt * (corners && !inTurnWindow(state) ? 1 : slow), step);
    });
  });

  const start = () => {
    const { session: current, still, practice: unsaved, from, lanes, cornerDrill, stage: ready, stageFailed: failed, retryStage: retry } = latest.current;
    if (current.phase !== "ready" || still) return;
    // Not before the course can be drawn: a tap after a failed load tries it again.
    if (!ready) {
      if (failed) retry();
      return;
    }
    // A run that plays itself, or a drill, is never saved.
    // The corner drill is always the same course, so a check knows which way its first corner turns.
    const seed = cornerDrill ? CORNER_DRILL_SEED : newSeed();
    level.current = roll.current;
    const fresh = lanes ? clearFirstStretch(newChase(seed, from)) : newChase(seed, from);
    current.begin(tilting ? withDrift(fresh, 0) : fresh, unsaved);
    // Each run is metered on its own: Play again starts the readings afresh (a pause keeps them).
    resetMeter(meter);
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
          {tiltReady ? <ControlsChoice controls={controls} onChange={setControls} testID="chase-controls" /> : null}
          <HowTo tilting={tilting} />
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
      <StageSlot stage={stage} state={scene} width={width} height={height} look={look} calm={chaseCalm} />
      {phase === "playing" || chaseScene ? (
        <>
          <CleanCue state={scene} />
          {chaseScene ? null : <WorldBanner state={scene} />}
          <TurnCue state={scene} />
          <Pills state={scene} />
        </>
      ) : null}
      {chaseMeter && run?.over ? (
        <View style={styles.meter} pointerEvents="none">
          <Text style={styles.meterText} testID="chase-meter">
            {frameLines(meter).join("\n")}
          </Text>
        </View>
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
  cue: { position: "absolute", left: 0, top: 0, width: 2, height: 2 },
  worldRow: { position: "absolute", left: 0, right: 0, top: "22%", alignItems: "center" },
  world: { fontFamily: fonts.display, fontSize: 24, color: c.pillText, backgroundColor: c.pill, paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.lg, overflow: "hidden" },
  flash: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: c.flash },
  meter: { position: "absolute", left: spacing.xs, right: spacing.xs, top: 40, padding: spacing.xs, borderRadius: radius.md, backgroundColor: c.pill },
  meterText: { fontSize: 11, lineHeight: 14, color: c.pillText },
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
  howTo: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.xs, marginTop: spacing.sm, maxWidth: 300 },
  howItem: { alignItems: "center", paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.md, backgroundColor: c.pill, minWidth: 92 },
  howZone: { flexDirection: "row", gap: 2, marginBottom: 2 },
  howSwatch: { width: 14, height: 8, borderRadius: 2 },
  howLabel: { ...typography.caption, fontSize: 12, fontFamily: fonts.display, color: fixedColours.games.text, textAlign: "center" },
  howWhat: { ...typography.caption, fontSize: 11, color: fixedColours.games.text, opacity: 0.8, textAlign: "center" },
});
