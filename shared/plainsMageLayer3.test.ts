// The Mage's layer 3 (docs/plains/plans/skills-layer3.md, section 3; PR 3 of the skills rework): one skill under each
// upgrade, opened at that upgrade's rank 5, in its place on the ring. The room's messages to older phones are in
// plainsRoom.test.ts ("the sixth round of upgrades"); path switching at Wilfred in convex/plainsPaths.test.ts.
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, jobSkillRoll, maxHp, newField, newFighter, shieldLeft, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import {
  atRank,
  castAs,
  classLearnedOf,
  guardianLight,
  isLayer3,
  jobCooldownOf,
  jobDamageShare,
  jobPointsToSpend,
  jobSkillNumbers,
  jobSkillRow,
  JOB_SKILL_MAX,
  jobSlotsOf,
  knownBefore,
  pyroblastBurn,
  sanctuaryCircle,
  shockDazeMsOf,
  skillLineDps,
  sustainedDps,
  UPGRADE_SET,
  upgradeFrom,
  upgradesOf,
  upgradeState,
  wormhole,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const LAYER3 = ["clawbarrage", "pyroblast", "singularity", "shockstep", "hallowedground", "lifeward"] as const;
type Layer3 = (typeof LAYER3)[number];
const UPGRADE_OF: Record<Layer3, JobSkillId> = { clawbarrage: "tripleclaw", pyroblast: "fireball", singularity: "warp", shockstep: "novastep", hallowedground: "sanctuary", lifeward: "guardianlight" };
/** The class skill, its upgrade at rank 5, and the layer 3 at `level`. */
const taking = (id: Layer3, level = 1): LearnedJobSkills => {
  const upgrade = UPGRADE_OF[id];
  return [{ id: upgradeFrom(upgrade) ?? upgrade, level: JOB_SKILL_MAX }, { id: upgrade, level: JOB_SKILL_MAX }, { id, level }];
};

const mage = (learned: LearnedJobSkills, level = 30) => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "mage", learned));
  return field;
};
const friend = (field: Field, id: string, at: { x: number; z: number }, hp: number, level = 30) => {
  addFighter(field, newFighter(id, { level, exp: 0 }, at, T0));
  field.fighters[id].hp = hp;
  return field.fighters[id];
};
const monsters = (field: Field, spots: { x: number; z: number }[], kind: MonsterKind = "slime", patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 50_000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};
const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
const press = (field: Field, skill: JobSkillId) => askCast(field, "me", skill, "cast", null);

describe("the Mage's layer 3 in the tree", () => {
  test("one under each upgrade, in the sixth round; the Rogue and the Warrior have none yet", () => {
    for (const id of LAYER3) {
      expect(upgradeFrom(id), id).toBe(UPGRADE_OF[id]);
      expect(upgradesOf(UPGRADE_OF[id]), id).toEqual([id]);
      expect(isLayer3(id), id).toBe(true);
      expect(isLayer3(UPGRADE_OF[id]), id).toBe(false);
      expect(jobSkillRow(id).set, id).toBe(6);
    }
    expect(UPGRADE_SET).toBeGreaterThanOrEqual(6);
    for (const upgrade of ["triplestab", "crushingblow"] as const) expect(upgradesOf(upgrade), upgrade).toEqual([]);
  });

  test("the plan's numbers, rank 1 to rank 5, before the 10% each carries from its upgrade's rank 5", () => {
    const at = (id: Layer3, key: "damage" | "burn" | "splash" | "radius" | "collapse" | "dazeMs" | "heal" | "shield" | "wardMs" | "wardHeal", rank: number) => atRank(jobSkillRow(id)[key], rank);
    const both = (id: Layer3, key: Parameters<typeof at>[1]) => [at(id, key, 1), at(id, key, 5)];
    expect(both("clawbarrage", "damage")).toEqual([1.22, 1.3]);
    expect([both("pyroblast", "damage"), both("pyroblast", "burn"), both("pyroblast", "splash"), both("pyroblast", "radius")]).toEqual([[4.4, 4.8], [0.15, 0.2], [2.6, 2.8], [2.2, 2.4]]);
    expect([both("singularity", "damage"), both("singularity", "collapse"), both("singularity", "radius"), jobSkillRow("singularity").pulses, jobSkillRow("singularity").pull]).toEqual([[0.2, 0.22], [0.6, 1], [2.4, 2.4], 7, 0.8]);
    expect([both("shockstep", "damage"), both("shockstep", "radius"), both("shockstep", "dazeMs")]).toEqual([[2.6, 3], [2.2, 2.6], [1200, 2000]]);
    expect([both("hallowedground", "heal"), both("hallowedground", "radius"), both("hallowedground", "burn")]).toEqual([[28, 36], [5, 6], [0.15, 0.25]]);
    expect([both("lifeward", "heal"), both("lifeward", "shield"), both("lifeward", "wardMs"), both("lifeward", "wardHeal")]).toEqual([[100, 120], [60, 90], [8000, 12000], [0.2, 0.35]]);
    // Cooldowns as the plan writes them (with `longerCooldown`), before the 10% shorter: Claw Barrage's 5.1 s to 4.9 s,
    // the rest their upgrade's.
    expect([jobCooldownOf("clawbarrage", 1), jobCooldownOf("clawbarrage", 5)]).toEqual([4600, 4400]);
    for (const id of ["pyroblast", "singularity", "shockstep", "hallowedground", "lifeward"] as const) expect(jobCooldownOf(id, 1), id).toBe(jobCooldownOf(UPGRADE_OF[id], 5));
  });

  test("the Skills window's lines", () => {
    expect(jobSkillNumbers("clawbarrage", 1)).toBe("4 x 134% damage, 4.5 units away, 4.6 s cooldown");
    expect(jobSkillNumbers("pyroblast", 5)).toBe("528% damage and 3 x 22% burning, 308% to others within 2.4 units, 4.5 units away, 4.9 s cooldown");
    expect(jobSkillNumbers("singularity", 1)).toBe("5.1 units, a wormhole of 7 pulses of 22% damage in 2.4 units, then a collapse of 66%, 6.2 s cooldown");
    expect(jobSkillNumbers("shockstep", 5)).toBe("5.5 units, 330% damage in 2.6 units where you land, stunned 2 s, 0.7 s untouchable, 6.2 s cooldown");
    expect(jobSkillNumbers("hallowedground", 1)).toBe("Heals you 31 HP and others 62 HP a second for 6 s in 5.0 units, and burns monsters for 17% damage a second, up to 4.5 units away, 12.3 s cooldown");
    expect(jobSkillNumbers("lifeward", 5)).toBe("Heals you 132 HP and others 264 HP in 3.4 units, with a 99 HP shield for 6 s; for 12 s a hit that would fell them leaves 1 HP and heals 39%, 12.3 s cooldown");
  });

  test("a layer 3 is locked until its upgrade is at rank 5, closed under the upgrade not chosen, and takes the ring from its upgrade", () => {
    const halfway: LearnedJobSkills = [{ id: "twinclaw", level: 5 }, { id: "fireball", level: 4 }];
    expect(upgradeState(halfway, "pyroblast")).toBe("locked");
    expect(upgradeState(halfway, "clawbarrage")).toBe("closed");
    const open: LearnedJobSkills = [{ id: "twinclaw", level: 5 }, { id: "fireball", level: 5 }];
    expect(upgradeState(open, "pyroblast")).toBe("open");
    expect(jobSlotsOf(open)).toEqual(["fireball"]);
    const taken = [...open, { id: "pyroblast", level: 1 }];
    expect(upgradeState(taken, "pyroblast")).toBe("taken");
    expect(jobSlotsOf(taken)).toEqual(["pyroblast"]);
    // A press of the class skill, or of the upgrade (an older phone's), casts the layer 3.
    expect(castAs({ jobSkills: taken }, "twinclaw")).toBe("pyroblast");
    expect(castAs({ jobSkills: taken }, "fireball")).toBe("pyroblast");
  });

  test("a layer 3 counts only while its upgrade is taken and at rank 5, whichever order it was saved in", () => {
    const ranks = [{ id: "pyroblast", level: 2 }, { id: "fireball", level: 5 }, { id: "twinclaw", level: 5 }];
    expect(classLearnedOf(undefined, undefined, "mage", ranks)).toEqual([{ id: "twinclaw", level: 5 }, { id: "fireball", level: 5 }, { id: "pyroblast", level: 2 }]);
    expect(classLearnedOf(undefined, undefined, "mage", [{ id: "twinclaw", level: 5 }, { id: "fireball", level: 4 }, { id: "pyroblast", level: 2 }])).toEqual([{ id: "twinclaw", level: 5 }, { id: "fireball", level: 4 }]);
    // Under the other upgrade it is dropped: one path a skill.
    expect(classLearnedOf(undefined, undefined, "mage", [{ id: "twinclaw", level: 5 }, { id: "tripleclaw", level: 5 }, { id: "pyroblast", level: 2 }])).toEqual([{ id: "twinclaw", level: 5 }, { id: "tripleclaw", level: 5 }]);
  });

  test("a Mage can spend 45 points now, a whole path under each skill, as an Archer can; the Rogue and the Warrior still 30", () => {
    expect(jobPointsToSpend(75, "mage", [])).toBe(45);
    expect(jobPointsToSpend(75, "archer", [])).toBe(45);
    expect(jobPointsToSpend(75, "rogue", [])).toBe(30);
    const twoLayers: LearnedJobSkills = [...taking("pyroblast", 5), ...taking("singularity", 5)];
    expect(jobPointsToSpend(75, "mage", twoLayers)).toBe(15);
  });

  test("older phones know a layer 3 by its upgrade, and by its skill when they can't draw the upgrade either", () => {
    expect(LAYER3.map((id) => knownBefore(id, 5))).toEqual(["tripleclaw", "fireball", "warp", "novastep", "sanctuary", "guardianlight"]);
    expect(LAYER3.map((id) => knownBefore(id, 1))).toEqual(["tripleclaw", "fireball", "blink", "blink", "groupheal", "groupheal"]);
    expect(LAYER3.map((id) => knownBefore(id, 0))).toEqual(["twinclaw", "twinclaw", "blink", "blink", "groupheal", "groupheal"]);
    for (const id of LAYER3) expect(knownBefore(id, 6), id).toBe(id);
  });
});

describe("each rank 1 beats its upgrade at rank 5 (the plan, section 5)", () => {
  test("in one cast", () => {
    const once = (id: JobSkillId, rank: number) => skillLineDps("mage", id, rank).dps * jobCooldownOf(id, rank);
    for (const id of ["clawbarrage", "pyroblast", "singularity", "shockstep"] as const) expect(once(id, 1), id).toBeGreaterThan(once(UPGRADE_OF[id], JOB_SKILL_MAX));
    expect(sanctuaryCircle(1, "hallowedground").amount).toBeGreaterThan(sanctuaryCircle(JOB_SKILL_MAX).amount);
    const ward = guardianLight(1, "lifeward");
    const light = guardianLight(JOB_SKILL_MAX);
    expect([ward.amount > light.amount, ward.shield > light.shield, ward.shieldMs > light.shieldMs]).toEqual([true, true, true]);
  });

  test("over a fight: the Mage's whole build, every skill at rank 5, with the layer 3 at rank 1 in place of its upgrade", () => {
    for (const id of ["clawbarrage", "pyroblast", "singularity", "shockstep"] as const) {
      const upgrade = UPGRADE_OF[id];
      expect(sustainedDps("mage", JOB_SKILL_MAX, { id, rank: 1 }), id).toBeGreaterThan(sustainedDps("mage", JOB_SKILL_MAX, { id: upgrade, rank: JOB_SKILL_MAX }));
    }
  });
});

describe("casting them", () => {
  test("Claw Barrage: four claws at the locked or closest monster, 220 ms apart", () => {
    const field = mage(taking("clawbarrage"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "twinclaw");
    const hits = ofKind(run(field, 1000), "hit").map((hit) => hit.damage);
    // Each claw's roll reads the slime's HP as the claws before it left it.
    const rolls = hits.map((_, n) => jobSkillRoll(field.fighters.me, { ...slime, hp: 50_000 - hits.slice(0, n).reduce((sum, d) => sum + d, 0) }, "clawbarrage", 1, n + 1));
    expect(hits).toHaveLength(4);
    expect(hits).toEqual(rolls);
    expect(field.fighters.me.readyAt.clawbarrage).toBeGreaterThan(field.now);
    expect(jobDamageShare("clawbarrage", 1)).toBe(1.342);
  });

  test("Pyroblast: a Fireball's burst, then the monster it hit burns three times, a second apart, without being knocked back", () => {
    const field = mage(taking("pyroblast"));
    const [target, near, far] = monsters(field, [{ x: 0, z: 3 }, { x: 1.5, z: 3 }, { x: 3, z: 3 }]);
    press(field, "pyroblast");
    const first = ofKind(run(field, 600), "hit");
    expect(first.map((hit) => hit.monster).sort()).toEqual([target.id, near.id]);
    expect(first.find((hit) => hit.monster === target.id)).toMatchObject({ skill: "pyroblast", burst: 2.2 });
    expect(far.hp).toBe(50_000);
    const burn = pyroblastBurn(1);
    expect(burn).toEqual({ share: 0.165, ticks: 3, everyMs: 1000 });
    const ticks: FieldEvent[] = [];
    for (let n = 0; n < 4; n++) {
      target.push = null;
      const events = run(field, 1000);
      ticks.push(...ofKind(events, "hit"));
      const pushed = target.push as { left: number } | null;
      expect(pushed === null || pushed.left === 0, `tick ${n}`).toBe(true);
    }
    expect(ticks.map((hit) => (hit.kind === "hit" ? [hit.monster, hit.skill, hit.burn] : null))).toEqual([[target.id, "pyroblast", true], [target.id, "pyroblast", true], [target.id, "pyroblast", true]]);
    expect(field.fighters.me.burning).toBeNull();
  });

  test("the burn stops with its monster, and with the Mage", () => {
    const field = mage(taking("pyroblast"));
    const [target] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "pyroblast");
    run(field, 600);
    field.monsters = [];
    expect(ofKind(run(field, 3500), "hit")).toEqual([]);
    expect(field.fighters.me.burning).toBeNull();
    const again = mage(taking("pyroblast"));
    monsters(again, [{ x: 0, z: 3 }]);
    press(again, "pyroblast");
    run(again, 600);
    again.fighters.me.hp = 1;
    monsters(again, [{ x: 0, z: 0.3 }, { x: 0, z: 3 }], "bull", { nextMoveAt: Infinity });
    run(again, 200);
    expect(again.fighters.me.dead).toBe(true);
    expect(again.fighters.me.burning).toBeNull();
    expect(target.id).toBe(100);
  });

  test("Singularity: seven pulses that drag 0.8 units, then a collapse that knocks outwards", () => {
    const field = mage(taking("singularity"));
    const [on] = monsters(field, [{ x: 1.5, z: 0 }]);
    press(field, "singularity");
    const hole = wormhole(1, "singularity");
    expect(hole).toMatchObject({ ticks: 8, radius: 2.4, share: 0.22, pull: 0.8, collapse: 0.66, lastsMs: 3100 });
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "singularity", spot: { x: 0, z: 0 }, size: 2.4, lasts: 3100 }]);
    const pulls: boolean[] = [];
    let collapse: FieldEvent | undefined;
    for (let n = 0; n < 8; n++) {
      const hits = ofKind(run(field, n === 0 ? 300 : 400), "hit");
      expect(hits, `pulse ${n}`).toHaveLength(1);
      pulls.push(hits[0].kind === "hit" && hits[0].pull !== undefined);
      collapse = hits[0];
    }
    // The Mage has blinked 5 units off: the phone is told to push it from the hole, as the room does (Fable on #1013).
    expect(collapse).toMatchObject({ skill: "singularity", pushedFrom: { x: 0, z: 0 } });
    expect(pulls).toEqual([true, true, true, true, true, true, true, false]);
    expect(field.fighters.me.volley).toBeNull();
    expect(on.hp).toBeLessThan(50_000);
  });

  test("Shock Step: Nova Step's burst stuns every monster it hits for 1.2 s at rank 1; a boss takes the hit and isn't stunned", () => {
    const field = mage(taking("shockstep"));
    const [slime] = monsters(field, [{ x: 0.5, z: 5 }]);
    field.monsters.push({ ...slime, id: 200, kind: "giant-snail", x: -0.5, z: 5 });
    press(field, "shockstep");
    run(field, STEP_MS);
    const hits = ofKind(run(field, 100), "hit");
    expect(hits.map((hit) => hit.monster).sort()).toEqual([slime.id, 200]);
    expect((slime.dazedUntil ?? 0) - field.now).toBeGreaterThan(shockDazeMsOf(1) - 200);
    expect(field.monsters.find((m) => m.id === 200)?.dazedUntil).toBeUndefined();
    expect(shockDazeMsOf(5)).toBe(2000);
  });

  test("Hallowed Ground: a 5-unit circle heals you 31 and others 62 each second, and burns the monsters on it", () => {
    const field = mage(taking("hallowedground"));
    const [on, off] = monsters(field, [{ x: 4, z: 0 }, { x: 5.5, z: 0 }]);
    field.fighters.me.hp = 10;
    const mate = friend(field, "mate", { x: -4, z: 0 }, 10, 60);
    askCast(field, "me", "hallowedground", "charge", null);
    run(field, 350);
    askCast(field, "me", "hallowedground", "release", null, false, 350);
    const events = run(field, 6500);
    const heals = ofKind(events, "heal");
    expect(heals.filter((heal) => heal.fighter === "me").map((heal) => heal.healed)).toEqual([31, 31, 31, 31, 31, 31]);
    expect(heals.filter((heal) => heal.fighter === "mate").map((heal) => heal.healed)).toEqual([62, 62, 62, 62, 62, 62]);
    expect(ofKind(events, "hit").filter((hit) => hit.monster === on.id && hit.skill === "hallowedground")).toHaveLength(6);
    expect(off.hp).toBe(50_000);
    expect(mate.hp).toBe(10 + 6 * 62);
  });

  // Fable on #1013: each tick took the sword's 800 ms stun (the row had no `stunMs`), so every monster on the circle stood
  // still 80% of its 6 s, and two Mages could hold a room. A burn only hurts.
  test.each(["hallowedground", "pyroblast"] as const)("%s's burn doesn't stun its monsters", (id) => {
    const field = mage(taking(id));
    const [on] = monsters(field, [{ x: 0, z: 3 }]);
    if (id === "hallowedground") {
      askCast(field, "me", id, "charge", null);
      run(field, 350);
      askCast(field, "me", id, "release", { x: 0, z: 3 }, false, 350);
    } else {
      press(field, id);
      run(field, 600);
    }
    const stunned = on.stunUntil;
    const burns = ofKind(run(field, 6500), "hit").filter((hit) => hit.kind === "hit" && hit.burn === true);
    expect(burns.length).toBe(id === "pyroblast" ? 3 : 6);
    // Pyroblast's own hit stuns for a Mage's ranged 300 ms; none of its burns add to it.
    expect(on.stunUntil).toBe(stunned);
  });

  test("Lifeward: heals and shields like Guardian Light, and a hit that would fell someone it covered leaves them on 1 HP and heals 22%, once", () => {
    const field = mage(taking("lifeward"));
    monsters(field, []);
    const me = field.fighters.me;
    press(field, "lifeward");
    run(field, STEP_MS);
    expect(shieldLeft(me, field.now)).toBe(66);
    expect(me.ward).toMatchObject({ heal: 0.22, by: "me" });
    // A bull's bump on a Mage with 1 HP and no shield.
    me.shield = null;
    me.hp = 1;
    monsters(field, [{ x: 0, z: 0.3 }], "bull", { nextMoveAt: Infinity });
    const events = run(field, STEP_MS);
    const top = maxHp(me.level, me.job);
    expect(me.dead).toBe(false);
    expect(me.hp).toBe(1 + Math.round(top * 0.22));
    expect(ofKind(events, "heal")).toMatchObject([{ fighter: "me", saved: true, healed: 1 + Math.round(top * 0.22) }]);
    expect(me.ward).toBeNull();
  });

  test("a save's heal is the Mage's who cast the ward, not the one it saved", () => {
    const field = mage(taking("lifeward"));
    monsters(field, []);
    const mate = friend(field, "mate", { x: 1, z: 0 }, 50);
    press(field, "lifeward");
    run(field, STEP_MS);
    mate.shield = null;
    mate.hp = 1;
    monsters(field, [{ x: 1, z: 0.3 }], "bull", { nextMoveAt: Infinity });
    field.fighters.me.x = -20;
    const saves = ofKind(run(field, STEP_MS), "heal").filter((heal) => heal.kind === "heal" && heal.saved === true);
    expect(saves).toMatchObject([{ fighter: "mate", by: "me" }]);
    expect(mate.dead).toBe(false);
  });

  test("the ward lasts 8 s at rank 1: after that a felling hit fells", () => {
    const field = mage(taking("lifeward"));
    monsters(field, []);
    const me = field.fighters.me;
    press(field, "lifeward");
    run(field, 8100);
    me.shield = null;
    me.hp = 1;
    monsters(field, [{ x: 0, z: 0.3 }], "bull", { nextMoveAt: Infinity });
    run(field, STEP_MS);
    expect(me.dead).toBe(true);
  });
});
