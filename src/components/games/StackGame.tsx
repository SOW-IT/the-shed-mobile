import { hapticSelect } from "@/components/ui";
import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import { autoStep, drop, newStack, perfectLine, stacked, stepStack, type Bale, type StackState } from "@/lib/games/stack";
import { STACK_MOON, stackSky } from "@/lib/games/stackSky";
import { STACK } from "@/lib/games/stackTuning";
import { GAME_VIEWS } from "@/lib/games/playArea";
import type { Size } from "@/lib/games/fit";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import { memo, useEffect, useMemo, useState } from "react";
import { Image, PanResponder, StyleSheet, Text, View } from "react-native";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";
import { useBoardReach } from "./boardReach";

const c = worldColours.stack;
const PHONE_BOARD = { width: GAME_VIEWS.stack.size, height: 700 };
/** A new run, to check a run kept on the phone against (useGameSession). */
const FRESH_STACK = () => newStack(PHONE_BOARD.width, PHONE_BOARD.height);
const DROP_KEYS = new Set([" ", "ArrowDown", "Enter", "s", "S"]);
const H = STACK.baleHeight;
const PALLET = 12;
const FARM = require("../../../assets/images/arcade/stack-farm.png") as number;
const YARD = require("../../../assets/images/arcade/stack-yard.png") as number;
const CLOUD = require("../../../assets/images/arcade/stack-cloud.png") as number;
const STRAW = require("../../../assets/images/arcade/stack-straw.png") as number;
const STARS = require("../../../assets/images/arcade/stack-stars.png") as number;
const GLOW = require("../../../assets/images/arcade/stack-glow.png") as number;
const MOON = require("../../../assets/images/arcade/runner-moon.png") as number;
/** The farm sinks out of sight slower than the stack rises past it. */
const FARM_DRIFT = 0.6;
const STARS_DRIFT = 0.12;
const STRAW_WIDTH = 200;
/** Clouds over the garden, as shares of the board; they drift down slower than the stack as it rises. */
const CLOUDS = [
  { id: "a", x: 0.08, y: 0.1, w: 96 },
  { id: "b", x: 0.58, y: 0.3, w: 124 },
  { id: "c", x: 0.3, y: 0.62, w: 76 },
];
const CLOUD_DRIFT = 0.3;

/** Where a world height lands on the board, from its top. */
const screenY = (state: StackState, y: number) => state.height - STACK.ground - y + state.camera;

/** A few straws at their own size, cropped by the bale, so a cut never squeezes them. */
const Straw = ({ width }: { width: number }) => (
  <Image source={STRAW} fadeDuration={0} style={[styles.straw, { left: (width - STRAW_WIDTH) / 2 - 1.5 }]} />
);

const BaleView = ({ bale, top, testID }: { bale: Bale; top: number; testID?: string }) => (
  <View testID={testID} style={[styles.bale, { width: bale.w, transform: [{ translateX: bale.x }, { translateY: top }] }]}>
    <Straw width={bale.w} />
    {bale.w >= 24 ? <View style={[styles.twine, { left: bale.w * 0.25 - 2 }]} /> : null}
    {bale.w >= 24 ? <View style={[styles.twine, { left: bale.w * 0.75 - 2 }]} /> : null}
  </View>
);

/** The bales already down, on their own ground: only a landing, or the view passing one, draws them again. */
const Tower = memo(function Tower({ bales, lowest, highest }: { bales: readonly Bale[]; lowest: number; highest: number }) {
  return (
    <>
      {bales.slice(lowest, highest + 1).map((bale, i) => {
        const index = lowest + i;
        return <BaleView key={index} bale={bale} top={-(index + 1) * H} testID={index === bales.length - 1 ? "stack-top" : undefined} />;
      })}
    </>
  );
});

/** The farm and the sky, drawn again only when the view rises by a third of a point. */
const Backdrop = memo(function Backdrop({ width, height, camera }: Size & { camera: number }) {
  const reach = useBoardReach();
  const { night } = stackSky({ camera });
  const span = width + reach.left + reach.right;
  const farmHeight = (span * 450) / 390;
  const farmSunk = camera * FARM_DRIFT;
  // The scenery reaches past the board, under the score and the insets.
  const tall = height + reach.top + reach.bottom;
  const starShift = (camera * STARS_DRIFT) % tall;
  const cloudShift = camera * CLOUD_DRIFT;
  return (
    <>
      <Image
        source={GLOW}
        fadeDuration={0}
        resizeMode="stretch"
        style={[styles.sky, { left: -reach.left, top: -reach.top, width: span, height: tall, opacity: 1 - 0.75 * night }]}
      />
      {night > 0 ? (
        <View style={[styles.scenery, { left: -reach.left, top: -reach.top, width: span, height: tall, opacity: night }]}>
          {[-1, 0].map((copy) => (
            <Image
              key={copy}
              source={STARS}
              fadeDuration={0}
              resizeMode="stretch"
              style={[styles.sky, { width: span, height: tall, transform: [{ translateY: starShift + copy * tall }] }]}
            />
          ))}
          <Image source={MOON} fadeDuration={0} style={[styles.moon, { right: reach.right + STACK_MOON.right, top: reach.top + STACK_MOON.top }]} />
        </View>
      ) : null}
      {CLOUDS.map((cloud) => {
        // Each cloud comes round again below once the view has risen past it.
        const round = height + 60;
        const y = ((((cloud.y * height + cloudShift) % round) + round) % round) - 40;
        return (
          <Image
            key={cloud.id}
            source={CLOUD}
            fadeDuration={0}
            style={[styles.cloud, { width: cloud.w, height: (cloud.w * 8) / 15, left: cloud.x * width, top: y, opacity: 0.9 - 0.62 * night }]}
          />
        );
      })}
      {farmSunk < farmHeight ? (
        <View style={[styles.scenery, { left: -reach.left, top: -reach.top, width: span, height: tall }]}>
          <Image
            source={FARM}
            fadeDuration={0}
            resizeMode="stretch"
            style={[styles.sky, { top: tall - farmHeight + 40, width: span, height: farmHeight, transform: [{ translateY: farmSunk }] }]}
          />
        </View>
      ) : null}
    </>
  );
});

const Scene = ({ state }: { state: StackState }) => {
  const reach = useBoardReach();
  const ground = screenY(state, 0);
  // Only the bales on the board, or under its bottom inset, are drawn: the stack can be hundreds high.
  const lowest = Math.max(0, Math.floor((state.camera - STACK.ground - reach.bottom) / H) - 1);
  const highest = Math.min(state.bales.length - 1, Math.ceil((state.camera - STACK.ground + state.height) / H) + 1);
  const topIndex = state.bales.length - 1;
  const line = perfectLine(state);
  const sliding = state.moving;
  // Only drawn, never touched: the scenery runs up under the back button and the trophy.
  return (
    <View testID="stack-board" pointerEvents="none" style={[styles.board, { width: state.width, height: state.height }]}>
      <Backdrop width={state.width} height={state.height} camera={Math.round(state.camera * 3) / 3} />
      {ground < state.height + reach.bottom ? (
        <View style={[styles.lawn, { top: ground + PALLET, left: -reach.left, right: -reach.right, height: STACK.ground - PALLET + reach.bottom }]}>
          <Image source={YARD} fadeDuration={0} resizeMode="stretch" style={[styles.sky, { width: state.width + reach.left + reach.right, height: STACK.ground - PALLET }]} />
          <View style={[styles.pallet, { left: reach.left + state.bales[0].x - 10, width: state.bales[0].w + 20 }]}>
            <View style={styles.palletSlat} />
          </View>
        </View>
      ) : null}
      <View style={[styles.sky, { transform: [{ translateY: ground }] }]}>
        <Tower bales={state.bales} lowest={lowest} highest={highest} />
      </View>
      {sliding ? <BaleView bale={sliding} top={screenY(state, (topIndex + 2) * H)} testID="stack-moving" /> : null}
      {state.falling.map((piece) => (
        <View
          key={piece.id}
          style={[
            styles.bale,
            { width: piece.w, transform: [{ translateX: piece.x }, { translateY: screenY(state, piece.y + H) }, { rotate: `${piece.angle}deg` }] },
          ]}
        >
          <Straw width={piece.w} />
        </View>
      ))}
      {line ? (
        <View style={[styles.perfect, { top: Math.max(8, screenY(state, (topIndex + 2) * H) - 44) }]} pointerEvents="none">
          <Text testID="stack-perfect" style={styles.perfectText}>
            {line}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const balesLine = (bales: number) => `${bales} ${bales === 1 ? "bale" : "bales"} high.`;

/** Stack: tap to drop the hay bale square on the stack. */
export const StackGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  autoplay,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  /** Test builds only: a practice run that stacks itself perfectly to this score, then misses. */
  autoplay?: number;
}) => {
  const session = useGameSession<StackState>("stack", { fresh: FRESH_STACK });
  const { run, setRun, phase } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const preview = useMemo(() => newStack(width, height), [width, height]);
  const scene = run ?? preview;
  const { sky, dark } = stackSky(scene);
  const step = useMemo(() => (autoplay ? autoStep(autoplay) : stepStack), [autoplay]);

  useGameLoop(phase === "playing" && active && !session.paused, (dt) => setRun((state) => state && advance(state, dt, step)));

  // Each bale that lands is felt as well as seen (the miss is the game-over card's).
  const landed = run ? stacked(run) : 0;
  useEffect(() => {
    if (landed > 0) hapticSelect();
  }, [landed]);

  const latest = useLatest({ session, width, height, autoplay });

  const tap = () => {
    const { session: current, width: w, height: h, autoplay: auto } = latest.current;
    if (current.phase === "over") return;
    // The first tap starts the run; the bale is already sliding in.
    if (current.phase === "ready") {
      if (w > 0) current.begin(newStack(w, h), auto !== undefined);
      return;
    }
    if (auto === undefined) current.setRun((state) => state && drop(state));
  };

  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onPanResponderGrant: () => tap(),
    })
  );

  useWebKeys(
    (key, down, event) => {
      if (!DROP_KEYS.has(key)) return;
      event.preventDefault();
      if (!down || event.repeat) return;
      const current = latest.current.session;
      if (current.phase !== "over") tap();
      else if (key === " " && current.canRestartByKey()) current.restart();
    },
    undefined,
    active && !session.paused
  );

  return (
    <GameFrame
      game="stack"
      background={sky}
      ink={dark ? c.perfect : c.ink}
      statusBar={dark ? "light" : "dark"}
      session={session}
      score={run?.score ?? 0}
      world={run ? { width: run.width, height: run.height } : board}
      onBoard={setBoard}
      stageHandlers={responder.panHandlers}
      startHint={startHintFor("Tap", "press space")}
      overDetail={run?.over ? `The bale missed the stack. ${balesLine(stacked(run))}` : null}
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <Scene state={scene} />
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  board: { overflow: "visible" },
  cloud: { position: "absolute" },
  sky: { position: "absolute", left: 0, top: 0 },
  scenery: { position: "absolute", overflow: "hidden" },
  moon: { position: "absolute", width: STACK_MOON.size, height: STACK_MOON.size },
  lawn: { position: "absolute", backgroundColor: worldColours.lawn },
  pallet: { position: "absolute", top: -PALLET, height: PALLET, borderRadius: 2, backgroundColor: c.pallet, borderBottomWidth: 3, borderColor: c.palletDark },
  palletSlat: { position: "absolute", left: 6, right: 6, top: 3, height: 2, backgroundColor: c.palletDark, opacity: 0.5 },
  bale: {
    position: "absolute",
    left: 0,
    top: 0,
    height: H,
    borderRadius: 4,
    backgroundColor: c.hay,
    borderWidth: 1.5,
    borderColor: c.palletDark,
    overflow: "hidden",
  },
  straw: { position: "absolute", top: -1.5, width: STRAW_WIDTH, height: H },
  twine: { position: "absolute", top: 0, bottom: 0, width: 4, backgroundColor: c.twine },
  perfect: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  perfectText: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: c.perfect,
    backgroundColor: c.perfectBg,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
    overflow: "hidden",
  },
});
