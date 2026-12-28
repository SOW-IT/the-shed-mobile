import { plainKind, questProgress, questsOn, questTargets, type FieldEvent, type Kills, type MonsterKind, type PlainsMap, type QuestId, type QuestState } from "../../../shared/plains";

export type KillCount = { unsaved: number; unsavedBy: Kills; lastAt: number | null; lastBatch: Kills };
export const NO_KILLS: KillCount = { unsaved: 0, unsavedBy: {}, lastAt: null, lastBatch: {} };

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
    const batch = next.lastAt === at ? next.lastBatch : {};
    // A mini boss counts as its monster, as the room counts it (`pendingAfter`).
    const kind = plainKind(event.monsterKind);
    next = { unsaved: next.unsaved + 1, unsavedBy: { ...next.unsavedBy, [kind]: (next.unsavedBy[kind] ?? 0) + 1 }, lastAt: at, lastBatch: { ...batch, [kind]: (batch[kind] ?? 0) + 1 } };
  }
  return next;
};

type Quests = Partial<Record<QuestId, QuestState>>;

export const questsThisKillCounts = (map: PlainsMap, quests: Quests | undefined, kills: KillCount): QuestId[] =>
  questsOn(map).filter((id) => {
    const saved = quests?.[id];
    if (!saved || saved.doneAt !== undefined) return false;
    return questTargets(id, saved).some(([kind, count]) => {
      const killed = kills.lastBatch[kind] ?? 0;
      if (killed === 0) return false;
      const before = questProgress(id, saved, { ...kills.unsavedBy, [kind]: Math.max(0, (kills.unsavedBy[kind] ?? 0) - killed) });
      return (before?.[kind] ?? 0) < count;
    });
  });

type TrackedQuest = { id: QuestId; kills: Kills; ready: boolean; set?: number };

export const trackedQuests = (ids: readonly QuestId[], quests: Quests | undefined, unsaved: Kills): TrackedQuest[] =>
  ids.flatMap((id) => {
    const saved = quests?.[id];
    const progress = saved?.doneAt === undefined ? questProgress(id, saved, unsaved) : null;
    if (!progress) return [];
    return [{ id, kills: progress, ready: questTargets(id, saved).every(([kind, count]) => (progress[kind] ?? 0) >= count), ...(saved?.set === undefined ? {} : { set: saved.set }) }];
  });
