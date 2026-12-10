import { describe, expect, test } from "vitest";
import { CAST_WAIT_MS, castWaitMs } from "../../../shared/plains";
import { freshAsks, offButton, pausedAsks, touchAsk, withOff, type SkillAsk } from "./skillQueue";

describe("queued skill presses", () => {
  test("a press older than the 0.4 s wait is dropped whatever else is going on, and releases stay", () => {
    const now = 10_000;
    const asks: SkillAsk[] = [
      { skill: "dash", phase: "press", at: now - CAST_WAIT_MS },
      { skill: "heavy", phase: "press", at: now - 5_000 },
      { skill: "pierce", phase: "press", at: now - CAST_WAIT_MS + 1 },
      { skill: "pierce", phase: "release", at: now - 5_000 },
      { skill: "pierce", phase: "drop", at: now - 5_000 },
    ];
    expect(freshAsks(asks, now)).toEqual([asks[2], asks[3], asks[4]]);
    expect(freshAsks([], now)).toEqual([]);
  });

  test("a Mage's or Archer's press waits out its class's longer wind-up", () => {
    const now = 10_000;
    const press: SkillAsk = { skill: "twinclaw", phase: "press", at: now - 500 };
    expect(freshAsks([press], now)).toEqual([]);
    expect(freshAsks([press], now, castWaitMs("mage"))).toEqual([press]);
    expect(freshAsks([{ ...press, at: now - castWaitMs("mage") }], now, castWaitMs("mage"))).toEqual([]);
  });

  test("leaving the foreground drops pending presses but keeps releases, and ends any Pierce charge", () => {
    const asks: SkillAsk[] = [
      { skill: "dash", phase: "press", at: 1 },
      { skill: "pierce", phase: "release", at: 2 },
      { skill: "pierce", phase: "drop", at: 3 },
    ];
    expect(pausedAsks(asks, 9)).toEqual([asks[1], asks[2], { skill: "pierce", phase: "drop", at: 9 }]);
  });
});

describe("letting go of a skill slot", () => {
  test("a hold skill starts charging when the finger lands, casts when it lifts on the slot, and is dropped when it lifts off it", () => {
    for (const skill of ["arrowrain", "groupheal", "cleave", "twinstab", "pierce"] as const) {
      expect(touchAsk(skill, "down", false)).toBe("press");
      expect(touchAsk(skill, "up", false)).toBe("release");
      expect(touchAsk(skill, "up", true)).toBe("drop");
    }
  });

  test("a tap skill does nothing when the finger lands, casts when it lifts on the slot, and nothing at all when it lifts off it", () => {
    for (const skill of ["dash", "heavy", "blink", "doubleshot"] as const) {
      expect(touchAsk(skill, "down", false)).toBeNull();
      expect(touchAsk(skill, "up", false)).toBe("press");
      expect(touchAsk(skill, "up", true)).toBeNull();
    }
  });

  test("a finger is off a button anywhere outside its box, and on it at the very edge", () => {
    expect(offButton({ x: 0, y: 54 }, 54)).toBe(false);
    expect(offButton({ x: 27, y: 27 }, 54)).toBe(false);
    expect(offButton({ x: -1, y: 27 }, 54)).toBe(true);
    expect(offButton({ x: 27, y: 55 }, 54)).toBe(true);
    expect(offButton({ x: 60, y: -3 }, 54)).toBe(true);
  });
});

describe("red slots per control", () => {
  test("one control going off leaves another's red alone", () => {
    const skillOff = withOff(new Set(), "ring0", true);
    const both = withOff(skillOff, "attack", true);
    expect([...both].sort()).toEqual(["attack", "ring0"]);
    expect([...withOff(both, "attack", false)]).toEqual(["ring0"]);
  });

  test("no change keeps the same set", () => {
    const keys = withOff(new Set(), "ring0", true);
    expect(withOff(keys, "ring0", true)).toBe(keys);
    expect(withOff(keys, "attack", false)).toBe(keys);
  });
});
