import { PLAINS_MAPS, questOpen, questReady, questsOn, tooLowFor, type Kills, type PlainsMap, type QuestId, type QuestState } from "../../../shared/plains";

type Saved = Partial<Record<QuestId, QuestState>>;

export type QuestMapGroup = {
  map: PlainsMap;
  shown: readonly QuestId[];
  done: number;
  total: number;
  ready: number;
  locked: boolean;
};

export const questMaps = (saved: Saved, level: number, here: PlainsMap | null, unsaved: Kills): QuestMapGroup[] =>
  [...PLAINS_MAPS].reverse().flatMap((map) => {
    const all = questsOn(map);
    if (all.length === 0) return [];
    const shown = all.filter((id) => saved[id] !== undefined || questOpen(id, saved));
    return [
      {
        map,
        shown,
        done: all.filter((id) => saved[id]?.doneAt !== undefined).length,
        total: all.length,
        ready: shown.filter((id) => questReady(id, saved[id], map === here ? unsaved : {})).length,
        locked: tooLowFor(level, map),
      },
    ];
  });

export const openQuestMap = (groups: readonly QuestMapGroup[], here: PlainsMap | null): PlainsMap | null =>
  groups.find((group) => group.map === here)?.map ?? groups.find((group) => !group.locked)?.map ?? null;

export const questsReadyIn = (saved: Saved, level: number, here: PlainsMap | null, unsaved: Kills) => questMaps(saved, level, here, unsaved).reduce((sum, group) => sum + group.ready, 0);
