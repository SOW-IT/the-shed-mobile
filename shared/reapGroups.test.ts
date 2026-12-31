import { describe, expect, test } from "vitest";
import { byLeaderThenName, cameLine, cleanGroupName, groupPath, joinPath, meetingsLine, namesLine, peopleLine, REAP_LIMITS } from "./reapGroups";

describe("a REAP group's name", () => {
  test("is tidied, and can't be empty or too long", () => {
    expect(cleanGroupName("  Monday   night ")).toBe("Monday night");
    expect(() => cleanGroupName("   ")).toThrow("Give the group a name.");
    expect(() => cleanGroupName("x".repeat(REAP_LIMITS.name + 1))).toThrow(/at most 60 characters/);
  });
});

test("leaders come first, then everyone by name", () => {
  const people = [
    { name: "Cy", isLeader: false },
    { name: "Di", isLeader: true },
    { name: "Bo", isLeader: false },
    { name: "Al", isLeader: true },
  ];
  expect(people.sort(byLeaderThenName).map(({ name }) => name)).toEqual(["Al", "Di", "Bo", "Cy"]);
});

test("names and counts read as words", () => {
  expect([[], ["Al"], ["Al", "Bo"], ["Al", "Bo", "Cy"]].map(namesLine)).toEqual(["", "Al", "Al and Bo", "Al, Bo and Cy"]);
  expect([peopleLine(1), peopleLine(2)]).toEqual(["1 person", "2 people"]);
  expect([cameLine(0), cameLine(1), cameLine(4)]).toEqual(["Nobody ticked off", "1 person came", "4 people came"]);
  expect([meetingsLine(1), meetingsLine(3)]).toEqual(["1 meeting", "3 meetings"]);
});

test("a group and its link each have a page", () => {
  expect([groupPath("g1"), joinPath("t1")]).toEqual(["/reap/group/g1", "/reap/join/t1"]);
});
