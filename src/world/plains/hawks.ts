import type { SeenFighter } from "@shared/plainsRoom";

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
