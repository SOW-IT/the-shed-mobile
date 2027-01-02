import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import { newSeed } from "@/lib/games/random";
import { isBoss, moveShooter, newShooter, SHOOTER, shooterAt, stepShooter, type Enemy, type ShooterState } from "@/lib/games/shooter";
import { keptShape, nextGun, warnedOf, withGun } from "@/lib/games/shooterDrops";
import { autoStepTo, previewShooter } from "@/lib/games/shooterPreview";
import { frameLines, newFrameMeter, noteFrame, pauseMeter, resetMeter } from "@/lib/games/frameMeter";
import type { ShooterPreview } from "@/lib/games/previewNames";
import { BOSS_FAN, BOSSES, DROPS, WALL } from "@/lib/games/shooterTuning";
import { hapticSelect } from "@/components/ui";
import { fixedColours } from "@/theme";
import { shooterColours as palette } from "./shooterColours";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Image, PanResponder, StyleSheet, Text, View } from "react-native";
import { GameFrame, startHintFor, useGameSession, useLatest } from "./GameFrame";
import type { LeaveGuard } from "./GameFrame";
import type { Size } from "@/lib/games/fit";
import { GAME_VIEWS } from "@/lib/games/playArea";
import { useBoardReach } from "./boardReach";
import { Preload, Sprite } from "./Sprite";
import { useReducedMotion } from "react-native-reanimated";
import { ANCHOR } from "../../lib/anchor";

const c = fixedColours.games.shooter;
const PHONE_BOARD = { width: 390, height: GAME_VIEWS.shooter.size };
/** A new run, to check a run kept on the phone against (useGameSession). One kept before guns were won has no gun: withGun gives it one. */
const FRESH_SHOOTER = () => keptShape(newShooter(PHONE_BOARD.width, PHONE_BOARD.height, 1));
const SKY = require("../../../assets/images/arcade/shooter-sky.png") as number;
const STARS = require("../../../assets/images/arcade/shooter-stars.png") as number;
const WISPS = require("../../../assets/images/arcade/shooter-wisps.png") as number;
const PLANE = require("../../../assets/images/arcade/shooter-plane.png") as number;
/** An enemy's picture and its hit circle, made once so only its place changes from frame to frame. */
const enemyArt = (source: number, radius: number, colour: string) => ({
  source,
  size: radius * 2,
  style: { width: radius * 2, height: radius * 2 },
  plain: { backgroundColor: colour, borderRadius: radius },
});
const ENEMIES = {
  small: enemyArt(require("../../../assets/images/arcade/shooter-small.png") as number, SHOOTER.smallRadius, c.enemy),
  fast: enemyArt(require("../../../assets/images/arcade/shooter-fast.png") as number, SHOOTER.fastRadius, c.enemyFast),
  big: enemyArt(require("../../../assets/images/arcade/shooter-big.png") as number, SHOOTER.bigRadius, c.enemyBig),
  giant: enemyArt(require("../../../assets/images/arcade/shooter-giant.png") as number, SHOOTER.giantRadius, c.enemyGiant),
  gunship: enemyArt(require("../../../assets/images/arcade/shooter-gunship.png") as number, BOSSES.gunship.radius, palette.gunship),
  tempest: enemyArt(require("../../../assets/images/arcade/shooter-tempest.png") as number, BOSSES.tempest.radius, palette.tempest),
};
/** Round an enemy that brings a gun. Until its picture loads it's a gold ring. */
const MARK_SIZE = 72;
const MARK = {
  source: require("../../../assets/images/arcade/shooter-mark.png") as number,
  style: { width: MARK_SIZE, height: MARK_SIZE },
  plain: { backgroundColor: `${palette.mark}40`, borderWidth: 4, borderColor: palette.mark, borderRadius: MARK_SIZE / 2 },
};
const PICKUP_SIZE = DROPS.pickupRadius * 2;
const pickupArt = (source: number) => ({
  source,
  style: { width: PICKUP_SIZE, height: PICKUP_SIZE },
  plain: { backgroundColor: palette.pickup, borderWidth: 3, borderColor: palette.mark, borderRadius: 8 },
});
const PICKUPS = {
  double: pickupArt(require("../../../assets/images/arcade/shooter-gun-double.png") as number),
  diagonal: pickupArt(require("../../../assets/images/arcade/shooter-gun-diagonal.png") as number),
  triple: pickupArt(require("../../../assets/images/arcade/shooter-gun-triple.png") as number),
  spray: pickupArt(require("../../../assets/images/arcade/shooter-gun-spray.png") as number),
};
const PLANE_ART = {
  style: { width: SHOOTER.planeSize, height: SHOOTER.planeSize },
  plain: { backgroundColor: c.wing, borderRadius: SHOOTER.planeSize / 2 },
};
const PIECES = [PLANE, MARK.source, ...[...Object.values(ENEMIES), ...Object.values(PICKUPS)].map(({ source }) => source)];
/** How fast the stars and the cloud go by, in board units a second. */
const STARS_SPEED = 9;
const WISPS_SPEED = 30;
const HP_WIDTH = 96;
/** How thick a warning is drawn. */
const RAY = 5;
/** Arrow keys move the plane this many points a second. */
const KEY_SPEED = 340;

const at = (x: number, y: number, size: number) => ({
  transform: [{ translateX: x - size / 2 }, { translateY: y - size / 2 }],
});

const Plane = ({ x, y }: { x: number; y: number }) => {
  const s = SHOOTER.planeSize;
  return (
    <View testID="shooter-plane" style={[styles.entity, { width: s, height: s }, at(x, y, s)]} pointerEvents="none">
      <Sprite source={PLANE} {...PLANE_ART} />
    </View>
  );
};

/** The mark round an enemy that brings a gun. It turns slowly, and holds still with Reduce Motion on. */
const Mark = ({ enemy, still }: { enemy: Enemy; still: boolean }) => (
  <View
    testID="shooter-mark"
    style={[styles.entity, { transform: [...at(enemy.x, enemy.y, MARK_SIZE).transform, { rotate: `${still ? 0 : (enemy.carrier?.age ?? 0) * 0.9}rad` }] }]}
  >
    <Sprite source={MARK.source} style={MARK.style} plain={MARK.plain} />
  </View>
);

/** A gold bar out of a boss, from `from` to `from + long` away from its middle. */
const Ray = ({ enemy, angle, from, long }: { enemy: Enemy; angle: number; from: number; long: number }) => {
  const middle = from + long / 2;
  const x = enemy.x + Math.cos(angle) * middle - long / 2;
  const y = enemy.y + Math.sin(angle) * middle - RAY / 2;
  return <View style={[styles.ray, { width: long, transform: [{ translateX: x }, { translateY: y }, { rotate: `${angle}rad` }] }]} />;
};

/**
 * What a boss is about to do, by shape: rays at the plane (an aimed fan), a
 * bar along the top with the gap to fly through (a wall), or a long arm to
 * each side (a spiral). None of it moves by itself, so Reduce Motion keeps it all.
 */
const Warning = ({ enemy, state: { player, width, height } }: { enemy: Enemy; state: ShooterState }) => {
  const attack = warnedOf(enemy);
  if (!attack || (enemy.kind !== "gunship" && enemy.kind !== "tempest")) return null;
  const { kind, aim } = attack;
  const edge = BOSSES[enemy.kind].radius + 24;
  if (kind === "wall" || kind === "walls") {
    const left = Math.max(0, aim - WALL.gap / 2);
    const right = Math.min(width, aim + WALL.gap / 2);
    return (
      <View testID="shooter-tell-wall" style={[styles.clip, { width, height }]}>
        <View style={[styles.wall, { width: left }]} />
        <View style={[styles.wall, { left: right, width: width - right }]} />
      </View>
    );
  }
  const at = Math.atan2(player.y - enemy.y, player.x - enemy.x);
  const rays = kind === "fan" ? BOSS_FAN.map((offset) => at + offset) : [aim, aim + Math.PI];
  return (
    <View testID={`shooter-tell-${kind}`} style={[styles.clip, { width, height }]}>
      {rays.map((angle) => (
        <Ray key={angle} enemy={enemy} angle={angle} from={edge} long={kind === "fan" ? 34 : 64} />
      ))}
    </View>
  );
};

/** A mini boss's HP, and the ring that closes in on it before it fires. */
const BossSigns = ({ enemy, still }: { enemy: Enemy; still: boolean }) => {
  const kind = enemy.kind === "tempest" ? "tempest" : "gunship";
  const { radius, tell } = BOSSES[kind];
  const left = enemy.attack?.tell ?? 0;
  const ring = radius * 2 + 12;
  const share = Math.max(0, enemy.hp / (enemy.carrier?.hp ?? enemy.hp));
  return (
    <>
      <View testID={`shooter-hp-${kind}`} style={[styles.hp, { transform: [{ translateX: enemy.x - HP_WIDTH / 2 }, { translateY: enemy.y - radius - 24 }] }]}>
        <View style={[styles.hpLeft, { width: (HP_WIDTH - 4) * share }]} />
      </View>
      {left > 0 ? (
        <View
          testID="shooter-boss-tell"
          style={[
            styles.tell,
            { width: ring, height: ring, borderRadius: ring / 2 },
            { transform: [...at(enemy.x, enemy.y, ring).transform, { scale: still ? 1 : 1 + (left / tell) * 0.5 }] },
          ]}
        />
      ) : null}
    </>
  );
};

const Pickup = ({ state, still }: { state: ShooterState; still: boolean }) => {
  const gun = nextGun(state.gun);
  if (!state.pickup || !gun) return null;
  const { x, y } = state.pickup;
  return (
    <View
      testID="shooter-pickup"
      style={[styles.entity, { transform: [...at(x, y, PICKUP_SIZE).transform, { scale: still ? 1 : 1 + 0.08 * Math.sin(state.time * 6) }] }]}
    >
      <Sprite key={gun} {...PICKUPS[gun]} />
    </View>
  );
};

const Scene = ({ state, still }: { state: ShooterState; still: boolean }) => (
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
      const { size, ...art } = ENEMIES[enemy.kind];
      return (
        <View key={enemy.id} testID="shooter-enemy" style={[styles.enemy, at(enemy.x, enemy.y, size)]}>
          <Sprite {...art} />
        </View>
      );
    })}
    {state.enemies.map((enemy) =>
      isBoss(enemy) ? (
        <View key={enemy.id}>
          <BossSigns enemy={enemy} still={still} />
          <Warning enemy={enemy} state={state} />
        </View>
      ) : enemy.carrier ? (
        <Mark key={enemy.id} enemy={enemy} still={still} />
      ) : null
    )}
    <Pickup state={state} still={still} />
    <Plane x={state.player.x} y={state.player.y} />
    {state.bullets.map((bullet) => (
      <View
        key={bullet.id}
        style={[styles.bullet, { backgroundColor: c.bullet, borderColor: c.bulletCore }, at(bullet.x, bullet.y, 10)]}
      />
    ))}
  </>
);

/** To a third of a point, one pixel on a phone, so a slow layer is drawn again only when it shows. */
const pixel = (value: number) => Math.round(value * 3) / 3;

/** One seamless picture going by, twice over so it always covers the sky. */
const Passing = memo(function Passing({ source, width, height, shift, testID }: Size & { source: number; shift: number; testID: string }) {
  // The pictures stay as they are while the layer moves.
  const pair = useMemo(
    () =>
      [0, height].map((top) => (
        <Image key={top} source={source} fadeDuration={0} resizeMode="stretch" style={[styles.passing, { top, width, height }]} />
      )),
    [source, width, height]
  );
  return <View testID={testID} style={[ANCHOR, { transform: [{ translateY: shift - height }] }]}>{pair}</View>;
});

const Sky = ({ width, height, time }: Size & { time: number }) => {
  const reach = useBoardReach();
  const wide = width + reach.left + reach.right;
  const tall = height + reach.top + reach.bottom;
  // The sky holds still for anyone who asks for less motion: only the game moves.
  const passed = useReducedMotion() ? 0 : time;
  const stars = pixel((passed * STARS_SPEED) % tall);
  const wisps = pixel((passed * WISPS_SPEED) % tall);
  return useMemo(
    () => (
      <View style={[styles.clip, { left: -reach.left, top: -reach.top, width: wide, height: tall }]} pointerEvents="none">
        <Passing source={STARS} width={wide} height={tall} shift={stars} testID="shooter-stars" />
        <Passing source={WISPS} width={wide} height={tall} shift={wisps} testID="shooter-wisps" />
      </View>
    ),
    [reach, wide, tall, stars, wisps]
  );
};

/** Sky Shooter: drag to fly; the plane fires on its own. */
export const ShooterGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  startScore,
  shooterScene,
  shooterMeter = false,
  autoplay,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  startScore?: number;
  shooterScene?: ShooterPreview;
  shooterMeter?: boolean;
  autoplay?: number;
}) => {
  // A test build's practice run or still moment never carries on the player's own run.
  const practice = !!startScore || !!autoplay || !!shooterScene;
  const session = useGameSession<ShooterState>("shooter", { fresh: practice ? undefined : FRESH_SHOOTER, carryOn: withGun });
  const { run, setRun, phase } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const world = run ? { width: run.width, height: run.height } : board;
  const preview = useMemo(() => (shooterScene ? previewShooter(shooterScene, width, height) : newShooter(width, height, 1)), [shooterScene, width, height]);
  const step = useMemo(() => (autoplay ? autoStepTo(autoplay) : stepShooter), [autoplay]);
  const still = useReducedMotion();
  const scene = run ?? preview;
  const gun = run?.gun;
  useEffect(() => {
    if (gun && gun !== "single") hapticSelect();
  }, [gun]);
  const [scale, setScale] = useState(1);
  const latest = useLatest({ session, width, height, scale, startScore, practice, posed: !!shooterScene });
  const keys = useRef(new Set<string>());

  const running = phase === "playing" && active && !session.paused;
  const [meter] = useState(newFrameMeter);
  useEffect(() => {
    if (!running) pauseMeter(meter);
  }, [running, meter]);
  useGameLoop(running, (dt) => {
    if (shooterMeter && run) noteFrame(meter, performance.now(), [run.enemies.some(isBoss) ? "boss" : run.gun]);
    const held = keys.current;
    const dx = (held.has("ArrowRight") ? 1 : 0) - (held.has("ArrowLeft") ? 1 : 0);
    const dy = (held.has("ArrowDown") ? 1 : 0) - (held.has("ArrowUp") ? 1 : 0);
    setRun((state) => {
      if (!state) return state;
      const moved = dx || dy ? moveShooter(state, dx * KEY_SPEED * dt, dy * KEY_SPEED * dt) : state;
      return advance(moved, dt, step);
    });
  });

  const startIfReady = () => {
    const { session: current, width: w, height: h, startScore: from, practice, posed } = latest.current;
    if (current.phase !== "ready" || w <= 0 || posed) return;
    resetMeter(meter);
    current.begin(from ? shooterAt(w, h, newSeed(), from) : newShooter(w, h, newSeed()), practice);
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
      backdrop={SKY}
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
      hideStartCard={!!shooterScene}
    >
      <Preload sources={PIECES} />
      <Sky width={world?.width ?? width} height={world?.height ?? height} time={scene.time} />
      <View testID={`shooter-gun-${scene.gun}`} style={[styles.clip, { width: world?.width ?? width, height: world?.height ?? height }]} pointerEvents="none">
        <Scene state={scene} still={still} />
      </View>
      {shooterMeter && run?.over ? (
        <Text testID="shooter-meter" style={styles.meter}>
          {frameLines(meter).join("\n")}
        </Text>
      ) : null}
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  passing: { position: "absolute", left: 0, top: 0 },
  clip: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  entity: { position: "absolute", left: 0, top: 0, alignItems: "center" },
  shot: { position: "absolute", left: 0, top: 0, width: 6, height: 14, borderRadius: 3 },
  enemy: { position: "absolute", left: 0, top: 0 },
  hp: { position: "absolute", left: 0, top: 0, width: HP_WIDTH, height: 9, borderRadius: 5, padding: 2, backgroundColor: palette.bossHpTrack, borderWidth: 0.5, borderColor: palette.bossHp },
  hpLeft: { height: "100%", borderRadius: 3, backgroundColor: palette.bossHp },
  tell: { position: "absolute", left: 0, top: 0, borderWidth: 3, borderColor: palette.mark },
  ray: { position: "absolute", left: 0, top: 0, height: RAY, borderRadius: RAY / 2, backgroundColor: palette.mark },
  wall: { position: "absolute", left: 0, top: 2, height: RAY, borderRadius: RAY / 2, backgroundColor: palette.mark },
  meter: { position: "absolute", left: 4, right: 4, top: 20, padding: 4, fontSize: 11, lineHeight: 14, color: palette.mark, backgroundColor: palette.bossHpTrack },
  bullet: { position: "absolute", left: 0, top: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
