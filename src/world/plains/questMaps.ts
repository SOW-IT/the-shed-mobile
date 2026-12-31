import { areaOf, levelToEnter, MONSTERS, PLAINS_MAPS, questOpen, questReady, questsOn, questTargets, questTargetsBefore, questTargetsOf, tooLowFor, type Kills, type MonsterKind, type PlainsMap, type QuestId, type QuestState } from "../../../shared/plains";
import { isClosed } from "../../../shared/closedPlaces";

type Saved = Partial<Record<QuestId, QuestState>>;

export type QuestMapGroup = {
  map: PlainsMap;
  shown: readonly QuestId[];
  done: number;
  total: number;
  ready: number;
  locked: boolean;
};

const areaLevel = (map: PlainsMap) => Math.min(...PLAINS_MAPS.filter((other) => areaOf(other) === areaOf(map)).map(levelToEnter));

/** The maps a quest list shows, nearest first: one that isn't open yet (closedPlaces) keeps its quests to itself. */
export const QUEST_LIST_MAPS: readonly PlainsMap[] = [...PLAINS_MAPS].sort((a, b) => areaLevel(a) - areaLevel(b)).filter((map) => !isClosed(map));

export const questMaps = (saved: Saved, level: number, here: PlainsMap | null, unsaved: Kills): QuestMapGroup[] =>
  [...QUEST_LIST_MAPS].reverse().flatMap((map) => {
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

/**
 * What a claimed quest's row shows it took, per monster. A save keeps its kills (`killsBy`, or `kills` alone for a
 * one-monster quest) capped at the goal and stops counting once the quest is ready, so a claim's count is its goal;
 * the goal also stands in for a claim saved without them. A count over the goal, should a save ever hold one, shows.
 */
export const questDefeated = (id: QuestId, saved: QuestState): [MonsterKind, number][] => {
  const targets = saved.goal || saved.progress ? questTargetsOf(id, saved) : (questTargetsBefore(id) ?? questTargets(id));
  const kills = saved.progress ?? saved.killsBy;
  const stored = (kind: MonsterKind) => kills?.[kind] ?? (targets.length === 1 ? saved.kills : 0);
  const asked = (kind: MonsterKind) => kills === undefined || kills[kind] !== undefined;
  return targets.filter(([kind]) => asked(kind)).map(([kind, goal]) => [kind, Math.max(goal, stored(kind))]);
};

const listed = (parts: string[]) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

export const questDefeatedLabel = (defeated: readonly [MonsterKind, number][], others = 0) =>
  `Claimed. Defeated ${listed([...defeated.map(([kind, count]) => `${count} ${MONSTERS[kind].plural}`), ...(others > 0 ? [`${others} other monsters`] : [])])}.`;
