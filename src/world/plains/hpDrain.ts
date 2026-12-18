/**
 * How an HP bar moves to a new value (Daniel, 18 Dec 2026: "for losing health, show a faded version of the hp and
 * animate it going down for your own hp, for monsters, make it go down with animation, without the faded hp bar").
 *
 * A loss eases the bar down over DRAIN_MS. A bar with a trail (your own, and other fighters') keeps the lost part as a
 * faded segment, holds it for TRAIL_HOLD_MS and then lets it ease down to the bar. A gain (a heal, regen, a new
 * monster) eases up over RISE_MS with no faded part. Every bar is a plan worked out once per change, read at a time
 * since the change, so the drawing runs on one clock with no React render a frame.
 */

export const DRAIN_MS = 200;
export const TRAIL_HOLD_MS = 400;
export const TRAIL_MS = 300;
export const RISE_MS = 200;

/** From `from` to `to`, starting `delay` ms after the change and taking `ms`. */
export type Tween = { from: number; to: number; delay: number; ms: number };
/** `fill`: the bar's solid part. `lag`: the end of its faded part, never below the fill. */
export type DrainPlan = { fill: Tween; lag: Tween };
type BarShown = { fill: number; lag: number };

const held = (share: number): Tween => ({ from: share, to: share, delay: 0, ms: 0 });

/** A bar at rest on `share`. */
export const restingAt = (share: number): DrainPlan => ({ fill: held(share), lag: held(share) });

export const easeOut = (t: number) => {
  "worklet";
  return 1 - (1 - t) * (1 - t);
};

export const tweenAt = (tween: Tween, ms: number) => {
  "worklet";
  if (tween.ms <= 0) return ms >= tween.delay ? tween.to : tween.from;
  const t = Math.max(0, Math.min(1, (ms - tween.delay) / tween.ms));
  return tween.from + (tween.to - tween.from) * easeOut(t);
};

/** What a bar following `plan` shows `ms` after it began. */
export const drainAt = (plan: DrainPlan, ms: number): BarShown => {
  "worklet";
  const fill = tweenAt(plan.fill, ms);
  return { fill, lag: Math.max(fill, tweenAt(plan.lag, ms)) };
};

/** How long `plan` takes to come to rest. */
export const drainLasts = (plan: DrainPlan) => Math.max(plan.fill.delay + plan.fill.ms, plan.lag.delay + plan.lag.ms);

/**
 * The plan from what the bar shows now to `share`. A loss starts the faded part's hold again, so a run of quick hits
 * keeps it where the run began until TRAIL_HOLD_MS after the last of them. A gain takes the faded part away.
 */
export const planDrain = (shown: BarShown, share: number, trail: boolean): DrainPlan => {
  if (share < shown.fill) {
    const fill = { from: shown.fill, to: share, delay: 0, ms: DRAIN_MS };
    return { fill, lag: trail ? { from: Math.max(shown.lag, shown.fill), to: share, delay: TRAIL_HOLD_MS, ms: TRAIL_MS } : fill };
  }
  const fill = { from: shown.fill, to: share, delay: 0, ms: RISE_MS };
  return { fill, lag: fill };
};

/** How long after a monster's bar goes (it died, or walked out of sight) its last share is kept for its corpse's bar. */
const KEEP_FOR_CORPSE_MS = 2000;
const KEPT_MAX = 256;
const lastShares = new Map<number, { share: number; at: number; drawn: boolean }>();

/** A monster's bar shows `share`. */
export const keepShare = (monster: number, share: number, now = Date.now()) => {
  lastShares.delete(monster);
  lastShares.set(monster, { share, at: now, drawn: true });
  if (lastShares.size > KEPT_MAX) lastShares.delete(lastShares.keys().next().value as number);
};

/** A monster's bar is gone: its share is kept KEEP_FOR_CORPSE_MS more. */
export const dropShare = (monster: number, now = Date.now()) => {
  const kept = lastShares.get(monster);
  if (kept) lastShares.set(monster, { ...kept, at: now, drawn: false });
};

/**
 * The share a monster's bar last showed, for its corpse's bar to drain from: the corpse is drawn the frame it dies, and
 * its bar may go just before or just after.
 */
export const takeShare = (monster: number | undefined, now = Date.now()) => {
  if (monster === undefined) return undefined;
  const kept = lastShares.get(monster);
  return kept && (kept.drawn || now - kept.at <= KEEP_FOR_CORPSE_MS) ? kept.share : undefined;
};
