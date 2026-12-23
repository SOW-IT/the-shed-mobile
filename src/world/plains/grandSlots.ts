import type { GrandArt } from "./grandArt";
import type { Grand } from "./grandPaint";

// Which view draws which picture. A skill's pictures come and go many times a second, and making a view and taking it away
// costs far more than moving one, so a view is kept for the next picture of its kind: its place in the list, and so what it
// is drawn over, never changes.

export type Slot = { key: string; art: GrandArt; /** What it draws now: none while it waits for the next. */ item: Grand | null };

/** Once nothing has been drawn this long, the views go. */
export const IDLE_MS = 2000;

const EMPTY: readonly Slot[] = [];

/** `arts`: every picture, in the order they are drawn in: all of them on the ground first, then all of them standing. */
export const slotter = (arts: readonly GrandArt[]) => {
  const layers = [true, false].flatMap((flat) => arts.map((art) => ({ flat, art })));
  /** How many views each kind has had, and the empty ones: always the same objects, so React passes them by. */
  let had = new Map<string, Slot[]>();
  let last = 0;
  return (items: readonly Grand[], now: number): readonly Slot[] => {
    if (items.length === 0) {
      if (had.size > 0 && Math.abs(now - last) > IDLE_MS) had = new Map();
      if (had.size === 0) return EMPTY;
    } else last = now;
    const by = new Map<string, Grand[]>();
    for (const item of items) {
      const kind = `${item.flat ? "f" : "s"}${item.art}`;
      const list = by.get(kind);
      if (list) list.push(item);
      else by.set(kind, [item]);
    }
    const out: Slot[] = [];
    for (const { flat, art } of layers) {
      const kind = `${flat ? "f" : "s"}${art}`;
      const wanted = by.get(kind) ?? [];
      const empties = had.get(kind) ?? [];
      while (empties.length < wanted.length) empties.push({ key: `${kind}${empties.length}`, art, item: null });
      if (empties.length === 0) continue;
      had.set(kind, empties);
      for (const [n, empty] of empties.entries()) out.push(n < wanted.length ? { ...empty, item: wanted[n] } : empty);
    }
    return out;
  };
};
