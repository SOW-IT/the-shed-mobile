import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import { newSeed } from "@/lib/games/random";
import { moveShooter, newShooter, SHOOTER, shooterAt, stepShooter, type ShooterState } from "@/lib/games/shooter";
import { fixedColours } from "@/theme";
import { memo, useMemo, useRef, useState } from "react";
import { Image, PanResponder, StyleSheet, View } from "react-native";
import { GameFrame, startHintFor, useGameSession, useLatest } from "./GameFrame";
import type { LeaveGuard } from "./GameFrame";
import type { Size } from "@/lib/games/fit";
import { GAME_VIEWS } from "@/lib/games/playArea";
import { useBoardReach } from "./boardReach";
import { Sprite, usePreloaded } from "./Sprite";
import { useReducedMotion } from "react-native-reanimated";

const c = fixedColours.games.shooter;
const PHONE_BOARD = { width: 390, height: GAME_VIEWS.shooter.size };
/** A new run, to check a run kept on the phone against (useGameSession). */
const FRESH_SHOOTER = () => newShooter(PHONE_BOARD.width, PHONE_BOARD.height, 1);
const SKY = require("../../../assets/images/arcade/shooter-sky.png") as number;
const STARS = require("../../../assets/images/arcade/shooter-stars.png") as number;
const WISPS = require("../../../assets/images/arcade/shooter-wisps.png") as number;
const PLANE = require("../../../assets/images/arcade/shooter-plane.png") as number;
const ENEMIES = {
  small: { source: require("../../../assets/images/arcade/shooter-small.png") as number, size: SHOOTER.smallRadius * 2, colour: c.enemy },
  fast: { source: require("../../../assets/images/arcade/shooter-fast.png") as number, size: SHOOTER.fastRadius * 2, colour: c.enemyFast },
  big: { source: require("../../../assets/images/arcade/shooter-big.png") as number, size: SHOOTER.bigRadius * 2, colour: c.enemyBig },
  giant: { source: require("../../../assets/images/arcade/shooter-giant.png") as number, size: SHOOTER.giantRadius * 2, colour: c.enemyGiant },
};
const PIECES = [PLANE, ...Object.values(ENEMIES).map(({ source }) => source)];
/** How fast the stars and the cloud go by, in board units a second. */
const STARS_SPEED = 9;
const WISPS_SPEED = 30;
/** Arrow keys move the plane this many points a second. */
const KEY_SPEED = 340;

const at = (x: number, y: number, size: number) => ({
  transform: [{ translateX: x - size / 2 }, { translateY: y - size / 2 }],
});

const Plane = ({ x, y }: { x: number; y: number }) => {
  const s = SHOOTER.planeSize;
  return (
    <View testID="shooter-plane" style={[styles.entity, { width: s, height: s }, at(x, y, s)]} pointerEvents="none">
      <Sprite source={PLANE} style={{ width: s, height: s }} plain={{ backgroundColor: c.wing, borderRadius: s / 2 }} />
    </View>
  );
};

const Scene = ({ state }: { state: ShooterState }) => (
  <>
    {state.shots.map((shot) => {
      const tilt = shot.vx ? [{ rotate: `${Math.atan2(shot.vx, -shot.vy)}rad` }] : [];
      return (
        <View
          key={shot.id}
          style={[
            styles.shot,
            { backgroundColor: c.shot, transform: [{ translateX: shot.x - 3 }, { translateY: shot.y - 7 }, ...tilt] },
          ]}
        />
      );
    })}
    {state.enemies.map((enemy) => {
      const { source, size, colour } = ENEMIES[enemy.kind];
      return (
        <Sprite
          key={enemy.id}
          source={source}
          style={[styles.enemy, { width: size, height: size }, at(enemy.x, enemy.y, size)]}
          plain={{ backgroundColor: colour, borderRadius: size / 2 }}
        />
      );
    })}
    <Plane x={state.player.x} y={state.player.y} />
    {state.bullets.map((bullet) => (
      <View
        key={bullet.id}
        style={[styles.bullet, { backgroundColor: c.bullet, borderColor: c.bulletCore }, at(bullet.x, bullet.y, 10)]}
      />
    ))}
  </>
);

/** One seamless picture going by, twice over so it always covers the sky. */
const Passing = ({ source, width, height, shift }: Size & { source: number; shift: number }) => (
  <View style={[styles.passing, { transform: [{ translateY: (shift % height) - height }] }]}>
    <PassingPair source={source} width={width} height={height} />
  </View>
);

const PassingPair = memo(function PassingPair({ source, width, height }: Size & { source: number }) {
  return (
    <>
      {[0, height].map((top) => (
        <Image key={top} source={source} fadeDuration={0} resizeMode="stretch" style={[styles.passing, { top, width, height }]} />
      ))}
    </>
  );
});

const Sky = ({ width, height, time }: Size & { time: number }) => {
  // The sky holds still for anyone who asks for less motion: only the game moves.
  const passed = useReducedMotion() ? 0 : time;
  const reach = useBoardReach();
  const wide = width + reach.left + reach.right;
  const tall = height + reach.top + reach.bottom;
  return (
    <View style={[styles.clip, { left: -reach.left, top: -reach.top, width: wide, height: tall }]} pointerEvents="none">
      <Image source={SKY} fadeDuration={0} resizeMode="cover" style={[styles.passing, { width: wide, height: tall }]} />
      <Passing source={STARS} width={wide} height={tall} shift={passed * STARS_SPEED} />
      <Passing source={WISPS} width={wide} height={tall} shift={passed * WISPS_SPEED} />
    </View>
  );
};

/** Sky Shooter: drag to fly; the plane fires on its own. */
export const ShooterGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  startScore,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  startScore?: number;
}) => {
  usePreloaded(PIECES);
  const session = useGameSession<ShooterState>("shooter", { fresh: FRESH_SHOOTER });
  const { run, setRun, phase } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const world = run ? { width: run.width, height: run.height } : board;
  const preview = useMemo(() => newShooter(width, height, 1), [width, height]);
  const [scale, setScale] = useState(1);
  const latest = useLatest({ session, width, height, scale, startScore });
  const keys = useRef(new Set<string>());

  useGameLoop(phase === "playing" && active && !session.paused, (dt) => {
    const held = keys.current;
    const dx = (held.has("ArrowRight") ? 1 : 0) - (held.has("ArrowLeft") ? 1 : 0);
    const dy = (held.has("ArrowDown") ? 1 : 0) - (held.has("ArrowUp") ? 1 : 0);
    setRun((state) => {
      if (!state) return state;
      const moved = dx || dy ? moveShooter(state, dx * KEY_SPEED * dt, dy * KEY_SPEED * dt) : state;
      return advance(moved, dt, stepShooter);
    });
  });

  const startIfReady = () => {
    const { session: current, width: w, height: h, startScore: from } = latest.current;
    if (current.phase === "ready" && w > 0) current.begin(from ? shooterAt(w, h, newSeed(), from) : newShooter(w, h, newSeed()), !!from);
  };

  const [responder] = useState(() => {
    let last = { dx: 0, dy: 0 };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onMoveShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onPanResponderGrant: () => {
        startIfReady();
        last = { dx: 0, dy: 0 };
      },
      onPanResponderMove: (_event, gesture) => {
        const { scale: s } = latest.current;
        const dx = (gesture.dx - last.dx) / s;
        const dy = (gesture.dy - last.dy) / s;
        last = { dx: gesture.dx, dy: gesture.dy };
        latest.current.session.setRun((state) => state && moveShooter(state, dx, dy));
      },
    });
  });

  useWebKeys((key, down, event) => {
    if (!key.startsWith("Arrow") && key !== " ") return;
    event.preventDefault();
    if (down) keys.current.add(key);
    else keys.current.delete(key);
    if (!down) return;
    const current = latest.current.session;
    if (current.phase === "ready") startIfReady();
    else if (current.phase === "over" && key === " " && current.canRestartByKey()) current.restart();
  }, () => keys.current.clear(), active && !session.paused);

  return (
    <GameFrame
      game="shooter"
      background={c.sky}
      statusBar="light"
      session={session}
      score={run?.score ?? 0}
      world={world}
      onBoard={setBoard}
      onScale={setScale}
      stageHandlers={responder.panHandlers}
      startHint={startHintFor("Touch and drag", "press an arrow")}
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <Sky width={world?.width ?? width} height={world?.height ?? height} time={(run ?? preview).time} />
      <View style={[styles.clip, { width: world?.width ?? width, height: world?.height ?? height }]} pointerEvents="none">
        <Scene state={run ?? preview} />
      </View>
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  passing: { position: "absolute", left: 0, top: 0 },
  clip: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  entity: { position: "absolute", left: 0, top: 0, alignItems: "center" },
  shot: { position: "absolute", left: 0, top: 0, width: 6, height: 14, borderRadius: 3 },
  enemy: { position: "absolute", left: 0, top: 0 },
  bullet: { position: "absolute", left: 0, top: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
