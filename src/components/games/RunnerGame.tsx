import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import { newSeed } from "@/lib/games/random";
import {
  duck,
  hop,
  jump,
  newRunner,
  onGround,
  previewRange,
  previewWith,
  RUNNER,
  runnerAt,
  sliding,
  stepRunner,
  timeAtScore,
  type Obstacle,
  type PatternKind,
  type RunnerState,
} from "@/lib/games/runner";
import { fixedColours } from "@/theme";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Image, PanResponder, Platform, StyleSheet, View } from "react-native";
import { MYSTIC_POSES, MysticMan } from "./MysticMan";
import { Preload, Sprite } from "./Sprite";
import { CharacterPicker, useAvatarArt, useGameLook } from "./GameCharacter";
import type { Look } from "@shared/world";
import { GameFrame, useGameSession, useLatest } from "./GameFrame";
import type { LeaveGuard } from "./GameFrame";
import { GAME_VIEWS } from "@/lib/games/playArea";
import { useBoardReach } from "./boardReach";
import type { Size } from "@/lib/games/fit";
import { Sideways, useSideways } from "./Sideways";

const c = fixedColours.games.runner;
const MOON = require("../../../assets/images/arcade/runner-moon.png") as number;
const RIDGES = require("../../../assets/images/arcade/runner-ridges.png") as number;
const RUINS = require("../../../assets/images/arcade/runner-ruins.png") as number;
const PATH = require("../../../assets/images/arcade/runner-path.png") as number;
const STONE = require("../../../assets/images/arcade/runner-stone.png") as number;
const MONOLITH = require("../../../assets/images/arcade/runner-monolith.png") as number;
const BARK = require("../../../assets/images/arcade/runner-bark.png") as number;
const SPIRIT = require("../../../assets/images/arcade/runner-spirit.png") as number;
const VINE = require("../../../assets/images/arcade/runner-vine.png") as number;
const LEAVES = require("../../../assets/images/arcade/runner-leaves.png") as number;
const PIECES = [...MYSTIC_POSES, VINE, LEAVES];
/** The painted backdrops and the path all wrap at this many units. */
const TILE = 760;
/** The solid strips are painted a little wider, so copies overlap and no line shows where they join. */
const LAPPED = TILE + 4;
const PHONE_BOARD = { width: GAME_VIEWS.runner.size, height: 340 };
/** A new run, to check a run kept on the phone against (useGameSession). */
const FRESH_RUNNER = () => newRunner(PHONE_BOARD.width, 1);
const GROUND = 48;
/**
 * A touch moving this far up or down is a swipe. Short, so the big jump and
 * the slide start while the finger is still moving, not when it lifts.
 */
const SWIPE = 12;
/** Holding the jump key this long turns the hop into the big jump. */
const HOLD_MS = 110;
const BAR_STRIPE = 16;
const JUMP_KEYS = new Set(["ArrowUp", " ", "w", "W"]);
const DUCK_KEYS = new Set(["ArrowDown", "s", "S"]);

const START_HINT =
  Platform.OS === "web"
    ? "Tap, or press ↑, to start. Then ↑ or space hops (hold it for a big jump) and ↓ ducks."
    : "Tap to start";

/** Shading stretched over an obstacle's own colour, inside its outline. */
const Surface = ({ source }: { source: number }) => (
  <Image source={source} fadeDuration={0} resizeMode="stretch" style={styles.surface} />
);

type TilesProps = { source: number; span: number; height: number; width?: number };

const Tiles = memo(function Tiles({ source, span, height, width = LAPPED }: TilesProps) {
  return (
    <>
      {Array.from({ length: Math.ceil(span / TILE) + 1 }, (_, i) => (
        <Image key={i * TILE} source={source} fadeDuration={0} resizeMode="stretch" style={[styles.tile, { left: i * TILE, height, width }]} />
      ))}
    </>
  );
});

/** A painted strip that scrolls without a seam. */
const Strip = ({ shift, top, ...tiles }: TilesProps & { shift: number; top: number }) => (
  <View style={[styles.strip, { top, transform: [{ translateX: -(((shift % TILE) + TILE) % TILE) }] }]}>
    <Tiles {...tiles} />
  </View>
);

const ObstacleView = ({ o, groundY }: { o: Obstacle; groundY: number }) => {
  if (o.kind === "hang") {
    // Vines down from the top of the board, ending in a leafy clump.
    const bottomY = groundY - o.bottom;
    return (
      <View
        testID={`obstacle-${o.pattern}`}
        style={[styles.hang, { width: o.width, height: bottomY, transform: [{ translateX: o.x }] }]}
      >
        {[0.2, 0.5, 0.8].map((at) => (
          <Sprite key={at} source={VINE} plain={styles.stem} style={[styles.vine, { left: o.width * at - 6, height: Math.max(0, bottomY - 10), transform: [{ scaleX: at === 0.5 ? -1 : 1 }] }]} />
        ))}
        <Sprite source={LEAVES} plain={styles.clump} style={[styles.leaves, { width: o.width + 8 }]} />
      </View>
    );
  }
  const position = { transform: [{ translateX: o.x }, { translateY: groundY - o.bottom - o.height }] };
  if (o.kind === "beam") {
    return (
      <View
        testID={`obstacle-${o.pattern}`}
        style={[styles.beam, { width: o.width, height: o.height, backgroundColor: c.beam, borderColor: c.beamEdge }, position]}
      >
        <Surface source={SPIRIT} />
      </View>
    );
  }
  if (o.kind === "bar") {
    return (
      <View
        testID={`obstacle-${o.pattern}`}
        style={[styles.bar, { width: o.width, height: o.height, backgroundColor: c.bar, borderColor: c.barEdge }, position]}
      >
        {Array.from({ length: Math.ceil(o.width / BAR_STRIPE) + 1 }, (_, i) => (
          <View
            key={i}
            style={[styles.barStripe, { left: i * BAR_STRIPE - 4, height: o.height * 2, top: -o.height / 2, backgroundColor: c.barStripe }]}
          />
        ))}
        <View style={[styles.barShade, { backgroundColor: c.barEdge }]} />
      </View>
    );
  }
  if (o.kind === "wide") {
    return (
      <View
        testID={`obstacle-${o.pattern}`}
        style={[styles.log, { width: o.width, height: o.height, backgroundColor: c.log, borderColor: c.logEdge }, position]}
      >
        <Surface source={BARK} />
        <View style={[styles.ring, { borderColor: c.logEdge, backgroundColor: c.groundLine }]} />
      </View>
    );
  }
  return (
    <View
      testID={`obstacle-${o.pattern}`}
      style={[
        styles.rock,
        {
          width: o.width,
          height: o.height,
          backgroundColor: o.kind === "tall" ? c.tall : c.rock,
          borderColor: c.rockEdge,
        },
        position,
      ]}
    >
      <Surface source={o.kind === "tall" ? MONOLITH : STONE} />
    </View>
  );
};

const Runner = ({ look, slide, state }: { look: Look | null; slide: boolean; state: RunnerState }) => {
  const stride = (state.distance % 36) / 36;
  const airborne = !onGround(state);
  const art = useAvatarArt(look !== null);
  if (!look || !art) return <MysticMan sliding={slide} airborne={airborne} stride={stride} />;
  return (
    <View style={slide ? styles.slideBox : styles.standBox}>
      <View style={slide ? styles.lying : null}>
        <art.RunnerCharacter
          look={look}
          width={RUNNER.width}
          height={RUNNER.standHeight}
          sliding={slide}
          stride={stride}
          airborne={airborne}
        />
      </View>
    </View>
  );
};

const Scene = ({ state, height, look }: { state: RunnerState; height: number; look: Look | null }) => {
  const reach = useBoardReach();
  const groundY = height - GROUND;
  const slide = sliding(state);
  const manWidth = slide ? 40 : RUNNER.width;
  const manHeight = slide ? RUNNER.slideHeight : RUNNER.standHeight;
  const span = state.width + reach.left + reach.right;
  return (
    <>
      <Preload sources={PIECES} />
      <View pointerEvents="none" style={[styles.scenery, { top: -reach.top, left: -reach.left, right: -reach.right, height: reach.top + 160 }]}>
        <Image source={MOON} fadeDuration={0} style={[styles.moon, { right: reach.right - 47, top: reach.top - 59 }]} />
      </View>
      {/* Clipped to the board and its reach: the copies waiting off to the
          right made a web page three screens wide. */}
      <View pointerEvents="none" style={[styles.scenery, { top: groundY - 238, left: -reach.left, width: span, height: 238 + GROUND }]}>
        <Strip source={RIDGES} span={span} height={240} top={-2} shift={state.distance * 0.05} />
        <Strip source={RUINS} width={TILE} span={span} height={210} top={28} shift={state.distance * 0.15} />
        <Strip source={PATH} span={span} height={GROUND} top={238} shift={state.distance} />
      </View>
      {reach.bottom > 0 ? (
        <View style={[styles.under, { top: height, left: -reach.left, right: -reach.right, bottom: -reach.bottom, backgroundColor: c.ground }]} />
      ) : null}
      <View style={[styles.clip, { width: state.width, height }]} pointerEvents="none">
        {state.obstacles.map((o) => (
          <ObstacleView key={o.id} o={o} groundY={groundY} />
        ))}
      </View>
      <View
        testID="runner-man"
        style={[
          styles.man,
          { transform: [{ translateX: RUNNER.x - manWidth / 2 }, { translateY: groundY - state.y - manHeight }] },
        ]}
      >
        <Runner look={look} slide={slide} state={state} />
      </View>
    </>
  );
};

/**
 * Mystic Man, played in landscape: an iPhone turns to landscape for it, and
 * elsewhere it's drawn turned a quarter turn on a phone held upright (see
 * Sideways). Touches arrive in screen directions and are turned back to the
 * game's.
 */
export const RunnerGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  preview: previewKinds,
  startScore,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  /** Test builds: show these patterns on the board before the run starts. */
  preview?: readonly PatternKind[];
  startScore?: number;
}) => {
  const session = useGameSession<RunnerState>("runner", { fresh: FRESH_RUNNER });
  const look = useGameLook("runner");
  const { run, setRun, phase } = session;
  const { turned, insets } = useSideways(active);
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const [runHeight, setRunHeight] = useState(PHONE_BOARD.height);
  const previewKey = previewKinds?.join(",") ?? "";
  const preview = useMemo(
    () =>
      previewKey
        ? startScore
          ? previewRange(width, previewKey.split(",") as PatternKind[], timeAtScore(startScore))
          : previewWith(width, previewKey.split(",") as PatternKind[])
        : newRunner(width, 1),
    [width, previewKey, startScore]
  );
  const inputOn = active && !session.paused;
  const latest = useLatest({ session, width, height, turned, inputOn, startScore });

  useGameLoop(phase === "playing" && active && !session.paused, (dt) => setRun((state) => state && advance(state, dt, stepRunner)));

  /** Starts the run if it hasn't started; otherwise does the move. */
  const act = (move: "hop" | "jump" | "duck") => {
    const { session: current, width: w } = latest.current;
    if (current.phase === "ready") {
      if (w > 0) {
        setRunHeight(latest.current.height);
        const from = latest.current.startScore;
        current.begin(from ? runnerAt(w, newSeed(), from) : newRunner(w, newSeed()), !!from);
      }
      return;
    }
    current.setRun((state) => state && (move === "hop" ? hop(state) : move === "jump" ? jump(state) : duck(state)));
  };

  const [responder] = useState(() => {
    let swiped = false;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onMoveShouldSetPanResponder: () => latest.current.session.phase === "playing",
      // The hop starts on touch, so a tap never waits. A swipe up a moment
      // later turns it into the big jump; a swipe down drops into a slide.
      onPanResponderGrant: () => {
        swiped = latest.current.session.phase === "ready";
        act("hop");
      },
      onPanResponderMove: (_event, gesture) => {
        const dy = latest.current.turned ? -gesture.dx : gesture.dy;
        if (swiped || Math.abs(dy) < SWIPE) return;
        swiped = true;
        act(dy < 0 ? "jump" : "duck");
      },
    });
  });

  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopHold = () => {
    if (hold.current) clearTimeout(hold.current);
    hold.current = null;
  };
  useEffect(() => stopHold, []);
  // A pending hold must not fire into a paused run or a screen that's behind.
  useEffect(() => {
    if (!inputOn) stopHold();
  }, [inputOn]);

  useWebKeys(
    (key, down, event) => {
      const isJump = JUMP_KEYS.has(key);
      if (!isJump && !DUCK_KEYS.has(key)) return;
      event.preventDefault();
      if (!down) {
        if (isJump) stopHold();
        return;
      }
      if (event.repeat) return;
      const current = latest.current.session;
      if (current.phase === "over") {
        if (key === " " && current.canRestartByKey()) current.restart();
        return;
      }
      if (!isJump) {
        // A duck cancels a big jump still waiting on the held key.
        stopHold();
        return act("duck");
      }
      if (current.phase === "ready" || event.shiftKey) return act(current.phase === "ready" ? "hop" : "jump");
      act("hop");
      stopHold();
      hold.current = setTimeout(() => {
        hold.current = null;
        if (latest.current.inputOn) act("jump");
      }, HOLD_MS);
    },
    stopHold,
    inputOn
  );

  const frame = (
    <GameFrame
      game="runner"
      background={c.sky}
      statusBar="light"
      session={session}
      score={run?.score ?? 0}
      world={run ? { width: run.width, height: runHeight } : board}
      onBoard={setBoard}
      stageHandlers={responder.panHandlers}
      startHint={START_HINT}
      startExtra={
        <CharacterPicker
          game="runner"
          picture={(pick, art) => <art.RunnerCharacter look={pick} width={RUNNER.width} height={44} sliding={false} stride={0.25} airborne={false} />}
          original={<MysticMan sliding={false} airborne={false} stride={0.5} />}
        />
      }
      hideStartCard={!!previewKinds?.length}
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
      insets={insets}
    >
      <Scene state={run ?? preview} height={run ? runHeight : height} look={look} />
    </GameFrame>
  );
  return (
    <Sideways turned={turned}>
      {frame}
    </Sideways>
  );
};

const styles = StyleSheet.create({
  moon: { position: "absolute", width: 200, height: 200 },
  scenery: { position: "absolute", overflow: "hidden" },
  strip: { position: "absolute", left: 0 },
  tile: { position: "absolute", top: 0 },
  surface: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0, width: "100%", height: "100%" },
  under: { position: "absolute" },
  clip: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  rock: {
    position: "absolute",
    left: 0,
    top: 0,
    borderWidth: 2,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    overflow: "hidden",
  },
  log: {
    position: "absolute",
    left: 0,
    top: 0,
    borderWidth: 2,
    borderRadius: 14,
    overflow: "hidden",
    justifyContent: "center",
    paddingLeft: 6,
  },
  ring: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  beam: {
    position: "absolute",
    left: 0,
    top: 0,
    borderWidth: 2,
    borderRadius: 11,
    overflow: "hidden",
  },
  bar: { position: "absolute", left: 0, top: 0, borderWidth: 2, borderRadius: 2, overflow: "hidden" },
  barStripe: { position: "absolute", width: 6, transform: [{ rotate: "35deg" }], opacity: 0.75 },
  barShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "30%", opacity: 0.45 },
  hang: { position: "absolute", left: 0, top: 0 },
  vine: { position: "absolute", top: 0, width: 12 },
  stem: { borderRadius: 6, backgroundColor: c.vine },
  /** Its own colour too: what you hit shows before its picture loads. */
  leaves: { position: "absolute", left: -4, bottom: 0, height: 22 },
  clump: { borderRadius: 11, backgroundColor: c.vine },
  man: { position: "absolute", left: 0, top: 0 },
  standBox: { width: RUNNER.width, height: RUNNER.standHeight },
  slideBox: { width: 40, height: RUNNER.slideHeight },
  lying: { position: "absolute", left: 0, top: RUNNER.slideHeight - RUNNER.standHeight },
});
