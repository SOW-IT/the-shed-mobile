// Shooter for test builds: still moments for screenshots (?preview=gunship)
// and a practice run that flies itself (?autoplay=20000).
import type { ShooterPreview } from "./previewNames";
import { isBoss, newShooter, SHOOTER, stepShooter, type Enemy, type ShooterState } from "./shooter";
import { BOSSES, DROPS, GUN_DROPS, type Gun } from "./shooterTuning";

const STEP = 1 / 60;

const enemyAt = (id: number, kind: Enemy["kind"], x: number, y: number, more: Partial<Enemy> = {}): Enemy => ({
  id, kind, x, y, vx: 0, vy: 0, hp: 9, fireIn: 99, shown: 1, ...more,
});

const bossAt = (kind: keyof typeof BOSSES, x: number, attack: number): Enemy => {
  const { hp } = GUN_DROPS[kind === "gunship" ? "triple" : "spray"];
  return enemyAt(900, kind, x, DROPS.hoverY, { hp: Math.round(hp * 0.7), carrier: { age: 5, hp }, fireIn: 0, volleys: attack });
};

/** A board just before each moment, and how many seconds are played on from it. */
const moment = (preview: ShooterPreview, width: number): { gun: Gun; seconds: number; enemies: Enemy[]; pickup?: { x: number; y: number } } => {
  const x = width / 2;
  const some = [enemyAt(901, "small", x - 110, 200), enemyAt(902, "fast", x + 120, 160), enemyAt(903, "big", x + 100, 300)];
  switch (preview) {
    case "carrier":
      return { gun: "single", seconds: 0.6, enemies: [some[0], enemyAt(904, "big", x + 70, DROPS.hoverY, { hp: 12, fireIn: 0.3, carrier: { age: 3, hp: 12 } })] };
    case "pickup":
      return { gun: "single", seconds: 0.6, enemies: some.slice(0, 2), pickup: { x: x - 70, y: 330 } };
    case "gunship":
      return { gun: "diagonal", seconds: 2.6, enemies: [bossAt("gunship", x - 40, 1)] };
    case "tempest":
      return { gun: "triple", seconds: 2.4, enemies: [bossAt("tempest", x + 40, 0)] };
    case "warn-fan":
      return { gun: "diagonal", seconds: 0.4, enemies: [bossAt("gunship", x - 40, 0)] };
    case "warn-wall":
      return { gun: "diagonal", seconds: 0.4, enemies: [bossAt("gunship", x - 40, 1)] };
    case "warn-spiral":
      return { gun: "triple", seconds: 0.4, enemies: [bossAt("tempest", x + 40, 0)] };
    default:
      return { gun: preview, seconds: 1.1, enemies: [some[0], some[1]] };
  }
};

/** A still moment of a run. */
export const previewShooter = (preview: ShooterPreview, width: number, height: number): ShooterState => {
  const { gun, seconds, enemies, pickup } = moment(preview, width);
  let state: ShooterState = { ...newShooter(width, height, 5), gun, gunWait: 99, enemies, pickup: pickup ?? null, spawnIn: 99 };
  for (let t = 0; t < seconds; t += STEP) state = { ...stepShooter(state, STEP), over: false };
  return state;
};

/** Steps a practice run that nothing can end before `target` points: it flies under what brings a gun, and into the gun. */
export const autoStepTo =
  (target: number) =>
  (state: ShooterState, dt: number): ShooterState => {
    const goal = state.pickup ?? state.enemies.find((enemy) => enemy.carrier ?? isBoss(enemy));
    const x = goal?.x ?? state.width * (0.5 + 0.35 * Math.sin(state.time));
    const y = state.pickup && state.pickup.y > state.height * 0.5 ? state.pickup.y : state.height * 0.8;
    const reach = SHOOTER.shotSpeed * 0.5 * dt;
    const near = (from: number, to: number) => from + Math.min(reach, Math.max(-reach, to - from));
    const player = { x: near(state.player.x, x), y: near(state.player.y, y) };
    const next = stepShooter({ ...state, player }, dt);
    return { ...next, over: next.score >= target };
  };
