import { describe, expect, test } from "vitest";
import { MONSTERS, PLAINS_MAPS, questsOn } from "../../../shared/plains";
import { CLOSED_PLACES } from "../../../shared/closedPlaces";
import { openQuestMap, QUEST_LIST_MAPS, questDefeated, questDefeatedLabel, questMaps, questsReadyIn } from "./questMaps";

const DAY = 86_400_000;

describe("the Quests tab's map groups", () => {
  test("lists every open map with quests from the furthest to The Plains 1", () => {
    const maps = questMaps({}, 1, "plains1", {}).map((group) => group.map);
    expect(maps).toEqual([...PLAINS_MAPS].reverse().filter((map) => questsOn(map).length > 0 && !(CLOSED_PLACES as readonly string[]).includes(map)));
    expect(maps.at(-1)).toBe("plains1");
  });

  // plains-quest-maps on #1141's CI: once they had quests, The Terraces topped everyone's list while still closed.
  test("leaves out a map that isn't open yet, at any level", () => {
    expect(questsOn("terraces1").length).toBeGreaterThan(0);
    const groups = questMaps({}, 100, "plains1", {});
    expect(groups[0]?.map).toBe("cloudtop");
    expect(groups.filter((group) => group.map.startsWith("terraces"))).toEqual([]);
    expect(openQuestMap(groups, null)).toBe("cloudtop");
    // The Garden's list, too (QuestCard).
    expect(QUEST_LIST_MAPS.filter((map) => map.startsWith("terraces"))).toEqual([]);
  });

  test("counts claimed quests out of every quest on the map, including ones not open yet", () => {
    const plains1 = questMaps({ "snail-trouble": { kills: 12, acceptedAt: DAY, doneAt: DAY }, "more-snail-trouble": { kills: 3, acceptedAt: DAY } }, 5, "plains1", {}).find((group) => group.map === "plains1");
    expect(plains1).toMatchObject({ done: 1, total: questsOn("plains1").length, ready: 0 });
    expect(plains1?.shown).toEqual(["snail-trouble", "more-snail-trouble"]);
  });

  test("counts a quest as ready once this map's unsaved kills finish it", () => {
    const groups = questMaps({ "snail-trouble": { kills: 10, acceptedAt: DAY } }, 1, "plains1", { "green-snail": 2 });
    expect(groups.find((group) => group.map === "plains1")?.ready).toBe(1);
    expect(questMaps({ "snail-trouble": { kills: 10, acceptedAt: DAY } }, 1, "plains2", { "green-snail": 2 }).find((group) => group.map === "plains1")?.ready).toBe(0);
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
    const saved = { "snail-trouble": { kills: 12, acceptedAt: DAY }, "feeling-blue": { kills: 12, acceptedAt: DAY }, stumped: { kills: 2, acceptedAt: DAY } };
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

  test("never shows less than the goal, and shows more if a save holds more", () => {
    expect(questDefeated("into-the-woods", { kills: 15, killsBy: { mushroom: 14, slime: 1 }, acceptedAt: DAY, doneAt: DAY })).toEqual([["mushroom", 14], ["slime", 5]]);
    expect(questDefeated("snail-trouble", { kills: 13, acceptedAt: DAY, doneAt: DAY })).toEqual([["green-snail", 13]]);
  });

  test("lists three monsters with commas and an and", () => {
    expect(questDefeatedLabel([["boulder-bug", 33], ["cave-wisp", 22], ["spiderling", 11]])).toBe(`Claimed. Defeated 33 ${MONSTERS["boulder-bug"].plural}, 22 ${MONSTERS["cave-wisp"].plural} and 11 ${MONSTERS.spiderling.plural}.`);
  });
});
