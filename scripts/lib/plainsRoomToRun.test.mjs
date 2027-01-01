import { beforeAll, describe, expect, test } from "vitest";
import { ALL_ROUND, EAST, hasRoom, nearestRoom, runEnd } from "./plainsRoomToRun.mjs";
import { plainsGround } from "./plainsWalkToGate.mjs";

const TRAMPLE = 4.33;
const BY_THE_HEDGE = { x: -3, z: 11.1 };
const length = (from, to) => Math.hypot(to.x - from.x, to.z - from.z);

describe("room for a run on a curved map", () => {
  let rules;
  beforeAll(async () => {
    rules = await plainsGround();
  });

  test("a run that slides along The Plains 1's bottom hedge ends nearer, as plains-warrior-upgrades read on #1308's CI", () => {
    const end = runEnd(rules, "plains1", BY_THE_HEDGE, EAST, TRAMPLE);
    expect(length(BY_THE_HEDGE, end)).toBeLessThan(TRAMPLE - 0.2);
    expect(hasRoom(rules, "plains1", BY_THE_HEDGE, TRAMPLE, [EAST])).toBe(false);
  });

  test("where the check walks to, the run is its full length from every spot a bump can knock the Warrior to", () => {
    const spot = nearestRoom(rules, "plains1", BY_THE_HEDGE, TRAMPLE, [EAST]);
    expect(length(BY_THE_HEDGE, spot)).toBeLessThan(3);
    for (const way of ALL_ROUND) {
      const from = runEnd(rules, "plains1", spot, way, 1);
      expect(length(from, runEnd(rules, "plains1", from, EAST, TRAMPLE))).toBeCloseTo(TRAMPLE, 1);
    }
  });

  test("an Archer's roll and a Rogue's sidestep find room every way round on The Plains 1", () => {
    for (const units of [2.5, 1.8]) expect(nearestRoom(rules, "plains1", rules.PLAINS.plains1.start, units, ALL_ROUND)).not.toBeNull();
  });

  test("nowhere has room for a run longer than the map", () => {
    expect(nearestRoom(rules, "plains1", BY_THE_HEDGE, 60, ALL_ROUND)).toBeNull();
  });
});
