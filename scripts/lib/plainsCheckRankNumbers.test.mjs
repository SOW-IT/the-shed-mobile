// The Plains web checks copy rank-dependent numbers (a heal, a circle's size, the points a class can spend) into
// constants, since a check is plain JavaScript and can't import shared/*.ts. When class skills went to rank 5 (#994)
// six checks kept the old ranks' numbers, and only Verify web found them, a shard at a time. This test runs in `ci`
// and reads each constant from its check's source, against the same functions the room and the Skills window use, at
// the rank the seed gives the check's fighters.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { guardianLight, healCircle, jobCooldownOf, jobDistance, jobPoints, jobPointsToSpend, jobRadius, jobReach, pathReset, sanctuaryCircle } from "../../shared/plainsJobs";
import { MAX_LEVEL } from "../../shared/plains";
import { bulkRows, LAYER3_CLAWS, person, UPGRADE_WARPER } from "./sweepSeedData.mjs";

const sourceOf = (check) => readFileSync(new URL(`../verify/checks/${check}.web.mjs`, import.meta.url), "utf8");
/** A top-level `const NAME = <number>;` in a check. */
const constOf = (check, name) => {
  const found = new RegExp(`^const ${name} = ([\\d._]+);`, "m").exec(sourceOf(check));
  if (!found) throw new Error(`${check}: no "const ${name} = <number>;"`);
  return Number(found[1].replaceAll("_", ""));
};
/** Drawn sizes are compared within 0.05 in the checks: the constant must be within 0.01 of the real one. */
const near = (shown, real) => expect(Math.abs(shown - real)).toBeLessThan(0.01);

// The rank the upgrade checks' fighters hold what they took at (the seed test pins every one of them to it).
const UPGRADE_RANK = bulkRows({ now: 0, year: 2027 })
  .plainsProfiles.find((row) => row.email === person(UPGRADE_WARPER).email)
  .classRanks.find((entry) => entry.id === "warp").level;

describe("the Plains checks' rank-dependent numbers", () => {
  test("the upgrade checks' fighters are at a rank below the top", () => {
    expect(UPGRADE_RANK).toBeGreaterThanOrEqual(1);
    expect(UPGRADE_RANK).toBeLessThan(5);
  });

  test("plains-mage-layer3: what Wilfred asks the Claw Mage to switch Claw Barrage, and Triple Claw with it", () => {
    const ranks = bulkRows({ now: 0, year: 2027 }).plainsProfiles.find((row) => row.email === person(LAYER3_CLAWS[0]).email).classRanks;
    expect(constOf("plains-mage-layer3", "LAYER3_PRICE")).toBe(pathReset(ranks, "clawbarrage").coins);
    expect(constOf("plains-mage-layer3", "UPGRADE_PRICE")).toBe(pathReset(ranks, "tripleclaw").coins);
  });

  test("plains-group-heal: Group Heal's rank 1, held to full", () => {
    expect(constOf("plains-group-heal", "SELF_HEAL")).toBe(healCircle(1, Infinity).amount);
    expect(constOf("plains-group-heal", "OTHERS_HEAL")).toBe(healCircle(1, Infinity).others);
  });

  test("plains-top-gear: the cap's class points, and what a class with nothing learned can spend", () => {
    expect(constOf("plains-top-gear", "CAP")).toBe(MAX_LEVEL);
    expect(constOf("plains-top-gear", "CAP_POINTS")).toBe(jobPoints(MAX_LEVEL));
    expect(constOf("plains-top-gear", "TO_SPEND")).toBe(jobPointsToSpend(MAX_LEVEL, "mage", []));
  });

  test("plains-mage-upgrades: Warp's and Nova Step's distance, Guardian Light's and Sanctuary's heal", () => {
    near(constOf("plains-mage-upgrades", "BLINK_UNITS"), jobDistance("warp", UPGRADE_RANK));
    near(constOf("plains-mage-upgrades", "BLINK_UNITS"), jobDistance("novastep", UPGRADE_RANK));
    expect(constOf("plains-mage-upgrades", "LIGHT_HEAL")).toBe(guardianLight(UPGRADE_RANK).amount);
    expect(constOf("plains-mage-upgrades", "SANCTUARY_HEAL")).toBe(sanctuaryCircle(UPGRADE_RANK).amount);
  });

  test("plains-archer-upgrades: Arrow Storm's circle, and Arrow Rain's at the top for scale", () => {
    near(constOf("plains-archer-upgrades", "STORM_UNITS"), jobRadius("arrowstorm", UPGRADE_RANK));
    near(constOf("plains-archer-upgrades", "RAIN_UNITS"), jobRadius("arrowrain", 5));
    near(constOf("plains-archer-upgrades", "ROLL_UNITS"), jobDistance("rollshot", UPGRADE_RANK));
  });

  test("plains-rogue-upgrades: Blade Storm's circle, Dagger Volley's reach, and a wait longer than Triple Stab's cooldown", () => {
    near(constOf("plains-rogue-upgrades", "STORM_UNITS"), jobRadius("bladestorm", UPGRADE_RANK));
    near(constOf("plains-rogue-upgrades", "VOLLEY_UNITS"), jobReach("daggervolley", UPGRADE_RANK));
    expect(constOf("plains-rogue-upgrades", "TRIPLE_STAB_COOLDOWN_MS")).toBeGreaterThan(jobCooldownOf("triplestab", UPGRADE_RANK));
  });

  test("plains-warrior-upgrades: Crushing Blow's reach, Whirlwind's and War Cry's circles, Trample's run", () => {
    near(constOf("plains-warrior-upgrades", "CRUSH_UNITS"), jobReach("crushingblow", UPGRADE_RANK));
    near(constOf("plains-warrior-upgrades", "WHIRL_UNITS"), jobRadius("whirlwind", UPGRADE_RANK));
    near(constOf("plains-warrior-upgrades", "CRY_UNITS"), jobRadius("warcry", UPGRADE_RANK));
    near(constOf("plains-warrior-upgrades", "TRAMPLE_UNITS"), jobDistance("trample", UPGRADE_RANK));
  });
});
