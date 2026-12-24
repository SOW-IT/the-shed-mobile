import { expect, test } from "vitest";
import { offCopy, readyTitle, refusalCopy, reviveHint, roomBanner, roomClearedTitle, TEMPLE_COPY, waveCount, wonCopy } from "./plainsDungeonCopy";

test("each reason a run can't start says what to do about it", () => {
  expect(refusalCopy({ why: "needParty" })).toContain("party of 2 to 4");
  expect(refusalCopy({ why: "needMore" })).toContain("at least 1 more friend");
  expect(refusalCopy({ why: "needLeader", name: "Bo" })).toContain("Ask Bo");
  expect(refusalCopy({ why: "needLeader" })).toContain("Your party leader");
  expect(refusalCopy({ why: "needLevel", name: "Bo" })).toContain("Bo needs to be Lv. 30");
  expect(refusalCopy({ why: "needClose" })).toContain("within 15 levels");
  expect(refusalCopy({ why: "needHere", name: "Bo" })).toContain("Bo needs to be at The Outpost");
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
  expect(roomBanner(2)).toBe("Room 2 of 3");
  expect(reviveHint("Bo")).toBe("Stand next to Bo for 3 seconds to revive.");
});

test("nothing it says has a long dash", () => {
  expect(Object.values(TEMPLE_COPY).join(" ")).not.toMatch(/[\u2013\u2014]/);
});

test("the counter tells the wave, and says when a room is cleared", () => {
  expect([waveCount(2, 3, 4), roomClearedTitle(1)]).toEqual(["Wave 2 of 3, 4 left", "Room 1 cleared"]);
});
