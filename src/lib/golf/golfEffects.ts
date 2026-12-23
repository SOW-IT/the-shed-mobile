import { BALL_R, groundAt, inPatch, TICK, type Ball, type Hole, type Outcome } from "../../../shared/golf/physics";

export type At = readonly [number, number, number];
export type GolfEventKind = "hit" | "rail" | "post" | "launch" | "land" | "sand" | "splash" | "fell" | "cup";
export type GolfEvent = { kind: GolfEventKind; tick: number; at: At; speed: number; nx: number; nz: number };
export type Speck = { key: string; at: At; r: number; tone: "bright" | "deep" | "soft"; alpha: number };
type Ring = { key: string; at: At; r: number; alpha: number };
type Paper = { key: string; x: number; y: number; turn: number; flip: number; tone: number; size: number };

export const KEEP_EVENTS = 12;
export const TRAIL_EVERY = 3;
export const TRAIL_LENGTH = 9;
export const BACK_AFTER = 0.55;
export const CUP_TIME = 0.9;
export const POP_TIME = 1.7;
export const PARTY_TIME = 3.4;

const LIFTED = 0.06;
const KNOCK = 0.35;
const JUMP = 0.6;
const HARD = 4.5;
const SQUASH_TIME = 0.17;
const FALL = 7;
const THUMP = 2;
const THUMP_TIME = 0.28;
const FLAG_NEAR = 0.45;
const FLAG_FAR = 1.5;
const FLAG_RISE = 0.8;

const on = (hole: Hole, ball: Ball) => {
  const ground = groundAt(hole, ball.x, ball.z, ball.y + 0.12);
  return ground !== null && ball.y - ground.y <= LIFTED;
};

const jumped = (from: Ball, to: Ball) => Math.hypot(to.x - from.x, to.z - from.z) > JUMP;

export const eventsBetween = (hole: Hole, from: Ball, to: Ball, outcome: Outcome, tick: number): GolfEvent[] => {
  const speed = Math.hypot(from.vx, from.vz);
  const event = (kind: GolfEventKind, more: Partial<GolfEvent> = {}): GolfEvent => ({ kind, tick, at: [to.x, to.y, to.z], speed, nx: 0, nz: 0, ...more });
  if (outcome === "holed") return [event("cup", { at: [from.x, from.y, from.z], nx: speed > 0 ? from.vx / speed : 0, nz: speed > 0 ? from.vz / speed : 0 })];
  if (outcome === "lost") {
    const pond = hole.ponds.find((p) => inPatch(p, to.x, to.z));
    if (!pond) return [event("fell")];
    const reach = [0.7, 0.5, 0.3].find((far) => inPatch(pond, to.x + (from.vx / speed) * far * 1.6, to.z + (from.vz / speed) * far * 1.6)) ?? 0;
    return [event("splash", { at: [to.x + (speed > 0 ? (from.vx / speed) * reach : 0), to.y, to.z + (speed > 0 ? (from.vz / speed) * reach : 0)] })];
  }
  if (jumped(from, to)) return [];
  const found: GolfEvent[] = [];
  const turnX = to.vx - from.vx;
  const turnZ = to.vz - from.vz;
  const knock = Math.hypot(turnX, turnZ);
  if (knock > KNOCK) {
    const nx = turnX / knock;
    const nz = turnZ / knock;
    const post = hole.posts.some((p) => Math.hypot(to.x - p.x, to.z - p.z) < p.r + BALL_R + 0.03);
    found.push(event(post ? "post" : "rail", { at: [to.x - nx * BALL_R, to.y + BALL_R, to.z - nz * BALL_R], speed: knock / 1.8, nx, nz }));
  }
  const was = on(hole, from);
  const is = on(hole, to);
  if (!was && is && from.vy < -1) found.push(event("land", { speed: -from.vy }));
  if (was && !is) found.push(event("launch"));
  const sandy = (ball: Ball, down: boolean) => down && hole.sands.some((sand) => inPatch(sand, ball.x, ball.z));
  if (sandy(to, is) && !sandy(from, was) && speed > 0.6) found.push(event("sand", { nx: from.vx / speed, nz: from.vz / speed }));
  return found;
};

export const ageOf = (event: GolfEvent, tick: number, carry = 0) => (tick - event.tick) * TICK + carry;

export const squashAt = (events: readonly GolfEvent[], tick: number): { along: At; by: number } | null => {
  const last = events.findLast((event) => event.kind === "rail" || event.kind === "post" || event.kind === "land" || event.kind === "hit");
  if (!last) return null;
  const age = ageOf(last, tick);
  if (age < 0 || age >= SQUASH_TIME) return null;
  const share = age / SQUASH_TIME;
  const by = Math.min(last.kind === "hit" ? 0.26 : 0.42, 0.1 + last.speed * 0.045) * (1 - share) * Math.cos(share * Math.PI * 1.5);
  return { along: last.kind === "land" ? [0, 1, 0] : [last.nx, 0, last.nz], by };
};

const CUP_FLOOR = -0.45;
const CUP_WALL = 0.11;
const CROSSED = 0.16;
const BOUNCES = [
  { from: 0.3, to: 0.54, high: 0.14 },
  { from: 0.54, to: 0.7, high: 0.05 },
];

export const cupDrop = (age: number, { at, nx, nz }: GolfEvent, cup: { x: number; z: number }): { x: number; y: number; z: number } => {
  const crossed = Math.min(1, age / CROSSED);
  const rest = Math.min(1, Math.max(0, (age - CROSSED) / (CUP_TIME - CROSSED)));
  const swing = CUP_WALL * (1 - rest) ** 2 * Math.cos(rest * Math.PI * 3);
  const off = (from: number, way: number) => from * (1 - crossed) + way * swing * crossed;
  const bounce = BOUNCES.find(({ from, to }) => age >= from && age < to);
  const share = bounce ? (age - bounce.from) / (bounce.to - bounce.from) : 0;
  return {
    x: off(at[0] - cup.x, nx),
    y: CUP_FLOOR * Math.min(1, age / BOUNCES[0].from) ** 2 + (bounce ? 4 * bounce.high * share * (1 - share) : 0),
    z: off(at[2] - cup.z, nz),
  };
};

export const flagRise = (cup: { x: number; z: number }, ball: { x: number; z: number }): number => {
  const share = Math.min(1, Math.max(0, (FLAG_FAR - Math.hypot(ball.x - cup.x, ball.z - cup.z)) / (FLAG_FAR - FLAG_NEAR)));
  return FLAG_RISE * share * share * (3 - 2 * share);
};

const pick = (seed: number, n: number) => {
  const mixed = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
  return mixed - Math.floor(mixed);
};

type Burst = { count: number; life: number; out: number; up: number; size: number; tone: Speck["tone"]; spread: number };

const burstOf = ({ kind, speed }: GolfEvent): Burst | null => {
  if (kind === "splash") return { count: 16, life: 0.75, out: 1.3, up: 3.1, size: 0.1, tone: "bright", spread: Math.PI * 2 };
  if (kind === "sand") return { count: Math.round(Math.min(12, 5 + speed)), life: 0.55, out: 0.35 + speed * 0.11, up: 1.5, size: 0.085, tone: "deep", spread: 2.2 };
  if (kind === "land" && speed > 1.6) return { count: 7, life: 0.35, out: 1.4, up: 0.5, size: 0.08, tone: "soft", spread: Math.PI * 2 };
  if ((kind === "rail" || kind === "post") && speed > HARD) return { count: Math.round(Math.min(11, speed + 1)), life: 0.34, out: 1.1 + speed * 0.16, up: 1.5, size: 0.065, tone: "bright", spread: 2.4 };
  return null;
};

export const specksOf = (event: GolfEvent, age: number): Speck[] => {
  const burst = burstOf(event);
  if (!burst || age < 0 || age >= burst.life) return [];
  const facing = Math.atan2(event.nz, event.nx);
  const left = 1 - age / burst.life;
  return Array.from({ length: burst.count }, (_, n) => {
    const angle = facing + ((n + pick(event.tick, n)) / burst.count - 0.5) * burst.spread;
    const out = burst.out * (0.45 + pick(event.tick, n + 40) * 0.75) * age;
    const up = burst.up * (0.5 + pick(event.tick, n + 80) * 0.6);
    const y = event.at[1] + Math.max(0.03, up * age - (FALL * age * age) / 2);
    return {
      key: `${event.kind}${event.tick}n${n}`,
      at: [event.at[0] + Math.cos(angle) * out, y, event.at[2] + Math.sin(angle) * out] as const,
      r: burst.size * (0.6 + pick(event.tick, n + 120) * 0.7) * (0.45 + left * 0.55),
      tone: burst.tone === "bright" && n % 3 === 2 ? "soft" : burst.tone,
      alpha: Math.min(1, left * 2.2),
    };
  });
};

export const ringsOf = (event: GolfEvent, age: number): Ring[] => {
  if (event.kind === "post" && event.speed > THUMP && age >= 0 && age < THUMP_TIME) {
    const share = age / THUMP_TIME;
    return [{ key: `ring${event.tick}`, at: event.at, r: 0.12 + Math.min(0.5, event.speed * 0.06) * Math.sqrt(share), alpha: (1 - share) * 0.9 }];
  }
  if (event.kind !== "splash" || age < 0) return [];
  return [0, 0.16, 0.34].flatMap((late, n) => {
    const share = (age - late) / 0.95;
    if (share <= 0 || share >= 1) return [];
    return [{ key: `ring${event.tick}n${n}`, at: [event.at[0], event.at[1] + 0.03, event.at[2]] as const, r: 0.1 + (0.66 - n * 0.12) * Math.sqrt(share), alpha: (1 - share) * 0.95 }];
  });
};

export const dustOf = (hole: Hole, ball: Ball, tick: number): Speck[] => {
  const speed = Math.hypot(ball.vx, ball.vz);
  if (speed < 0.8 || !on(hole, ball) || !hole.sands.some((sand) => inPatch(sand, ball.x, ball.z))) return [];
  return [0, 1, 2, 3].map((n) => {
    const share = ((tick / 14 + n / 4) % 1) + 0.05;
    const side = (pick(Math.floor(tick / 14 + n / 4), n) - 0.5) * 0.4 * (1 + share);
    return {
      key: `dust${n}`,
      at: [ball.x - (ball.vx / speed) * share * 0.7 - (ball.vz / speed) * side, ball.y + 0.06 + share * 0.16, ball.z - (ball.vz / speed) * share * 0.7 + (ball.vx / speed) * side] as const,
      r: 0.06 + share * 0.07,
      tone: "deep" as const,
      alpha: 1 - share * 0.9,
    };
  });
};

export const paperOf = (count: number, age: number, burst: boolean): Paper[] =>
  Array.from({ length: count }, (_, n) => {
    const late = burst ? pick(3, n) * 0.08 : pick(3, n) * 0.9;
    const t = Math.max(0, age - late);
    const across = pick(5, n) * 2 - 1;
    const rise = burst ? 0.35 + pick(7, n) * 0.5 : 0;
    const slow = (1 - Math.exp(-t * 2.4)) / 2.4;
    return {
      key: `paper${n}`,
      x: burst ? across * 1.25 * slow + Math.sin(t * 3 + n) * 0.012 : across * 0.5 + Math.sin(t * 2.2 + n) * 0.03,
      y: burst ? t * 0.2 + t * t * 0.07 - rise * 1.9 * slow : -0.06 + t * (0.24 + pick(7, n) * 0.14),
      turn: pick(9, n) * 360 + t * (120 + pick(11, n) * 260) * (n % 2 ? 1 : -1),
      flip: Math.cos(t * (5 + pick(13, n) * 5) + n),
      tone: n % 5,
      size: 0.75 + pick(15, n) * 0.6,
    };
  });

export const scoreWords = (hits: number, par: number, holed: boolean): string | null => {
  if (!holed) return null;
  if (hits === 1) return "Hole in one!";
  const over = hits - par;
  const words: Record<string, string> = { "-3": "Albatross!", "-2": "Eagle!", "-1": "Birdie!", "0": "Par", "1": "Bogey", "2": "Double bogey", "3": "Triple bogey" };
  return words[String(over)] ?? (over < 0 ? `${-over} under par!` : `${over} over par`);
};

export type GolfSound = "putt" | "rail" | "post" | "land" | "sand" | "splash" | "cup" | "ace" | "round";

const between = (low: number, share: number) => low + (1 - low) * Math.min(1, Math.max(0, share)) ** 1.3;

export const cueFor = ({ kind, speed }: GolfEvent): { sound: GolfSound; volume: number } | null => {
  if (kind === "hit") return { sound: "putt", volume: between(0.22, speed / 13) };
  if (kind === "rail" || kind === "post") return { sound: kind, volume: between(0.1, speed / 9) };
  if (kind === "land") return speed > 1.2 ? { sound: "land", volume: between(0.25, speed / 5) } : null;
  if (kind === "sand") return { sound: "sand", volume: between(0.35, speed / 7) };
  if (kind === "splash") return { sound: "splash", volume: 0.9 };
  if (kind === "cup") return { sound: "cup", volume: 1 };
  return null;
};
