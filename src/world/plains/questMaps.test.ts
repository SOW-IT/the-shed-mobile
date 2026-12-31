import { describe, expect, test, vi } from "vitest";
import { MONSTERS, PLAINS_MAPS, questsOn } from "../../../shared/plains";
import { openQuestMap, QUEST_LIST_MAPS, questDefeated, questDefeatedLabel, questMaps, questsReadyIn } from "./questMaps";

const DAY = 86_400_000;

describe("the Quests tab's map groups", () => {
  test("lists every open map with quests from the furthest to The Plains 1", () => {
    const maps = questMaps({}, 1, "plains1", {}).map((group) => group.map);
    expect([...maps].sort()).toEqual(PLAINS_MAPS.filter((map) => questsOn(map).length > 0).sort());
    const others = PLAINS_MAPS.filter((map) => questsOn(map).length > 0 && !map.startsWith("terraces"));
    expect(maps.filter((map) => !map.startsWith("terraces"))).toEqual([...others].reverse());
    expect(maps.at(-1)).toBe("plains1");
  });

  test("The Blossom Terraces sit by their level, between The Ruins and The Mountains, though they were built last", () => {
    const groups = questMaps({}, 100, "plains1", {});
    const maps = groups.map((group) => group.map);
    expect(maps.slice(maps.indexOf("mountains1"), maps.indexOf("ruins3") + 1)).toEqual(["mountains1", "terraces4", "terraces3", "terraces2", "terraces1", "ruins3"]);
    expect(maps.slice(0, 3)).toEqual(["cloudtop3", "cloudtop2", "cloudtop"]);
    expect(openQuestMap(groups, null)).toBe("cloudtop3");
    expect(openQuestMap(questMaps({}, 71, null, {}), null)).toBe("cloudtop2");
    expect(openQuestMap(questMaps({}, 34, null, {}), null)).toBe("terraces1");
    expect(openQuestMap(questMaps({}, 40, null, {}), null)).toBe("mountains2");
  });

  test("leaves out a map that isn't open yet, at any level", async () => {
    vi.resetModules();
    vi.doMock("../../../shared/closedPlaces", () => ({ CLOSED_PLACES: ["terraces4"], isClosed: (place: string) => place === "terraces4" }));
    const closed = await import("./questMaps");
    vi.doUnmock("../../../shared/closedPlaces");
    expect(closed.questMaps({}, 100, "plains1", {}).map((group) => group.map)).toEqual(questMaps({}, 100, "plains1", {}).map((group) => group.map).filter((map) => map !== "terraces4"));
    expect(closed.QUEST_LIST_MAPS).toEqual(QUEST_LIST_MAPS.filter((map) => map !== "terraces4"));
  });

  test("counts claimed quests out of every quest on the map, including ones not open yet", () => {
    const plains1 = questMaps({ "snail-trouble": { kills: 12, acceptedAt: DAY, doneAt: DAY }, "more-snail-trouble": { kills: 3, acceptedAt: DAY } }, 5, "plains1", {}).find((group) => group.map === "plains1");
    expect(plains1).toMatchObject({ done: 1, total: questsOn("plains1").length, ready: 0 });
    expect(plains1?.shown).toEqual(["snail-trouble", "more-snail-trouble"]);
  });

  test("counts a quest as ready once this map's unsaved kills finish it", () => {
    const going = { "snail-trouble": { kills: 10, acceptedAt: DAY, progress: { "green-snail": 5, sprout: 3, "blue-snail": 2 } } };
    const groups = questMaps(going, 1, "plains1", { "green-snail": 2 });
    expect(groups.find((group) => group.map === "plains1")?.ready).toBe(1);
    expect(questMaps(going, 1, "plains2", { "green-snail": 2 }).find((group) => group.map === "plains1")?.ready).toBe(0);
  });

  test("locks the maps above your level", () => {
    const groups = questMaps({}, 1, "plains1", {});
    expect(groups.find((group) => group.map === "plains1")?.locked).toBe(false);
    expect(groups.find((group) => group.map === "highlands3")?.locked).toBe(true);
  });

  test("opens the map you are on, or else the furthest one you can reach", () => {
    expect(openQuestMap(questMaps({}, 30, "forest1", {}), "forest1")).toBe("forest1");
    expect(openQuestMap(questMaps({}, 1, null, {}), null)).toBe("plains1");
    expect(openQuestMap(questMaps({}, 30, null, {}), null)).toBe("ruins2");
  });

  test("adds up the quests ready to claim across every map for the Quests tab's badge", () => {
    const saved = { "snail-trouble": { kills: 12, acceptedAt: DAY }, "feeling-blue": { kills: 12, acceptedAt: DAY }, stumped: { kills: 8, acceptedAt: DAY, progress: { hedgehog: 6, stump: 0, "leaf-pile": 2 } } };
    expect(questsReadyIn(saved, 10, "plains3", {})).toBe(2);
    expect(questsReadyIn(saved, 10, "plains3", { stump: 8 })).toBe(3);
  });
});

describe("a claimed quest's defeated monsters", () => {
  test("shows the kills saved per monster", () => {
    const defeated = questDefeated("into-the-woods", { kills: 15, killsBy: { mushroom: 10, slime: 5 }, acceptedAt: DAY, doneAt: DAY });
    expect(defeated).toEqual([["mushroom", 10], ["slime", 5]]);
    expect(questDefeatedLabel(defeated)).toBe("Claimed. Defeated 10 mushrooms and 5 slimes.");
  });

  test("shows a one-monster quest's saved kills", () => {
    expect(questDefeated("snail-trouble", { kills: 12, acceptedAt: DAY, doneAt: DAY })).toEqual([["green-snail", 12]]);
    expect(questDefeatedLabel(questDefeated("snail-trouble", { kills: 12, acceptedAt: DAY, doneAt: DAY }))).toBe("Claimed. Defeated 12 green snails.");
  });

  test("falls back to the goal for a claim saved without its kills per monster", () => {
    expect(questDefeated("into-the-woods", { kills: 0, acceptedAt: DAY, doneAt: DAY })).toEqual([["mushroom", 10], ["slime", 5]]);
    expect(questDefeated("snail-trouble", { kills: 0, acceptedAt: DAY, doneAt: DAY })).toEqual([["green-snail", 12]]);
  });

  test("shows the goal the quest was saved with, not the one this app was built with", () => {
    expect(questDefeated("still-feeling-blue", { kills: 8, acceptedAt: DAY, doneAt: DAY, progress: { ladybug: 4, hedgehog: 4 }, goal: { ladybug: 4, hedgehog: 4, "moon-moth": 2 } })).toEqual([["ladybug", 4], ["hedgehog", 4]]);
  });

  test("names the monsters this app doesn't know as other monsters", () => {
    expect(questDefeatedLabel([["ladybug", 4]], 2)).toBe("Claimed. Defeated 4 ladybugs and 2 other monsters.");
    expect(questDefeatedLabel([], 5)).toBe("Claimed. Defeated 5 other monsters.");
  });

  test("never shows less than the goal, and shows more if a save holds more", () => {
    expect(questDefeated("into-the-woods", { kills: 15, killsBy: { mushroom: 14, slime: 1 }, acceptedAt: DAY, doneAt: DAY })).toEqual([["mushroom", 14], ["slime", 5]]);
    expect(questDefeated("snail-trouble", { kills: 13, acceptedAt: DAY, doneAt: DAY })).toEqual([["green-snail", 13]]);
  });

  test("a quest claimed before a kind joined its goal shows what was beaten, not the new kind (Lost luggage before the suitcase mimic)", () => {
    const claimed = { kills: 19, killsBy: { "rust-centipede": 10, "clockwork-porter": 6, "fuse-sprite": 3 }, acceptedAt: DAY, doneAt: DAY };
    const defeated = questDefeated("lost-luggage", claimed);
    expect(defeated).toEqual([["rust-centipede", 10], ["clockwork-porter", 6]]);
    expect(questDefeatedLabel(defeated)).toBe("Claimed. Defeated 10 rust centipedes and 6 clockwork porters.");
  });

  test("a claim saved since the goals climbed (31 Dec 2026) shows its new goal's kills, not the older apps' view", () => {
    const claimed = { kills: 15, killsBy: { mushroom: 10, slime: 5 }, acceptedAt: DAY, doneAt: DAY, progress: { mushroom: 9, pinecone: 3, slime: 3 } };
    expect(questDefeated("into-the-woods", claimed)).toEqual([["mushroom", 9], ["pinecone", 3], ["slime", 3]]);
  });

  test("a claim since then lists all three", () => {
    const claimed = { kills: 19, killsBy: { "rust-centipede": 8, "suitcase-mimic": 6, "clockwork-porter": 5 }, acceptedAt: DAY, doneAt: DAY };
    expect(questDefeated("lost-luggage", claimed)).toEqual([["rust-centipede", 8], ["suitcase-mimic", 6], ["clockwork-porter", 5]]);
  });

  test("lists three monsters with commas and an and", () => {
    expect(questDefeatedLabel([["boulder-bug", 33], ["cave-wisp", 22], ["spiderling", 11]])).toBe(`Claimed. Defeated 33 ${MONSTERS["boulder-bug"].plural}, 22 ${MONSTERS["cave-wisp"].plural} and 11 ${MONSTERS.spiderling.plural}.`);
  });
});
