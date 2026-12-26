import type { MoveKind } from "../../../shared/plains";

type MovePose = { lean: number; sx: number; sy: number; shiftX: number; lift: number };

export const THROW_SNAP_AT = 0.78;
export const THROW_FOLLOW_MS = 220;
const THROW_HOLD_SHARE = 0.25;

const clamp01 = (t: number) => {
  "worklet";
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
};

const easeOut = (t: number) => {
  "worklet";
  return 1 - (1 - t) * (1 - t);
};

const easeInOut = (t: number) => {
  "worklet";
  return t * t * (3 - 2 * t);
};

export const throwPose = (wound: number, flown: number, flightMs: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  if (w === 0 && f === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (w >= 1 && f > 0) {
    const share = flightMs > 0 ? (f * flightMs) / THROW_FOLLOW_MS : 1;
    if (share >= 1) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
    const tail = share <= THROW_HOLD_SHARE ? 1 : 1 - easeInOut((share - THROW_HOLD_SHARE) / (1 - THROW_HOLD_SHARE));
    return { lean: 34 * tail, sx: 1 - 0.14 * tail, sy: 1 + 0.12 * tail, shiftX: 0.18 * tail, lift: 0 };
  }
  if (w <= THROW_SNAP_AT) {
    const u = w / THROW_SNAP_AT;
    const cock = u * (1.2 - 0.2 * u);
    return { lean: -36 * cock, sx: 1 + 0.2 * cock, sy: 1 - 0.22 * cock, shiftX: -0.16 * cock, lift: 0 };
  }
  const whip = easeInOut((w - THROW_SNAP_AT) / (1 - THROW_SNAP_AT));
  return { lean: -36 + 70 * whip, sx: 1.2 - 0.34 * whip, sy: 0.78 + 0.34 * whip, shiftX: -0.16 + 0.34 * whip, lift: 0 };
};

export const lungePose = (wound: number, flown: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  if (w === 0 && f === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (w < 1) {
    const coil = easeOut(w);
    const shiver = w > 0.35 ? Math.sin(w * 42) * 0.04 * ((w - 0.35) / 0.65) : 0;
    return { lean: -26 * coil, sx: 1 + 0.2 * coil, sy: 1 - 0.22 * coil, shiftX: -0.18 * coil + shiver, lift: 0 };
  }
  if (f >= 1) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  const tail = f < 0.7 ? 1 : 1 - easeInOut((f - 0.7) / 0.3);
  return { lean: 32 * tail, sx: 1 + 0.22 * tail, sy: 1 - 0.18 * tail, shiftX: 0.14 * tail, lift: 0 };
};

export const chargePose = (wound: number, flown: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  if (w === 0 && f === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (w < 1) {
    const brace = easeOut(w);
    const paw = Math.sin(w * Math.PI * 4);
    return { lean: 18 * brace, sx: 1 + 0.14 * brace, sy: 1 - 0.18 * brace, shiftX: (-0.12 + 0.065 * paw) * brace, lift: Math.max(0, paw) * 0.1 * brace };
  }
  if (f >= 1) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  const tail = f < 0.8 ? 1 : 1 - easeInOut((f - 0.8) / 0.2);
  const stride = Math.sin(f * Math.PI * 4);
  return { lean: (24 + 4 * stride) * tail, sx: 1 + 0.16 * tail, sy: 1 - 0.14 * tail, shiftX: 0.1 * tail, lift: Math.abs(stride) * 0.12 * tail };
};

export const divePose = (wound: number, flown: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  if (w === 0 && f === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (w < 1) {
    const poise = easeOut(w);
    return { lean: -20 * poise, sx: 1 + 0.1 * poise, sy: 1 - 0.08 * poise, shiftX: -0.09 * poise, lift: 0.24 * poise };
  }
  if (f >= 1) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  const tail = f < 0.8 ? 1 : 1 - easeInOut((f - 0.8) / 0.2);
  return { lean: 34 * tail, sx: 1 - 0.18 * tail, sy: 1 + 0.14 * tail, shiftX: 0.09 * tail, lift: 0 };
};

/**
 * The eagle's dive: winding up it hangs still with its wings spread wide and rises a little; then it stoops, wings
 * tucked tight and pitched steeply down, until it strikes.
 */
export const stoopPose = (wound: number, flown: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  if (w === 0 && f === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (w < 1) {
    const spread = easeOut(w);
    return { lean: -6 * spread, sx: 1 + 0.22 * spread, sy: 1 - 0.12 * spread, shiftX: 0, lift: 0.4 * spread };
  }
  if (f >= 1) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  const tail = f < 0.85 ? 1 : 1 - easeInOut((f - 0.85) / 0.15);
  return { lean: 58 * tail, sx: 1 - 0.3 * tail, sy: 1 + 0.2 * tail, shiftX: 0.05 * tail, lift: 0 };
};

/**
 * The bat's dive: winding up it rocks twice, wings flared, dipping a little; then a short sideways swoop that
 * it pulls out of early, ready to dart away.
 */
export const flutterPose = (wound: number, flown: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  if (w === 0 && f === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (w < 1) {
    const flare = easeOut(w);
    const shiver = Math.sin(w * Math.PI * 4) * (0.4 + 0.6 * w);
    return { lean: 6 * shiver, sx: 1 + 0.14 * flare, sy: 1 - 0.1 * flare, shiftX: 0.04 * shiver, lift: -0.1 * flare };
  }
  if (f >= 1) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  const tail = f < 0.6 ? 1 : 1 - easeInOut((f - 0.6) / 0.4);
  return { lean: 26 * tail, sx: 1 - 0.12 * tail, sy: 1 + 0.1 * tail, shiftX: 0.12 * tail, lift: 0 };
};

/** The vulture banks through its warning, then flares both wings as it brakes above the mark. */
const rakePose = (wound: number, flown: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  const bank = Math.sin(w * Math.PI) * (1 - f);
  const flare = Math.sin(f * Math.PI);
  return { lean: -24 * bank + 16 * flare, sx: 1 + 0.24 * flare, sy: 1 - 0.14 * flare, shiftX: -0.1 * bank, lift: 0.08 * bank };
};

const bellyPose = (wound: number, flown: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  if (w === 0 && f === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (w < 1) {
    const back = easeOut(w);
    return { lean: -16 * back + 4 * Math.sin(w * Math.PI * 6) * back, sx: 1 + 0.08 * back, sy: 1 - 0.1 * back, shiftX: -0.12 * back, lift: 0 };
  }
  if (f >= 1) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  const down = f < 0.15 ? easeOut(f / 0.15) : f < 0.85 ? 1 : 1 - easeInOut((f - 0.85) / 0.15);
  const back = f < 0.15 ? 1 - down : 0;
  return { lean: 80 * down - 16 * back, sx: 1 - 0.06 * down + 0.08 * back, sy: 1 + 0.1 * down - 0.1 * back, shiftX: -0.4 * down - 0.12 * back, lift: 0.42 * down };
};

export type DiveStyle = "glide" | "stoop" | "flutter" | "rake" | "belly";
export const diveStyleOf = (spec: { stoop?: boolean; weave?: unknown; glide?: unknown; belly?: boolean } | undefined): DiveStyle =>
  spec?.belly ? "belly" : spec?.stoop ? "stoop" : spec?.weave ? "flutter" : spec?.glide ? "rake" : "glide";

export const burrowPose = (wound: number, flown: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  if (w === 0 && f === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (w < 1) {
    const sink = easeInOut(w);
    const shiver = Math.sin(w * 48) * 0.05 * sink;
    return { lean: 0, sx: 1 + 0.3 * sink, sy: 1 - 0.94 * sink, shiftX: shiver, lift: 0 };
  }
  if (f >= 1) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (f < 0.75) return { lean: 0, sx: 1.3, sy: 0.06, shiftX: Math.sin(f * 60) * 0.04, lift: 0 };
  const burst = easeOut((f - 0.75) / 0.25);
  return { lean: 0, sx: 1.3 - 0.4 * burst, sy: 0.06 + 1.14 * burst, shiftX: 0, lift: 0.3 * burst };
};

/** A leap (the track cricket): it crouches as it winds up, then springs up in an arc and lands with a squash. */
export const leapPose = (wound: number, flown: number): MovePose => {
  "worklet";
  const w = clamp01(wound);
  const f = clamp01(flown);
  if (w === 0 && f === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (w < 1) {
    const crouch = easeInOut(w);
    return { lean: -6 * crouch, sx: 1 + 0.12 * crouch, sy: 1 - 0.2 * crouch, shiftX: 0, lift: 0 };
  }
  if (f >= 1) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  const arc = Math.sin(f * Math.PI);
  const land = f > 0.85 ? (f - 0.85) / 0.15 : 0;
  return { lean: 10 - 20 * f, sx: 0.94 + 0.12 * land, sy: 1.08 - 0.16 * land, shiftX: 0, lift: 1.0 * arc };
};

export const stompPose = (stomp: number): MovePose => {
  "worklet";
  const s = clamp01(stomp);
  if (s === 0) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  if (s < 0.22) {
    const c = easeInOut(s / 0.22);
    return { lean: 5 * c, sx: 1 + 0.14 * c, sy: 1 - 0.16 * c, shiftX: 0, lift: 0 };
  }
  if (s < 0.78) {
    const u = (s - 0.22) / 0.56;
    const rise = easeOut(u);
    const shiver = u > 0.65 ? Math.sin(s * 55) * 0.04 * Math.sin(((u - 0.65) / 0.35) * Math.PI) : 0;
    return { lean: 5 - 19 * rise, sx: 1.14 - 0.22 * rise, sy: 0.84 + 0.26 * rise, shiftX: shiver, lift: 0.7 * rise };
  }
  const d = s >= 1 ? 1 : (s - 0.78) / 0.22;
  const drop = d * d;
  return { lean: -14 + 22 * drop, sx: 0.92 + 0.3 * drop, sy: 1.1 - 0.32 * drop, shiftX: 0, lift: 0.7 * (1 - drop) };
};

export const movePoseOf = (moveKind: MoveKind | null, windup: number | null, flown: number | null, flightMs: number, stomp: number | null, dive: DiveStyle = "glide"): MovePose => {
  "worklet";
  if (stomp !== null) return stompPose(stomp);
  if (moveKind === null || windup === null) return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
  const f = flown ?? 0;
  switch (moveKind) {
    case "throw":
    case "barrage":
    case "star":
    case "fan":
      return throwPose(windup, f, flightMs);
    case "lunge":
    case "cross":
      return lungePose(windup, f);
    case "charge":
      return dive === "belly" ? bellyPose(windup, f) : chargePose(windup, f);
    case "dive":
      if (dive === "rake") return rakePose(windup, f);
      return dive === "stoop" ? stoopPose(windup, f) : dive === "flutter" ? flutterPose(windup, f) : divePose(windup, f);
    case "breath":
      return lungePose(windup, 0);
    // The Paper Dragon rears back over its ribbon, then stretches out along it; in its coil it only glides round.
    case "ribbon":
      return chargePose(windup, f);
    case "coil":
      return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
    // The lantern keeper leans back as its flame grows, then stands straight and turns with it.
    case "sweep":
      return f > 0 ? { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 } : lungePose(windup, 0);
    case "avalanche":
      return f > 0 ? { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 } : stompPose(windup);
    case "burrow":
      return burrowPose(windup, f);
    // The Crystal Spider rears up to screech, as for a stomp; its drop is its height (hawkHeight), with no pose of its own.
    case "screech":
      return stompPose(windup);
    case "drop":
      return { lean: 0, sx: 1, sy: 1, shiftX: 0, lift: 0 };
    case "leap":
      return leapPose(windup, f);
  }
};
