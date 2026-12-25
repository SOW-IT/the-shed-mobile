import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import {
  birdX,
  FLAPPY,
  flap,
  flappyAt,
  flappyColours,
  newFlappy,
  pipesFlown,
  stepFlappy,
  type FlappyPalette,
  type FlappyState,
} from "@/lib/games/flappy";
import { coastOpacity, pipeShine } from "@/lib/games/flappyPipes";
import { previewFlappy } from "@/lib/games/flappyPreview";
import type { FlappyPreview } from "@/lib/games/previewNames";
import { FLAPPY_V2 } from "@/lib/games/flappyTuning";
import { newSeed } from "@/lib/games/random";
import { fixedColours } from "@/theme";
import { memo, useMemo, useState } from "react";
import { Image, PanResponder, StyleSheet, View } from "react-native";
import { GameFrame, startHintFor, useGameSession, useLatest } from "./GameFrame";
import type { LeaveGuard } from "./GameFrame";
import { GAME_VIEWS } from "@/lib/games/playArea";
import { useBoardReach } from "./boardReach";
import type { Size } from "@/lib/games/fit";
import { CharacterPicker, useAvatarArt, useGameLook, type AvatarArt } from "./GameCharacter";
import type { Look } from "@shared/world";

const c = fixedColours.games.flappy;
const g = fixedColours.games.glider;
const PHONE_BOARD = { width: GAME_VIEWS.flappy.size, height: 700 };
/** A new run, to check a run kept on the phone against (useGameSession). */
const FRESH_FLAPPY = () => newFlappy(PHONE_BOARD.width, PHONE_BOARD.height, 1);
const GRASS_HEIGHT = 14;
const FLAP_KEYS = new Set([" ", "ArrowUp", "w", "W"]);
const GLOW = require("../../../assets/images/arcade/flap-glow.png") as number;
const COAST = require("../../../assets/images/arcade/flap-coast.png") as number;
const SOD = require("../../../assets/images/arcade/flap-sod.png") as number;
const STRIP = 480;
/** How far in from the gap a pipe's rim is drawn. */
const RIM = 16;

const HEAD = FLAPPY.radius * 2 + 8;

const PALETTE: FlappyPalette = {
  sky: g.sky,
  sun: g.sun,
  sunset: g.sunset,
  cloud: c.cloud,
  pipe: c.pipe,
  pipeSunset: c.pipeSunset,
  pipeNight: c.pipeNight,
  pipeShadow: c.pipeShadow,
  ground: c.ground,
  groundSunset: c.groundSunset,
  groundNight: c.groundNight,
  grass: c.grass,
  grassSunset: c.grassSunset,
  grassNight: c.grassNight,
  night: g.night,
};

const tones = (state: FlappyState) => flappyColours(pipesFlown(state), PALETTE);

const BirdSprite = ({ flapping }: { flapping: boolean }) => (
  <View style={[styles.sprite, { backgroundColor: c.bird }]}>
    <View style={[styles.wing, { backgroundColor: c.wing, top: flapping ? 6 : 12 }]} />
    <View style={[styles.eyeWhite, { backgroundColor: c.eyeWhite }]}>
      <View style={[styles.pupil, { backgroundColor: c.eye }]} />
    </View>
    <View style={[styles.beak, { backgroundColor: c.beak }]} />
  </View>
);

const FlyingHead = ({ look, flapping, art }: { look: Look; flapping: boolean; art: AvatarArt }) => (
  <View style={styles.flyingHead}>
    <View style={[styles.headWing, { backgroundColor: c.wing, transform: [{ rotate: flapping ? "-35deg" : "20deg" }] }]} />
    <art.CharacterHead look={look} size={HEAD} />
  </View>
);

const Bird = ({ state, look: wanted }: { state: FlappyState; look: Look | null }) => {
  const art = useAvatarArt(wanted !== null);
  const look = art ? wanted : null;
  const size = FLAPPY.radius * 2;
  const tilt = Math.max(-25, Math.min(70, state.vy / 9));
  const flapping = state.vy < 0;
  const box = look ? HEAD : size + 6;
  return (
    <View
      testID="flappy-bird"
      style={[
        styles.bird,
        {
          width: box,
          height: look ? HEAD : size,
          transform: [
            { translateX: birdX(state) - box / 2 },
            { translateY: state.y - (look ? HEAD : size) / 2 },
            { rotate: `${look ? tilt / 2 : tilt}deg` },
          ],
        },
      ]}
    >
      {look && art ? <FlyingHead look={look} flapping={flapping} art={art} /> : <BirdSprite flapping={flapping} />}
    </View>
  );
};

type PipesProps = { gapTop: number; gapBottom: number; floor: number; colour: string; outline: string; shine: string };

/** The two pipes either side of a gap, each with a rim at the gap and a shine down one side. Only their column moves. */
const Pipes = memo(function Pipes({ gapTop, gapBottom, floor, colour, outline, shine }: PipesProps) {
  const paint = { backgroundColor: colour, borderColor: outline };
  return (
    <>
      <View style={[styles.pipe, paint, { height: gapTop }]}>
        <View style={[styles.shine, { backgroundColor: shine }]} />
        <View style={[styles.rim, { bottom: RIM, backgroundColor: outline, borderColor: shine }]} />
      </View>
      <View style={[styles.pipe, paint, { top: gapBottom, height: Math.max(0, floor - gapBottom) }]}>
        <View style={[styles.shine, { backgroundColor: shine }]} />
        <View style={[styles.rim, { top: RIM, backgroundColor: outline, borderColor: shine }]} />
      </View>
    </>
  );
});

const Scene = ({ state, look }: { state: FlappyState; look: Look | null }) => {
  const reach = useBoardReach();
  const floor = state.height - FLAPPY.groundHeight;
  const tone = tones(state);
  const shine = pipeShine(tone);
  const span = state.width + reach.left + reach.right;
  // The image holds two identical strips. Keep a whole cycle beyond the visible edge.
  const cycle = Math.max(STRIP, Math.ceil(span));
  const grassShift = -((state.time * 160) % cycle);
  const sunSize = state.width * FLAPPY_V2.sunSize;
  return (
    <>
      <View
        testID="flappy-sun"
        style={[
          styles.sun,
          {
            width: sunSize,
            height: sunSize,
            borderRadius: sunSize / 2,
            backgroundColor: tone.sun,
            opacity: Math.min(1, Math.max(0, (0.83 - tone.sunY) * 12)),
            left: tone.sunX * state.width - sunSize / 2,
            top: tone.sunY * floor - sunSize / 2,
          },
        ]}
      >
        <Image source={GLOW} fadeDuration={0} style={styles.glow} />
      </View>
      <Image
        source={COAST}
        fadeDuration={0}
        resizeMode="stretch"
        style={{ position: "absolute", left: -reach.left, width: span, height: floor, opacity: coastOpacity(tone.day) }}
      />
      <View style={[styles.clip, { width: state.width, height: state.height }]} pointerEvents="none">
        {state.pipes.map((pipe) => (
          <View key={pipe.id} style={[styles.pipeColumn, { transform: [{ translateX: pipe.x }] }]}>
            <Pipes
              gapTop={pipe.gapTop}
              gapBottom={pipe.gapTop + pipe.gapHeight}
              floor={floor}
              colour={tone.pipe}
              outline={tone.outline}
              shine={shine}
            />
          </View>
        ))}
      </View>
      <View style={[styles.ground, { top: floor, left: -reach.left, right: -reach.right, bottom: -reach.bottom, backgroundColor: tone.ground }]}>
        <View style={{ height: GRASS_HEIGHT, backgroundColor: tone.grass }} />
        <Image
          source={SOD}
          fadeDuration={0}
          resizeMode="stretch"
          style={[styles.sod, { width: 2 * cycle, transform: [{ translateX: grassShift }] }]}
        />
      </View>
      <Bird state={state} look={look} />
    </>
  );
};

/** Flap: tap to flap through the gaps. */
export const FlappyGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  startScore,
  flappyScene,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  startScore?: number;
  flappyScene?: FlappyPreview;
}) => {
  const session = useGameSession<FlappyState>("flappy", { fresh: flappyScene ? undefined : FRESH_FLAPPY });
  const look = useGameLook("flappy");
  const { run, setRun, phase } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const preview = useMemo(() => (flappyScene ? previewFlappy(flappyScene, width, height) : newFlappy(width, height, 1)), [flappyScene, width, height]);
  const latest = useLatest({ session, width, height, startScore, posed: !!flappyScene });
  const scene = run ?? preview;
  const tone = tones(scene);

  useGameLoop(phase === "playing" && active && !session.paused, (dt) => setRun((state) => state && advance(state, dt, stepFlappy)));

  const tap = () => {
    const { session: current, width: w, height: h, startScore: from, posed } = latest.current;
    if (posed) return;
    if (current.phase === "ready" && w > 0) current.begin(flap(from ? flappyAt(w, h, newSeed(), from) : newFlappy(w, h, newSeed())), !!from);
    else current.setRun((state) => state && flap(state));
  };

  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onPanResponderGrant: () => tap(),
    })
  );

  useWebKeys((key, down, event) => {
    if (!FLAP_KEYS.has(key)) return;
    event.preventDefault();
    if (!down || event.repeat) return;
    const current = latest.current.session;
    if (current.phase !== "over") tap();
    else if (key === " " && current.canRestartByKey()) current.restart();
  }, undefined, active && !session.paused);

  return (
    <GameFrame
      game="flappy"
      background={tone.sky}
      ink={tone.dark ? c.eyeWhite : c.eye}
      statusBar={tone.dark ? "light" : "dark"}
      session={session}
      score={run?.score ?? 0}
      world={run ? { width: run.width, height: run.height } : board}
      onBoard={setBoard}
      stageHandlers={responder.panHandlers}
      startHint={startHintFor("Tap", "press space")}
      startExtra={
        <CharacterPicker
          game="flappy"
          picture={(pick, art) => <art.CharacterHead look={pick} size={40} />}
          original={<BirdSprite flapping={false} />}
        />
      }
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
      hideStartCard={!!flappyScene}
    >
      <Scene state={scene} look={look} />
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  sun: { position: "absolute", justifyContent: "center", alignItems: "center" },
  glow: { position: "absolute", width: 190, height: 190 },
  pipeColumn: { position: "absolute", left: 0, top: 0, bottom: 0, width: FLAPPY.pipeWidth },
  shine: { position: "absolute", left: 7, top: 0, bottom: 0, width: 6 },
  rim: { position: "absolute", left: 0, right: 0, height: 5, borderBottomWidth: 2 },
  pipe: {
    position: "absolute",
    overflow: "hidden",
    left: 0,
    width: FLAPPY.pipeWidth,
    borderWidth: 3,
    borderRadius: 6,
  },
  ground: { position: "absolute", overflow: "hidden" },
  clip: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  sod: { position: "absolute", height: FLAPPY.groundHeight },
  bird: { position: "absolute", left: 0, top: 0 },
  sprite: { width: FLAPPY.radius * 2 + 6, height: FLAPPY.radius * 2, borderRadius: FLAPPY.radius },
  flyingHead: { width: HEAD, height: HEAD, alignItems: "center", justifyContent: "center" },
  headWing: {
    position: "absolute",
    left: -6,
    top: HEAD * 0.45,
    width: 16,
    height: 9,
    borderRadius: 5,
    transformOrigin: "right center",
  },
  wing: { position: "absolute", left: 3, width: 14, height: 9, borderRadius: 5 },
  eyeWhite: {
    position: "absolute",
    right: 5,
    top: 4,
    width: 10,
    height: 10,
    borderRadius: 5,
    alignItems: "flex-end",
    justifyContent: "center",
    paddingRight: 1,
  },
  pupil: { width: 4, height: 4, borderRadius: 2 },
  beak: { position: "absolute", right: -5, top: 13, width: 10, height: 7, borderRadius: 3 },
});
