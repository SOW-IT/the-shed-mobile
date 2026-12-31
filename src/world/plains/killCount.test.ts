import { describe, expect, test } from "vitest";
import type { FieldEvent } from "@shared/plains";
import { killsAfterEvents, killsAfterSave, NO_KILLS, questsThisKillCounts, trackedQuests } from "./killCount";

const kill = (monsterKind: "blue-snail" | "red-snail", exp: Record<string, number>): FieldEvent => ({ kind: "kill", monster: 1, monsterKind, x: 0, z: 0, exp });

describe("the phone's count of kills not saved yet", () => {
  test("counts your kills by kind, not other people's", () => {
    const after = killsAfterEvents(NO_KILLS, [kill("blue-snail", { me: 4 }), kill("red-snail", { you: 7 }), kill("blue-snail", { me: 2, you: 2 }), { kind: "hurt", fighter: "me", damage: 3 }], "me", 50);
    expect(after).toEqual({ unsaved: 2, unsavedBy: { "blue-snail": 2 }, lastAt: 50, lastBatch: { "blue-snail": 2 } });
    expect(killsAfterEvents(after, [kill("red-snail", { you: 7 })], "me", 60)).toBe(after);
  });

  test("a save takes off what it covered, by kind when the room says, otherwise all once nothing is left", () => {
    const was = { unsaved: 3, unsavedBy: { "blue-snail": 2, "red-snail": 1 }, lastAt: 9, lastBatch: {} };
    expect(killsAfterSave(was, 2, { "blue-snail": 2 })).toEqual({ unsaved: 1, unsavedBy: { "red-snail": 1 }, lastAt: 9, lastBatch: {} });
    expect(killsAfterSave(was, 1, undefined)).toEqual({ ...was, unsaved: 2 });
    expect(killsAfterSave(was, 5, undefined)).toEqual({ unsaved: 0, unsavedBy: {}, lastAt: 9, lastBatch: {} });
  });

  test("an old visit's save, which the room reports as no kills, leaves this visit's count alone", () => {
    const was = { unsaved: 3, unsavedBy: { "blue-snail": 2, "red-snail": 1 }, lastAt: 9, lastBatch: {} };
    expect(killsAfterSave(was, 0, {})).toEqual(was);
  });
});

describe("the quests a kill shows progress for", () => {
  const snail = (exp: Record<string, number>): FieldEvent => ({ kind: "kill", monster: 1, monsterKind: "green-snail", x: 0, z: 0, exp });
  const accepted = {
    "snail-trouble": { kills: 3, acceptedAt: 1, progress: { "green-snail": 3, sprout: 0, "blue-snail": 0 } },
    "feeling-blue": { kills: 5, acceptedAt: 1, progress: { "blue-snail": 5, ladybug: 0, "red-snail": 0 } },
    "into-the-woods": { kills: 4, acceptedAt: 1, progress: { mushroom: 3, pinecone: 0, slime: 1 } },
  };

  test("a green snail in The Plains 1 shows Snail trouble only, one kill on, and none of the quests for other monsters or maps", () => {
    const kills = killsAfterEvents(NO_KILLS, [snail({ me: 4 })], "me", 10);
    const ids = questsThisKillCounts("plains1", accepted, kills);
    expect(ids).toEqual(["snail-trouble"]);
    expect(trackedQuests(ids, accepted, kills.unsavedBy)).toEqual([{ id: "snail-trouble", kills: { "green-snail": 4, sprout: 0, "blue-snail": 0 }, ready: false }]);
  });

  test("a quest counts toward the goal it was saved with, and a monster this app doesn't know keeps it from looking ready", () => {
    const quests = { "snail-trouble": { kills: 2, acceptedAt: 1, progress: { "green-snail": 2 }, goal: { "green-snail": 3, "moon-moth": 2 } } };
    const kills = killsAfterEvents(NO_KILLS, [snail({ me: 4 })], "me", 10);
    const ids = questsThisKillCounts("plains1", quests, kills);
    expect(ids).toEqual(["snail-trouble"]);
    expect(trackedQuests(ids, quests, kills.unsavedBy)).toEqual([{ id: "snail-trouble", kills: { "green-snail": 3 }, ready: false }]);
    const known = { "snail-trouble": { ...quests["snail-trouble"], goal: { "green-snail": 3 } } };
    expect(trackedQuests(ids, known, kills.unsavedBy)).toEqual([{ id: "snail-trouble", kills: { "green-snail": 3 }, ready: true }]);
  });

  test("a kill shows nothing for a quest not accepted, a quest claimed, or a quest already ready", () => {
    const kills = killsAfterEvents(NO_KILLS, [snail({ me: 4 })], "me", 10);
    expect(questsThisKillCounts("plains1", {}, kills)).toEqual([]);
    expect(questsThisKillCounts("plains1", undefined, kills)).toEqual([]);
    expect(questsThisKillCounts("plains1", { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 5 } }, kills)).toEqual([]);
    expect(questsThisKillCounts("plains1", { "snail-trouble": { kills: 12, acceptedAt: 1 } }, kills)).toEqual([]);
    expect(questsThisKillCounts("plains1", accepted, killsAfterEvents(NO_KILLS, [snail({ you: 4 })], "me", 10))).toEqual([]);
  });

  test("the kill that reaches the goal shows its quest as ready", () => {
    const quests = { "snail-trouble": { kills: 11, acceptedAt: 1, progress: { "green-snail": 6, sprout: 3, "blue-snail": 2 } } };
    const kills = killsAfterEvents(NO_KILLS, [snail({ me: 4 })], "me", 10);
    const ids = questsThisKillCounts("plains1", quests, kills);
    expect(trackedQuests(ids, quests, kills.unsavedBy)).toEqual([{ id: "snail-trouble", kills: { "green-snail": 7, sprout: 3, "blue-snail": 2 }, ready: true }]);
  });

  test("a hedgehog in The Plains 3 counts for Hedge your bets, not for The Plains 2's Red alert, and not toward a monster whose goal is already met", () => {
    const hedgehog: FieldEvent = { kind: "kill", monster: 2, monsterKind: "hedgehog", x: 0, z: 0, exp: { me: 6 } };
    const quests = {
      "still-feeling-blue": { kills: 3, acceptedAt: 1, progress: { ladybug: 3, "red-snail": 0, hedgehog: 0 } },
      stumped: { kills: 2, acceptedAt: 1, progress: { hedgehog: 0, stump: 2, "leaf-pile": 0 } },
    };
    const kills = killsAfterEvents(NO_KILLS, [hedgehog], "me", 10);
    expect(questsThisKillCounts("plains3", quests, kills)).toEqual(["stumped"]);
    const full = { stumped: { kills: 8, acceptedAt: 1, progress: { hedgehog: 6, stump: 2, "leaf-pile": 0 } } };
    expect(questsThisKillCounts("plains3", full, kills)).toEqual([]);
  });

  test("a later kill replaces the kinds the tracker goes by; kills in one batch add up", () => {
    const first = killsAfterEvents(NO_KILLS, [snail({ me: 4 }), snail({ me: 4 })], "me", 10);
    expect(first.lastBatch).toEqual({ "green-snail": 2 });
    const red: FieldEvent = { kind: "kill", monster: 2, monsterKind: "red-snail", x: 0, z: 0, exp: { me: 6 } };
    expect(killsAfterEvents(first, [red], "me", 20).lastBatch).toEqual({ "red-snail": 1 });
  });

  test("a save that lands before the quest itself updates keeps the quest the kill counted for on show", () => {
    const quests = { "snail-trouble": { kills: 11, acceptedAt: 1, progress: { "green-snail": 6, sprout: 3, "blue-snail": 2 } } };
    const kills = killsAfterEvents(NO_KILLS, [snail({ me: 4 })], "me", 10);
    const ids = questsThisKillCounts("plains1", quests, kills);
    const saved = killsAfterSave(kills, 1, { "green-snail": 1 });
    expect(trackedQuests(ids, { "snail-trouble": { kills: 12, acceptedAt: 1 } }, saved.unsavedBy)).toEqual([{ id: "snail-trouble", kills: { "green-snail": 7, sprout: 3, "blue-snail": 2 }, ready: true }]);
    expect(trackedQuests(ids, { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 20 } }, saved.unsavedBy)).toEqual([]);
  });
});
