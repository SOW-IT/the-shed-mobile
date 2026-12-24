import { MAX_SHOT_TICKS, stepBall, struck, teeBall, TICK, timedOut, type Ball, type Hole, type Outcome, type Shot } from "../../../shared/golf/physics";
import type { HolePlay } from "../../../shared/golf/round";
import { eventsBetween, KEEP_EVENTS, TRAIL_EVERY, TRAIL_LENGTH, type At, type GolfEvent } from "./golfEffects";

export type Live = { ball: Ball; from: Ball; tick: number; carry: number; rolled: number; outcome: Outcome | null; events: readonly GolfEvent[]; trail: readonly At[]; ended: number | null };

export const liveAt = (hole: Hole, play: HolePlay | null): Live => {
  const ball = play?.ball ?? teeBall(hole);
  return { ball, from: ball, tick: play?.clock ?? 0, carry: 0, rolled: 0, outcome: null, events: [], trail: [], ended: null };
};

export const hit = (live: Live, shot: Shot): Live => {
  const ball = struck(live.ball, shot);
  const speed = Math.hypot(ball.vx, ball.vz);
  const start: GolfEvent = { kind: "hit", tick: live.tick, at: [ball.x, ball.y, ball.z], speed, nx: ball.vx / speed, nz: ball.vz / speed };
  return { ...live, from: live.ball, ball, rolled: 0, outcome: "rolling", events: [start], trail: [], ended: null };
};

export const passTime = (hole: Hole, live: Live, dt: number): Live => {
  const time = live.carry + dt;
  const ticks = Math.floor(time / TICK);
  let { ball, tick, rolled, outcome, events, trail } = live;
  for (let n = 0; n < ticks; n++) {
    if (outcome === "rolling") {
      const next = stepBall(hole, ball, tick);
      const met = eventsBetween(hole, ball, next.ball, next.outcome, tick);
      if (met.length > 0) events = [...events, ...met].slice(-KEEP_EVENTS);
      if (rolled % TRAIL_EVERY === 0) trail = [...trail, [ball.x, ball.y, ball.z] as const].slice(-TRAIL_LENGTH);
      ball = next.ball;
      outcome = next.outcome;
      rolled += 1;
      if (outcome === "lost") ball = live.from;
      if (outcome === "rolling" && rolled === MAX_SHOT_TICKS) {
        const rest = timedOut(hole, ball);
        ball = rest ?? live.from;
        outcome = rest ? "stopped" : "lost";
      }
    }
    tick += 1;
  }
  const over = outcome !== "rolling" && live.outcome === "rolling";
  const ended = over ? live.tick + rolled - live.rolled : live.ended;
  return { ...live, ball, tick, rolled, outcome, events, trail: over ? [] : trail, ended, carry: time - ticks * TICK };
};

export type Aim = { dx: number; dz: number; power: number };
type Pt = { x: number; z: number };

export const aimFrom = (ball: Pt, pulledTo: Pt, share: number): Aim | null => {
  const x = ball.x - pulledTo.x;
  const z = ball.z - pulledTo.z;
  const far = Math.hypot(x, z);
  if (far < 1e-6) return null;
  return { dx: Math.round((x / far) * 1000), dz: Math.round((z / far) * 1000), power: Math.max(1, Math.min(100, Math.round(share * 100))) };
};

export const turnedAim = ({ dx, dz, power }: Aim, degrees: number, more: number): Aim => {
  const angle = Math.atan2(dx, -dz) + (degrees * Math.PI) / 180;
  return { dx: Math.round(Math.sin(angle) * 1000), dz: Math.round(-Math.cos(angle) * 1000), power: Math.max(1, Math.min(100, power + more)) };
};

export const holeWords = (hits: number, holed: boolean): string => {
  if (!holed) return `Max ${hits} hits`;
  return hits === 1 ? "Hole in one!" : `${hits} hits`;
};
