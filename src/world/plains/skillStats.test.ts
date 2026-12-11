import { describe, expect, test } from "vitest";
import { JOB_SKILL_IDS, JOB_SKILL_MAX, jobRadius, jobReach, jobSkillNumbers } from "../../../shared/plainsJobs";
import { SKILL_IDS, SKILL_MAX, skillNumbers } from "../../../shared/plainsSkills";
import { basicStats, classStats, isRanged, statChanges, statLabel, statsOf, STAT_ICONS, STAT_NAMES, STAT_TAGS, type StatKind } from "./skillStats";
import { SKILL_ICONS } from "./skillIcons";
import { BASIC_TAGLINES, SKILL_TAGLINES } from "./skillTaglines";

const SAID: readonly StatKind[] = ["damage", "cooldown", "heal", "healOthers", "guard", "safe"];
const numbersIn = (text: string) => (text.match(/\d+(\.\d+)?/g) ?? []).map(Number);

describe("the Skills card's stat chips", () => {
  test("every damage, cooldown, heal and guard number is one the shared numbers line already says, so the chips can't drift from the rules", () => {
    for (const id of SKILL_IDS)
      for (let rank = 1; rank <= SKILL_MAX; rank++) {
        const line = numbersIn(skillNumbers(id, rank));
        const chips = statsOf(id, rank).filter((stat) => SAID.includes(stat.kind)).flatMap((stat) => numbersIn(stat.value));
        for (const n of chips) expect(line, `${id} rank ${rank}`).toContain(n);
      }
    for (const id of JOB_SKILL_IDS)
      for (let rank = 1; rank <= JOB_SKILL_MAX; rank++) {
        const line = numbersIn(jobSkillNumbers(id, rank));
        const chips = statsOf(id, rank).filter((stat) => SAID.includes(stat.kind)).flatMap((stat) => numbersIn(stat.value));
        for (const n of chips) expect(line, `${id} rank ${rank}: ${jobSkillNumbers(id, rank)}`).toContain(n);
      }
  });

  test("reach, area and distance chips come from the shared getters at that rank", () => {
    expect(statsOf("arrowrain", 10)).toContainEqual({ kind: "area", value: jobRadius("arrowrain", 10).toFixed(1) });
    expect(statsOf("cleave", 10)).toContainEqual({ kind: "reach", value: jobReach("cleave", 10).toFixed(1) });
    expect(statsOf("blink", 2)).toContainEqual({ kind: "distance", value: "3.6" });
  });

  test("the beginner skills read as their table says", () => {
    expect(statsOf("heavy", 1)).toEqual([{ kind: "damage", value: "120%" }, { kind: "cooldown", value: "10.4s" }]);
    expect(statsOf("dash", 3)).toEqual([{ kind: "distance", value: "2.5" }, { kind: "cooldown", value: "7.8s" }]);
    expect(statsOf("pierce", 2).map((stat) => stat.kind)).toEqual(["damage", "distance", "cooldown"]);
  });

  test("class skills show hits, areas, heals and guards in one chip each", () => {
    expect(statsOf("twinclaw", 1)[0]).toEqual({ kind: "damage", value: "2×100%" });
    expect(statsOf("arrowrain", 1)[0]).toEqual({ kind: "damage", value: "6×40%" });
    expect(statsOf("groupheal", 1).slice(0, 2)).toEqual([{ kind: "heal", value: "+25" }, { kind: "healOthers", value: "+50" }]);
    expect(statsOf("ironwall", 1)[0]).toEqual({ kind: "guard", value: "-30% 6s" });
    expect(statsOf("dodge", 1)[0]).toEqual({ kind: "safe", value: "0.4s" });
    expect(statsOf("cleave", 1).map((stat) => stat.kind)).toEqual(["damage", "reach", "cooldown"]);
    expect(statsOf("rush", 1).map((stat) => stat.kind)).toEqual(["damage", "stun", "distance", "cooldown"]);
    expect(statsOf("rush", 1)[1]).toEqual({ kind: "stun", value: "1.5s" });
    expect(statsOf("rush", 10)[1]).toEqual({ kind: "stun", value: "2s" });
    expect(statsOf("blink", 1).map((stat) => stat.kind)).toEqual(["distance", "cooldown"]);
    expect(statsOf("fanofknives", 1).map((stat) => stat.kind)).toEqual(["damage", "area", "cooldown"]);
    expect(statsOf("rollshot", 1).map((stat) => stat.kind)).toEqual(["damage", "reach", "cooldown"]);
  });

  test("the Archer's upgrades show what they add: a third arrow, the hit behind, the pin, the fan, a wider storm, the star", () => {
    expect(statsOf("tripleshot", 1)).toEqual([{ kind: "damage", value: "3×110%" }, { kind: "reach", value: "5.5" }, { kind: "cooldown", value: "6s" }]);
    expect(statsOf("tripleshot", 10)).toContainEqual({ kind: "cooldown", value: "5.1s" });
    expect(statsOf("piercingarrow", 1).slice(0, 2)).toEqual([{ kind: "damage", value: "280%" }, { kind: "behind", value: "110%" }]);
    expect(statLabel({ kind: "behind", value: "110%" })).toBe("damage to monsters behind it 110%");
    expect(statsOf("pinningshot", 1).slice(0, 2)).toEqual([{ kind: "damage", value: "140%" }, { kind: "pin", value: "1.5s" }]);
    expect(statsOf("pinningshot", 10)).toContainEqual({ kind: "pin", value: "3s" });
    expect(statsOf("scattershot", 1)[0]).toEqual({ kind: "damage", value: "130% ×3" });
    expect(statsOf("arrowstorm", 1)).toContainEqual({ kind: "area", value: "2.4" });
    expect(statsOf("fallingstar", 1).slice(0, 2)).toEqual([{ kind: "damage", value: "400%" }, { kind: "area", value: "1.6" }]);
    expect(statLabel({ kind: "pin", value: "1.5s" })).toBe("pinned for 1.5s");
  });

  test("the Mage's second upgrades show what they add: a wormhole, a burst, a heal a second, a shield", () => {
    expect(statsOf("warp", 1)).toEqual([{ kind: "distance", value: "5.0" }, { kind: "damage", value: "6×10%" }, { kind: "area", value: "1.6" }, { kind: "cooldown", value: "6.9s" }]);
    expect(statsOf("warp", 10).slice(0, 3)).toEqual([{ kind: "distance", value: "5.5" }, { kind: "damage", value: "6×20%" }, { kind: "area", value: "2.2" }]);
    expect(statsOf("novastep", 1)).toEqual([{ kind: "distance", value: "5.0" }, { kind: "damage", value: "150%" }, { kind: "area", value: "1.5" }, { kind: "safe", value: "0.4s" }, { kind: "cooldown", value: "6.9s" }]);
    expect(statsOf("novastep", 10)).toContainEqual({ kind: "safe", value: "0.7s" });
    expect(statsOf("sanctuary", 1)).toEqual([{ kind: "heal", value: "+12/s" }, { kind: "healOthers", value: "+24/s" }, { kind: "lasts", value: "6s" }, { kind: "area", value: "3.4" }, { kind: "reach", value: "4.5" }, { kind: "cooldown", value: "13.7s" }]);
    expect(statsOf("guardianlight", 1)).toEqual([{ kind: "heal", value: "+56" }, { kind: "healOthers", value: "+112" }, { kind: "shield", value: "20 5s" }, { kind: "area", value: "3.4" }, { kind: "cooldown", value: "13.7s" }]);
    expect(statsOf("guardianlight", 10)).toContainEqual({ kind: "shield", value: "50 5s" });
    expect(statLabel({ kind: "shield", value: "20 5s" })).toBe("shield 20 5s");
    expect(statLabel({ kind: "lasts", value: "6s" })).toBe("lasts 6s");
  });

  test("a basic attack shows its reach and crits, the Rogue's stab its crits alone", () => {
    expect(basicStats("warrior")).toEqual([{ kind: "damage", value: "150%" }, { kind: "reach", value: "2.0" }, { kind: "crit", value: "5% ×1.5" }, { kind: "speed", value: "1.1s" }]);
    expect(basicStats("archer")).toEqual([{ kind: "damage", value: "115%" }, { kind: "reach", value: "5.5" }, { kind: "crit", value: "7% ×1.5" }, { kind: "speed", value: "1.5s" }]);
    expect(basicStats("rogue")).toEqual([{ kind: "damage", value: "100%" }, { kind: "crit", value: "15% ×1.5" }, { kind: "speed", value: "0.6s" }]);
    expect(classStats("warrior")).toEqual([{ kind: "hp", value: "125%" }]);
    expect(isRanged("archer")).toBe(true);
    expect(isRanged("rogue")).toBe(false);
  });

  test("the change chips pair now with next, show only next before learning and only now at max", () => {
    expect(statChanges("heavy", 0, SKILL_MAX)).toEqual([{ kind: "damage", now: null, next: "120%" }, { kind: "cooldown", now: null, next: "10.4s" }]);
    expect(statChanges("heavy", 1, SKILL_MAX)).toEqual([{ kind: "damage", now: "120%", next: "130%" }, { kind: "cooldown", now: "10.4s", next: "9.1s" }]);
    expect(statChanges("heavy", SKILL_MAX, SKILL_MAX).every((change) => change.next === null && change.now !== null)).toBe(true);
    expect(statLabel({ kind: "cooldown", value: "9.1s" })).toBe("cooldown 9.1s");
  });

  test("every skill and stat has an icon, a tag, a name and a tagline", () => {
    for (const id of [...SKILL_IDS, ...JOB_SKILL_IDS]) {
      expect(SKILL_ICONS[id]).toBeTruthy();
      expect(SKILL_TAGLINES[id].length).toBeLessThanOrEqual(34);
    }
    for (const line of Object.values(BASIC_TAGLINES)) expect(line.length).toBeLessThanOrEqual(34);
    for (const kind of Object.keys(STAT_ICONS) as (keyof typeof STAT_ICONS)[]) {
      expect(STAT_TAGS[kind]).toBeTruthy();
      expect(STAT_NAMES[kind]).toBeTruthy();
    }
  });
});
