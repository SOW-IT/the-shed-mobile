/**
 * How an HP bar moves to a new value (Daniel, 18 Dec 2026: "for losing health, show a faded version of the hp and
 * animate it going down for your own hp, for monsters, make it go down with animation, without the faded hp bar").
 *
 * A loss eases the bar down over DRAIN_MS (`ease`). Your own bar, on a hit (`trail`), also keeps the lost part as a
 * faded segment, holds it for TRAIL_HOLD_MS and then lets it ease down to the bar. A loss that was no hit (a potion
 * guess the room didn't confirm) snaps (`snap`). A gain (a heal, regen, a new monster) eases up over RISE_MS with no
 * faded part. With Reduce Motion every change snaps. Each change is a plan worked out once, read at a time since the
 * change, so the drawing runs on one clock with no React render a frame.
 */

export const DRAIN_MS = 200;
export const TRAIL_HOLD_MS = 400;
export const TRAIL_MS = 300;
export const RISE_MS = 200;

/** How a loss is drawn: see above. */
export type Drop = "trail" | "ease" | "snap";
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
 * The plan from what the bar shows now to `share`. A hit with a trail starts the faded part's hold again, so a run of
 * quick hits keeps it where the run began until TRAIL_HOLD_MS after the last of them. A gain takes the faded part away.
 */
export const planDrain = (shown: BarShown, share: number, drop: Drop): DrainPlan => {
  if (share < shown.fill) {
    if (drop === "snap") return restingAt(share);
    const fill = { from: shown.fill, to: share, delay: 0, ms: DRAIN_MS };
    return { fill, lag: drop === "trail" ? { from: Math.max(shown.lag, shown.fill), to: share, delay: TRAIL_HOLD_MS, ms: TRAIL_MS } : fill };
  }
  const fill = { from: shown.fill, to: share, delay: 0, ms: RISE_MS };
  return { fill, lag: fill };
};

/**
 * One bar's plans over time, as `useHpDrain` keeps them: `to` is a change of share at `now`, planned from what the bar
 * shows then (null when the share is the same), and `shownAt` what it shows at a time.
 */
export const drainDriver = (start: number) => {
  let began = { at: 0, plan: restingAt(start), share: start };
  return {
    to: (share: number, drop: Drop, now: number, still: boolean): DrainPlan | null => {
      if (share === began.share) return null;
      const plan = still ? restingAt(share) : planDrain(drainAt(began.plan, now - began.at), share, drop);
      began = { at: now, plan, share };
      return plan;
    },
    shownAt: (now: number) => drainAt(began.plan, now - began.at).fill,
  };
};
type DrainDriver = ReturnType<typeof drainDriver>;

/** How long after a monster's bar goes (it died, or walked out of sight) what it showed is kept for its corpse's bar. */
const KEEP_FOR_CORPSE_MS = 2000;
const KEPT_MAX = 256;
const kept = new Map<number, { bar: DrainDriver; goneAt: number | null }>();

/** A monster's bar is drawn by `bar`. */
export const keepBar = (monster: number, bar: DrainDriver) => {
  kept.delete(monster);
  kept.set(monster, { bar, goneAt: null });
  if (kept.size > KEPT_MAX) kept.delete(kept.keys().next().value as number);
};

/** A monster's bar is gone: what it showed is kept KEEP_FOR_CORPSE_MS more. */
export const dropBar = (monster: number, bar: DrainDriver, now = Date.now()) => {
  if (kept.get(monster)?.bar === bar) kept.set(monster, { bar, goneAt: now });
};

/**
 * The share a monster's bar shows (or showed as it went), for its corpse's bar to drain from: the corpse is drawn the
 * frame it dies, and the monster's bar may go just before or just after. Mid-drain, it is the share on screen, not
 * the one the bar was heading to, so the corpse's bar carries on from it with no jump (Fable on #1014).
 */
export const takeShare = (monster: number | undefined, now = Date.now()) => {
  const entry = monster === undefined ? undefined : kept.get(monster);
  if (!entry || (entry.goneAt !== null && now - entry.goneAt > KEEP_FOR_CORPSE_MS)) return undefined;
  return entry.bar.shownAt(entry.goneAt ?? now);
};

/** A corpse's bar `ms` after it was first drawn: from the monster's last share down to empty, as a hit drains. */
export const corpseShare = (from: number | undefined, ms: number, still: boolean) => (from === undefined || still ? 0 : tweenAt({ from, to: 0, delay: 0, ms: DRAIN_MS }, ms));

/** How your own HUD bar draws a loss: faded when a hit on you made it, snapped when it didn't (a potion guess the room never confirmed, Fable on #1014). */
export const ownDrop = (hurt: boolean): Drop => (hurt ? "trail" : "snap");

/** Whether a frame's effects show a hit on you: a hurt's number is the only `damage` effect that is yours (fieldEffects.ts). */
export const hurtShown = (effects: readonly { kind: string; mine?: boolean }[]) => effects.some((effect) => effect.kind === "damage" && effect.mine === true);
