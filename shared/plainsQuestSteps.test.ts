import { describe, expect, test } from "vitest";
import { fightsGoal, MONSTER_SET, monsterSetOf, QUEST_IDS, questCount, questGoalOf, questReady, QUESTS, questsAfterKills, questSetSaid, questTargets, SET_KINDS, type Kills, type MonsterKind, type QuestId, type QuestState } from "./plains";

const changed = QUEST_IDS.filter((id) => QUESTS[id].before !== undefined);
const newest = (id: QuestId) => Math.max(0, ...questTargets(id).map(([kind]) => monsterSetOf(kind)));
const taken = (set?: number): QuestState => ({ kills: 0, acceptedAt: 0, ...(set === undefined ? {} : { set }) });
const full = (goal: Kills): Kills => ({ ...goal });

describe("a quest's goal is fixed when it is accepted", () => {
  test("some quests changed, and every one that did keeps its old goal, which asks only for monsters every released phone can fight", () => {
    expect(changed.length).toBeGreaterThan(0);
    for (const id of changed) for (const kind of Object.keys(QUESTS[id].before ?? {}) as MonsterKind[]) expect(monsterSetOf(kind), `${id}: ${kind}`).toBe(0);
  });

  test("a quest taken before this release, or on a phone that didn't say its monster set, keeps the old goal", () => {
    for (const id of changed) {
      expect(questGoalOf(id, taken())).toEqual(QUESTS[id].before);
      expect(questTargets(id, taken()).map(([kind]) => kind)).toEqual(Object.keys(QUESTS[id].before ?? {}));
    }
  });

  test("taken on a phone that can fight every monster it asks for, the new goal; on one that can't, the old", () => {
    for (const id of changed) {
      expect(questGoalOf(id, taken(MONSTER_SET))).toEqual(QUESTS[id].goal);
      expect(questGoalOf(id, taken(newest(id)))).toEqual(QUESTS[id].goal);
      if (newest(id) > 0) expect(questGoalOf(id, taken(newest(id) - 1))).toEqual(QUESTS[id].before);
      expect(fightsGoal(id, newest(id))).toBe(true);
    }
  });

  test("not taken yet, a phone shows the goal it would be given", () => {
    for (const id of changed) expect(questGoalOf(id)).toEqual(QUESTS[id].goal);
    for (const id of QUEST_IDS.filter((one) => QUESTS[one].before === undefined)) expect(questGoalOf(id, taken())).toEqual(QUESTS[id].goal);
  });

  test("kills count towards the goal the quest was taken with, and it is ready when that goal is met", () => {
    for (const id of changed) {
      const map = QUESTS[id].map;
      for (const quest of [taken(), taken(MONSTER_SET)]) {
        const goal = questGoalOf(id, quest);
        const { quests, ready } = questsAfterKills({ [id]: quest }, full(goal), undefined, map);
        expect(ready, id).toContain(id);
        expect(questReady(id, quests[id]), id).toBe(true);
        expect(quests[id]?.kills).toBe(questCount(id, quest));
      }
    }
  });

  test("kills of a monster only the other goal asks for don't count", () => {
    for (const id of changed) {
      const map = QUESTS[id].map;
      const oldOnly = (Object.keys(QUESTS[id].before ?? {}) as MonsterKind[]).filter((kind) => QUESTS[id].goal[kind] === undefined);
      const newOnly = (Object.keys(QUESTS[id].goal) as MonsterKind[]).filter((kind) => QUESTS[id].before?.[kind] === undefined);
      const of = (kinds: MonsterKind[]): Kills => Object.fromEntries(kinds.map((kind) => [kind, 500]));
      if (newOnly.length > 0) expect(questsAfterKills({ [id]: taken() }, of(newOnly), undefined, map).quests[id]?.kills, id).toBe(0);
      if (oldOnly.length > 0) expect(questsAfterKills({ [id]: taken(MONSTER_SET) }, of(oldOnly), undefined, map).quests[id]?.kills, id).toBe(0);
    }
  });
});

describe("the monster set a phone says", () => {
  test("only a whole number from 0 to the newest set counts; anything else is as if it said nothing", () => {
    expect([0, 3, MONSTER_SET].map(questSetSaid)).toEqual([0, 3, MONSTER_SET]);
    for (const said of [-1, MONSTER_SET + 1, 2.5, Number.NaN, Number.POSITIVE_INFINITY, "3", null, undefined]) expect(questSetSaid(said), String(said)).toBeUndefined();
  });
});

describe("every new monster is asked for somewhere", () => {
  test("each monster of sets 1 to the newest is in some quest's new goal", () => {
    const asked = new Set(QUEST_IDS.flatMap((id) => Object.keys(QUESTS[id].goal)));
    expect(SET_KINDS.filter((kind) => !asked.has(kind))).toEqual([]);
  });
});
