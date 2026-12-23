import type { GrandArt } from "./grandArt";
import type { Grand } from "./grandPaint";

// Which view draws which picture. A skill's pictures come and go many times a second, and making a view and taking it away
// costs far more than moving one, so a view is kept for the next picture of its kind: its place in the list, and so what it
// is drawn over, never changes.

export type Slot = { key: string; art: GrandArt; /** What it draws now: none while it waits for the next. */ item: Grand | null };

/** A view that hasn't been wanted for this long goes: kept through a skill, and not from one fight to the next. */
export const IDLE_MS = 1200;

const EMPTY: readonly Slot[] = [];

/** `arts`: every picture, in the order they are drawn in: all of them on the ground first, then all of them standing. */
export const slotter = (arts: readonly GrandArt[]) => {
  const layers = [true, false].flatMap((flat) => arts.map((art) => ({ kind: `${flat ? "f" : "s"}${art}`, art })));
  /** Each kind's views while empty, always the same objects, so React passes them by, and when each was last wanted. */
  const had = new Map<string, { empty: Slot; last: number }[]>();
  return (items: readonly Grand[], now: number): readonly Slot[] => {
    if (items.length === 0 && had.size === 0) return EMPTY;
    const by = new Map<string, Grand[]>();
    for (const item of items) {
      const kind = `${item.flat ? "f" : "s"}${item.art}`;
      const list = by.get(kind);
      if (list) list.push(item);
      else by.set(kind, [item]);
    }
    const out: Slot[] = [];
    for (const { kind, art } of layers) {
      const wanted = by.get(kind) ?? [];
      let views = had.get(kind);
      if (!views) {
        if (wanted.length === 0) continue;
        views = [];
        had.set(kind, views);
      }
      while (views.length < wanted.length) views.push({ empty: { key: `${kind}${views.length}`, art, item: null }, last: now });
      // The last ones are wanted least, so they go first. A clock that has gone back (a new room) lets them go too.
      while (views.length > wanted.length && Math.abs(now - views[views.length - 1].last) > IDLE_MS) views.pop();
      if (views.length === 0) had.delete(kind);
      for (const [n, view] of views.entries()) {
        if (n < wanted.length) view.last = now;
        out.push(n < wanted.length ? { ...view.empty, item: wanted[n] } : view.empty);
      }
    }
    return out;
  };
};
