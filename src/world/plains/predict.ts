import { SWING_MS, walkStep } from "../../../shared/plains";
import type { SeenFighter, Stick } from "../../../shared/plainsRoom";
import { WALK_SPEED } from "../../../shared/world";

export const LEAD_MS = 150;
const WALK_LEAD = (WALK_SPEED * LEAD_MS) / 1000;
const CATCH_UP_PER_S = 4;
const FOLLOW_PER_S = 12;
const SNAP = 1.5;
const MAX_DT = 0.1;

export type Predicted = { x: number; z: number; heading: number; at: number };

const settle = (perSecond: number, dt: number) => 1 - Math.exp(-perSecond * dt);

export const predictMe = (me: SeenFighter, newest: SeenFighter, was: Predicted | null, stick: Stick | null, swinging: boolean, now: number): { me: SeenFighter; predicted: Predicted } => {
  const dt = was ? Math.min(MAX_DT, Math.max(0, (now - was.at) / 1000)) : 0;
  const start = was && !me.dead && Math.hypot(newest.x - was.x, newest.z - was.z) <= SNAP ? was : { x: me.x, z: me.z, heading: me.heading, at: now };
  const walked = stick && !swinging && !me.dead ? walkStep(start, stick, dt) : null;
  const steering = stick !== null && !me.dead && Math.hypot(stick.x, stick.z) > 0;
  const heading = steering ? Math.atan2(stick.x, stick.z) : me.heading;
  let x = walked ? walked.x : start.x;
  let z = walked ? walked.z : start.z;
  if (walked && stick) {
    const k = settle(CATCH_UP_PER_S, dt);
    x += (newest.x + stick.x * WALK_LEAD - x) * k;
    z += (newest.z + stick.z * WALK_LEAD - z) * k;
  } else {
    const k = settle(FOLLOW_PER_S, dt);
    x += (me.x - x) * k;
    z += (me.z - z) * k;
  }
  return { me: { ...me, x, z, heading, walking: walked !== null || me.walking }, predicted: { x, z, heading, at: now } };
};

export type LocalSwing = { at: number | null; lastEnd: number };

export const nextLocalSwing = (swing: LocalSwing, attack: boolean, dead: boolean, now: number): LocalSwing => {
  if (dead) return { at: null, lastEnd: swing.lastEnd };
  const active = swing.at !== null && now < swing.at + SWING_MS;
  if (active) return swing;
  const ended = swing.at === null ? swing.lastEnd : swing.at + SWING_MS;
  return attack ? { at: now, lastEnd: ended } : { at: null, lastEnd: ended };
};

export const shownSwingAt = (swing: LocalSwing, server: number | null, now: number) => {
  if (swing.at !== null && now < swing.at + SWING_MS) return swing.at;
  if (server !== null && server >= swing.lastEnd - LEAD_MS) return server;
  return null;
};
