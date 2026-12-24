// How Shooter's guns are won: who brings the next one, the pickup it drops,
// and how the mini bosses fight. These change the step's own copy of the
// state (stepShooter), never the state it was given.
import { between, random } from "./random";
import type { Bullet, Enemy, ShooterState } from "./shooter";
import { BOSS_ATTACKS, BOSS_FAN, BOSSES, DROPS, GUN_DROPS, GUNS, SPIRAL_TURN, WALL, type Gun } from "./shooterTuning";

export type BossAttack = {
  kind: keyof typeof BOSS_ATTACKS;
  /** Seconds left of the warning; it fires at 0. */
  tell: number;
  /** Seconds to the next volley, and how many are left. */
  next: number;
  left: number;
  /** Which way the spiral points, or where the wall's gap is. */
  aim: number;
};

/** The plane reaches a pickup with its wings, not only its small hit circle. */
const PLANE_REACH = 17;

export const nextGun = (gun: Gun) => GUNS.slice(1)[GUNS.indexOf(gun)] as keyof typeof GUN_DROPS | undefined;

/** The gun a run at this score would have, winning each as soon as it comes. For runs started part-way. */
export const gunDue = (score: number): Gun => GUNS.findLast((gun) => gun === "single" || score > GUN_DROPS[gun].from) ?? "single";

/** A run kept by an app from before guns were won: it goes on with the gun its score would have won by now. */
export const withGun = (kept: ShooterState): ShooterState => {
  const { gun = gunDue(kept.score), pickup = null, gunWon = false, gunWait = 0 }: Partial<ShooterState> = kept;
  return { ...kept, gun, pickup, gunWon, gunWait };
};

/** What a kept run must hold to go on: a new run's state, less what withGun fills in. */
export const keptShape = (fresh: ShooterState): ShooterState => {
  const shape: Partial<ShooterState> = { ...fresh };
  for (const key of ["gun", "pickup", "gunWon", "gunWait"] as const) delete shape[key];
  return shape as ShooterState;
};

/** Sends the next gun once the score is there: with its carrier, or falling again if it was won and missed. */
export const bringGun = (state: ShooterState, enemies: Enemy[], dt: number) => {
  state.gunWait = Math.max(0, state.gunWait - dt);
  const next = nextGun(state.gun);
  if (!next || state.gunWait > 0 || state.pickup || state.score < GUN_DROPS[next].from || enemies.some((e) => e.carrier)) return;
  if (state.gunWon) {
    state.pickup = { x: between(state, 40, state.width - 40), y: -DROPS.pickupRadius };
    return;
  }
  const { kind, hp } = GUN_DROPS[next];
  const boss = kind !== "big";
  enemies.push({
    id: state.nextId++,
    kind,
    x: boss ? state.width / 2 : between(state, 60, state.width - 60),
    y: boss ? -BOSSES[kind].radius : -24,
    vx: random(state) < 0.5 ? -DROPS.driftSpeed : DROPS.driftSpeed,
    vy: DROPS.enterSpeed,
    hp,
    fireIn: 1,
    shown: 0,
    carrier: { age: 0, hp },
  });
};

/** A carrier comes in, drifts from side to side and, unless it's a boss, flies off in the end. Null once it's gone. */
export const steerCarrier = (state: ShooterState, enemy: Enemy, dt: number): Enemy | null => {
  if (!enemy.carrier) return enemy;
  const age = enemy.carrier.age + dt;
  const boss = enemy.kind !== "big";
  const leaving = !boss && age > DROPS.carrierStays;
  if (leaving && enemy.y < -30) {
    state.gunWait = DROPS.comesBackAfter;
    return null;
  }
  const side = boss ? 80 : 44;
  const vx = enemy.x < side ? Math.abs(enemy.vx) : enemy.x > state.width - side ? -Math.abs(enemy.vx) : enemy.vx;
  const vy = leaving ? -DROPS.enterSpeed : enemy.y < DROPS.hoverY ? DROPS.enterSpeed : 0;
  return { ...enemy, vx, vy, carrier: { ...enemy.carrier, age } };
};

/** A carrier shot down drops its gun where it was. The points it's worth. */
export const dropGun = (state: ShooterState, enemy: Enemy): number => {
  const next = nextGun(state.gun);
  if (!next) return 0;
  state.gunWon = true;
  const edge = DROPS.pickupRadius + 10;
  state.pickup = { x: Math.min(state.width - edge, Math.max(edge, enemy.x)), y: enemy.y };
  return GUN_DROPS[next].points;
};

/** Moves the pickup down, and hands over its gun when the plane touches it. */
export const takePickup = (state: ShooterState, dt: number) => {
  if (!state.pickup) return;
  const pickup = { x: state.pickup.x, y: state.pickup.y + DROPS.pickupSpeed * dt };
  const touch = DROPS.pickupRadius + PLANE_REACH;
  if ((pickup.x - state.player.x) ** 2 + (pickup.y - state.player.y) ** 2 < touch ** 2) {
    state.gun = nextGun(state.gun) ?? state.gun;
    state.pickup = null;
    state.gunWon = false;
    state.gunWait = DROPS.restAfterGun;
    return;
  }
  const missed = pickup.y > state.height + DROPS.pickupRadius;
  state.pickup = missed ? null : pickup;
  if (missed) state.gunWait = DROPS.comesBackAfter;
};

/** The attack a boss is warning of. Between two walls it warns of the next one's gap, which it has picked by then. */
export const warnedOf = ({ attack }: Enemy): BossAttack | null => (attack && (attack.tell > 0 || attack.kind === "walls") ? attack : null);

/** Below half its HP a boss rests less between attacks. */
const tired = (enemy: Enemy) => !!enemy.carrier && enemy.hp < enemy.carrier.hp / 2;

/** A mini boss's turn: rest, warn, then fire what it warned of. New bullets go into `bullets`. */
export const bossAct = (state: ShooterState, enemy: Enemy, bullets: Bullet[], dt: number): Enemy => {
  if (enemy.kind !== "gunship" && enemy.kind !== "tempest") return enemy;
  if (enemy.y < DROPS.hoverY) return enemy;
  const how = BOSSES[enemy.kind];
  if (!enemy.attack) {
    const fireIn = enemy.fireIn - dt;
    if (fireIn > 0) return { ...enemy, fireIn };
    const turn = enemy.volleys ?? 0;
    const kind = how.attacks[turn % how.attacks.length];
    const aim = kind === "spiral" ? random(state) * Math.PI : between(state, WALL.gap / 2, state.width - WALL.gap / 2);
    return { ...enemy, volleys: turn + 1, attack: { kind, tell: how.tell, next: 0, left: BOSS_ATTACKS[kind].volleys, aim } };
  }
  const attack = { ...enemy.attack };
  if (attack.tell > 0) {
    attack.tell = Math.max(0, attack.tell - dt);
    return { ...enemy, attack };
  }
  attack.next -= dt;
  if (attack.next > 0) return { ...enemy, attack };
  bullets.push(...volley(state, enemy, attack));
  attack.left -= 1;
  attack.next += BOSS_ATTACKS[attack.kind].every;
  if (attack.kind === "spiral") attack.aim += SPIRAL_TURN;
  else attack.aim = nextGap(state, attack.aim);
  if (attack.left > 0) return { ...enemy, attack };
  return { ...enemy, attack: null, fireIn: tired(enemy) ? how.tiredRest : how.rest };
};

/** The next wall's gap, close enough to reach from the last one's. */
const nextGap = (state: ShooterState, from: number) =>
  Math.min(state.width - WALL.gap / 2, Math.max(WALL.gap / 2, from + between(state, -WALL.mostShift, WALL.mostShift)));

const volley = (state: ShooterState, enemy: Enemy, { kind, aim }: BossAttack): Bullet[] => {
  const { speed } = BOSS_ATTACKS[kind];
  if (kind === "wall" || kind === "walls") {
    const count = Math.ceil(state.width / WALL.spacing);
    return Array.from({ length: count }, (_, i) => ((i + 0.5) * state.width) / count)
      .filter((x) => Math.abs(x - aim) > WALL.gap / 2)
      .map((x) => ({ id: state.nextId++, x, y: -10, vx: 0, vy: speed }));
  }
  const at = Math.atan2(state.player.y - enemy.y, state.player.x - enemy.x);
  const angles = kind === "spiral" ? [aim, aim + Math.PI] : BOSS_FAN.map((offset) => at + offset);
  return angles.map((angle) => ({ id: state.nextId++, x: enemy.x, y: enemy.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }));
};
