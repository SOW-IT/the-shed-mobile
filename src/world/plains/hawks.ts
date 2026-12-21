import type { SeenFighter } from "@shared/plainsRoom";
import type { PlainsCamera } from "./plainsCamera";

type Pecking = NonNullable<SeenFighter["hawk"]>;
type Peeked = Pick<SeenFighter, "hawk" | "dead">;
/** A fighter's hawk while it circles over them, with nothing to peck (over the monster when it has: `peckersOf`). */
export const circlingOf = (f: Peeked | null, now: number): Pecking | null => (f?.hawk && f.hawk.on === null && now < f.hawk.until && !f.dead ? f.hawk : null);
/** The first two hawks pecking monster `id` now, without building a list of every fighter for every monster. */
export const peckersOf = (view: { me: Peeked; others: readonly Peeked[] }, id: number, tick: number): [Pecking | null, Pecking | null] => {
  let first: Pecking | null = null;
  const pecks = (f: Peeked) => f.hawk !== undefined && f.hawk.on === id && tick < f.hawk.until && !f.dead;
  if (pecks(view.me)) first = view.me.hawk ?? null;
  for (const f of view.others) {
    if (!pecks(f)) continue;
    if (first !== null) return [first, f.hawk ?? null];
    first = f.hawk ?? null;
  }
  return [first, null];
};

/** One turn of the hawk's circle. */
export const CIRCLE_MS = 1800;
/** How long a mark or a leaving hawk takes to fade. */
export const FADE_MS = 400;

/**
 * Where a companion hawk is in its circle `height` units over `at`, `left` ms before it goes, at `now`: its spot on the
 * screen, which way it faces (the art looks left) and how far it has faded. `half`: a second hawk on the same monster,
 * half a turn round from the first.
 */
export const hawkFlight = (cam: PlainsCamera, at: { x: number; z: number }, { height, left, now, half = false }: { height: number; left: number; now: number; half?: boolean }) => {
  const turn = ((now % CIRCLE_MS) / CIRCLE_MS) * Math.PI * 2 + (half ? Math.PI : 0);
  const radius = 0.4;
  const here = cam.project([at.x + Math.cos(turn) * radius, height + Math.sin(turn * 2) * 0.06, at.z + Math.sin(turn) * radius]);
  // Flying round: it faces the way it goes, left on the near side of the circle, right on the far.
  return { x: here.x, y: here.y, scaleX: Math.sin(turn) < 0 ? -1 : 1, opacity: Math.max(0, Math.min(1, left / FADE_MS)) };
};
export type HawkFlight = ReturnType<typeof hawkFlight>;
/** No hawk to draw. */
export const NO_FLIGHT: HawkFlight = { x: 0, y: 0, scaleX: 1, opacity: 0 };
