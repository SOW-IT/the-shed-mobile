import { describe, expect, test } from "vitest";
import { CAST_WAIT_MS } from "../../../shared/plains";
import { freshAsks, type SkillAsk } from "./skillQueue";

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
});
