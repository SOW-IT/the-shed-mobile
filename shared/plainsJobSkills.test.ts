import "../test/openMeadow";
import { describe, expect, test } from "vitest";
import {
  basicTargets,
  knockScale,
  CAST_WAIT_MS,
  castKnockback,
  castWaitMs,
  addFighter,
  HIT_KNOCKBACK,
  HIT_STUN_MS,
  setJob,
  advance,
  askCast,
  hitAtMs,
  isCrit,
  jobSkillRoll,
  lockOn,
  maxHp,
  MONSTERS,
  newField,
  newFighter,
  pushEnd,
  aimedGroundSpot,
  rainSpot,
  setAway,
  skillAim,
  STEP_MS,
  steer,
  swingMs,
  swordRoll,
  treesOf,
  wallTaken,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
} from "./plains";
import {
  castCooldownOf,
  castName,
  isChargeSkill,
  atRank,
  basicKnockbackOf,
  canRaiseJobSkill,
  castLevelOf,
  chargeGrowth,
  cleaveArea,
  dodgeSafeMs,
  healCircle,
  hitStunOf,
  ironWallOf,
  isCastSkill,
  JOB_BASICS,
  JOBS,
  JOB_SKILL_IDS,
  MELEE_STUN_MS,
  JOB_SKILL_MAX,
  JOB_SKILL_TABLE,
  jobCooldownOf,
  jobDamageShare,
  jobReach,
  jobSkillNumbers,
  jobSkillRow,
  jobSlotsOf,
  legacyGrowthHold,
  rainVolley,
  raisedJobSkill,
  skillsOfJob,
  sustainedDps,
  type Job,
  type JobSkillId,
  type LearnedJobSkills,
  opensAtOf,
} from "./plainsJobs";
import type { Learned } from "./plainsSkills";

const T0 = 1_000_000;
const BEGINNER: Learned = [{ id: "heavy", level: 3 }, { id: "dash", level: 3 }, { id: "pierce", level: 3 }];

const classed = (job: Job, jobSkills: LearnedJobSkills, at = { x: 0, z: 0 }) => {
  // The Plains 1 keeps the first layout: open ground round (0, 0), where The Forest 1 now has its thickets.
  const field = newField("plains1", T0, 11);
  addFighter(field, newFighter("me", { level: 15, exp: 0 }, at, T0, undefined, {}, BEGINNER, job, jobSkills));
  return field;
};

const slimes = (field: Field, spots: { x: number; z: number }[], patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind: "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: 2000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

describe("every row that hits more than once states its stun", () => {
  // A row with no `stunMs` falls back to the room's 800 ms a hit. On a row that hits again and again that holds
  // whatever it hits for most of the cast: Pyroblast's burn and Hallowed Ground (#1013), then Flurry and Cyclone (#1020)
  // shipped that way, and Aftershock's second ring nearly did (#1032). So a row that hits more than once, or over time,
  // says how long each hit stuns, even when that is the 800 ms (MELEE_STUN_MS).
  test("a row with two or more hits, a lunge and its stabs, pulses or a burn has a stunMs of its own", () => {
    const missing = JOB_SKILL_IDS.filter((id) => {
      const row = jobSkillRow(id);
      if (!row.damage && !row.burn) return false;
      const hits = row.hitsAtMs?.length ?? 0;
      const lunge = row.charge && row.moveMs !== undefined && hits >= 1;
      const many = hits >= 2 || lunge || row.pulses !== undefined || row.burn !== undefined || row.ring !== undefined;
      return many && row.stunMs === undefined;
    });
    expect(missing).toEqual([]);
  });

  test("the rows that keep a melee hit's 800 ms say so, and the Rogue's layer 3 stun less", () => {
    expect(HIT_STUN_MS).toBe(MELEE_STUN_MS);
    expect((["twinstab", "triplestab", "bladestorm"] as const).map((id) => jobSkillRow(id).stunMs)).toEqual([800, 800, 800]);
    expect([jobSkillRow("flurry").stunMs, jobSkillRow("cyclone").stunMs]).toEqual([300, 150]);
  });
});

describe("the class skill table", () => {
  test("each class has four skills of five ranks, the fourth from Lv. 20 (PRs 7 to 10), and every rank shortens the cooldown", () => {
    for (const job of ["mage", "archer", "rogue", "warrior"] as const) expect(skillsOfJob(job)).toHaveLength(4);
    const classSkills = (["mage", "archer", "rogue", "warrior"] as const).flatMap(skillsOfJob);
    expect(classSkills).toHaveLength(16);
    // The rest are upgrades and every class's layer 3s, which keep their own cooldown rules (shared/plainsUpgrades.test.ts, shared/plainsMageLayer3.test.ts, shared/plainsArcherLayer3.test.ts).
    expect(JOB_SKILL_IDS.filter((id) => !classSkills.includes(id)).sort()).toEqual(["aftershock", "arrowstorm", "assassinate", "backstab", "ballistabolt", "barbedvolley", "batteringram", "bladestorm", "chainreaction", "clawbarrage", "crushingblow", "cyclone", "daggervolley", "deadeye", "eagleeye", "earthquake", "fallingstar", "fireball", "flurry", "fortress", "guardianleap", "guardianlight", "hallowedground", "juggernaut", "laststand", "lifeward", "meteororb", "meteorshower", "nailingshot", "novastep", "orbexplosion", "piercingarrow", "pinningshot", "pyroblast", "rallyingcry", "raptor", "sanctuary", "scattershot", "scouthawk", "shadowarmy", "shadowdance", "shadowstep", "shockstep", "singularity", "skyhunter", "smokebomb", "smokescreen", "splitshade", "staggerblow", "starfall", "stormwall", "stunningcharge", "suppressingfire", "tempest", "thornwall", "trample", "tripleclaw", "tripleshot", "triplestab", "twinfang", "twinshadows", "warcry", "warp", "whirlwind"]);
    expect(JOB_SKILL_MAX).toBe(5);
    for (const id of classSkills) {
      for (let rank = 2; rank <= 5; rank++) expect(jobCooldownOf(id, rank)).toBeLessThanOrEqual(jobCooldownOf(id, rank - 1));
      expect(jobCooldownOf(id, 5)).toBeLessThan(jobCooldownOf(id, 1));
      expect(jobCooldownOf(id, 6)).toBe(jobCooldownOf(id, 5));
      expect(jobCooldownOf(id, 0)).toBe(jobCooldownOf(id, 1));
      expect(jobSkillNumbers(id, 1)).toMatch(/cooldown/);
    }
  });

  test("escape skills keep their cooldowns: Dodge 2.9 s, Blink and Roll Shot 10 s at rank 1 (old rank 2), to 1.8 s and 6.2 s at rank 5", () => {
    // Daniel, 9 Dec 2026: "dodge should start with more cooldown": 3 s at old rank 1, falling evenly to 2 s at old rank 10.
    // Rank r is old rank 2r, and rank 5 is 10% quicker than old rank 10.
    expect(Array.from({ length: 5 }, (_, i) => jobCooldownOf("dodge", i + 1))).toEqual([2900, 2700, 2400, 2200, 1800]);
    expect(jobCooldownOf("dodge", 5)).toBe(1800);
    expect(jobCooldownOf("blink", 1)).toBe(10000);
    expect(jobCooldownOf("rollshot", 1)).toBe(10000);
    expect(jobCooldownOf("blink", 5)).toBe(6200);
  });

  test("damage grows modestly with rank", () => {
    expect(JOB_SKILL_TABLE.twinclaw.damage[0]).toBe(1);
    expect(jobDamageShare("twinclaw", 1)).toBe(1.05);
    expect(jobDamageShare("twinclaw", 5)).toBe(1.595);
    expect(JOB_SKILL_TABLE.doubleshot.damage[0]).toBe(1.3);
    expect(jobDamageShare("doubleshot", 1)).toBe(1.305);
    expect(jobDamageShare("doubleshot", 5)).toBe(1.4795);
    expect(jobDamageShare("rush", 3)).toBe(2);
    expect(atRank(JOB_SKILL_TABLE.fanofknives.radius, 5)).toBe(3.1);
    expect(isCastSkill("cleave")).toBe(true);
    expect(isCastSkill("heavy")).toBe(true);
    expect(isCastSkill("meteor")).toBe(false);
  });

  test("charges grow with the hold and stop at the cap", () => {
    expect(chargeGrowth("groupheal", 300)).toBe(0);
    expect(chargeGrowth("groupheal", 900)).toBe(0.5);
    expect(chargeGrowth("groupheal", 99_000)).toBe(1);
    expect(healCircle(1, 0)).toEqual({ radius: 1.2, amount: 11, others: 22 });
    expect(healCircle(1, 1500)).toEqual({ radius: 2.6, amount: 28, others: 56 });
    expect(healCircle(1, 60_000)).toEqual(healCircle(1, 1500));
    expect(healCircle(5, 0)).toEqual({ radius: 1.2, amount: 23, others: 46 });
    expect(healCircle(5, 1500)).toEqual({ radius: 3.4, amount: 57, others: 114 });
    expect(rainVolley(1, 0).ticks).toBe(2);
    expect(rainVolley(1, 750).ticks).toBe(4);
    expect(rainVolley(1, 10_000).ticks).toBe(6);
    expect(rainVolley(1, 10_000).lastsMs).toBe(300 + 5 * 400);
    expect(cleaveArea(1, 0)).toEqual({ reach: 1.8, share: 1.38 });
    expect(cleaveArea(1, 1200)).toEqual({ reach: 2.88, share: 2.3 });
    expect(cleaveArea(5, 50_000)).toEqual({ reach: 3.52, share: 3.41 });
  });

  test("class points buy ranks of your own class's skills, up to rank 5", () => {
    expect(canRaiseJobSkill(10, "mage", [], "twinclaw")).toBe(true);
    expect(canRaiseJobSkill(10, "mage", [], "cleave")).toBe(false);
    expect(canRaiseJobSkill(10, undefined, [], "twinclaw")).toBe(false);
    expect(canRaiseJobSkill(10, "mage", [{ id: "twinclaw", level: 3 }], "blink")).toBe(false);
    expect(canRaiseJobSkill(30, "mage", [{ id: "twinclaw", level: 5 }], "twinclaw")).toBe(false);
    expect(canRaiseJobSkill(30, "mage", [{ id: "twinclaw", level: 4 }], "twinclaw")).toBe(true);
    expect(raisedJobSkill([{ id: "blink", level: 1 }], "twinclaw")).toEqual([{ id: "blink", level: 1 }, { id: "twinclaw", level: 1 }]);
    expect(raisedJobSkill([{ id: "blink", level: 5 }], "blink")).toEqual([{ id: "blink", level: 5 }]);
  });

  test("class skills fill the slots in the order learned", () => {
    expect(jobSlotsOf([{ id: "blink", level: 2 }, { id: "twinclaw", level: 1 }, { id: "groupheal", level: 1 }])).toEqual(["blink", "twinclaw", "groupheal"]);
    expect(jobSlotsOf([{ id: "fireball", level: 1 }, { id: "dodge", level: 1 }])).toEqual(["dodge"]);
  });
});

describe("beginner skills once classed", () => {
  test("a classed fighter's Heavy, Dash and Pierce fizzle and its class skills count", () => {
    const fighter = { job: "rogue" as const, skills: BEGINNER, jobSkills: [{ id: "dodge", level: 4 }] };
    expect(castLevelOf(fighter, "heavy")).toBe(0);
    expect(castLevelOf(fighter, "dodge")).toBe(4);
    expect(castLevelOf(fighter, "blink")).toBe(0);
    expect(castLevelOf({ skills: BEGINNER }, "heavy")).toBe(3);
    expect(castLevelOf({ skills: BEGINNER, jobSkills: [{ id: "dodge", level: 4 }] }, "dodge")).toBe(0);

    const field = classed("rogue", [{ id: "dodge", level: 1 }]);
    slimes(field, [{ x: 0, z: 1.5 }]);
    askCast(field, "me", "heavy", "cast", null);
    askCast(field, "me", "dash", "cast", { x: 1, z: 0 });
    const events = run(field, 2 * STEP_MS);
    expect(ofKind(events, "fizzle").map((e) => e.skill)).toEqual(["heavy", "dash"]);
    expect(ofKind(events, "cast")).toHaveLength(0);
    expect(field.fighters.me.x).toBe(0);
  });

  test("an unknown or other class's skill fizzles harmlessly", () => {
    const field = classed("mage", [{ id: "blink", level: 1 }]);
    askCast(field, "me", "cleave", "charge", null);
    const events = run(field, STEP_MS);
    expect(ofKind(events, "fizzle")).toMatchObject([{ skill: "cleave" }]);
    expect(field.fighters.me.charging).toBeNull();
  });
});

describe("class basic attacks", () => {
  test("each class swings on its own beat, with a wind-up before it lands", () => {
    expect(swingMs("mage")).toBe(1200);
    expect(hitAtMs("mage")).toBe(450);
    expect(swingMs("archer")).toBe(1500);
    expect(hitAtMs("archer")).toBe(650);
    expect(swingMs("warrior")).toBe(1100);
    expect(swingMs("rogue")).toBe(600);
    expect(hitAtMs("rogue")).toBe(261);
    expect(JOB_BASICS.mage.name).toBe("Arcane Claw");
  });

  test("every class's swing lasts a whole number of room steps, so a held attack on the phone keeps the room's beat", () => {
    for (const job of ["mage", "archer", "rogue", "warrior"] as const) expect(swingMs(job) % STEP_MS).toBe(0);
    expect(swingMs() % STEP_MS).toBe(0);
  });

  test("Arcane Claw hits the locked monster when it's in reach, from afar", () => {
    const field = classed("mage", []);
    const [near, locked] = slimes(field, [{ x: 0, z: 2 }, { x: 3, z: -3 }]);
    lockOn(field, "me", locked.id);
    const before = { ...locked };
    steer(field, "me", { attack: true });
    const hits = ofKind(run(field, hitAtMs("mage") + STEP_MS), "hit");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ monster: locked.id, from: { x: 0, z: 0 } });
    expect(hits[0].skill).toBeUndefined();
    expect(hits[0].damage).toBe(swordRoll(field.fighters.me, before));
    expect(near.hp).toBe(2000);
  });

  test("with the locked monster out of reach, the closest one in reach is hit, in any direction", () => {
    const field = classed("archer", []);
    const [far, behind, nearest] = slimes(field, [{ x: 7.5, z: 0 }, { x: 0, z: -4 }, { x: -2.5, z: 0 }]);
    lockOn(field, "me", far.id);
    steer(field, "me", { attack: true });
    const hits = ofKind(run(field, hitAtMs("archer") + STEP_MS), "hit");
    expect(hits.map((h) => h.monster)).toEqual([nearest.id]);
    expect(behind.hp).toBe(2000);
  });

  test("a ranged basic attack with nothing in reach is a miss", () => {
    const field = classed("mage", []);
    slimes(field, [{ x: 9, z: 0 }]);
    steer(field, "me", { attack: true });
    const events = run(field, hitAtMs("mage") + STEP_MS);
    expect(ofKind(events, "miss")).toHaveLength(1);
  });

  test("the warrior's wide arc hits everything in front, not behind", () => {
    const field = classed("warrior", []);
    const [front, side, behind] = slimes(field, [{ x: 0, z: 1.5 }, { x: 1.4, z: 0.4 }, { x: 0, z: -1.5 }]);
    steer(field, "me", { attack: true });
    const hits = ofKind(run(field, hitAtMs("warrior") + STEP_MS), "hit");
    expect(hits.map((h) => h.monster).sort()).toEqual([front.id, side.id]);
    expect(behind.hp).toBe(2000);
  });

  test("the rogue's stab only reaches close", () => {
    const field = classed("rogue", []);
    slimes(field, [{ x: 0, z: 2 }]);
    steer(field, "me", { attack: true });
    expect(ofKind(run(field, hitAtMs("rogue") + 2 * STEP_MS), "miss")).toHaveLength(1);
  });
});

describe("Mage skills", () => {
  test("Twin Claw swipes the target twice, each for its rank's share", () => {
    const field = classed("mage", [{ id: "twinclaw", level: 3 }]);
    const [target] = slimes(field, [{ x: 4, z: 0 }]);
    askCast(field, "me", "twinclaw", "cast", null);
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "twinclaw", target: target.id }]);
    expect(field.fighters.me.readyAt.twinclaw).toBe(field.now + jobCooldownOf("twinclaw", 3));
    const first = { ...target };
    const one = ofKind(run(field, 200), "hit");
    expect(one).toHaveLength(1);
    expect(one[0].damage).toBe(jobSkillRoll(field.fighters.me, first, "twinclaw", 3, 1));
    const second = { ...target };
    const two = ofKind(run(field, 250), "hit");
    expect(two).toHaveLength(1);
    expect(two[0].damage).toBe(jobSkillRoll(field.fighters.me, second, "twinclaw", 3, 2));
    expect(two[0].from).toBeDefined();
  });

  test("Twin Claw with nothing in reach fizzles and spends no cooldown", () => {
    const field = classed("mage", [{ id: "twinclaw", level: 1 }]);
    slimes(field, [{ x: 9, z: 0 }]);
    askCast(field, "me", "twinclaw", "cast", null);
    expect(ofKind(run(field, STEP_MS), "fizzle")).toHaveLength(1);
    expect(field.fighters.me.readyAt.twinclaw).toBeUndefined();
  });

  test("Blink moves you its rank's distance the way you aim, at once", () => {
    const field = classed("mage", [{ id: "blink", level: 5 }]);
    slimes(field, []);
    askCast(field, "me", "blink", "cast", { x: 1, z: 0 });
    const cast = ofKind(run(field, 2 * STEP_MS), "cast");
    expect(field.fighters.me.x).toBeCloseTo(3.395, 5);
    expect(cast[0].to?.x).toBeCloseTo(3.395, 5);
    expect(skillAim("blink", null, { x: 0, z: 0, heading: 0 }, { x: 3, z: 0 })).toEqual({ x: 0, z: 1 });
  });

  test("Blink passes through a tree but stops at the edge of the map", () => {
    const through = classed("mage", [{ id: "blink", level: 1 }], { x: -2, z: 1 });
    slimes(through, []);
    through.fighters.me.push = { x: 1, z: 0, speed: 6, left: 1, wait: 0 };
    askCast(through, "me", "blink", "cast", { x: 0, z: 1 });
    const cast = ofKind(run(through, STEP_MS), "cast")[0];
    // Past the tree at (-2.6, 1.8), 2.555 units on from z 1.
    expect(through.fighters.me.z).toBeCloseTo(3.555, 5);
    expect(cast.to?.z).toBeCloseTo(3.555, 5);
    expect(through.fighters.me.push).toBeNull();
    const edge = classed("mage", [{ id: "blink", level: 1 }], { x: 10, z: 0 });
    slimes(edge, []);
    askCast(edge, "me", "blink", "cast", { x: 1, z: 0 });
    run(edge, STEP_MS);
    expect(edge.fighters.me.x).toBeCloseTo(11.4, 5);
  });

  test("Group Heal heals you and, twice as much, every other player inside the circle, never monsters, by the hold", () => {
    const field = classed("mage", [{ id: "groupheal", level: 1 }]);
    slimes(field, []);
    addFighter(field, newFighter("near", { level: 10, exp: 0 }, { x: 2, z: 0 }, T0));
    addFighter(field, newFighter("far", { level: 10, exp: 0 }, { x: 4, z: 0 }, T0));
    addFighter(field, newFighter("full", { level: 10, exp: 0 }, { x: 0, z: 1 }, T0));
    const [slime] = slimes(field, [{ x: 1, z: 0 }], { hp: 100 });
    const me = field.fighters.me;
    me.hp = 10;
    field.fighters.near.hp = 50;
    field.fighters.far.hp = 50;
    askCast(field, "me", "groupheal", "charge", null);
    run(field, STEP_MS);
    expect(me.charging).not.toBeNull();
    run(field, 1600);
    askCast(field, "me", "groupheal", "release", null);
    const events = run(field, STEP_MS);
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "groupheal", size: 2.6 }]);
    expect(ofKind(events, "heal").map((e) => [e.fighter, e.healed]).sort()).toEqual([["me", 28], ["near", 56]]);
    expect(field.fighters.far.hp).toBe(50);
    expect(field.fighters.full.hp).toBe(maxHp(10));
    expect(slime.hp).toBe(100);
    expect(me.readyAt.groupheal).toBe(field.now + 18900);
  });

  test("a short Group Heal hold heals less in a smaller circle, still twice as much for the others", () => {
    const field = classed("mage", [{ id: "groupheal", level: 1 }]);
    slimes(field, []);
    addFighter(field, newFighter("near", { level: 10, exp: 0 }, { x: 2, z: 0 }, T0));
    addFighter(field, newFighter("close", { level: 10, exp: 0 }, { x: 1, z: 0 }, T0));
    slimes(field, []);
    field.fighters.me.hp = 10;
    field.fighters.near.hp = 10;
    field.fighters.close.hp = 10;
    askCast(field, "me", "groupheal", "charge", null);
    run(field, 350);
    askCast(field, "me", "groupheal", "release", null);
    const heals = ofKind(run(field, STEP_MS), "heal");
    const circle = healCircle(1, legacyGrowthHold("groupheal", 350));
    expect(heals.map((e) => [e.fighter, e.healed]).sort()).toEqual([["close", circle.others], ["me", circle.amount]]);
    expect(circle.others).toBe(circle.amount * 2);
  });

  test("a higher rank Group Heal heals more, others double, and never past their max HP", () => {
    const field = classed("mage", [{ id: "groupheal", level: 5 }]);
    slimes(field, []);
    addFighter(field, newFighter("near", { level: 10, exp: 0 }, { x: 2, z: 0 }, T0));
    addFighter(field, newFighter("topped", { level: 10, exp: 0 }, { x: 0, z: 2 }, T0));
    field.fighters.me.hp = 1;
    field.fighters.near.hp = 1;
    field.fighters.topped.hp = maxHp(10) - 30;
    askCast(field, "me", "groupheal", "charge", null);
    run(field, 1600);
    askCast(field, "me", "groupheal", "release", null);
    const heals = ofKind(run(field, STEP_MS), "heal");
    expect(heals.map((e) => [e.fighter, e.healed]).sort()).toEqual([["me", 57], ["near", 114], ["topped", 30]]);
  });

  test("letting go of Group Heal too soon fizzles and spends nothing", () => {
    const field = classed("mage", [{ id: "groupheal", level: 1 }]);
    slimes(field, []);
    askCast(field, "me", "groupheal", "charge", null);
    run(field, STEP_MS);
    askCast(field, "me", "groupheal", "release", null);
    expect(ofKind(run(field, STEP_MS), "fizzle")).toHaveLength(1);
    expect(field.fighters.me.readyAt.groupheal).toBeUndefined();
    expect(field.fighters.me.charging).toBeNull();
  });
});

describe("Archer skills", () => {
  test("Double Shot fires two arrows at the target", () => {
    const field = classed("archer", [{ id: "doubleshot", level: 1 }]);
    const [target] = slimes(field, [{ x: -5, z: 0 }]);
    askCast(field, "me", "doubleshot", "cast", null);
    const hits = ofKind(run(field, 700), "hit");
    expect(hits.map((h) => [h.monster, h.skill])).toEqual([[target.id, "doubleshot"], [target.id, "doubleshot"]]);
    expect(hits[1].at - hits[0].at).toBe(200);
  });

  test("both Double Shot arrows hit a hawk that has flown up since, and stun it without bringing it down", () => {
    const field = classed("archer", [{ id: "doubleshot", level: 1 }]);
    const [hawk] = slimes(field, [{ x: -5, z: 0 }], { kind: "hawk" });
    askCast(field, "me", "doubleshot", "cast", null);
    run(field, STEP_MS);
    hawk.aloftSince = field.now;
    hawk.chasing = "me";
    hawk.nextMoveAt = Infinity;
    const events = run(field, 700);
    expect(ofKind(events, "hit").map((h) => [h.monster, h.skill])).toEqual([[hawk.id, "doubleshot"], [hawk.id, "doubleshot"]]);
    expect(hawk.hp).toBeLessThan(2000);
    expect(hawk.stunUntil).toBeGreaterThan(0);
    expect(hawk.aloftSince).not.toBeNull();
  });

  test("Roll Shot rolls away from the target while an arrow hits it", () => {
    const field = classed("archer", [{ id: "rollshot", level: 1 }]);
    const [target] = slimes(field, [{ x: 3, z: 0 }]);
    askCast(field, "me", "rollshot", "cast", null);
    const events = run(field, 600);
    const cast = ofKind(events, "cast")[0];
    expect(cast.heading).toBeCloseTo(Math.PI / 2, 5);
    expect(cast.to?.x).toBeCloseTo(-2.5, 5);
    expect(field.fighters.me.x).toBeCloseTo(-2.5, 5);
    expect(ofKind(events, "hit").map((h) => h.monster)).toEqual([target.id]);
  });

  test("Arrow Rain rains on the target's spot, longer for a longer hold", () => {
    const short = classed("archer", [{ id: "arrowrain", level: 1 }]);
    slimes(short, [{ x: 4, z: 0 }, { x: 4.5, z: 0.5 }, { x: 0, z: -5 }]);
    lockOn(short, "me", 100);
    askCast(short, "me", "arrowrain", "charge", null);
    run(short, 350);
    askCast(short, "me", "arrowrain", "release", null);
    const shortEvents = run(short, 4000);
    expect(ofKind(shortEvents, "cast")[0].spot).toEqual({ x: 4, z: 0 });
    expect(ofKind(shortEvents, "cast")[0].to).toBeUndefined();
    const shortHits = ofKind(shortEvents, "hit");
    expect(new Set(shortHits.map((h) => h.monster))).toEqual(new Set([100, 101]));
    expect(shortHits.length).toBe(2 * rainVolley(1, legacyGrowthHold("arrowrain", 350)).ticks);
    const quiet = classed("archer", [{ id: "arrowrain", level: 1 }]);
    slimes(quiet, [{ x: 4, z: 0 }], { chasing: null });
    lockOn(quiet, "me", 100);
    askCast(quiet, "me", "arrowrain", "charge", null);
    run(quiet, 350);
    askCast(quiet, "me", "arrowrain", "release", null);
    run(quiet, STEP_MS);
    setAway(quiet, "me", true);
    expect(ofKind(run(quiet, 4000), "hit").length).toBe(rainVolley(1, legacyGrowthHold("arrowrain", 350)).ticks);

    const long = classed("archer", [{ id: "arrowrain", level: 1 }]);
    slimes(long, [{ x: 4, z: 0 }]);
    lockOn(long, "me", 100);
    askCast(long, "me", "arrowrain", "charge", null);
    run(long, 2000);
    askCast(long, "me", "arrowrain", "release", null);
    expect(ofKind(run(long, 4000), "hit")).toHaveLength(6);
  });

  test("Arrow Rain passes over a boss the archer's phone can't draw", () => {
    const field = classed("archer", [{ id: "arrowrain", level: 1 }]);
    field.fighters.me.unseen = ["giant-snail"];
    const [slime, boss] = slimes(field, [{ x: 4, z: 0 }, { x: 4.3, z: 0.3 }]);
    boss.kind = "giant-snail";
    lockOn(field, "me", slime.id);
    askCast(field, "me", "arrowrain", "charge", null);
    run(field, 350);
    askCast(field, "me", "arrowrain", "release", null);
    const hits = ofKind(run(field, 4000), "hit");
    expect(hits.length).toBeGreaterThan(0);
    expect(new Set(hits.map((h) => h.monster))).toEqual(new Set([slime.id]));
  });

  test("with no lock in reach Arrow Rain falls where you aim, at full reach", () => {
    const field = classed("archer", [{ id: "arrowrain", level: 1 }]);
    const [far] = slimes(field, [{ x: 8, z: 0 }, { x: 1, z: 1 }]);
    lockOn(field, "me", far.id);
    askCast(field, "me", "arrowrain", "charge", null);
    run(field, 400);
    askCast(field, "me", "arrowrain", "release", { x: 0, z: 1 });
    const cast = ofKind(run(field, STEP_MS), "cast")[0];
    expect(cast.spot?.x).toBeCloseTo(0, 5);
    expect(cast.spot?.z).toBeCloseTo(JOB_BASICS.archer.reach, 5);
    expect(rainSpot({ x: 0, z: 0 }, Math.PI / 2, { x: 3, z: 1 }, 6.5, "plains1")).toEqual({ x: 3, z: 1 });
    expect(rainSpot({ x: 0, z: 0 }, Math.PI / 2, { x: 7, z: 0 }, 6.5, "plains1").x).toBeCloseTo(6.5, 5);
    expect(rainSpot({ x: 0, z: 0 }, 0, undefined, 6.5, "plains1").z).toBeCloseTo(6.5, 5);
  });

  test("a steered Arrow Rain follows the stick at full reach past a lock in reach; unsteered it keeps the lock", () => {
    const cast = (steered: boolean) => {
      const field = classed("archer", [{ id: "arrowrain", level: 1 }]);
      const [near] = slimes(field, [{ x: 3, z: 0 }]);
      lockOn(field, "me", near.id);
      askCast(field, "me", "arrowrain", "charge", null);
      run(field, 400);
      askCast(field, "me", "arrowrain", "release", { x: 0, z: 0.5 }, steered);
      return ofKind(run(field, STEP_MS), "cast")[0].spot;
    };
    expect(cast(false)).toEqual({ x: 3, z: 0 });
    const steered = cast(true);
    expect(steered?.x).toBeCloseTo(0, 5);
    expect(steered?.z).toBeCloseTo(JOB_BASICS.archer.reach, 5);
    expect(rainSpot({ x: 0, z: 0 }, 0, { x: 3, z: 1 }, 6.5, "plains1", true).z).toBeCloseTo(6.5, 5);
  });

  test("an aimed Arrow Rain lands on the sent spot clamped to reach, and a lock in or out of reach overrides it", () => {
    const cast = (spot: { x: number; z: number }, lockAt?: { x: number; z: number }) => {
      const field = classed("archer", [{ id: "arrowrain", level: 1 }]);
      if (lockAt) lockOn(field, "me", slimes(field, [lockAt])[0].id);
      askCast(field, "me", "arrowrain", "charge", null);
      run(field, 400);
      askCast(field, "me", "arrowrain", "release", spot, true, undefined, spot);
      return ofKind(run(field, STEP_MS), "cast")[0].spot;
    };
    expect(cast({ x: 0, z: 2 })).toEqual({ x: 0, z: 2 });
    const pulled = cast({ x: 0, z: -40 });
    expect(pulled?.x).toBeCloseTo(0, 5);
    expect(pulled?.z).toBeCloseTo(-JOB_BASICS.archer.reach, 5);
    expect(cast({ x: 0, z: 2 }, { x: 3, z: 0 })).toEqual({ x: 3, z: 0 });
    const farLock = cast({ x: 0, z: 2 }, { x: 7.5, z: 0 });
    expect(farLock?.x).toBeCloseTo(JOB_BASICS.archer.reach, 5);
    expect(farLock?.z).toBeCloseTo(0, 5);
    expect(aimedGroundSpot({ x: 0, z: 0 }, { x: 0, z: 2 }, undefined, 6.5, "plains1")).toEqual({ x: 0, z: 2 });
  });

  test("Arrow Rain's spot is kept inside the map but never pushed out of a tree trunk past its reach", () => {
    const from = { x: -8.5, z: 2.6 };
    for (const tree of treesOf("plains1")) {
      const heading = Math.atan2(tree.x - from.x, tree.z - from.z);
      const spot = rainSpot(from, heading, undefined, Math.hypot(tree.x - from.x, tree.z - from.z), "plains1");
      expect(spot.x).toBeCloseTo(tree.x, 5);
      expect(spot.z).toBeCloseTo(tree.z, 5);
    }
    const east = rainSpot(from, Math.PI / 2, undefined, 6.5, "plains1");
    expect(Math.hypot(east.x - from.x, east.z - from.z)).toBeLessThanOrEqual(6.5 + 1e-9);
    expect(rainSpot({ x: 10, z: 0 }, Math.PI / 2, undefined, 6.5, "plains1").x).toBeCloseTo(11.4, 5);
  });

  test("a line shot never hits a monster farther than its reach, even inside the line's width", () => {
    const field = classed("archer", [{ id: "doubleshot", level: 1 }]);
    const [corner] = slimes(field, [{ x: 0.45, z: JOB_BASICS.archer.reach }]);
    askCast(field, "me", "doubleshot", "cast", { x: 0, z: 1 });
    const events = run(field, 700);
    expect(ofKind(events, "hit")).toHaveLength(0);
    expect(ofKind(events, "shot")).toHaveLength(2);
    expect(corner.hp).toBe(2000);
  });

  test("Double Shot with nothing in reach looses both arrows along your facing to full reach", () => {
    const field = classed("archer", [{ id: "doubleshot", level: 1 }]);
    slimes(field, [{ x: 0, z: 9 }]);
    askCast(field, "me", "doubleshot", "cast", { x: 0, z: 1 });
    const events = run(field, 700);
    expect(ofKind(events, "fizzle")).toHaveLength(0);
    expect(ofKind(events, "hit")).toHaveLength(0);
    const shots = ofKind(events, "shot");
    expect(shots.map((s) => s.skill)).toEqual(["doubleshot", "doubleshot"]);
    expect(shots[0].from).toEqual({ x: 0, z: 0 });
    expect(shots[0].to.z).toBeCloseTo(JOB_BASICS.archer.reach, 5);
    expect(field.fighters.me.readyAt.doubleshot).toBeGreaterThan(T0);
  });

  test("an arrow loosed with no target hits the first monster that steps onto its line", () => {
    const field = classed("archer", [{ id: "doubleshot", level: 1 }]);
    const [first, second, aside] = slimes(field, [{ x: 0, z: 9 }, { x: 0.2, z: 9.5 }, { x: 2, z: 9 }]);
    askCast(field, "me", "doubleshot", "cast", { x: 0, z: 1 });
    run(field, STEP_MS);
    first.z = 4;
    second.z = 5;
    aside.z = 3;
    const events = run(field, 700);
    expect(ofKind(events, "hit").map((h) => [h.monster, h.skill, h.from])).toEqual([
      [first.id, "doubleshot", { x: 0, z: 0 }],
      [first.id, "doubleshot", { x: 0, z: 0 }],
    ]);
    expect(aside.hp).toBe(2000);
  });

  test("Roll Shot with no target rolls back and looses its arrow the way you aim", () => {
    const field = classed("archer", [{ id: "rollshot", level: 1 }]);
    slimes(field, []);
    askCast(field, "me", "rollshot", "cast", { x: 1, z: 0 });
    const events = run(field, 600);
    expect(field.fighters.me.x).toBeCloseTo(-2.5, 5);
    const shots = ofKind(events, "shot");
    expect(shots).toHaveLength(1);
    expect(shots[0].to.x - shots[0].from.x).toBeCloseTo(JOB_BASICS.archer.reach, 5);
    expect(shots[0].from.x).toBeLessThan(0);
  });

  test("an archer's basic attack with nothing in reach looses its arrow to full reach; a mage's just misses", () => {
    const archer = classed("archer", []);
    slimes(archer, [{ x: 0, z: 9 }]);
    steer(archer, "me", { attack: true });
    const misses = ofKind(run(archer, hitAtMs("archer") + STEP_MS), "miss");
    expect(misses).toHaveLength(1);
    expect(misses[0].from).toEqual({ x: 0, z: 0 });
    expect(misses[0].to?.z).toBeCloseTo(JOB_BASICS.archer.reach, 5);
    const mage = classed("mage", []);
    slimes(mage, [{ x: 0, z: 9 }]);
    steer(mage, "me", { attack: true });
    expect(ofKind(run(mage, hitAtMs("mage") + STEP_MS), "miss")).toEqual([{ kind: "miss", fighter: "me" }]);
  });
});

describe("a twin skill whose first hit kills turns its second on a monster nearby", () => {
  const twinRun = (job: Job, skill: JobSkillId, spots: { x: number; z: number }[]) => {
    const field = classed(job, [{ id: skill, level: 1 }]);
    const [first, ...others] = slimes(field, spots);
    first.hp = 1;
    if (skill === "twinstab") {
      askCast(field, "me", skill, "charge", null);
      run(field, 400);
      askCast(field, "me", skill, "release", { x: 0, z: 1 });
    } else askCast(field, "me", skill, "cast", null);
    const events = run(field, 800);
    return { first, others, hits: ofKind(events, "hit"), kills: ofKind(events, "kill") };
  };

  test.each([
    ["mage", "twinclaw", { x: 0, z: 3 }, { x: 1.5, z: 3.5 }],
    ["archer", "doubleshot", { x: 0, z: 4 }, { x: -2, z: 4.5 }],
    ["rogue", "twinstab", { x: 0, z: 2.5 }, { x: 0.8, z: 2.9 }],
  ] as const)("%s's %s: the second hit lands on the neighbour in reach", (job, skill, target, neighbour) => {
    const { first, others, hits, kills } = twinRun(job, skill, [target, neighbour]);
    expect(kills.map((k) => k.monster)).toEqual([first.id]);
    expect(hits.map((h) => [h.monster, h.skill])).toEqual([[first.id, skill], [others[0].id, skill]]);
    expect(others[0].hp).toBeLessThan(2000);
    if (skill !== "twinstab") expect(hits[1].from).toEqual({ x: 0, z: 0 });
  });

  test.each([
    ["mage", "twinclaw", { x: 0, z: 3 }, { x: 0, z: 7 }],
    ["archer", "doubleshot", { x: 0, z: 4 }, { x: 0, z: 8 }],
    ["rogue", "twinstab", { x: 0, z: 2.5 }, { x: 0, z: 5 }],
    ["rogue", "twinstab", { x: 0, z: 2.5 }, { x: 1, z: 1 }],
  ] as const)("%s's %s: a neighbour out of reach or behind the blade is left alone", (job, skill, target, neighbour) => {
    const { first, others, hits } = twinRun(job, skill, [target, neighbour]);
    expect(hits.map((h) => h.monster)).toEqual([first.id]);
    expect(others[0].hp).toBe(2000);
  });

  test("the second claw skips a neighbour that was in reach at the rewound time but has since left it (Greptile on #838)", () => {
    const field = classed("mage", [{ id: "twinclaw", level: 1 }]);
    field.fighters.me.rewind = 200;
    field.fighters.me.lead = 0;
    const [first, gone, stays] = slimes(field, [{ x: 0, z: 1.5 }, { x: 0, z: 2.5 }, { x: 3, z: 3 }]);
    first.hp = 1;
    run(field, 300);
    askCast(field, "me", "twinclaw", "cast", null);
    const opening = ofKind(run(field, 300), "hit");
    gone.x = 20;
    const closing = ofKind(run(field, 400), "hit");
    expect(opening.map((h) => h.monster)).toEqual([first.id]);
    expect(closing.map((h) => h.monster)).toEqual([stays.id]);
  });

  test.each([
    ["mage", "twinclaw", { x: 0, z: 3 }],
    ["archer", "doubleshot", { x: 0, z: 4 }],
    ["rogue", "twinstab", { x: 0, z: 2.5 }],
  ] as const)("%s's %s: with no neighbour the second hit lands nothing", (job, skill, target) => {
    const { first, hits, kills } = twinRun(job, skill, [target]);
    expect(kills.map((k) => k.monster)).toEqual([first.id]);
    expect(hits.map((h) => h.monster)).toEqual([first.id]);
  });
});

describe("Rogue skills", () => {
  test("Twin Stab charges briefly, lunges to the first monster and stabs it twice", () => {
    const field = classed("rogue", [{ id: "twinstab", level: 1 }]);
    const [target] = slimes(field, [{ x: 0, z: 2.5 }]);
    askCast(field, "me", "twinstab", "charge", null);
    run(field, 400);
    askCast(field, "me", "twinstab", "release", { x: 0, z: 1 });
    const events = run(field, 600);
    const hits = ofKind(events, "hit");
    expect(hits.map((h) => [h.monster, h.skill])).toEqual([[target.id, "twinstab"], [target.id, "twinstab"]]);
    expect(field.fighters.me.z).toBeGreaterThan(1.5);
  });

  test("a short lunge carries its own time, so phones pose the stabs when they land", () => {
    const field = classed("rogue", [{ id: "twinstab", level: 1 }]);
    slimes(field, [{ x: 0, z: 1.2 }]);
    askCast(field, "me", "twinstab", "charge", null);
    run(field, 400);
    askCast(field, "me", "twinstab", "release", { x: 0, z: 1 });
    run(field, STEP_MS);
    const moveMs = field.fighters.me.cast?.moveMs ?? 0;
    expect(moveMs).toBeGreaterThan(0);
    expect(moveMs).toBeLessThan(JOB_SKILL_TABLE.twinstab.moveMs);
  });

  test("Twin Stab's second stab still lands when the phone leads the room by 300 ms", () => {
    for (const lead of [250, 300]) {
      const field = classed("rogue", [{ id: "twinstab", level: 1 }]);
      field.fighters.me.lead = lead;
      const [target] = slimes(field, [{ x: 0, z: 2.5 }]);
      askCast(field, "me", "twinstab", "charge", null);
      run(field, 400);
      askCast(field, "me", "twinstab", "release", { x: 0, z: 1 });
      const hits = ofKind(run(field, 600), "hit");
      expect(hits.map((h) => [h.monster, h.skill])).toEqual([[target.id, "twinstab"], [target.id, "twinstab"]]);
    }
  });

  test("Twin Stab's second stab still lands on a monster its first stab pushed hard (Greptile on #815: a Lv. 20 Rogue's dagger on a Stump 2.5 ahead, 0.6 aside)", () => {
    const field = newField("plains1", T0, 11);
    addFighter(field, newFighter("me", { level: 20, exp: 0 }, { x: 0, z: 0 }, T0, { sword: "apprentice-dagger", helmet: null, body: null }, {}, BEGINNER, "rogue", [{ id: "twinstab", level: 1 }]));
    const [stump] = slimes(field, [{ x: 0.6, z: 2.5 }], { kind: "stump" });
    askCast(field, "me", "twinstab", "charge", null);
    run(field, 400);
    askCast(field, "me", "twinstab", "release", { x: 0, z: 1 });
    const hits = ofKind(run(field, 600), "hit");
    expect(hits.map((h) => [h.monster, h.skill])).toEqual([[stump.id, "twinstab"], [stump.id, "twinstab"]]);
    expect(hits[0].left).toBeGreaterThan(0);
  });

  test("Twin Stab with nothing in reach lunges and stabs nothing", () => {
    const field = classed("rogue", [{ id: "twinstab", level: 1 }]);
    slimes(field, []);
    askCast(field, "me", "twinstab", "charge", null);
    run(field, 400);
    askCast(field, "me", "twinstab", "release", { x: 0, z: 1 });
    const events = run(field, 600);
    expect(ofKind(events, "cast").map((c) => [c.skill, c.target])).toEqual([["twinstab", null]]);
    expect(ofKind(events, "hit")).toHaveLength(0);
  });

  test("Dodge sidesteps and no bump hurts you in its window, then they do again", () => {
    const field = classed("rogue", [{ id: "dodge", level: 1 }]);
    const me = field.fighters.me;
    slimes(field, []);
    askCast(field, "me", "dodge", "cast", null);
    run(field, STEP_MS);
    expect(me.safe).toEqual({ from: field.now, until: field.now + dodgeSafeMs(1) });
    run(field, 150);
    expect(Math.hypot(me.x, me.z)).toBeCloseTo(1.8, 5);
    expect(me.x).toBeCloseTo(1.8, 5);
    slimes(field, [{ x: me.x, z: me.z }], { chasing: null });
    me.guardUntil = 0;
    expect(ofKind(run(field, 150), "hurt")).toHaveLength(0);
    expect(ofKind(run(field, 300), "hurt").length).toBeGreaterThan(0);
    expect(dodgeSafeMs(1)).toBe(410);
    expect(dodgeSafeMs(5)).toBe(490);
    expect(skillAim("dodge", null, { x: 0, z: 0, heading: 0 }, undefined).x).toBeCloseTo(1, 5);
  });

  test("Fan of Knives hits every monster close around you", () => {
    const field = classed("rogue", [{ id: "fanofknives", level: 1 }]);
    const [front, behind, far] = slimes(field, [{ x: 0, z: 1.5 }, { x: -1, z: -1.5 }, { x: 0, z: 3 }]);
    askCast(field, "me", "fanofknives", "cast", null);
    const hits = ofKind(run(field, 400), "hit");
    expect(hits.map((h) => h.monster).sort()).toEqual([front.id, behind.id]);
    expect(far.hp).toBe(2000);
  });
});

describe("Warrior skills", () => {
  test("Cleave's area grows with the hold, hitting further for a longer hold", () => {
    const short = classed("warrior", [{ id: "cleave", level: 1 }]);
    slimes(short, [{ x: 0, z: 1.5 }, { x: 0, z: 2.6 }]);
    askCast(short, "me", "cleave", "charge", null);
    run(short, 350);
    askCast(short, "me", "cleave", "release", { x: 0, z: 1 });
    expect(ofKind(run(short, 400), "hit").map((h) => h.monster)).toEqual([100]);

    const long = classed("warrior", [{ id: "cleave", level: 1 }]);
    slimes(long, [{ x: 0, z: 1.5 }, { x: 0, z: 2.6 }, { x: 0, z: -2 }]);
    askCast(long, "me", "cleave", "charge", null);
    run(long, 1300);
    askCast(long, "me", "cleave", "release", { x: 0, z: 1 });
    const events = run(long, 400);
    expect(ofKind(events, "cast")[0].size).toBe(2.88);
    expect(ofKind(events, "hit").map((h) => h.monster).sort()).toEqual([100, 101]);
  });

  test("Charge rushes into the first monster and knocks it and those beside it back", () => {
    const field = classed("warrior", [{ id: "rush", level: 1 }]);
    const [first, beside, away] = slimes(field, [{ x: 0, z: 1.5 }, { x: 0.8, z: 1.3 }, { x: -4, z: 0 }]);
    askCast(field, "me", "rush", "cast", { x: 0, z: 1 });
    const hits = ofKind(run(field, STEP_MS), "hit");
    expect(hits.map((h) => h.monster).sort()).toEqual([first.id, beside.id]);
    const firstHit = hits.find((h) => h.monster === first.id);
    expect(first.push?.left).toBeCloseTo(1.6 * knockScale(field.fighters.me.level, first.kind, firstHit?.damage ?? 0), 5);
    expect(away.hp).toBe(2000);
    run(field, 450);
    expect(field.fighters.me.z).toBeCloseTo(1.5 - 0.55, 5);
  });

  test("Iron Wall cuts damage taken by 31% for 6.3 s at rank 1 (old rank 2), to 42.9% for 9.57 s at rank 5", () => {
    expect(JOB_SKILL_TABLE.ironwall.cut?.[0]).toBe(0.3);
    expect(JOB_SKILL_TABLE.ironwall.wallMs?.[0]).toBe(6000);
    expect(ironWallOf(1)).toEqual({ cut: 0.31, ms: 6300 });
    expect(ironWallOf(5)).toEqual({ cut: 0.429, ms: 9570 });
    expect(wallTaken(20, { until: 100, cut: 0.3 }, 50)).toBe(14);
    expect(wallTaken(20, { until: 100, cut: 0.3 }, 100)).toBe(20);
    expect(wallTaken(1, { until: 100, cut: 0.3 }, 50)).toBe(1);

    const field = classed("warrior", [{ id: "ironwall", level: 1 }]);
    slimes(field, []);
    askCast(field, "me", "ironwall", "cast", null);
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "ironwall", lasts: 6300 }]);
    expect(field.fighters.me.wall).toEqual({ until: field.now + 6300, cut: 0.31 });
  });

  test("a walled warrior takes less from the same bump", () => {
    const hurtBy = (walled: boolean) => {
      const field = classed("warrior", [{ id: "ironwall", level: 1 }]);
      slimes(field, []);
      if (walled) {
        askCast(field, "me", "ironwall", "cast", null);
        run(field, STEP_MS);
      }
      field.fighters.me.hp = 200;
      slimes(field, [{ x: 0, z: 0.2 }]);
      return ofKind(run(field, STEP_MS), "hurt")[0].damage;
    };
    const plain = hurtBy(false);
    expect(hurtBy(true)).toBe(Math.max(1, Math.round(plain * 0.69)));
  });
});

describe("cast motion matches on the phone and in the room", () => {
  test("a dodge's end spot is where the push takes you", () => {
    const field = classed("rogue", [{ id: "dodge", level: 1 }]);
    slimes(field, []);
    askCast(field, "me", "dodge", "cast", { x: 0, z: -1 });
    const cast = ofKind(run(field, STEP_MS), "cast")[0];
    run(field, 300);
    const me = field.fighters.me;
    expect(cast.to?.x).toBeCloseTo(pushEnd({ x: 0, z: 0 }, { x: 0, z: -1, speed: 1, left: 1.8, wait: 0 }, "plains1").x, 5);
    expect(cast.to?.z).toBeCloseTo(-1.8, 5);
    expect(me.z).toBeCloseTo(-1.8, 5);
    expect(MONSTERS.slime.level).toBe(11);
  });
});

describe("cast names, charging and knockback", () => {
  test("class skills read from the class table and beginner skills from the beginner one", () => {
    expect(castName("blink")).toBe(JOB_SKILL_TABLE.blink.name);
    expect(castName("pierce")).toBe("Pierce");
    expect(isChargeSkill("pierce")).toBe(true);
    expect(isChargeSkill("cleave")).toBe(true);
    expect(isChargeSkill("blink")).toBe(false);
    expect(isChargeSkill("heavy")).toBe(false);
    expect(castCooldownOf("twinclaw", 1)).toBe(7500);
    expect(castCooldownOf("pierce", 1)).toBe(15600);
    expect(castKnockback("twinclaw")).toBe(0.1);
    expect(castKnockback("pierce")).toBe(1.2);
    expect(castKnockback("heavy")).toBe(0.75);
  });
});

describe("a class change mid-charge", () => {
  test("drops a charge the new class doesn't grant, and keeps one it still does", () => {
    const field = classed("warrior", [{ id: "cleave", level: 1 }]);
    const me = field.fighters.me;
    Object.assign(me, { charging: T0, charged: "cleave" });
    setJob(field, "me", "warrior", [{ id: "cleave", level: 2 }]);
    expect(me).toMatchObject({ charging: T0, charged: "cleave" });
    setJob(field, "me", undefined);
    expect(me).toMatchObject({ charging: null, charged: null });
  });
});

describe("class skill crits", () => {
  const castAt = (job: Job, skill: "twinclaw" | "doubleshot" | "cleave", hp: number) => {
    const field = classed(job, [{ id: skill, level: 1 }]);
    const [target] = slimes(field, [skill === "cleave" ? { x: 0, z: 1.5 } : { x: 4, z: 0 }], { hp });
    if (skill === "cleave") {
      askCast(field, "me", "cleave", "charge", null);
      run(field, 1300);
      askCast(field, "me", "cleave", "release", { x: 0, z: 1 });
    } else askCast(field, "me", skill, "cast", null);
    const hits = ofKind(run(field, 1500), "hit").filter((h) => h.monster === target.id);
    return { me: field.fighters.me, target, hits };
  };

  test.each([
    ["mage", "twinclaw", 2],
    ["archer", "doubleshot", 2],
    ["warrior", "cleave", 1],
  ] as const)("the %s's %s rolls its class's crit on each hit, for x1.5", (job, skill, perCast) => {
    let crits = 0;
    let hits = 0;
    let split = false;
    for (let hp = 2000; hp < 2300; hp++) {
      const cast = castAt(job, skill, hp);
      expect(cast.hits).toHaveLength(perCast);
      let before = hp;
      const rolled = cast.hits.map((hit, n) => {
        const seen = { id: cast.target.id, kind: cast.target.kind, hp: before };
        const prefix = skill === "cleave" ? `${skill}:1` : `${skill}:${n + 1}`;
        const crit = isCrit(cast.me, seen, prefix);
        expect(hit.crit === true).toBe(crit);
        if (skill !== "cleave") expect(hit.damage).toBe(jobSkillRoll(cast.me, seen, skill, 1, n + 1));
        before -= hit.damage;
        return crit;
      });
      hits += rolled.length;
      crits += rolled.filter(Boolean).length;
      if (rolled.length === 2 && rolled[0] !== rolled[1]) split = true;
    }
    expect(crits).toBeGreaterThan(0);
    expect(crits / hits).toBeLessThan(0.15);
    if (perCast === 2) expect(split).toBe(true);
  });
});

describe("class damage and reach", () => {
  test.each([1, 3, 5])("at rank %i the Rogue deals the most damage a second to one monster, then the Warrior, then the Archer and the Mage", (rank) => {
    const dps = (job: Job) => sustainedDps(job, rank);
    expect(dps("rogue")).toBeGreaterThan(dps("warrior") * 1.15);
    // At rank 5 the Warrior leads the Archer by about 9%: the rank-5 bonus (17 Dec 2026) lifts the Archer most, all
    // three of its skills dealing damage.
    expect(dps("warrior")).toBeGreaterThan(dps("archer") * (rank === 5 ? 1.05 : 1.15));
    expect(dps("warrior")).toBeGreaterThan(dps("mage") * 1.15);
  });

  test("damage a second counts basic swings left between skills, every hit of a skill, full charges and crits", () => {
    // Rank 1 reads old rank 2's shares and cooldowns.
    const warriorBasic = (1.5 * (1 - 1.7 / 13.8 - 0.5 / 11.3)) / 1.1;
    expect(sustainedDps("warrior", 1)).toBeCloseTo((warriorBasic + 2.3 / 13.8 + 1.6 / 11.3) * 1.025, 9);
    const rogueBasic = (1 * (1 - 0.75 / 10.35 - 0.4 / 11.3) * 1.2) / 0.72;
    expect(sustainedDps("rogue", 1)).toBeCloseTo((rogueBasic + (2 * 0.95) / 10.35 + 0.85 / 11.3) * 1.075, 9);
    const archerBasic = (1.15 * (1 - 0.65 / 7.5 - 0.5 / 10 - 1.8 / 19.1)) / 1.5;
    expect(sustainedDps("archer", 1)).toBeCloseTo((archerBasic + (2 * 1.305) / 7.5 + 0.93 / 10 + (6 * 0.415) / 19.1) * 1.035, 9);
    expect(sustainedDps("mage", 1)).toBeCloseTo(((1.16 * (1 - 0.6 / 7.5)) / 1.2 + (2 * 1.05) / 7.5) * 1.025, 9);
  });

  test("a Warrior's swing hits harder than a beginner's sword; a Mage's and an Archer's hit harder but much slower, so still softer a second", () => {
    const snail = { id: 1, kind: "green-snail" as const, hp: 40 };
    const sword = swordRoll({ id: "a", level: 20 }, snail);
    expect(swordRoll({ id: "a", level: 20, job: "warrior" }, snail)).toBeGreaterThan(sword);
    for (const job of ["mage", "archer"] as const) {
      expect(swordRoll({ id: "a", level: 20, job }, snail)).toBeGreaterThan(sword);
      expect(swordRoll({ id: "a", level: 20, job }, snail) / swingMs(job)).toBeLessThan(sword / swingMs());
    }
  });

  test("the Mage and the Archer do level damage a second before crits, within 2% below the top rank and 6% at it (Daniel, 8 Dec: \"balance it with archer dmg\")", () => {
    const critShare = (job: Job) => 1 + JOBS[job].critChance * (JOBS[job].critMultiplier - 1);
    for (let rank = 1; rank <= JOB_SKILL_MAX; rank++) {
      const ratio = sustainedDps("mage", rank) / critShare("mage") / (sustainedDps("archer", rank) / critShare("archer"));
      // The rank-5 bonus (17 Dec 2026) lifts the Archer about 19% and the Mage about 13%: the Mage's Blink and Group Heal deal no damage.
      expect(ratio).toBeGreaterThan(rank === JOB_SKILL_MAX ? 0.94 : 0.98);
      expect(ratio).toBeLessThan(1.02);
    }
  });

  test.each([
    ["mage", [1.085, 1.137, 1.232]],
    ["archer", [0.984, 1.076, 1.242]],
  ] as const)("the %s does more damage a second at ranks 1, 3 and 5 than before Twin Claw's 8 Dec raise at old ranks 1, 5 and 10 (Daniel: \"make twin claw do more dmg overall\")", (job, before) => {
    [1, 3, 5].forEach((rank, n) => expect(sustainedDps(job, rank)).toBeGreaterThan(before[n] * 1.05));
  });

  test("no ranged skill reaches farther than its class's basic attack, at any rank", () => {
    expect(JOB_BASICS.mage.reach).toBe(4.5);
    expect(JOB_BASICS.archer.reach).toBe(5.5);
    for (const job of ["mage", "archer"] as const) {
      for (const id of skillsOfJob(job)) {
        for (let rank = 1; rank <= JOB_SKILL_MAX; rank++) expect(jobReach(id, rank)).toBeLessThanOrEqual(JOB_BASICS[job].reach);
      }
    }
    expect(jobSkillNumbers("twinclaw", 1)).toBe("2 x 105% damage, 4.5 units away, 7.5 s cooldown");
    expect(jobSkillNumbers("arrowrain", 1)).toBe("42% damage a volley, up to 6, 5.5 units away, 17.6 s cooldown");
    expect(jobSkillNumbers("rollshot", 1)).toBe("93% damage, 5.5 units away, 10 s cooldown");
    expect(jobSkillNumbers("cleave", 1)).toBe("Up to 230% damage, 12.6 s cooldown");
    expect(jobSkillNumbers("groupheal", 1)).toBe("Heals you 28 HP and others 56 HP in 2.6 units, 18.9 s cooldown");
    expect(jobSkillNumbers("groupheal", 5)).toBe("Heals you 57 HP and others 114 HP in 3.4 units, 12.3 s cooldown");
  });

  test("a monster just past the Mage's reach is out of reach of Arcane Claw and Twin Claw", () => {
    const field = classed("mage", [{ id: "twinclaw", level: 1 }]);
    const [far] = slimes(field, [{ x: 0, z: 4.8 }]);
    lockOn(field, "me", far.id);
    steer(field, "me", { attack: true });
    expect(ofKind(run(field, hitAtMs("mage") + STEP_MS), "miss")).toHaveLength(1);
    steer(field, "me", { attack: false });
    run(field, 1000);
    askCast(field, "me", "twinclaw", "cast", null);
    expect(ofKind(run(field, 700), "fizzle")).toHaveLength(1);
    expect(far.hp).toBe(2000);
  });
});

describe("a Mage or an Archer slows a monster but lets it get closer, only slower than usual (Daniel, 7 Dec: \"make them attack slower so mobs can actually get closer (albeit slower than usual) even if the mage/archer is holding the attack constantly\")", () => {
  const CREEP_MS = 4000;
  const KINDS = ["green-snail", "stump", "horned-mushroom"] as const satisfies readonly MonsterKind[];

  const creep = (job: Job, rank: number, kind: MonsterKind, skills: boolean) => {
    const start = job === "mage" || job === "archer" ? JOB_BASICS[job].reach - 0.1 : 1.4;
    const field = classed(job, skills ? skillsOfJob(job).map((id) => ({ id, level: rank })) : []);
    const [monster] = slimes(field, [{ x: 0, z: start }], { kind, chasing: "me", restUntil: 0, hp: 1e9 });
    const me = field.fighters.me;
    lockOn(field, "me", monster.id);
    steer(field, "me", { attack: true });
    // Only what this Lv. 15 can cast: a fourth skill opens at Lv. 20 (Leap's hold would fizzle).
    const using = skills ? skillsOfJob(job).filter((id) => jobSkillRow(id).damage !== undefined && jobSkillRow(id).distance === undefined && opensAtOf(id) <= me.level) : [];
    let charged: JobSkillId | null = null;
    let asked: JobSkillId | null = null;
    const end = field.now + CREEP_MS;
    while (field.now < end) {
      if (charged && me.charging !== null && field.now - me.charging >= (jobSkillRow(charged).fullMs ?? 0)) {
        askCast(field, "me", charged, "release", null);
        charged = null;
      } else if (!charged && asked === null) {
        asked = using.find((id) => field.now >= (me.readyAt[id] ?? 0)) ?? null;
        if (asked && jobSkillRow(asked).charge) charged = asked;
        if (asked) askCast(field, "me", asked, jobSkillRow(asked).charge ? "charge" : "cast", null);
      }
      const events = run(field, STEP_MS);
      expect(ofKind(events, "fizzle")).toEqual([]);
      if (asked && (field.now < (me.readyAt[asked] ?? 0) || me.charging !== null)) asked = null;
    }
    if (job === "mage" || job === "archer") expect(me.hp).toBe(maxHp(me.level, job));
    const closed = start - Math.hypot(monster.x - me.x, monster.z - me.z);
    return closed / (CREEP_MS / 1000) / MONSTERS[kind].chaseSpeed;
  };

  test.each(["mage", "archer"] as const)("the %s's basic attack alone lets a monster close at under half to under nine tenths of its chase speed", (job) => {
    for (const kind of KINDS) {
      const pace = creep(job, 1, kind, false);
      expect(pace).toBeGreaterThan(0.45);
      expect(pace).toBeLessThan(0.85);
    }
  });

  test.each([
    ["mage", 1],
    ["mage", 5],
    ["archer", 1],
    ["archer", 5],
  ] as const)("a %s with every damaging skill at rank %i still lets a monster close the distance, only slower", (job, rank) => {
    for (const kind of KINDS) {
      const pace = creep(job, rank, kind, true);
      // A Mage at rank 5 lets a stump come on at about 0.24 of its chase (0.29 before the 17 Dec curve): the rank-5
      // cooldowns stun it a little more often, and a Lv. 10's hits now take more of a low monster's HP, so knock it further.
      expect(pace).toBeGreaterThan(0.2);
      expect(pace).toBeLessThan(0.8);
    }
  });

  test.each(["warrior", "rogue"] as const)("a %s's attacks still hold a monster where it is", (job) => {
    for (const kind of KINDS) {
      // A horned mushroom, above a Lv. 10, creeps in at 0.08 of its chase on a Rogue's basic attack (-0.02 before the 17 Dec
      // curve): its HP grew with its level's hit, which grows faster than a Lv. 10's below Lv. 20, so it is knocked less.
      expect(creep(job, 1, kind, false)).toBeLessThan(0.1);
      expect(creep(job, 5, kind, true)).toBeLessThan(0.12);
    }
  });

  test("ranged hits knock back and stun for less; the Warrior's, the Rogue's and a beginner's are as they were (the Rogue's multi-hit rows and the Warrior's Aftershock say their stun: 800 ms, or less on the Rogue's layer 3, as Tempest does)", () => {
    expect(JOB_SKILL_IDS.filter((id) => hitStunOf(JOB_SKILL_TABLE[id].job, id) !== undefined).sort()).toEqual(["aftershock", "arcaneorb", "arrowrain", "arrowstorm", "ballistabolt", "bladestorm", "chainreaction", "clawbarrage", "cyclone", "deadeye", "doubleshot", "eagleeye", "fallingstar", "fireball", "flurry", "hallowedground", "hawkcompanion", "meteororb", "meteorshower", "nailingshot", "orbexplosion", "piercingarrow", "pinningshot", "pyroblast", "raptor", "rollshot", "scattershot", "scouthawk", "shadowarmy", "shadowclone", "shadowdance", "singularity", "skyhunter", "splitshade", "starfall", "stormwall", "suppressingfire", "tempest", "tripleclaw", "tripleshot", "triplestab", "twinclaw", "twinfang", "twinstab", "warp"]);
    expect([hitStunOf("mage", undefined), hitStunOf("archer", undefined)]).toEqual([340, 400]);
    expect(hitStunOf("mage", "twinclaw")).toBe(300);
    expect(hitStunOf("archer", "arrowrain")).toBe(200);
    expect(hitStunOf("mage", "hallowedground")).toBe(0);
    // A hawk's peck doesn't stun: Sky Hunter's dive stuns on its own (diveStunMs).
    expect(hitStunOf("archer", "hawkcompanion")).toBe(0);
    expect(hitStunOf("rogue", "shadowclone")).toBe(0);
    expect(hitStunOf("warrior", "aftershock")).toBe(800);
    for (const job of ["warrior", "rogue", undefined] as const) expect(hitStunOf(job, undefined)).toBeUndefined();
    expect(hitStunOf(undefined, "heavy")).toBeUndefined();
    expect([basicKnockbackOf("mage"), basicKnockbackOf("archer"), basicKnockbackOf("warrior"), basicKnockbackOf("rogue")]).toEqual([0.15, 0.15, undefined, undefined]);
    expect(["twinclaw", "doubleshot", "rollshot", "arrowrain", "twinstab", "fanofknives", "cleave", "rush"].map((id) => castKnockback(id as JobSkillId))).toEqual([0.1, 0.1, 0.15, 0.1, 0.6, 0.6, 0.75, 1.6]);
    for (const job of ["warrior", "rogue"] as const) {
      const field = classed(job, []);
      const [monster] = slimes(field, [{ x: 0, z: 1 }]);
      steer(field, "me", { attack: true });
      const [hit] = ofKind(run(field, hitAtMs(job) + 2 * STEP_MS), "hit");
      expect(monster.stunUntil).toBe(hit.at + HIT_STUN_MS);
      expect(basicTargets(field.now, { ...field.fighters.me, lockedOn: null }, [{ ...monster, z: 1 }], job).knock).toBe(HIT_KNOCKBACK);
    }
  });

  test("a skill pressed as a Mage's or an Archer's swing starts waits out the longer wind-up instead of fizzling", () => {
    expect([castWaitMs("mage"), castWaitMs("archer"), castWaitMs("warrior"), castWaitMs("rogue"), castWaitMs()]).toEqual([550, 750, CAST_WAIT_MS, CAST_WAIT_MS, CAST_WAIT_MS]);
    for (const [job, skill] of [["mage", "twinclaw"], ["archer", "doubleshot"]] as const) {
      const field = classed(job, [{ id: skill, level: 1 }]);
      const [monster] = slimes(field, [{ x: 0, z: 3 }]);
      lockOn(field, "me", monster.id);
      steer(field, "me", { attack: true });
      run(field, STEP_MS);
      expect(field.fighters.me.swingAt).toBe(field.now);
      askCast(field, "me", skill, "cast", null);
      const events = run(field, hitAtMs(job) + 2 * STEP_MS);
      expect(ofKind(events, "fizzle")).toEqual([]);
      expect(ofKind(events, "cast")).toMatchObject([{ skill }]);
    }
  });

  test("a light ranged hit doesn't cut short a longer stun already on the monster", () => {
    const field = classed("mage", []);
    const [monster] = slimes(field, [{ x: 0, z: 3 }], { stunUntil: T0 + 5000 });
    steer(field, "me", { attack: true });
    expect(ofKind(run(field, hitAtMs("mage") + STEP_MS), "hit")).toHaveLength(1);
    expect(monster.stunUntil).toBe(T0 + 5000);
  });
});

describe("a Mage or an Archer holding attack", () => {
  const closeIn = (job: Job, holding: boolean) => {
    const field = classed(holding ? job : "warrior", []);
    const [slime] = slimes(field, [{ x: 0, z: JOB_BASICS[job].reach - 0.3 }], { chasing: "me", restUntil: 0 });
    if (holding) {
      lockOn(field, "me", slime.id);
      steer(field, "me", { attack: true });
    }
    const start = field.now;
    while (field.now - start < 30_000 && Math.hypot(slime.x - field.fighters.me.x, slime.z - field.fighters.me.z) > 1.2) run(field, STEP_MS);
    return field.now - start;
  };

  test.each(["mage", "archer"] as const)("a %s can't hold a chasing slime off: it closes in, only slower", (job) => {
    const free = closeIn(job, false);
    const held = closeIn(job, true);
    expect(held).toBeGreaterThan(free * 1.3);
    expect(held).toBeLessThan(free * 2.2);
  });
});
