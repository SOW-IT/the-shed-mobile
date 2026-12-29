import { expect, test } from "vitest";
import { DUNGEON_COPY, offCopy, readyTitle, refusalCopy, reviveHint, roomBanner, roomClearedTitle, waveCount, wonCopy } from "./plainsDungeonCopy";
import { GEAR } from "./plainsGear";
import { DUNGEON_SPECS } from "./plainsDungeon";
import type { DungeonPlace } from "./world";

test("each reason a run can't start says what to do about it", () => {
  expect(refusalCopy({ why: "needParty" }, "temple")).toContain("party of 2 to 4");
  expect(refusalCopy({ why: "needMore" }, "temple")).toContain("at least 1 more friend");
  expect(refusalCopy({ why: "needLeader", name: "Bo" }, "temple")).toContain("Ask Bo");
  expect(refusalCopy({ why: "needLeader" }, "temple")).toContain("Your party leader");
  expect(refusalCopy({ why: "needLevel", name: "Bo" }, "temple")).toContain("Bo needs to be Lv. 30");
  expect(refusalCopy({ why: "needClose" }, "temple")).toContain("within 15 levels");
  expect(refusalCopy({ why: "needHere", name: "Bo" }, "temple")).toContain("Bo needs to be at The Outpost");
  expect(refusalCopy({ why: "needHere", name: "Bo" }, "cellar")).toContain("Bo needs to be at The Café");
  expect(refusalCopy({ why: "needLevel", name: "Bo" }, "cellar")).toContain("Bo needs to be Lv. 10");
  expect(refusalCopy({ why: "needHere", name: "Bo" }, "quarry")).toContain("Bo needs to be at The Lantern Camp");
  expect(refusalCopy({ why: "needLevel", name: "Bo" }, "quarry")).toContain("Bo needs to be Lv. 50");
  expect(refusalCopy({ why: "needParty" }, "cellar")).toContain("Head out to The Plains");
});

test("the ready card names the leader, and a run called off names who and why", () => {
  expect(readyTitle("Ada")).toBe("Ada wants to start a run");
  expect(offCopy({ why: "calledOff", name: "Bo" })).toContain("Bo isn't ready");
  expect(offCopy({ why: "timedOut", name: "Bo" })).toContain("might need an update");
});

test("a win says how much EXP it paid and whether it was the day's full reward", () => {
  expect(wonCopy(12_345, true)).toBe("Today's full reward is yours. You earned 12,345 EXP.");
  expect(wonCopy(400, false)).toContain("already claimed today's first win");
});

test("the counter numbers the rooms and names who to help", () => {
  expect([roomBanner(2, "temple"), roomBanner(2, "cellar")]).toEqual(["Room 2 of 3", "Room 2 of 2"]);
  expect(reviveHint("Bo")).toBe("Stand next to Bo for 3 seconds to revive them.");
});

test("nothing it says has a long dash", () => {
  expect(Object.values(DUNGEON_COPY).flatMap((copy) => Object.values(copy)).join(" ")).not.toMatch(/[\u2013\u2014]/);
});

test("the counter tells the wave, and says when a room is cleared", () => {
  expect([waveCount(2, 3, 4), roomClearedTitle(1)]).toEqual(["Wave 2 of 3, 4 left", "Room 1 cleared"]);
});

test("the text names each dungeon's own numbers: level, rooms and chance of gear", () => {
  for (const [dungeon, copy] of Object.entries(DUNGEON_COPY)) {
    const spec = DUNGEON_SPECS[dungeon as DungeonPlace];
    expect(copy.intro).toContain(`Lv. ${spec.minLevel} or higher`);
    expect(copy.howItGoes).toContain(`${spec.chambers.length} rooms`);
    expect(copy.howItGoes).toContain(copy.bossName);
    expect(copy.rewardFull).toContain(`1 in ${1 / spec.gear.first} chance of gear`);
    if (spec.prize) expect(copy.rewardFull).toContain(GEAR[spec.prize.item].name);
    if (spec.lid) expect([copy.shuts, copy.opens, copy.lidShut].every(Boolean)).toBe(true);
    expect(copy.rewardLess).toContain(`1 in ${1 / spec.gear.later} chance of gear`);
  }
});
