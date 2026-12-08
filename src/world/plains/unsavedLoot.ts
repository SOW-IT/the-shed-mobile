import type { FieldEvent } from "../../../shared/plains";
import { bagCount } from "../../../shared/plainsRoom";

type Counts = Readonly<Partial<Record<string, number>>>;
export type Loot = { spoils: Counts; gear: Counts };

export const NO_LOOT: Loot = { spoils: {}, gear: {} };

const plus = (counts: Counts, item: string): Counts => ({ ...counts, [item]: (counts[item] ?? 0) + 1 });

const minus = (counts: Counts, taken: Counts | undefined): Counts => {
  if (!taken) return counts;
  const left: Record<string, number> = {};
  for (const [item, count] of Object.entries(counts)) {
    const rest = (count ?? 0) - (taken[item] ?? 0);
    if (rest > 0) left[item] = rest;
  }
  return left;
};

export const lootAfter = (loot: Loot, events: readonly FieldEvent[], me: string): Loot => {
  let next = loot;
  for (const event of events) {
    if (event.kind === "spoil" && event.to === me) next = { ...next, spoils: plus(next.spoils, event.item) };
    if (event.kind === "gear" && event.to === me) next = { ...next, gear: plus(next.gear, event.item) };
  }
  return next;
};

export const lootSaved = (loot: Loot, batch: { batchSpoils?: Counts; batchGear?: Counts }): Loot => ({
  spoils: minus(loot.spoils, batch.batchSpoils),
  gear: minus(loot.gear, batch.batchGear),
});

export const withLoot = (saved: Counts | undefined, extra: Counts): Record<string, number> => {
  const all: Record<string, number> = {};
  for (const [item, count] of [...Object.entries(saved ?? {}), ...Object.entries(extra)]) all[item] = (all[item] ?? 0) + (count ?? 0);
  return all;
};

export const bagShown = (saved: number, loot: Loot) => saved + bagCount(loot.spoils, loot.gear);
