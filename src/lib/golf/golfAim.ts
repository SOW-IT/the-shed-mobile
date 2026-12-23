import { BALL_R, stepBall, struck, type Ball, type Hole } from "../../../shared/golf/physics";
import { eventsBetween, type At } from "./golfEffects";
import type { Aim } from "./golfLive";

export const CANCEL_PULL = 18;
const FULL_PULL = 0.42;
const CURVE = 1.6;
const SAMPLE = 0.06;
const PAST_BOUNCE = 1.1;
const NOWHERE = { x: 1e6, z: 1e6 };
const LOOK = 720;
const DOTS_FROM = BALL_R * 2.6;
const DOT_GAP = 0.34;
const SHORTEST = DOTS_FROM + DOT_GAP;

export const fullPull = (width: number, height: number) => Math.max(CANCEL_PULL * 2, Math.min(width, height) * FULL_PULL);

export const shareOf = (pulled: number, full: number) => Math.min(1, Math.max(0, (pulled - CANCEL_PULL) / (full - CANCEL_PULL))) ** CURVE;

export type Heat = "soft" | "firm" | "hot";
export const heatOf = (power: number): Heat => (power < 40 ? "soft" : power < 75 ? "firm" : "hot");

const CLICK = 10;
export const clicked = (from: number | null, to: number | null) => to !== null && Math.floor((from ?? 0) / CLICK) !== Math.floor(to / CLICK);

type AimPath = { points: At[]; bounce: At | null };

export const aimPath = (played: Hole, from: Ball, aim: Aim, tick: number, reach = Infinity): AimPath => {
  const hole: Hole = { ...played, cup: NOWHERE };
  let ball = struck(from, [aim.dx, aim.dz, aim.power, tick]);
  const start = Math.hypot(ball.vx, ball.vz);
  const points: At[] = [];
  let bounce: At | null = null;
  let since = 0;
  let far = 0;
  let after = 0;
  for (let n = 0; n < LOOK; n++) {
    const next = stepBall(hole, ball, tick + n);
    const gone = Math.hypot(next.ball.x - ball.x, next.ball.z - ball.z);
    const met = next.outcome === "rolling" ? eventsBetween(hole, ball, next.ball, next.outcome, n).find(({ kind }) => kind === "rail" || kind === "post") : undefined;
    const ends = next.outcome !== "rolling" || gone > 0.5;
    const tired = !bounce && Math.hypot(next.ball.vx, next.ball.vz) < start / 2;
    if (ends || (far > SHORTEST && (tired || (bounce && met)))) return { points, bounce };
    ball = next.ball;
    since += gone;
    far += gone;
    if (met) bounce = [ball.x, ball.y + BALL_R, ball.z];
    else if (bounce) after += gone;
    if (since >= SAMPLE || met) {
      points.push([ball.x, ball.y, ball.z]);
      since = 0;
    }
    if (after >= PAST_BOUNCE || far > reach + SAMPLE) return { points, bounce };
  }
  return { points, bounce };
};

const REFRESH = 6;
const LEAST_REACH = 0.8;
const MOST_REACH = 4.2;
const LEAST_SHOWN = 20;

export const reachOf = (power: number) => LEAST_REACH + ((MOST_REACH - LEAST_REACH) * power) / 100;

type AimDot = { at: At; left: number };

const dotsAlong = (from: Ball, points: readonly At[], reach: number): AimDot[] => {
  const dots: AimDot[] = [];
  let gone = 0;
  let next = DOTS_FROM;
  let last: At = [from.x, from.y, from.z];
  for (const point of points) {
    const step = Math.hypot(point[0] - last[0], point[2] - last[2]);
    while (step > 0 && next <= gone + step && next < reach) {
      const share = (next - gone) / step;
      dots.push({ at: [last[0] + (point[0] - last[0]) * share, last[1] + (point[1] - last[1]) * share, last[2] + (point[2] - last[2]) * share], left: 1 - next / reach });
      next += DOT_GAP;
    }
    gone += step;
    last = point;
    if (gone >= reach) break;
  }
  return dots;
};

const straightAhead = (from: Ball, { dx, dz }: Aim, reach: number): AimDot[] => {
  const way = Math.hypot(dx, dz);
  return [DOTS_FROM, SHORTEST].map((far) => ({ at: [from.x + (dx / way) * far, from.y, from.z + (dz / way) * far], left: 1 - far / reach }));
};

let known: { hole: Hole; from: Ball; aim: Aim; at: number; dots: AimDot[] } | null = null;

export const aimDots = (hole: Hole, from: Ball, aim: Aim, tick: number): AimDot[] => {
  const at = hole.sliders.length + hole.spinners.length + hole.gates.length > 0 ? Math.floor(tick / REFRESH) : 0;
  if (known && known.hole === hole && known.from === from && known.aim === aim && known.at === at) return known.dots;
  const reach = reachOf(aim.power);
  const rolled = dotsAlong(from, aimPath(hole, from, { ...aim, power: Math.max(aim.power, LEAST_SHOWN) }, tick, reach).points, reach);
  known = { hole, from, aim, at, dots: rolled.length > 0 ? rolled : straightAhead(from, aim, reach) };
  return known.dots;
};
