import type { FieldEvent, Kills, MonsterKind } from "@shared/plains";

export type KillCount = { unsaved: number; unsavedBy: Kills; lastAt: number | null };
export const NO_KILLS: KillCount = { unsaved: 0, unsavedBy: {}, lastAt: null };

export const killsAfterSave = (was: KillCount, batchKills: number, batchKillsBy: Kills | undefined): KillCount => {
  const unsaved = Math.max(0, was.unsaved - batchKills);
  if (!batchKillsBy) return { ...was, unsaved, unsavedBy: unsaved === 0 ? {} : was.unsavedBy };
  const unsavedBy: Kills = {};
  for (const [kind, count] of Object.entries(was.unsavedBy) as [MonsterKind, number][]) {
    const left = count - (batchKillsBy[kind] ?? 0);
    if (left > 0) unsavedBy[kind] = left;
  }
  return { ...was, unsaved, unsavedBy };
};

export const killsAfterEvents = (was: KillCount, events: readonly FieldEvent[], me: string, at: number): KillCount => {
  let next = was;
  for (const event of events) {
    if (event.kind !== "kill" || event.exp[me] === undefined) continue;
    next = { unsaved: next.unsaved + 1, unsavedBy: { ...next.unsavedBy, [event.monsterKind]: (next.unsavedBy[event.monsterKind] ?? 0) + 1 }, lastAt: at };
  }
  return next;
};
