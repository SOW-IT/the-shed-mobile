import "../test/openMeadow";
import "../test/openForest";
import { describe, expect, test } from "vitest";
import { addFighter, advance, matesIn, setParty, askCast, basicDps, castKnockback, knockFor, HIT_KNOCKBACK, isCrit, galeLength, lockOn, meterSize, newField, newFighter, setJob, steer, swingMs, ultimatePace, ultimateReady, walkStep, wallTaken, type Field, type FieldEvent, type Monster } from "./plains";
import { castLevelOf, castName, isCastSkill, isChargeSkill, JOB_BASICS, type Job } from "./plainsJobs";
import { combatOf, withoutMeter } from "./plainsCombat";
import { BEAM, BEAM_TICKS, beamShare, DAMAGE_CUT_CAP, damageCut, GALE, galeShare, keptMeter, meterAfter, METER_FILL_SECONDS, RAGE, ULTIMATE_OF, ultimateOf, ULTIMATES, VEIL } from "./plainsUltimates";

const T0 = 1_000_000;

const classed = (job: Job, at = { x: 0, z: 0 }, jobSkills: { id: "twinclaw"; level: number }[] = []) => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level: 15, exp: 0 }, at, T0, undefined, {}, [], job, jobSkills));
  return field;
};

const monsters = (field: Field, spots: { x: number; z: number }[], patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind: "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: 100_000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
const full = (field: Field) => {
  field.fighters.me.ult = 1;
  return field.fighters.me;
};

describe("every class has one Ultimate", () => {
  test("each class casts its own and no other, with no skill point", () => {
    for (const job of ["mage", "archer", "rogue", "warrior"] as const) {
      expect(castLevelOf({ job, skills: [] }, ULTIMATE_OF[job])).toBe(1);
      for (const other of Object.values(ULTIMATE_OF)) if (other !== ULTIMATE_OF[job]) expect(castLevelOf({ job, skills: [] }, other)).toBe(0);
    }
    expect(castLevelOf({ skills: [] }, "rage")).toBe(0);
    expect(isCastSkill("galearrow")).toBe(true);
    expect(isChargeSkill("galearrow")).toBe(true);
    expect(isChargeSkill("rage")).toBe(false);
    expect(castName("shadowveil")).toBe("Shadow Veil");
    expect(ULTIMATES.arcanebeam.job).toBe("mage");
  });

  test("the beam reaches as far as the Mage's basic attack", () => {
    expect(BEAM.reach).toBe(JOB_BASICS.mage.reach);
  });
});

describe("the Ultimate meter", () => {
  test("a full meter is 90 s of steady basic attacks at the player's own damage", () => {
    const field = classed("warrior");
    const me = field.fighters.me;
    expect(METER_FILL_SECONDS).toBe(90);
    expect(meterSize(me)).toBeCloseTo(basicDps(me) * 90, 6);
    const rogue = classed("rogue").fighters.me;
    expect(basicDps(rogue)).toBeGreaterThan(0);
    expect(meterSize({ level: 15, gear: me.gear })).toBe(0);
  });

  test("it fills with your own damage, without overkill, and stops at full", () => {
    expect(meterAfter(0, 50, 100)).toBe(0.5);
    expect(meterAfter(0.9, 50, 100)).toBe(1);
    expect(meterAfter(0.3, 0, 100)).toBe(0.3);
    const field = classed("warrior");
    const [slime] = monsters(field, [{ x: 0, z: 1 }], { hp: 3 });
    steer(field, "me", { attack: true });
    run(field, 1200);
    const hit = ofKind(run(field, 0), "hit");
    expect(hit).toEqual([]);
    expect(slime.hp).toBeLessThanOrEqual(0);
    expect(field.fighters.me.ult).toBeCloseTo(3 / meterSize(field.fighters.me), 6);
  });

  test("a party member's hits fill only their own meter", () => {
    const field = classed("warrior");
    addFighter(field, newFighter("mate", { level: 15, exp: 0 }, { x: 1, z: 0 }, T0, undefined, {}, [], "warrior", []));
    const party = { id: "p1", leader: "me", members: ["me", "mate"] };
    setParty(field, "me", party);
    setParty(field, "mate", party);
    expect(matesIn(field, "me")).toEqual(["mate"]);
    monsters(field, [{ x: 1, z: 1 }]);
    steer(field, "mate", { attack: true });
    run(field, 1200);
    expect(field.fighters.mate.ult).toBeGreaterThan(0);
    expect(field.fighters.me.ult).toBe(0);
  });

  test("it can't be cast before it is full, and casting empties it", () => {
    const field = classed("warrior");
    askCast(field, "me", "rage", "cast", null);
    expect(ofKind(run(field, 100), "fizzle")).toMatchObject([{ skill: "rage" }]);
    full(field);
    expect(ultimateReady(field.fighters.me, field.now)).toBe(true);
    askCast(field, "me", "rage", "cast", null);
    expect(ofKind(run(field, 100), "cast")).toMatchObject([{ skill: "rage", lasts: RAGE.lastsMs }]);
    expect(field.fighters.me.ult).toBe(0);
  });

  test("it does not fill while an Ultimate runs", () => {
    const field = classed("warrior");
    monsters(field, [{ x: 0, z: 1 }]);
    full(field);
    askCast(field, "me", "rage", "cast", null);
    steer(field, "me", { attack: true });
    run(field, 3000);
    expect(field.fighters.me.ult).toBe(0);
    run(field, RAGE.lastsMs);
    expect(field.fighters.me.ult).toBeGreaterThan(0);
  });

  test("death ends an Ultimate and empties the meter", () => {
    const field = classed("warrior");
    const [slime] = monsters(field, [{ x: 0, z: 0.3 }], { restUntil: 0 });
    full(field);
    askCast(field, "me", "rage", "cast", null);
    run(field, 100);
    field.fighters.me.ult = 0.6;
    field.fighters.me.hp = 1;
    slime.chasing = "me";
    run(field, 2000);
    expect(field.fighters.me.dead).toBe(true);
    expect(field.fighters.me.ult).toBe(0);
    expect(field.fighters.me.ultimate).toBeNull();
  });

  test("a new class starts with an empty meter", () => {
    const field = classed("warrior");
    field.fighters.me.ult = 0.8;
    setJob(field, "me", "warrior", []);
    expect(field.fighters.me.ult).toBe(0.8);
    setJob(field, "me", undefined);
    expect(field.fighters.me.ult).toBe(0);
  });

  test("it is saved with the cooldowns and kept between 0 and 1", () => {
    expect(keptMeter(0.4567)).toBe(0.457);
    expect(keptMeter(4)).toBe(1);
    expect(keptMeter(-1)).toBe(0);
    expect(keptMeter("full")).toBeUndefined();
    expect(combatOf({ ult: 0.5 }, T0)).toEqual({ ult: 0.5 });
    expect(combatOf({ ult: 0 }, T0)).toEqual({ ult: 0 });
    expect(combatOf({ readyAt: { dash: T0 + 10 }, ult: Number.NaN }, T0)).toEqual({ readyAt: { dash: T0 + 10 } });
    expect(withoutMeter({ readyAt: { dash: 5 }, ult: 1 })).toEqual({ readyAt: { dash: 5 } });
  });
});

describe("Arcane Beam", () => {
  test("hits every monster along it every 0.25 s for 3x the basic attack's damage a second, for 8 s", () => {
    const share = beamShare(JOB_BASICS.mage.share, JOB_BASICS.mage.ms);
    expect(share * (1000 / BEAM.everyMs)).toBeCloseTo(((3 * JOB_BASICS.mage.share) / JOB_BASICS.mage.ms) * 1000, 3);
    expect(BEAM_TICKS).toBe(32);
    const field = classed("mage");
    // Pinned, so the beam's push doesn't carry the one near its end out of reach (plainsBeam.test.ts pins the push).
    monsters(field, [{ x: 0, z: 1 }, { x: 0, z: 4.2 }, { x: 0, z: 6 }, { x: 2, z: 2 }], { stunUntil: Infinity, pinnedUntil: Infinity });
    full(field);
    askCast(field, "me", "arcanebeam", "cast", { x: 0, z: 1 });
    const events = run(field, BEAM.lastsMs + 500);
    const hits = ofKind(events, "hit").filter((hit) => hit.skill === "arcanebeam");
    expect(hits.filter((hit) => hit.monster === 100)).toHaveLength(BEAM_TICKS);
    expect(hits.filter((hit) => hit.monster === 101)).toHaveLength(BEAM_TICKS);
    expect(hits.filter((hit) => hit.monster === 102 || hit.monster === 103)).toHaveLength(0);
    expect(field.fighters.me.ult).toBe(0);
  });

  test("walks at 70%, blocks the basic attack and other skills, and follows the lock", () => {
    const field = classed("mage", undefined, [{ id: "twinclaw", level: 1 }]);
    const [, right] = monsters(field, [{ x: 0, z: -3 }, { x: 3, z: 0 }]);
    full(field);
    askCast(field, "me", "arcanebeam", "cast", null);
    run(field, 100);
    expect(ultimatePace(field.fighters.me, field.now)).toBe(BEAM.walk);
    const plain = walkStep({ x: 0, z: 0 }, { x: 1, z: 0 }, 1, "forest1", "mage")?.x ?? 0;
    expect(plain).toBeGreaterThan(0);
    expect(walkStep({ x: 0, z: 0 }, { x: 1, z: 0 }, 1, "forest1", "mage", BEAM.walk)?.x).toBeCloseTo(plain * 0.7, 6);
    steer(field, "me", { attack: true });
    askCast(field, "me", "twinclaw", "cast", null);
    lockOn(field, "me", right.id);
    const events = run(field, 2000);
    expect(ofKind(events, "hit").every((hit) => hit.skill === "arcanebeam")).toBe(true);
    expect(ofKind(events, "hit").some((hit) => hit.monster === right.id)).toBe(true);
    run(field, BEAM.lastsMs);
    steer(field, "me", { attack: false });
    askCast(field, "me", "twinclaw", "cast", null);
    expect(ofKind(run(field, 1500), "hit").some((hit) => hit.skill === "twinclaw")).toBe(true);
  });
});

describe("Gale Arrow", () => {
  test("gathers wind for 0.8 s, then flies to the map's edge, hitting each monster in its 2.4-wide path once for 8x an arrow", () => {
    expect(galeShare(JOB_BASICS.archer.share)).toBeCloseTo(8 * JOB_BASICS.archer.share, 6);
    const field = classed("archer", { x: 0, z: -6 });
    const [near, far, wide, off] = monsters(field, [{ x: 0, z: -3 }, { x: 0.9, z: 8 }, { x: -1.1, z: 2 }, { x: 2, z: 0 }]);
    full(field);
    askCast(field, "me", "galearrow", "charge", null);
    run(field, 100);
    askCast(field, "me", "galearrow", "release", { x: 0, z: 1 }, false, 200, { x: 0, z: 5 });
    expect(ofKind(run(field, GALE.gatherMs - 100), "hit")).toEqual([]);
    const events = run(field, 2000);
    const hits = ofKind(events, "hit").filter((hit) => hit.skill === "galearrow");
    expect(hits.map((hit) => hit.monster).sort()).toEqual([near.id, far.id, wide.id].sort());
    expect(hits.some((hit) => hit.monster === off.id)).toBe(false);
    expect(near.z).toBeGreaterThan(-2);
    for (const hit of hits) {
      const pushed = knockFor(hit.pushedFrom ?? { x: 0, z: -6 }, { x: hit.x, z: hit.z }, 0, 1);
      expect(pushed.x).toBeCloseTo(0, 1);
      expect(pushed.z).toBeCloseTo(1, 3);
    }
    expect(galeLength({ x: 0, z: -6 }, 0, "plains1")).toBeCloseTo(15.3, 6);
    expect(field.fighters.me.ult).toBe(0);
  });

  test("hits only what the arrow passes: nothing behind the archer, nothing that walks into its wake", () => {
    const field = classed("archer", { x: 0, z: -6 });
    const [behind, wake] = monsters(field, [{ x: 0, z: -6.8 }, { x: 5, z: -2 }]);
    full(field);
    askCast(field, "me", "galearrow", "charge", null);
    run(field, 100);
    askCast(field, "me", "galearrow", "release", { x: 0, z: 1 }, false, 200, { x: 0, z: 5 });
    const hitIds: number[] = [];
    const collect = (events: FieldEvent[]) => hitIds.push(...ofKind(events, "hit").filter((hit) => hit.skill === "galearrow").map((hit) => hit.monster));
    collect(run(field, GALE.gatherMs + 300));
    wake.x = 0;
    wake.z = -2;
    collect(run(field, 2000));
    expect(hitIds).not.toContain(behind.id);
    expect(hitIds).not.toContain(wake.id);
  });

  test("letting go off the button keeps the meter", () => {
    const field = classed("archer");
    full(field);
    askCast(field, "me", "galearrow", "charge", null);
    run(field, 200);
    askCast(field, "me", "galearrow", "cancel", null);
    run(field, 100);
    expect(field.fighters.me.ult).toBe(1);
    expect(field.fighters.me.charging).toBeNull();
  });
});

describe("Rage", () => {
  test("swings 1.5x and walks 1.3x faster for 12 s and shrugs off knockback", () => {
    const field = classed("warrior");
    full(field);
    askCast(field, "me", "rage", "cast", null);
    run(field, 600);
    expect(ultimatePace(field.fighters.me, field.now)).toBe(RAGE.walk);
    expect(swingMs("warrior", RAGE.swing)).toBe(Math.round(swingMs("warrior") / 1.5));
    const hp = field.fighters.me.hp;
    monsters(field, [{ x: 0, z: 0.3 }], { chasing: "me", restUntil: 0 });
    const hurt = ofKind(run(field, 1500), "hurt");
    expect(hurt.length).toBeGreaterThan(0);
    expect(field.fighters.me.hp).toBeLessThan(hp);
    expect(field.fighters.me.x).toBe(0);
    expect(field.fighters.me.z).toBe(0);
    run(field, RAGE.lastsMs);
    expect(field.fighters.me.ultimate).toBeNull();
  });

  test("takes 35% less damage, and with Iron Wall the cut stops at 70%", () => {
    expect(damageCut(0, true)).toBe(0.35);
    expect(damageCut(0.3, true)).toBeCloseTo(0.65, 6);
    expect(damageCut(0.39, true)).toBe(DAMAGE_CUT_CAP);
    expect(wallTaken(100, null, 0, true)).toBe(65);
    expect(wallTaken(100, { until: 10, cut: 0.39 }, 0, true)).toBe(30);
    expect(wallTaken(100, { until: 10, cut: 0.39 }, 0)).toBe(61);
  });
});

describe("Shadow Veil", () => {
  test("monsters chasing you stop, can't pick you again when hit, and nothing hurts you for 10 s", () => {
    const field = classed("rogue");
    const [slime] = monsters(field, [{ x: 0, z: 1 }], { chasing: "me", restUntil: 0 });
    full(field);
    askCast(field, "me", "shadowveil", "cast", null);
    run(field, 100);
    expect(slime.chasing).toBeNull();
    steer(field, "me", { attack: true });
    const hp = field.fighters.me.hp;
    const events = run(field, 3000);
    expect(ofKind(events, "hit").length).toBeGreaterThan(0);
    expect(slime.chasing).toBeNull();
    slime.x = 0;
    slime.z = 0.2;
    run(field, 1500);
    expect(field.fighters.me.hp).toBe(hp);
    run(field, VEIL.lastsMs);
    expect(field.fighters.me.ultimate).toBeNull();
  });

  test("crits half the time", () => {
    const field = classed("rogue");
    full(field);
    askCast(field, "me", "shadowveil", "cast", null);
    run(field, 100);
    const me = field.fighters.me;
    const rolls = Array.from({ length: 400 }, (_, hp) => isCrit(me, { id: 7, hp: hp + 1 }, "sword"));
    const share = rolls.filter(Boolean).length / rolls.length;
    expect(share).toBeGreaterThan(0.4);
    expect(share).toBeLessThan(0.6);
    expect(VEIL.crit).toBe(0.5);
    const until = me.ultimate?.until ?? 0;
    const plainRolls = Array.from({ length: 400 }, (_, hp) => isCrit({ id: me.id, job: "rogue" }, { id: 7, hp: hp + 1 }, "sword"));
    expect(Array.from({ length: 400 }, (_, hp) => isCrit(me, { id: 7, hp: hp + 1 }, "sword", until))).toEqual(plainRolls);
    expect(Array.from({ length: 400 }, (_, hp) => isCrit(me, { id: 7, hp: hp + 1 }, "sword", until - 1))).toEqual(rolls);
  });
});

test("each class's Ultimate, and the knockback each one's hits carry", () => {
  expect(ultimateOf("mage")).toBe("arcanebeam");
  expect(ultimateOf("archer")).toBe("galearrow");
  expect(ultimateOf("warrior")).toBe("rage");
  expect(ultimateOf("rogue")).toBe("shadowveil");
  expect(ultimateOf(undefined)).toBeNull();
  expect(castKnockback("galearrow")).toBe(GALE.knockback);
  expect(castKnockback("arcanebeam")).toBe(BEAM.knockback);
  expect(castKnockback("rage")).toBe(HIT_KNOCKBACK);
});
