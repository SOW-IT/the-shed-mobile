export type Rect = { x0: number; z0: number; x1: number; z1: number };
export type Spot = { x: number; z: number };
export type Slab = Rect & { low: number; high: number; axis: "x" | "z" };
export type Rail = { ax: number; az: number; bx: number; bz: number; top: number };
export type Block = Rect & { base: number; top: number };
export type Post = { x: number; z: number; r: number; base: number };
export type Patch = Rect & { round: boolean };
export type Gate = Block & { period: number; shut: number };
export type Slider = Block & { axis: "x" | "z"; travel: number; period: number };
export type Spinner = Spot & { reach: number; thick: number; base: number; top: number; period: number };
export type Tunnel = { from: Spot; to: Spot; r: number; dx: number; dz: number };

export type Hole = {
  kind: string;
  name: string;
  par: number;
  limit?: number;
  tee: Spot;
  cup: Spot;
  slabs: readonly Slab[];
  rails: readonly Rail[];
  blocks: readonly Block[];
  posts: readonly Post[];
  ponds: readonly Patch[];
  sands: readonly Patch[];
  gates: readonly Gate[];
  sliders: readonly Slider[];
  spinners: readonly Spinner[];
  tunnels: readonly Tunnel[];
};

export type Ball = { x: number; y: number; z: number; vx: number; vy: number; vz: number };
export type Shot = readonly [dx: number, dz: number, power: number, at: number];
export type Outcome = "rolling" | "stopped" | "holed" | "lost";

export const TICK = 1 / 120;
export const BALL_R = 0.17;
const AIM_UNITS = 1000;
const FULL_POWER = 100;
export const MAX_SHOT_TICKS = 2400;
const MAX_CLOCK = 120 * 60 * 60 * 24 * 2;

const TOP_SPEED = 13;
const SOFTEST = 0.8;
const GRAVITY = 9.8;
const TURF = 3.2;
const SAND = 15;
const BOUNCE = 0.76;
const KICK = 1.08;
const CATCH_SPEED = 6.5;
const CATCH_REACH = 0.27;
const STEP_UP = 0.12;
const HUG = 0.06;
const LOST_BELOW = 2.5;
const UNDER = 0.25;
const DEAD = 0.15;
const WEDGED_SPEED = 0.05;
const SWEPT = BALL_R - 0.01;
const STILL: Spot = { x: 0, z: 0 };
const TUNNEL_SPEED = 9;
const TUNNEL_KEEPS = 0.8;
const TUNNEL_SLOWEST = 2.2;
const DIAGONAL = Math.sqrt(0.5);
const COMPASS = [
  [1, 0],
  [DIAGONAL, DIAGONAL],
  [0, 1],
  [-DIAGONAL, DIAGONAL],
  [-1, 0],
  [-DIAGONAL, -DIAGONAL],
  [0, -1],
  [DIAGONAL, -DIAGONAL],
] as const;
const FULL_TURN = 6.283185307179586;

const length = (x: number, z: number) => Math.sqrt(x * x + z * z);
const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

export const inPatch = (patch: Patch, x: number, z: number): boolean => {
  if (!patch.round) return inRect(patch, x, z);
  const u = (x * 2 - patch.x0 - patch.x1) / (patch.x1 - patch.x0);
  const v = (z * 2 - patch.z0 - patch.z1) / (patch.z1 - patch.z0);
  return u * u + v * v <= 1;
};

export const slabHeight = (slab: Slab, x: number, z: number): number => {
  if (slab.low === slab.high) return slab.low;
  const share = slab.axis === "x" ? (x - slab.x0) / (slab.x1 - slab.x0) : (z - slab.z0) / (slab.z1 - slab.z0);
  return slab.low + (slab.high - slab.low) * share;
};

export const groundAt = (hole: Hole, x: number, z: number, under = Infinity): { y: number; slab: Slab } | null => {
  let best: { y: number; slab: Slab } | null = null;
  for (const slab of hole.slabs) {
    if (!inRect(slab, x, z)) continue;
    const y = slabHeight(slab, x, z);
    if (y <= under && (best === null || y > best.y)) best = { y, slab };
  }
  return best;
};

export const compassWay = (turns: number): Spot => {
  const eighths = (turns - Math.floor(turns)) * 8;
  const corner = Math.floor(eighths) % 8;
  const share = eighths - Math.floor(eighths);
  const [ax, az] = COMPASS[corner];
  const [bx, bz] = COMPASS[(corner + 1) % 8];
  const x = ax + (bx - ax) * share;
  const z = az + (bz - az) * share;
  const far = length(x, z);
  return { x: x / far, z: z / far };
};

export const spinnerWay = (spinner: Spinner, tick: number): Spot => compassWay((tick % spinner.period) / spinner.period);

export const sliderShift = (slider: Slider, tick: number): number => {
  const half = slider.period / 2;
  const phase = tick % slider.period;
  const share = phase < half ? phase / half : (slider.period - phase) / half;
  return slider.travel * (share * 2 - 1);
};

const sliderSpeed = (slider: Slider, tick: number): number => {
  const half = slider.period / 2;
  return (((tick % slider.period) < half ? 4 : -4) * slider.travel) / (2 * half * TICK);
};

const gateShut = (gate: Gate, tick: number): boolean => tick % gate.period < gate.shut;

export const teeBall = (hole: Hole): Ball => ballAt(hole, hole.tee);

export const ballAt = (hole: Hole, spot: Spot & { y?: number }): Ball => ({
  x: spot.x,
  y: groundAt(hole, spot.x, spot.z, spot.y === undefined ? Infinity : spot.y + STEP_UP)?.y ?? 0,
  z: spot.z,
  vx: 0,
  vy: 0,
  vz: 0,
});

export const isShot = (shot: readonly number[]): boolean => {
  const [dx, dz, power, at] = shot;
  return (
    shot.length === 4 &&
    shot.every(Number.isInteger) &&
    Math.abs(dx) <= AIM_UNITS &&
    Math.abs(dz) <= AIM_UNITS &&
    (dx !== 0 || dz !== 0) &&
    power >= 1 &&
    power <= FULL_POWER &&
    at >= 0 &&
    at <= MAX_CLOCK
  );
};

export const struck = (ball: Ball, [dx, dz, power]: Shot): Ball => {
  const far = length(dx, dz);
  const speed = SOFTEST + ((TOP_SPEED - SOFTEST) * power) / FULL_POWER;
  return { ...ball, vx: (dx / far) * speed, vz: (dz / far) * speed, vy: 0 };
};

const bounceOff = (ball: Ball, px: number, pz: number, reach: number, bounce: number, push = STILL) => {
  const ox = ball.x - px;
  const oz = ball.z - pz;
  const gap = length(ox, oz);
  if (gap >= reach || gap === 0) return;
  const nx = ox / gap;
  const nz = oz / gap;
  ball.x = px + nx * reach;
  ball.z = pz + nz * reach;
  const into = (ball.vx - push.x) * nx + (ball.vz - push.z) * nz;
  if (into >= 0) return;
  const spring = into > -DEAD ? 1 : 1 + bounce;
  ball.vx -= spring * into * nx;
  ball.vz -= spring * into * nz;
};

const clamp = (value: number, low: number, high: number) => (value < low ? low : value > high ? high : value);

const offBlock = (ball: Ball, block: Block, shift = STILL, push = STILL) => {
  if (ball.y >= block.top || ball.y < block.base - UNDER) return;
  const x0 = block.x0 + shift.x;
  const x1 = block.x1 + shift.x;
  const z0 = block.z0 + shift.z;
  const z1 = block.z1 + shift.z;
  const inside = ball.x > x0 && ball.x < x1 && ball.z > z0 && ball.z < z1;
  if (!inside) {
    bounceOff(ball, clamp(ball.x, x0, x1), clamp(ball.z, z0, z1), BALL_R, BOUNCE, push);
    return;
  }
  const left = ball.x - x0;
  const right = x1 - ball.x;
  const back = ball.z - z0;
  const front = z1 - ball.z;
  const least = Math.min(left, right, back, front);
  if (least === left || least === right) {
    const side = least === left ? -1 : 1;
    ball.x = side < 0 ? x0 - BALL_R : x1 + BALL_R;
    if ((ball.vx - push.x) * side < 0) ball.vx = push.x - (ball.vx - push.x) * BOUNCE;
    return;
  }
  const side = least === back ? -1 : 1;
  ball.z = side < 0 ? z0 - BALL_R : z1 + BALL_R;
  if ((ball.vz - push.z) * side < 0) ball.vz = push.z - (ball.vz - push.z) * BOUNCE;
};

const along = (slider: Slider, by: number): Spot => (slider.axis === "x" ? { x: by, z: 0 } : { x: 0, z: by });

const offSpinner = (ball: Ball, spinner: Spinner, tick: number) => {
  if (ball.y >= spinner.top || ball.y < spinner.base - UNDER) return;
  const way = spinnerWay(spinner, tick);
  const share = clamp((ball.x - spinner.x) * way.x + (ball.z - spinner.z) * way.z, -spinner.reach, spinner.reach);
  const speed = (share * FULL_TURN) / (spinner.period * TICK);
  bounceOff(ball, spinner.x + way.x * share, spinner.z + way.z * share, spinner.thick + BALL_R, BOUNCE, { x: -way.z * speed, z: way.x * speed });
};

const inTheWay = (hole: Hole, { x, z }: Ball): boolean =>
  hole.spinners.some((s) => length(x - s.x, z - s.z) < s.reach + s.thick + SWEPT) ||
  hole.sliders.some((s) => {
    const { x: dx, z: dz } = along(s, Math.abs(s.travel));
    return length(x - clamp(x, s.x0 - dx, s.x1 + dx), z - clamp(z, s.z0 - dz, s.z1 + dz)) < SWEPT;
  });

const intoTunnel = (hole: Hole, ball: Ball, speed: number): Ball | null => {
  const tunnel = speed < TUNNEL_SPEED ? hole.tunnels.find(({ from, r }) => length(ball.x - from.x, ball.z - from.z) < r) : undefined;
  if (!tunnel) return null;
  const far = length(tunnel.dx, tunnel.dz);
  const kept = Math.max(TUNNEL_SLOWEST, speed * TUNNEL_KEEPS);
  return { ...ballAt(hole, tunnel.to), vx: (tunnel.dx / far) * kept, vz: (tunnel.dz / far) * kept };
};

const offRail = (ball: Ball, rail: Rail) => {
  if (ball.y >= rail.top - 0.04) return;
  const ex = rail.bx - rail.ax;
  const ez = rail.bz - rail.az;
  const along = clamp(((ball.x - rail.ax) * ex + (ball.z - rail.az) * ez) / (ex * ex + ez * ez), 0, 1);
  bounceOff(ball, rail.ax + ex * along, rail.az + ez * along, BALL_R, BOUNCE);
};

const roll = (ball: Ball, slab: Slab, friction: number): boolean => {
  const run = slab.axis === "x" ? slab.x1 - slab.x0 : slab.z1 - slab.z0;
  const pull = (-(slab.high - slab.low) / run) * GRAVITY;
  if (slab.axis === "x") ball.vx += pull * TICK;
  else ball.vz += pull * TICK;
  const speed = length(ball.vx, ball.vz);
  const drag = friction * TICK;
  if (speed > drag) {
    const kept = (speed - drag) / speed;
    ball.vx *= kept;
    ball.vz *= kept;
    return false;
  }
  if (Math.abs(pull) > friction) return false;
  ball.vx = 0;
  ball.vz = 0;
  return true;
};

const takeOff = (hole: Hole, ball: Ball, slab: Slab) => {
  if (slab.low === slab.high) return;
  const rise = slabHeight(slab, ball.x, ball.z) - ball.y;
  const next = groundAt(hole, ball.x, ball.z, ball.y + STEP_UP);
  if (rise <= 0 || (next && ball.y + rise - next.y <= HUG)) return;
  ball.y += rise;
  ball.vy = rise / TICK;
};

export const stepBall = (hole: Hole, from: Ball, tick: number): { ball: Ball; outcome: Outcome } => {
  const ball = { ...from };
  const ground = groundAt(hole, ball.x, ball.z, ball.y + STEP_UP);
  let still = false;
  let rolling: Slab | null = null;
  if (ground && ball.vy <= 0 && ball.y - ground.y <= HUG) {
    ball.y = ground.y;
    ball.vy = 0;
    if (hole.ponds.some((pond) => inPatch(pond, ball.x, ball.z))) return { ball, outcome: "lost" };
    const speed = length(ball.vx, ball.vz);
    if (length(ball.x - hole.cup.x, ball.z - hole.cup.z) < CATCH_REACH && speed < CATCH_SPEED) {
      return { ball: { ...ball, x: hole.cup.x, z: hole.cup.z, vx: 0, vz: 0 }, outcome: "holed" };
    }
    const out = intoTunnel(hole, ball, speed);
    if (out) return { ball: out, outcome: "rolling" };
    still = roll(ball, ground.slab, hole.sands.some((sand) => inPatch(sand, ball.x, ball.z)) ? SAND : TURF);
    rolling = ground.slab;
  } else {
    ball.vy -= GRAVITY * TICK;
    ball.y += ball.vy * TICK;
    if (ground && ball.y <= ground.y) {
      ball.y = ground.y;
      ball.vy = ball.vy < -1.5 ? -ball.vy * 0.3 : 0;
    }
    if (ball.y < -LOST_BELOW) return { ball, outcome: "lost" };
  }
  ball.x += ball.vx * TICK;
  ball.z += ball.vz * TICK;
  if (rolling) takeOff(hole, ball, rolling);
  const [freeX, freeZ] = [ball.x, ball.z];
  for (const slider of hole.sliders) offBlock(ball, slider, along(slider, sliderShift(slider, tick)), along(slider, sliderSpeed(slider, tick)));
  for (const spinner of hole.spinners) offSpinner(ball, spinner, tick);
  for (const gate of hole.gates) if (gateShut(gate, tick)) offBlock(ball, gate);
  for (const block of hole.blocks) offBlock(ball, block);
  for (const post of hole.posts) if (ball.y < post.base + 0.6) bounceOff(ball, post.x, post.z, post.r + BALL_R, KICK);
  for (const rail of hole.rails) offRail(ball, rail);
  if (rolling && (ball.x !== freeX || ball.z !== freeZ)) still = length(ball.vx, ball.vz) < WEDGED_SPEED;
  if (still) {
    ball.vx = 0;
    ball.vz = 0;
  }
  return { ball, outcome: still && !inTheWay(hole, ball) ? "stopped" : "rolling" };
};

export const timedOut = (hole: Hole, ball: Ball): Ball | null => (groundAt(hole, ball.x, ball.z, ball.y + STEP_UP) ? ballAt(hole, ball) : null);

export const playShot = (hole: Hole, from: Ball, shot: Shot): { ball: Ball; outcome: Outcome; ticks: number } => {
  let ball = struck(from, shot);
  for (let n = 0; n < MAX_SHOT_TICKS; n++) {
    const next = stepBall(hole, ball, shot[3] + n);
    ball = next.ball;
    if (next.outcome === "lost") return { ball: from, outcome: "lost", ticks: n + 1 };
    if (next.outcome !== "rolling") return { ball, outcome: next.outcome, ticks: n + 1 };
  }
  const rest = timedOut(hole, ball);
  return { ball: rest ?? from, outcome: rest ? "stopped" : "lost", ticks: MAX_SHOT_TICKS };
};
