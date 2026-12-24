import { groundAt, inPatch, playShot, teeBall, type Ball, type Hole, type Shot } from "../../../shared/golf/physics";

const CELL = 0.2;
const SPAN = 80;
const CLEAR = 0.4;
const ANGLES = 120;
const POWERS = [12, 24, 36, 48, 62, 80, 100];

const cellOf = (x: number, z: number) => (Math.floor(z / CELL) + SPAN) * SPAN * 2 + Math.floor(x / CELL) + SPAN;

const crosses = (hole: Hole, x: number, z: number): boolean =>
  hole.rails.some((rail) => {
    const ex = rail.bx - rail.ax;
    const ez = rail.bz - rail.az;
    const share = Math.min(1, Math.max(0, ((x - rail.ax) * ex + (z - rail.az) * ez) / (ex * ex + ez * ez)));
    return Math.hypot(x - rail.ax - ex * share, z - rail.az - ez * share) < 0.15;
  }) || hole.blocks.some((b) => x > b.x0 - 0.1 && x < b.x1 + 0.1 && z > b.z0 - 0.1 && z < b.z1 + 0.1);

const byWater = (hole: Hole, x: number, z: number): boolean =>
  hole.ponds.some((p) => inPatch({ ...p, x0: p.x0 - CLEAR, x1: p.x1 + CLEAR, z0: p.z0 - CLEAR, z1: p.z1 + CLEAR }, x, z));

const mapped = new WeakMap<Hole, Map<number, number>>();

const distances = (hole: Hole, overWater = false): Map<number, number> => {
  const known = mapped.get(hole);
  if (known) return known;
  const centre = (n: number) => (Math.floor(n / CELL) + 0.5) * CELL;
  let edge = [{ x: centre(hole.cup.x), z: centre(hole.cup.z) }];
  const found = new Map<number, number>([[cellOf(edge[0].x, edge[0].z), 0]]);
  for (let far = 1; edge.length > 0; far++) {
    const next: typeof edge = [];
    for (const { x, z } of edge) {
      for (const [dx, dz] of [
        [CELL, 0],
        [-CELL, 0],
        [0, CELL],
        [0, -CELL],
      ]) {
        const at = { x: x + dx, z: z + dz };
        const cell = cellOf(at.x, at.z);
        if (found.has(cell) || !groundAt(hole, at.x, at.z) || crosses(hole, at.x, at.z) || (!overWater && byWater(hole, at.x, at.z))) continue;
        found.set(cell, far * CELL);
        next.push(at);
      }
      for (const { from, to } of hole.tunnels) {
        const mouth = { x: centre(from.x), z: centre(from.z) };
        if (Math.hypot(x - to.x, z - to.z) > CELL || found.has(cellOf(mouth.x, mouth.z))) continue;
        found.set(cellOf(mouth.x, mouth.z), far * CELL);
        next.push(mouth);
      }
    }
    edge = next;
  }
  if (!overWater && !found.has(cellOf(hole.tee.x, hole.tee.z))) return distances(hole, true);
  mapped.set(hole, found);
  return found;
};

// Tries the angles nearest the cup first, since the search ends at the first shot that goes in. When none does,
// ties go to the lowest rank (soonest, then by angle and power), so the order never changes how many hits it takes.
const bestShot = (hole: Hole, ball: Ball, clock: number, far: Map<number, number>): Shot => {
  const timings = hole.gates.length + hole.sliders.length + hole.spinners.length > 0 ? [0, 60, 120, 180] : [0];
  const home = Math.round((Math.atan2(hole.cup.x - ball.x, hole.cup.z - ball.z) / (Math.PI * 2)) * ANGLES) + ANGLES;
  let best: { shot: Shot; left: number; rank: number } = { shot: [0, -1000, 50, clock], left: Infinity, rank: -1 };
  for (let n = 0; n < ANGLES; n++) {
    const a = (home + (n % 2 ? -1 : 1) * Math.ceil(n / 2)) % ANGLES;
    const turn = (a / ANGLES) * Math.PI * 2;
    for (const [w, wait] of timings.entries()) {
      for (const [p, power] of POWERS.entries()) {
        const shot: Shot = [Math.round(Math.sin(turn) * 1000), Math.round(Math.cos(turn) * 1000), power, clock + wait];
        const played = playShot(hole, ball, shot);
        if (played.outcome === "holed") return shot;
        const left = played.outcome === "lost" ? Infinity : (far.get(cellOf(played.ball.x, played.ball.z)) ?? 50);
        const rank = (w * ANGLES + a) * POWERS.length + p;
        if (left < best.left || (left === best.left && rank < best.rank)) best = { shot, left, rank };
      }
    }
  }
  return best.shot;
};

export const solveHole = (hole: Hole, most: number, from = teeBall(hole)): Shot[] | null => {
  const far = distances(hole);
  const shots: Shot[] = [];
  let ball = from;
  let clock = 0;
  while (shots.length < most) {
    const shot = bestShot(hole, ball, clock, far);
    const played = playShot(hole, ball, shot);
    shots.push(shot);
    if (played.outcome === "holed") return shots;
    ball = played.ball;
    clock = shot[3] + played.ticks;
  }
  return null;
};

const seededNoise = (start: number) => {
  let seed = start;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
};

const AIM_SLIP = (4.5 * Math.PI) / 180;
const POWER_SLIP = 0.1;
const CLOCK_SLIP = 15;
const TURNS = 36;
const CANDIDATES = 12;
const LOOKS = 5;

const swing = (turn: number, power: number, at: number): Shot => [
  Math.round(Math.sin(turn) * 1000),
  Math.round(Math.cos(turn) * 1000),
  Math.max(1, Math.min(100, Math.round(power))),
  at,
];

export const sloppyHits = (hole: Hole, most: number, seed: number): number => {
  const far = distances(hole);
  const furthest = Math.max(12, far.get(cellOf(hole.tee.x, hole.tee.z)) ?? 12);
  const noise = seededNoise(seed);
  const cost = (from: Ball, shot: Shot): number => {
    const { outcome, ball } = playShot(hole, from, shot);
    if (outcome === "holed") return 0;
    if (outcome === "lost") return 3;
    return 1 + (Math.min(furthest, far.get(cellOf(ball.x, ball.z)) ?? furthest) / furthest) * 1.44;
  };
  const slipped = (turn: number, power: number, at: number) => swing(turn + noise() * AIM_SLIP, power * (1 + noise() * POWER_SLIP), Math.max(0, Math.round(at + noise() * CLOCK_SLIP)));
  let ball = teeBall(hole);
  let clock = 0;
  for (let hits = 1; hits <= most; hits++) {
    const plans = Array.from({ length: TURNS }, (_, a) => (a / TURNS) * Math.PI * 2).flatMap((turn) => POWERS.map((power) => ({ turn, power, score: cost(ball, swing(turn, power, clock)) })));
    const tried = plans
      .sort((a, b) => a.score - b.score)
      .slice(0, CANDIDATES)
      .map((plan) => ({ ...plan, score: Array.from({ length: LOOKS }, () => cost(ball, slipped(plan.turn, plan.power, clock))).reduce((sum, n) => sum + n, 0) }));
    const { turn, power } = tried.reduce((best, plan) => (plan.score < best.score ? plan : best));
    const shot = slipped(turn, power, clock);
    const played = playShot(hole, ball, shot);
    if (played.outcome === "holed") return hits;
    ball = played.ball;
    clock = shot[3] + played.ticks + 90;
  }
  return most;
};
