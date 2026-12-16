import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import { newSeed, random } from "@/lib/games/random";
import { moveShooter, newShooter, SHOOTER, shooterAt, stepShooter, type ShooterState } from "@/lib/games/shooter";
import { fixedColours } from "@/theme";
import { memo, useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, View } from "react-native";
import { GameFrame, startHintFor, useGameSession, useLatest } from "./GameFrame";
import type { LeaveGuard } from "./GameFrame";
import type { Size } from "@/lib/games/fit";
import { GAME_VIEWS } from "@/lib/games/playArea";
import { useBoardReach } from "./boardReach";

const c = fixedColours.games.shooter;
const PHONE_BOARD = { width: 390, height: GAME_VIEWS.shooter.size };
/** A new run, to check a run kept on the phone against (useGameSession). */
const FRESH_SHOOTER = () => newShooter(PHONE_BOARD.width, PHONE_BOARD.height, 1);
/** Arrow keys move the plane this many points a second. */
const KEY_SPEED = 340;

const at = (x: number, y: number, size: number) => ({
  transform: [{ translateX: x - size / 2 }, { translateY: y - size / 2 }],
});

const Stars = memo(function Stars({ width, height }: Size) {
  const stars = useMemo(() => {
    const rng = { seed: 11 };
    return Array.from({ length: 40 }, (_, i) => ({
      id: i,
      x: random(rng) * width,
      y: random(rng) * height,
      size: i % 5 === 0 ? 3 : 2,
    }));
  }, [width, height]);
  return (
    <>
      {stars.map((star) => (
        <View
          key={star.id}
          style={[styles.dot, { width: star.size, height: star.size, backgroundColor: c.star }, at(star.x, star.y, star.size)]}
        />
      ))}
    </>
  );
});

const Plane = ({ x, y }: { x: number; y: number }) => {
  const s = SHOOTER.planeSize;
  return (
    <View testID="shooter-plane" style={[styles.entity, { width: s, height: s }, at(x, y, s)]} pointerEvents="none">
      <View style={[styles.wings, { backgroundColor: c.wing }]} />
      <View style={[styles.fuselage, { backgroundColor: c.plane }]} />
      <View style={[styles.tail, { backgroundColor: c.wing }]} />
      <View style={[styles.core, { backgroundColor: c.core }]} />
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
      const radius =
        enemy.kind === "giant"
          ? SHOOTER.giantRadius
          : enemy.kind === "big"
            ? SHOOTER.bigRadius
            : enemy.kind === "fast"
              ? SHOOTER.fastRadius
              : SHOOTER.smallRadius;
      const size = radius * 2;
      const colour =
        enemy.kind === "giant" ? c.enemyGiant : enemy.kind === "big" ? c.enemyBig : enemy.kind === "fast" ? c.enemyFast : c.enemy;
      const shape = enemy.kind === "fast" ? [{ rotate: "45deg" }] : [];
      const eyes = enemy.kind === "giant" ? 3 : enemy.kind === "big" ? 2 : 1;
      return (
        <View
          key={enemy.id}
          style={[
            styles.enemy,
            {
              width: size,
              height: size,
              borderRadius: enemy.kind === "fast" ? 5 : size / 3,
              backgroundColor: colour,
              borderWidth: enemy.kind === "giant" ? 3 : 0,
              borderColor: enemy.kind === "giant" ? c.enemyGiantRim : undefined,
              transform: [{ translateX: enemy.x - size / 2 }, { translateY: enemy.y - size / 2 }, ...shape],
            },
          ]}
        >
          {Array.from({ length: eyes }, (_, i) => (
            <View key={i} style={[styles.eye, { backgroundColor: c.enemyEye }]} />
          ))}
        </View>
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

const Sky = ({ width, height }: Size) => {
  const reach = useBoardReach();
  return (
    <View
      style={[
        styles.clip,
        { left: -reach.left, top: -reach.top, width: width + reach.left + reach.right, height: height + reach.top + reach.bottom },
      ]}
      pointerEvents="none"
    >
      <Stars width={width + reach.left + reach.right} height={height + reach.top + reach.bottom} />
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
      startHint={startHintFor("Touch and drag", "press an arrow key")}
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <Sky width={world?.width ?? width} height={world?.height ?? height} />
      <View style={[styles.clip, { width: world?.width ?? width, height: world?.height ?? height }]} pointerEvents="none">
        <Scene state={run ?? preview} />
      </View>
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  dot: { position: "absolute", left: 0, top: 0, borderRadius: 2, opacity: 0.7 },
  clip: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  entity: { position: "absolute", left: 0, top: 0, alignItems: "center" },
  fuselage: { position: "absolute", width: 10, height: 30, top: 2, borderRadius: 5 },
  wings: { position: "absolute", width: 34, height: 9, top: 14, borderRadius: 4 },
  tail: { position: "absolute", width: 16, height: 6, top: 26, borderRadius: 3 },
  core: { position: "absolute", width: 8, height: 8, top: 13, borderRadius: 4 },
  shot: { position: "absolute", left: 0, top: 0, width: 6, height: 14, borderRadius: 3 },
  enemy: {
    position: "absolute",
    left: 0,
    top: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  eye: { width: 7, height: 7, borderRadius: 4 },
  bullet: { position: "absolute", left: 0, top: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
