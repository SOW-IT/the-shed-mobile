import { describe, expect, test } from "vitest";
import { PLAINS_MAPS, questsOn } from "../../../shared/plains";
import { openQuestMap, questMaps, questsReadyIn } from "./questMaps";

const DAY = 86_400_000;

describe("the Quests tab's map groups", () => {
  test("lists every map with quests from the furthest to The Plains 1", () => {
    const maps = questMaps({}, 1, "plains1", {}).map((group) => group.map);
    expect(maps).toEqual([...PLAINS_MAPS].reverse().filter((map) => questsOn(map).length > 0));
    expect(maps.at(-1)).toBe("plains1");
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
    expect(openQuestMap(questMaps({}, 30, null, {}), null)).toBe("highlands3");
  });

  test("adds up the quests ready to claim across every map for the Quests tab's badge", () => {
    const saved = { "snail-trouble": { kills: 12, acceptedAt: DAY }, "feeling-blue": { kills: 12, acceptedAt: DAY }, stumped: { kills: 2, acceptedAt: DAY } };
    expect(questsReadyIn(saved, 10, "plains3", {})).toBe(2);
    expect(questsReadyIn(saved, 10, "plains3", { stump: 8 })).toBe(3);
  });
});
