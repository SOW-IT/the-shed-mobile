// Simulated players for Shooter's tests and pace measurements. Each sees the
// board a moment late and a little wrong, looks a short way ahead, and drags
// the plane to the safest spot under what it wants to shoot (or pick up).
import { moveShooter, SHOOTER, type Enemy, type ShooterState } from "./shooter";

type Pilot = {
  /** Frames between something happening and the pilot seeing it. */
  delay: number;
  /** Frames between decisions. */
  think: number;
  /** Fastest drag, board units a second. */
  speed: number;
  /** How far ahead it looks, in frames. */
  look: number;
  /** How far off its idea of a bullet's place can be. */
  blur: number;
};

export const PILOTS = {
  decent: { delay: 16, think: 9, speed: 340, look: 28, blur: 13 },
  good: { delay: 9, think: 4, speed: 520, look: 42, blur: 4 },
} satisfies Record<string, Pilot>;

const FRAME = 1 / 60;
const HOME = 0.8;
const WAYS = [{ x: 0, y: 0 }, ...Array.from({ length: 12 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 6), y: Math.sin((i * Math.PI) / 6) }))];

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** The same thing is always misjudged the same way: a number from -1 to 1. */
const slip = (id: number, salt: number) => {
  const n = Math.sin(id * 127.1 + salt * 311.7) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
};

/** Where the pilot wants to be: at a pickup, or under an enemy worth shooting. */
const goal = (seen: ShooterState, x: number, wanted: (enemy: Enemy) => boolean) => {
  const home = seen.height * HOME;
  const pickup = seen.pickup;
  if (pickup) return { x: pickup.x, y: clamp(pickup.y, home - 90, seen.height - 40), strong: true };
  let best: Enemy | null = null;
  let bestCost = Infinity;
  for (const enemy of seen.enemies) {
    if (enemy.y < 0 || enemy.y > home - 60 || enemy.x < 0 || enemy.x > seen.width) continue;
    const cost = wanted(enemy) ? -1 : Math.abs(enemy.x - x);
    if (cost >= bestCost) continue;
    best = enemy;
    bestCost = cost;
  }
  return best ? { x: clamp(best.x + best.vx * 0.3, 20, seen.width - 20), y: home, strong: false } : { x: seen.width / 2, y: home, strong: false };
};

/** A pilot's hands: call it with each frame's state for that state with the plane moved. */
export const flyAs = (pilot: Pilot, radiusOf: (enemy: Enemy) => number, wanted: (enemy: Enemy) => boolean = () => false) => {
  const past: ShooterState[] = [];
  let way = { x: 0, y: 0 };
  let frame = 0;
  return (state: ShooterState): ShooterState => {
    past.push(state);
    if (past.length > pilot.delay + 1) past.shift();
    if (frame++ % pilot.think === 0) way = choose(pilot, past[0], state, (past.length - 1) * FRAME, radiusOf, wanted);
    return moveShooter(state, way.x * pilot.speed * FRAME, way.y * pilot.speed * FRAME);
  };
};

const choose = (pilot: Pilot, seen: ShooterState, now: ShooterState, late: number, radiusOf: (enemy: Enemy) => number, wanted: (enemy: Enemy) => boolean) => {
  const { width, height } = now;
  const { x, y } = now.player;
  const half = SHOOTER.planeSize / 2;
  const to = goal(seen, x, wanted);
  const reach = pilot.speed * pilot.look * FRAME;
  const threats = [
    ...seen.bullets.map((b) => ({ x: b.x + slip(b.id, 1) * pilot.blur, y: b.y + slip(b.id, 2) * pilot.blur, vx: b.vx, vy: b.vy, r: SHOOTER.bulletRadius + SHOOTER.hitRadius })),
    ...seen.enemies.map((e) => ({ x: e.x, y: e.y, vx: e.vx, vy: e.vy, r: radiusOf(e) * 0.7 + SHOOTER.hitRadius })),
  ].filter((t) => Math.hypot(t.x - x, t.y - y) - t.r < reach + Math.hypot(t.vx, t.vy) * (late + pilot.look * FRAME));
  let best = { x: 0, y: 0 };
  let bestScore = -Infinity;
  for (const pace of [1, 0.4]) {
    for (const dir of WAYS) {
      if (pace < 1 && dir.x === 0 && dir.y === 0) continue;
      const step = pilot.speed * pace * FRAME;
      const end = { x: clamp(x + dir.x * step * 20, half, width - half), y: clamp(y + dir.y * step * 20, half, height - half) };
      const pull = Math.hypot(end.x - to.x, (end.y - to.y) * (to.strong ? 1 : 0.6)) * (to.strong ? 0.13 : 0.1);
      let clear = 40;
      for (let f = 3; f <= pilot.look && clear - pull > bestScore; f += 3) {
        // It holds a move for a third of a second, then stops.
        const px = clamp(x + dir.x * step * Math.min(f, 20), half, width - half);
        const py = clamp(y + dir.y * step * Math.min(f, 20), half, height - half);
        const t = late + f * FRAME;
        const weight = 1 + f / pilot.look;
        for (const threat of threats) {
          const dx = threat.x + threat.vx * t - px;
          const dy = threat.y + threat.vy * t - py;
          const gap = Math.sqrt(dx * dx + dy * dy) - threat.r;
          const felt = gap > 0 ? gap * weight : gap * 4 - 60 / weight;
          if (felt < clear) clear = felt;
        }
      }
      const score = clear - pull;
      if (score > bestScore) {
        bestScore = score;
        best = { x: dir.x * pace, y: dir.y * pace };
      }
    }
  }
  return best;
};
