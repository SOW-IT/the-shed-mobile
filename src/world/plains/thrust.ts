import { PIERCE_MIN_HOLD_MS, PIERCE_MS, pierceCharge } from "../../../shared/plains";

type SwordPose = { hand: [number, number]; angle: number; lean: number; lunge: number };

// Pierce's stab (Daniel, 5 Dec: "show an animation of your sword also thrusting forward as you lunge forward"): the
// blade levels and drives out in the first THRUST_OUT_MS, is held out through the lunge, and comes back at its end.
const THRUST: SwordPose = { hand: [0.82, 0.66], angle: 90, lean: 0.12, lunge: 0.12 };
const THRUST_OUT_MS = 60;
const THRUST_BACK_MS = 70;

/** How far out the stab is, 0 (at rest) to 1 (fully out), `age` ms into the cast. */
export const thrustOut = (age: number) => {
  const out = age < THRUST_OUT_MS ? age / THRUST_OUT_MS : age > PIERCE_MS - THRUST_BACK_MS ? (PIERCE_MS - age) / THRUST_BACK_MS : 1;
  const k = Math.max(0, Math.min(1, out));
  return 1 - (1 - k) * (1 - k);
};

export const thrustPose = (age: number, rest: SwordPose): SwordPose => {
  const k = thrustOut(age);
  const mix = (a: number, b: number) => a + (b - a) * k;
  return { hand: [mix(rest.hand[0], THRUST.hand[0]), mix(rest.hand[1], THRUST.hand[1])], angle: mix(rest.angle, THRUST.angle), lean: mix(rest.lean, THRUST.lean), lunge: mix(rest.lunge, THRUST.lunge) };
};

const AIM_START = 0.4;

export const lungeAimLength = (heldMs: number, minMs: number, floor: number, sized: number) =>
  heldMs < minMs ? AIM_START + (floor - AIM_START) * Math.max(0, heldMs / minMs) : sized;

export const pierceAimLength = (heldMs: number) => lungeAimLength(heldMs, PIERCE_MIN_HOLD_MS, pierceCharge(1, PIERCE_MIN_HOLD_MS).reach, pierceCharge(1, heldMs).reach);
