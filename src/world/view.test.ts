import { expect, test } from "vitest";
import { shortName } from "../../shared/names";
import { lineWhere, placeInSentence, saidLabel, systemLine } from "./view";

test("a line from another place says where it was said, for screen readers too", () => {
  const base = { isMe: false, name: "Ben", text: "hi" };
  expect(saidLabel({ ...base, here: true, place: "garden" })).toBe("Ben said hi");
  expect(saidLabel({ ...base, here: false, place: "chapel" })).toBe("Ben said hi, in The Chapel");
  expect(saidLabel({ ...base, here: false })).toBe("Ben said hi, elsewhere");
  expect(saidLabel({ ...base, isMe: true, here: true })).toBe("You said hi");
  expect(lineWhere({ here: true, place: "chapel" })).toBeNull();
  expect(lineWhere({ here: false, place: "moon" })).toBe("elsewhere");
});

test("a leave line from another place says where they left; a join line says the World", () => {
  const base = { isMe: false, name: "Ben Smith", text: "left", kind: "leave" as const };
  expect(saidLabel({ ...base, here: true, place: "garden" })).toBe(`${shortName("Ben Smith")} left`);
  expect(saidLabel({ ...base, here: false, place: "chapel" })).toBe(`${shortName("Ben Smith")} left The Chapel`);
  expect(saidLabel({ ...base, here: false })).toBe(`${shortName("Ben Smith")} left, elsewhere`);
  const join = { ...base, text: "joined the World", kind: "join" as const, here: false, place: "chapel" };
  expect(saidLabel(join)).toBe(`${shortName("Ben Smith")} joined the World`);
});

test("join lines say they joined the World, older ones that named a place too", () => {
  const line = { isMe: false, name: "Ben Smith", here: true, place: "garden", kind: "join" as const };
  expect(systemLine({ ...line, text: "joined the Garden" })).toBe(`${shortName("Ben Smith")} joined the World`);
  expect(systemLine({ ...line, text: "joined the Café" })).toBe(`${shortName("Ben Smith")} joined the World`);
  expect(systemLine({ ...line, text: "came in" })).toBe(`${shortName("Ben Smith")} came in`);
  expect(systemLine({ ...line, text: "left", kind: "leave" })).toBe(`${shortName("Ben Smith")} left`);
  expect(systemLine({ name: "Ben Smith", text: "joined the band" })).toBe(`${shortName("Ben Smith")} joined the band`);
});

test("system lines and spoken labels follow the World's name style", () => {
  const line = { isMe: false, name: "Ben Smith", text: "hi", here: true };
  expect(saidLabel(line, "initials")).toBe("BS said hi");
  expect(saidLabel(line, "full")).toBe("Ben Smith said hi");
  expect(systemLine({ ...line, text: "left", kind: "leave" }, "full")).toBe("Ben Smith left");
});

test("a place inside a sentence keeps its capital, and only a map keeps its capital The", () => {
  expect(placeInSentence("cafe")).toBe("the Café");
  expect(placeInSentence("garden")).toBe("the Garden");
  expect(placeInSentence("home")).toBe("the home");
  expect(placeInSentence("backyard")).toBe("the backyard");
  expect(placeInSentence("plains1")).toBe("The Plains 1");
  expect(placeInSentence("cavecamp")).toBe("The Lantern Camp");
});
