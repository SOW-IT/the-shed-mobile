import { describe, expect, test } from "vitest";
import { hitAtMs, MAX_LEAD_MS, type FieldEvent } from "../../../shared/plains";
import { JOB_SKILL_TABLE } from "../../../shared/plainsJobs";
import { looseAt, plannedLoose, timeShots, type Volleys } from "./shotTiming";

const archer = (swingAt: number | null, cast: { skill: "doubleshot" | "rollshot" | "twinclaw"; at: number } | null = null) => ({ id: "you", job: "archer" as const, swingAt, cast: cast ? { ...cast, heading: 0 } : null });

describe("another player's arrow leaves with their bow's loose, as drawn behind the room", () => {
  test("the loose is the shooter's own swing or cast plus its hit time", () => {
    expect(plannedLoose(undefined, archer(5000), 0)).toBe(5000 + hitAtMs("archer"));
    expect(plannedLoose(undefined, archer(null), 0)).toBeNull();
    expect(plannedLoose("doubleshot", archer(null, { skill: "doubleshot", at: 7000 }), 1)).toBe(7000 + JOB_SKILL_TABLE.doubleshot.hitsAtMs[1]);
    expect(plannedLoose("doubleshot", archer(null, { skill: "doubleshot", at: 7000 }), 2)).toBeNull();
    expect(plannedLoose("doubleshot", archer(null, { skill: "rollshot", at: 7000 }), 0)).toBeNull();
    expect(plannedLoose("heavy", { ...archer(null), cast: { skill: "heavy", at: 7000, heading: 0 } }, 0)).toBeNull();
    expect(plannedLoose("doubleshot", undefined, 0)).toBeNull();
  });

  test("a Piercing Arrow's arrow and its hits wait the same, though a catch-up batch's stamp is past them (CodeRabbit on #864)", () => {
    const castAt = 1000;
    const loose = castAt + JOB_SKILL_TABLE.piercingarrow.hitsAtMs[0];
    const shooters = [{ id: "you", job: "archer" as const, swingAt: null, cast: { skill: "piercingarrow" as const, at: castAt, heading: 0 } }];
    const untimed: FieldEvent = { kind: "shot", fighter: "you", skill: "piercingarrow", from: { x: 0, z: 0 }, to: { x: 0, z: 5.5 } };
    const shot: FieldEvent = { ...untimed, at: loose };
    const hit: FieldEvent = { kind: "hit", monster: 1, by: "you", damage: 40, x: 0, z: 2, at: loose, from: { x: 0, z: 0 }, skill: "piercingarrow" };
    const times = timeShots([shot, hit], shooters, "me", loose + 200, loose + 200, 400, new Map());
    expect(times.get(shot)).toEqual(times.get(hit));
    expect(times.get(shot)).toEqual({ wait: 200, nth: 0 });
    // A shot from an older room, with no time of its own, is timed from the batch as before.
    expect(timeShots([untimed], shooters, "me", loose + 200, loose + 200, 400, new Map()).get(untimed)).toEqual({ wait: 400, nth: 0 });
  });

  test("the room lands a hit up to its lead before the drawn loose, never after it", () => {
    expect(looseAt(null, 4000)).toBe(4000);
    expect(looseAt(4200, 4000)).toBe(4200);
    expect(looseAt(3900, 4000)).toBe(4000);
    expect(looseAt(4000 + MAX_LEAD_MS + 500, 4000)).toBe(4000 + MAX_LEAD_MS);
  });

  test("each arrow waits for its loose on the playout clock; your own arrows and sword hits wait for nothing", () => {
    const volleys: Volleys = new Map();
    const lead = 180;
    const castAt = 10_000;
    const [first, second] = JOB_SKILL_TABLE.doubleshot.hitsAtMs;
    const shot = (at: number, by = "you"): FieldEvent => ({ kind: "hit", monster: 1, by, damage: 5, x: 3, z: 0, at, from: { x: 0, z: 0 }, skill: "doubleshot" });
    const one = shot(castAt + first - lead);
    const two = shot(castAt + second - lead);
    const mine = shot(castAt + first, "me");
    const sword: FieldEvent = { kind: "hit", monster: 1, by: "you", damage: 5, x: 3, z: 0, at: castAt };
    const shooters = [archer(null, { skill: "doubleshot", at: castAt }), { id: "me", job: "archer" as const, swingAt: null, cast: null }];
    const behind = 150;
    const early = timeShots([one, sword, mine], shooters, "me", castAt + first, castAt + first - lead + 20, behind, volleys);
    expect(early.get(one)).toEqual({ wait: lead - 20 + behind, nth: 0 });
    expect(early.has(sword)).toBe(false);
    expect(early.get(mine)).toEqual({ wait: 0, nth: 0 });
    const late = timeShots([two], shooters, "me", castAt + second, castAt + second - lead + 20, behind, volleys);
    expect(late.get(two)).toEqual({ wait: lead - 20 + behind, nth: 1 });
  });

  test("your own skill arrows wait for your bow's loose on this phone, at most the lead; your basic arrows don't", () => {
    const volleys: Volleys = new Map();
    const [first, second] = JOB_SKILL_TABLE.doubleshot.hitsAtMs;
    const roomCast = 10_000;
    const myCast = { skill: "doubleshot" as const, at: 10_200, heading: 0 };
    const shot = (at: number): FieldEvent => ({ kind: "hit", monster: 1, by: "me", damage: 5, x: 3, z: 0, at, from: { x: 0, z: 0 }, skill: "doubleshot" });
    const shooters = [{ id: "me", job: "archer" as const, swingAt: null, cast: { skill: "doubleshot" as const, at: roomCast, heading: 0 } }];
    const one = shot(roomCast + first);
    const two = shot(roomCast + second);
    const arrived = myCast.at + first - 120;
    expect(timeShots([one], shooters, "me", roomCast + first, arrived, 150, volleys, myCast).get(one)).toEqual({ wait: 120, nth: 0 });
    expect(timeShots([two], shooters, "me", roomCast + second, myCast.at + second + 40, 150, volleys, myCast).get(two)).toEqual({ wait: 0, nth: 1 });
    const far = shot(roomCast + first);
    expect(timeShots([far], shooters, "me", roomCast + first, myCast.at - 2000, 150, new Map(), myCast).get(far)?.wait).toBe(MAX_LEAD_MS);
    const basic: FieldEvent = { kind: "miss", fighter: "me", from: { x: 0, z: 0 }, to: { x: 0, z: 6.5 } };
    expect(timeShots([basic], [{ id: "me", job: "archer" as const, swingAt: 9000, cast: null }], "me", 9500, 9000, 150, new Map(), myCast).get(basic)?.wait).toBe(0);
  });

  test("a basic arrow with no target and a skill's arrow with none fly on the message's stamp; an unknown shooter's waits only for the playout", () => {
    const volleys: Volleys = new Map();
    const miss: FieldEvent = { kind: "miss", fighter: "you", from: { x: 0, z: 0 }, to: { x: 0, z: 6.5 } };
    const swing: FieldEvent = { kind: "miss", fighter: "you" };
    const loosed: FieldEvent = { kind: "shot", fighter: "gone", skill: "rollshot", from: { x: 0, z: 0 }, to: { x: 0, z: 6.5 } };
    const stamp = 20_000;
    const timed = timeShots([miss, swing, loosed, { kind: "hurt", fighter: "me", damage: 3 }], [archer(stamp - hitAtMs("archer") + 100)], "me", stamp, stamp, 100, volleys);
    expect(timed.get(miss)).toEqual({ wait: 200, nth: 0 });
    expect(timed.has(swing)).toBe(false);
    expect(timed.get(loosed)).toEqual({ wait: 100, nth: 0 });
  });

  test("Twin Claw's second claw is numbered so it crosses the first, and a new cast starts the count again", () => {
    const volleys: Volleys = new Map();
    const mage = (at: number) => [{ id: "me", job: "mage" as const, swingAt: null, cast: { skill: "twinclaw" as const, at, heading: 0 } }];
    const claw = (at: number): FieldEvent => ({ kind: "hit", monster: 1, by: "me", damage: 5, x: 3, z: 0, at, from: { x: 0, z: 0 }, skill: "twinclaw" });
    const a = claw(1200);
    const b = claw(1420);
    const c = claw(9200);
    expect(timeShots([a, b], mage(1000), "me", 1420, 1420, 0, volleys).get(b)).toEqual({ wait: 0, nth: 1 });
    expect(timeShots([c], mage(9000), "me", 9200, 9200, 0, volleys).get(c)).toEqual({ wait: 0, nth: 0 });
  });
});
