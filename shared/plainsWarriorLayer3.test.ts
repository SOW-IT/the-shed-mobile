// The Warrior's layer 3 (docs/plains/plans/skills-layer3.md, PR 6): Stagger Blow, Tempest, Juggernaut, Battering Ram,
// Thornwall and Rallying Cry, one under each of the Warrior's upgrades. Their numbers are the plan's (Tempest's rank 5,
// which the plan doesn't give, and its six hits are decided without Daniel); the Warrior stays inside the 15% rule
// (plainsTreePower.test.ts). Older phones: plainsRoom.test.ts ("the ninth round: the Warrior's layer 3").
import "../test/openMeadow";
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, CRYSTAL_SPIDER_KIND, HEAP_MS, litCrystals, MONSTERS, newField, newFighter, PLAINS, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import {
  carryOf,
  castAs,
  dazeMsOf,
  guardOf,
  isLayer3,
  JOB_SKILL_MAX,
  jobCooldownOf,
  jobSkillRow,
  knownBefore,
  rallyOf,
  skillLineDps,
  staggerOf,
  SURE_SWING_MS,
  tempestOf,
  thornsOf,
  UPGRADE_SET,
  upgradeFrom,
  upgradesOf,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const LAYER3 = ["staggerblow", "tempest", "juggernaut", "batteringram", "thornwall", "rallyingcry"] as const;
type Layer3 = (typeof LAYER3)[number];
const UPGRADE_OF: Record<Layer3, JobSkillId> = { staggerblow: "crushingblow", tempest: "whirlwind", juggernaut: "stunningcharge", batteringram: "trample", thornwall: "fortress", rallyingcry: "warcry" };
/** The class skill, its upgrade at rank 5, and the layer 3 at `level`. */
const taking = (id: Layer3, level = 1): LearnedJobSkills => {
  const upgrade = UPGRADE_OF[id];
  return [{ id: upgradeFrom(upgrade) ?? upgrade, level: JOB_SKILL_MAX }, { id: upgrade, level: JOB_SKILL_MAX }, { id, level }];
};

const warrior = (learned: LearnedJobSkills, id = "me", at = { x: 0, z: 0 }, field = newField("plains1", T0, 11)) => {
  // The Plains 1 keeps open ground round (0, 0).
  addFighter(field, newFighter(id, { level: 30, exp: 0 }, at, T0, undefined, {}, [], "warrior", learned));
  return field;
};
const monsters = (field: Field, spots: { x: number; z: number }[], kind: MonsterKind = "slime", patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 50_000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};
const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
/** Facing +z (heading 0), a press with the stick at rest. */
const press = (field: Field, skill: JobSkillId, id = "me") => askCast(field, id, skill, "cast", null);
const holdAndLetGo = (field: Field, skill: JobSkillId, heldMs: number) => {
  askCast(field, "me", skill, "charge", null);
  const charged = run(field, heldMs);
  askCast(field, "me", skill, "release", null, false, heldMs);
  return [...charged, ...run(field, STEP_MS)];
};
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe("the Warrior's layer 3 in the tree", () => {
  test("one under each upgrade, in the ninth round", () => {
    for (const id of LAYER3) {
      expect(upgradesOf(UPGRADE_OF[id]), id).toEqual([id]);
      expect(isLayer3(id), id).toBe(true);
      expect(jobSkillRow(id).set, id).toBe(9);
      expect(jobSkillRow(id).job, id).toBe("warrior");
    }
    expect(UPGRADE_SET).toBeGreaterThanOrEqual(9);
  });

  test("each damage line's rank 1 beats its upgrade's rank 5", () => {
    const line = (id: JobSkillId, rank: number) => skillLineDps("warrior", id, rank).dps;
    for (const id of ["staggerblow", "tempest", "juggernaut", "batteringram"] as const) {
      expect(line(id, 1), id).toBeGreaterThan(line(UPGRADE_OF[id], JOB_SKILL_MAX));
      expect(line(id, JOB_SKILL_MAX), id).toBeGreaterThan(line(id, 1));
    }
  });

  test("each keeps its upgrade's cooldown at rank 5", () => {
    for (const id of LAYER3) expect(jobCooldownOf(id, 1), id).toBe(jobCooldownOf(UPGRADE_OF[id], JOB_SKILL_MAX));
  });

  test("a press of the class skill, or of the upgrade (an older phone's), casts the layer 3", () => {
    for (const id of LAYER3) {
      const upgrade = UPGRADE_OF[id];
      const skill = upgradeFrom(upgrade) ?? upgrade;
      expect(castAs({ jobSkills: taking(id) }, skill), id).toBe(id);
      expect(castAs({ jobSkills: taking(id) }, upgrade), id).toBe(id);
    }
  });

  test("a phone that can't draw the ninth round is told the upgrade, and one before upgrades the class skill", () => {
    for (const id of LAYER3) {
      expect(knownBefore(id, 8), id).toBe(UPGRADE_OF[id]);
      expect(knownBefore(id, 3), id).toBe(upgradeFrom(UPGRADE_OF[id]));
    }
  });
});

describe("Stagger Blow", () => {
  test("a bull mid-charge is stopped, and starts no move for 2 s; the hit says it was staggered", () => {
    const field = warrior(taking("staggerblow"));
    // In the blow's reach, its charge winding up as the Warrior lets go.
    const [bull] = monsters(field, [{ x: 0, z: 2.2 }], "bull", { nextMoveAt: T0 + 1100, chasing: "me" });
    askCast(field, "me", "cleave", "charge", null);
    while (!bull.move && field.now < T0 + 5000) run(field, STEP_MS);
    expect(bull.move, "the bull winds up its charge").toBeTruthy();
    askCast(field, "me", "cleave", "release", null, false, field.now - T0);
    const events = [...run(field, STEP_MS), ...run(field, 400)];
    const hit = ofKind(events, "hit").find((e) => e.monster === bull.id);
    expect(hit).toMatchObject({ skill: "staggerblow", staggered: true });
    expect(bull.move ?? null).toBeNull();
    const until = bull.hushedUntil ?? 0;
    expect(until).toBe((hit?.at ?? 0) + staggerOf(1).ms);
    expect(staggerOf(1)).toEqual({ ms: 2000, boss: 1000 });
    while (field.now < until) {
      run(field, STEP_MS);
      expect(bull.move ?? null, `no move at ${field.now - T0} ms`).toBeNull();
    }
  });

  // CodeRabbit on #1023: its lights-out runs on a timer of its own, which the hush didn't hold.
  test("a Crystal Spider staggered just before its lights-out doesn't screech until the hush is over", () => {
    const field = newField("caverns4", T0, 3);
    monsters(field, []);
    const at = PLAINS.caverns4.boss?.at ?? { x: 0, z: 0 };
    warrior(taking("staggerblow"), "me", { x: at.x - 5, z: at.z }, field);
    const spider: Monster = { ...monsters(field, [at], CRYSTAL_SPIDER_KIND, { chasing: "me", nextMoveAt: Infinity, nextStompAt: Infinity })[0], hp: MONSTERS[CRYSTAL_SPIDER_KIND].hp };
    field.monsters = [spider];
    spider.hushedUntil = field.now + 1000;
    spider.nextLightsOutAt = field.now;
    run(field, 600);
    expect(spider.move?.kind).not.toBe("screech");
    run(field, 800);
    expect(spider.move?.kind).toBe("screech");
  });

  test("a boss is staggered too, for half as long", () => {
    const field = warrior(taking("staggerblow", JOB_SKILL_MAX));
    const [boss] = monsters(field, [{ x: 0, z: 2 }], "giant-snail", { nextStompAt: 0 });
    const events = holdAndLetGo(field, "cleave", 1200);
    events.push(...run(field, 400));
    const hit = ofKind(events, "hit").find((e) => e.monster === boss.id);
    expect(hit?.skill).toBe("staggerblow");
    expect(staggerOf(JOB_SKILL_MAX)).toEqual({ ms: 3000, boss: 1500 });
    expect(boss.hushedUntil).toBe((hit?.at ?? 0) + 1500);
  });
});

describe("Tempest", () => {
  test("held: a hit on every monster round the Warrior as it starts and every 0.4 s, six at most; letting go starts its cooldown", () => {
    const field = warrior(taking("tempest"));
    const [near, out] = monsters(field, [{ x: 0, z: 2 }, { x: 0, z: 4.5 }]);
    askCast(field, "me", "cleave", "charge", null);
    const held = run(field, 3000);
    expect(ofKind(held, "hit").filter((hit) => hit.monster === near.id && hit.skill === "tempest")).toHaveLength(tempestOf(1).hits);
    expect(tempestOf(1)).toMatchObject({ everyMs: 400, hits: 6, radius: 3.8, pace: 0.5 });
    expect(out.hp).toBe(50_000);
    const me = field.fighters.me;
    expect(me.readyAt.tempest ?? 0).toBeLessThanOrEqual(field.now);
    const letGo = field.now;
    askCast(field, "me", "cleave", "release", null, false, 3000);
    run(field, STEP_MS);
    expect(me.readyAt.tempest ?? 0).toBeGreaterThanOrEqual(letGo + jobCooldownOf("tempest", 1));
    expect(me.readyAt.tempest ?? 0).toBeLessThanOrEqual(letGo + STEP_MS + jobCooldownOf("tempest", 1));
    expect(me.charging).toBeNull();
  });

  // Fable and CodeRabbit on #1023: a tap the phone cancels (under 400 ms), or a release the room refuses, ended the hold
  // with no cooldown, so each tap was a free hit all round.
  test("a hold that has hit starts its cooldown however it ends: tapped and cancelled, let go too soon, or cancelled after a full spin", () => {
    for (const end of ["cancel", "early release", "cancel at 2 s"] as const) {
      const field = warrior(taking("tempest"));
      const [near] = monsters(field, [{ x: 0, z: 2 }]);
      const heldMs = end === "cancel at 2 s" ? 2000 : 100;
      askCast(field, "me", "cleave", "charge", null);
      const events = run(field, heldMs);
      if (end === "early release") askCast(field, "me", "cleave", "release", null, false, heldMs);
      else askCast(field, "me", "cleave", "cancel", null);
      events.push(...run(field, STEP_MS));
      const me = field.fighters.me;
      expect(me.charging, end).toBeNull();
      expect(me.readyAt.tempest ?? 0, end).toBeGreaterThan(field.now + jobCooldownOf("tempest", 1) - 500);
      // Tapping on: the room refuses the next hold until the cooldown is over.
      for (let tap = 0; tap < 5; tap++) {
        askCast(field, "me", "cleave", "charge", null);
        events.push(...run(field, 100));
        askCast(field, "me", "cleave", "cancel", null);
        events.push(...run(field, STEP_MS));
      }
      expect(ofKind(events, "hit").filter((hit) => hit.monster === near.id && hit.skill === "tempest").length, end).toBe(end === "cancel at 2 s" ? tempestOf(1).hits : 1);
    }
  });

  test("each spin lights the crystals in its ring, as Whirlwind's does (CodeRabbit on #1023)", () => {
    const crystal = PLAINS.caverns1.cave?.crystals[0];
    if (!crystal) throw new Error("the Caverns 1 has crystals");
    const field = newField("caverns1", T0, 3);
    monsters(field, []);
    // Beside it, facing away: a swing wouldn't reach it, a spin's ring does.
    warrior(taking("tempest"), "me", { x: crystal.x - 2.5, z: crystal.z }, field);
    expect(litCrystals(field)).toBeNull();
    askCast(field, "me", "cleave", "charge", null);
    run(field, 200);
    expect(Object.keys(litCrystals(field) ?? {})).toContain(crystal.id);
  });

  test("let go after 1 s: three hits, then none", () => {
    const field = warrior(taking("tempest"));
    const [near] = monsters(field, [{ x: 0, z: 2 }]);
    const events = [...holdAndLetGo(field, "cleave", 1000), ...run(field, 2000)];
    expect(ofKind(events, "hit").filter((hit) => hit.monster === near.id)).toHaveLength(3);
  });

  test("the Warrior walks at half their pace while they hold it, where every other held skill roots them", () => {
    const walked = (skill: "cleave" | null, learned: LearnedJobSkills) => {
      const field = warrior(learned);
      monsters(field, []);
      const me = field.fighters.me;
      if (skill) askCast(field, "me", skill, "charge", null);
      run(field, STEP_MS);
      const from = { x: me.x, z: me.z };
      me.input.stick = { x: 1, z: 0 };
      run(field, 500);
      return distance(me, from);
    };
    expect(walked("cleave", taking("tempest")) / walked(null, taking("tempest"))).toBeCloseTo(0.5, 2);
    expect(walked("cleave", taking("staggerblow"))).toBe(0);
  });

  test("the hits follow the Warrior as they walk: a monster they walk up to is hit once in reach", () => {
    const field = warrior(taking("tempest"));
    const [far] = monsters(field, [{ x: 5, z: 0 }]);
    const me = field.fighters.me;
    askCast(field, "me", "cleave", "charge", null);
    me.input.stick = { x: 1, z: 0 };
    const events = run(field, 2100);
    const hits = ofKind(events, "hit").filter((hit) => hit.monster === far.id);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThan(6);
  });
});

describe("Juggernaut", () => {
  test("a rush into the first monster, stunned 3 s; the Warrior's next swing on it within 2 s is a sure critical hit, which spends it", () => {
    const field = warrior(taking("juggernaut"));
    const [slime] = monsters(field, [{ x: 0, z: 1.5 }]);
    press(field, "rush");
    const events = [...run(field, STEP_MS), ...run(field, 500)];
    const rush = ofKind(events, "hit").find((hit) => hit.skill === "juggernaut");
    expect(rush?.monster).toBe(slime.id);
    expect(slime.dazedUntil).toBe((rush?.at ?? 0) + dazeMsOf(1, "juggernaut"));
    expect(dazeMsOf(1, "juggernaut")).toBe(3000);
    const me = field.fighters.me;
    expect(me.sureSwing?.monster).toBe(slime.id);
    me.input.attack = true;
    const swings = ofKind(run(field, 1500), "hit").filter((hit) => hit.skill === undefined && hit.monster === slime.id);
    expect(swings.length).toBeGreaterThanOrEqual(1);
    expect(swings[0]).toMatchObject({ crit: true, sure: true });
    expect(swings.filter((hit) => hit.sure)).toHaveLength(1);
    expect(me.sureSwing ?? null).toBeNull();
  });

  test("the sure swing waits for its monster: a swing on another doesn't spend it, and it's gone 2 s after the rush", () => {
    const field = warrior(taking("juggernaut"));
    const [slime, other] = monsters(field, [{ x: 0, z: 1.5 }, { x: 0, z: -9 }]);
    press(field, "rush");
    run(field, 600);
    const me = field.fighters.me;
    const until = me.sureSwing?.until ?? 0;
    expect(until).toBeGreaterThan(field.now);
    expect(until).toBeLessThanOrEqual(T0 + 1000 + SURE_SWING_MS);
    // The stunned one put out of reach, another in front: the swings on it are plain.
    slime.x = 9;
    other.x = me.x;
    other.z = me.z + 1.2;
    me.input.attack = true;
    const onOther = ofKind(run(field, 600), "hit").filter((hit) => hit.monster === other.id && hit.skill === undefined);
    expect(onOther.length).toBeGreaterThan(0);
    expect(onOther.some((hit) => hit.sure)).toBe(false);
    expect(me.sureSwing?.monster).toBe(slime.id);
    // Back in front once its time is up: plain too.
    me.input.attack = false;
    run(field, Math.max(0, until - field.now) + STEP_MS);
    other.x = 9;
    slime.x = me.x;
    slime.z = me.z + 1.2;
    me.input.attack = true;
    const late = ofKind(run(field, 600), "hit").filter((hit) => hit.monster === slime.id);
    expect(late.length).toBeGreaterThan(0);
    expect(late.some((hit) => hit.sure)).toBe(false);
  });

  test("a boss takes the hit and is never stunned", () => {
    const field = warrior(taking("juggernaut"));
    const [boss] = monsters(field, [{ x: 0, z: 1.5 }], "giant-snail");
    press(field, "rush");
    run(field, 600);
    expect(boss.hp).toBeLessThan(50_000);
    expect(boss.dazedUntil).toBeUndefined();
  });
});

describe("Battering Ram", () => {
  test("every monster in the way is hit and carried along: they land in a heap just ahead of where the Warrior stops", () => {
    const field = warrior(taking("batteringram"));
    const carried = monsters(field, [{ x: 0, z: 1.2 }, { x: 0.4, z: 2.4 }, { x: -0.4, z: 3.4 }]);
    press(field, "rush");
    const events = [...run(field, STEP_MS), ...run(field, 700)];
    const me = field.fighters.me;
    expect(distance(me, { x: 0, z: 0 })).toBeGreaterThan(4.5);
    const hits = ofKind(events, "hit").filter((hit) => hit.skill === "batteringram");
    expect(hits.map((hit) => hit.monster)).toEqual(carried.map((m) => m.id));
    for (const m of carried) {
      expect(distance(m, me), `${m.id} by the Warrior`).toBeLessThan(1.6);
      expect(m.z, `${m.id} ahead of them`).toBeGreaterThan(me.z - 0.6);
    }
  });

  test("a stray kite is carried no further than its string", () => {
    const start = { x: -9.5, z: 1 };
    const post = { x: -9.5, z: -2 };
    const field = warrior(taking("batteringram"), "me", start, newField("terraces2", T0, 11));
    const [kite] = monsters(field, [{ x: -9.5, z: 2.2 }], "stray-kite", { post });
    press(field, "rush");
    const events: FieldEvent[] = [];
    let far = 0;
    for (let t = 0; t < 1200; t += STEP_MS) {
      events.push(...run(field, STEP_MS));
      far = Math.max(far, distance(kite, post));
    }
    expect(ofKind(events, "hit").find((hit) => hit.monster === kite.id)?.carried).toBe(true);
    expect(distance(field.fighters.me, post), "the Warrior ran on past the end of its string").toBeGreaterThan(5);
    expect(far).toBeGreaterThan(4.5);
    expect(far).toBeLessThanOrEqual(5.01);
  });

  test("the first takes the whole hit, each after it 75% of that", () => {
    expect(carryOf(1)).toEqual({ most: 4, share: 0.75 });
    expect(carryOf(JOB_SKILL_MAX)).toEqual({ most: 6, share: 0.75 });
    const field = warrior(taking("batteringram"));
    const [first, second] = monsters(field, [{ x: 0, z: 1.2 }, { x: 0, z: 2.6 }]);
    press(field, "rush");
    const hits = ofKind([...run(field, STEP_MS), ...run(field, 700)], "hit");
    const on = (m: Monster) => hits.find((hit) => hit.monster === m.id);
    // Sizes are the weapon's roll at each share, crits aside: the second is about three quarters of the first.
    const [a, b] = [on(first), on(second)];
    const ratio = (b?.damage ?? 0) / (b?.crit ? 1.5 : 1) / ((a?.damage ?? 1) / (a?.crit ? 1.5 : 1));
    expect(ratio).toBeGreaterThan(0.55);
    expect(ratio).toBeLessThan(0.95);
  });

  test("it carries four at rank 1: the fifth and sixth are knocked aside, as Trample does", () => {
    const field = warrior(taking("batteringram"));
    const six = monsters(field, [0.9, 1.6, 2.3, 3.0, 3.7, 4.4].map((z) => ({ x: 0, z })));
    press(field, "rush");
    run(field, STEP_MS);
    run(field, 700);
    const me = field.fighters.me;
    const near = six.filter((m) => distance(m, me) < 1.6);
    expect(near.map((m) => m.id)).toEqual(six.slice(0, 4).map((m) => m.id));
  });

  // Fable and CodeRabbit on #1023: it dragged a pinned monster out of an Archer's rain, and a golem winding up its stomp.
  test("a monster a hit can't move isn't carried: one pinned, one winding up a stomp", () => {
    for (const [kind, patch] of [["slime", { pinnedUntil: Infinity }], ["stone-golem", { stompAt: T0 }]] as const) {
      const field = warrior(taking("batteringram"));
      const [held] = monsters(field, [{ x: 0, z: 1.2 }], kind, patch);
      const at = { x: held.x, z: held.z };
      press(field, "rush");
      const events = [...run(field, STEP_MS), ...run(field, 700)];
      expect(held.hp, kind).toBeLessThan(50_000);
      expect(distance(held, at), `${kind} stays`).toBeLessThan(0.3);
      expect(ofKind(events, "hit").find((hit) => hit.monster === held.id)?.carried, kind).toBeUndefined();
    }
  });

  test("one pinned, or pushed by another hit, on the way is let go for good", () => {
    const field = warrior(taking("batteringram"));
    const [pinnedLater, pushedLater, kept] = monsters(field, [{ x: 0, z: 1 }, { x: 0.3, z: 1.6 }, { x: -0.3, z: 2.2 }]);
    press(field, "rush");
    run(field, STEP_MS);
    run(field, 100);
    pinnedLater.pinnedUntil = Infinity;
    pushedLater.push = { x: 1, z: 0, speed: 8, left: 2, wait: 0 };
    const [pinnedAt, pushedAt] = [{ x: pinnedLater.x, z: pinnedLater.z }, { x: pushedLater.x, z: pushedLater.z }];
    run(field, 700);
    const me = field.fighters.me;
    expect(distance(pinnedLater, pinnedAt), "the pinned one stays where it was pinned").toBeLessThan(0.05);
    expect(distance(pushedLater, me), "the pushed one goes its own way").toBeGreaterThan(1.6);
    expect(distance(pushedLater, pushedAt)).toBeGreaterThan(0.5);
    expect(distance(kept, me), "the rest are still carried").toBeLessThan(1.6);
  });

  test("a carried monster's hit says so, so the phone plays no knock for it; one knocked aside says where from", () => {
    const field = warrior(taking("batteringram"));
    const six = monsters(field, [0.9, 1.6, 2.3, 3.0, 3.7].map((z) => ({ x: 0, z })));
    press(field, "rush");
    const hits = ofKind([...run(field, STEP_MS), ...run(field, 700)], "hit");
    const on = (m: Monster) => hits.find((hit) => hit.monster === m.id);
    for (const m of six.slice(0, 4)) expect(on(m)?.carried, `${m.id}`).toBe(true);
    expect(on(six[4])?.carried).toBeUndefined();
    expect(on(six[4])?.pushedFrom).toBeDefined();
  });

  test("a boss is hit, not carried; the heap stays still a moment after landing", () => {
    const field = warrior(taking("batteringram"));
    const [boss] = monsters(field, [{ x: 0, z: 1.5 }], "giant-snail");
    const at = { x: boss.x, z: boss.z };
    press(field, "rush");
    run(field, STEP_MS);
    run(field, 700);
    expect(boss.hp).toBeLessThan(50_000);
    expect(distance(boss, field.fighters.me), "left behind, not carried").toBeGreaterThan(2);
    expect(distance(boss, at)).toBeLessThan(distance(field.fighters.me, { x: 0, z: 0 }));
    expect(HEAP_MS).toBe(500);
  });
});

describe("Thornwall", () => {
  test("a monster that touches the Warrior is hurt back, a number with no push; Fortress hurts nothing", () => {
    const thorns = (learned: LearnedJobSkills) => {
      const field = warrior(learned);
      const [slime] = monsters(field, [{ x: 0, z: 0.5 }], "slime", { chasing: "me", restUntil: 0 });
      press(field, "ironwall");
      const events = [...run(field, STEP_MS), ...run(field, 3000)];
      return { slime, events, field };
    };
    const { slime, events, field } = thorns(taking("thornwall"));
    const hurts = ofKind(events, "hurt").filter((e) => e.fighter === "me");
    const back = ofKind(events, "hit").filter((hit) => hit.skill === "thornwall");
    expect(hurts.length).toBeGreaterThan(0);
    expect(back).toHaveLength(hurts.length);
    expect(back.every((hit) => hit.monster === slime.id && hit.burn === true)).toBe(true);
    expect(field.fighters.me.wall).toMatchObject({ steady: true, thorns: thornsOf(1) });
    expect(guardOf("thornwall", 1).ms).toBe(Math.round(14000 * 1.1));
    const fortress = thorns([{ id: "ironwall", level: JOB_SKILL_MAX }, { id: "fortress", level: JOB_SKILL_MAX }]);
    expect(ofKind(fortress.events, "hit")).toHaveLength(0);
  });
});

describe("Rallying Cry", () => {
  test("another player near the Warrior is guarded, hits harder and walks quicker while it lasts; the Warrior only guarded; the monsters near turn on the Warrior", () => {
    const field = warrior(taking("rallyingcry"));
    warrior([], "ally", { x: 2, z: 0 }, field);
    warrior([], "far", { x: 8, z: 0 }, field);
    const [slime] = monsters(field, [{ x: 0, z: 3 }], "slime", { chasing: "ally" });
    press(field, "ironwall");
    run(field, STEP_MS);
    const { ally, far, me } = field.fighters;
    const more = rallyOf(1);
    expect(more).toBeCloseTo(0.1 * 1.1, 5);
    expect(ally.rally).toMatchObject({ more, by: "me" });
    expect(ally.wall?.cut).toBeCloseTo(guardOf("rallyingcry", 1).others, 5);
    expect(far.rally ?? null).toBeNull();
    expect(me.rally ?? null).toBeNull();
    expect(slime.chasing).toBe("me");
    // Walks quicker: half a second's stick against the same without.
    const from = { x: ally.x, z: ally.z };
    ally.input.stick = { x: 0, z: -1 };
    far.input.stick = { x: 0, z: -1 };
    const farFrom = { x: far.x, z: far.z };
    run(field, 500);
    expect(distance(ally, from) / distance(far, farFrom)).toBeCloseTo(1 + more, 2);
  });

  // Fable and CodeRabbit on #1023: a Rogue's primed stab is rolled apart from `weaponHit`, and missed the lift.
  test("a rallied Rogue's primed stab does its share more as well", () => {
    const stab = (rallied: boolean) => {
      const field = newField("plains1", T0, 11);
      addFighter(field, newFighter("me", { level: 30, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "rogue", []));
      const [slime] = monsters(field, [{ x: 0, z: 1 }]);
      const me = field.fighters.me;
      me.primed = { until: Infinity, bonus: 0.5 };
      if (rallied) me.rally = { until: Infinity, more: 0.2, by: "other" };
      me.input.attack = true;
      return ofKind(run(field, 800), "hit").find((hit) => hit.monster === slime.id);
    };
    const [plain, rallied] = [stab(false), stab(true)];
    expect(plain?.crit).toBe(true);
    expect((rallied?.damage ?? 0) / (plain?.damage ?? 1)).toBeCloseTo(1.2, 1);
  });

  // Fable on #1023: a phone from before round 9 doesn't walk its player faster, and was out of step for the whole cry.
  test("a player on a phone from before round 9 gets the damage, not the pace", () => {
    const field = warrior(taking("rallyingcry"));
    warrior([], "old", { x: 2, z: 0 }, field);
    warrior([], "far", { x: 8, z: 0 }, field);
    const { old, far } = field.fighters;
    old.paceBefore9 = true;
    press(field, "ironwall");
    run(field, STEP_MS);
    expect(old.rally).toMatchObject({ more: rallyOf(1), walk: false });
    const [oldFrom, farFrom] = [{ x: old.x, z: old.z }, { x: far.x, z: far.z }];
    old.input.stick = { x: 0, z: -1 };
    far.input.stick = { x: 0, z: -1 };
    run(field, 500);
    expect(distance(old, oldFrom) / distance(far, farFrom)).toBeCloseTo(1, 2);
  });

  test("a rallied swing does its share more than the same swing without", () => {
    const swing = (rallied: boolean) => {
      const field = warrior([], "me");
      const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
      if (rallied) field.fighters.me.rally = { until: Infinity, more: 0.2, by: "other" };
      field.fighters.me.input.attack = true;
      return ofKind(run(field, 800), "hit").find((hit) => hit.monster === slime.id);
    };
    const [plain, rallied] = [swing(false), swing(true)];
    expect(plain?.crit).toBe(rallied?.crit);
    expect((rallied?.damage ?? 0) / (plain?.damage ?? 1)).toBeCloseTo(1.2, 1);
  });
});
