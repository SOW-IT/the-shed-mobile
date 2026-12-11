// The Warrior's ultimate, Awakening (id "rage"; Daniel, 11 Dec 2026: "change
// the warrior ultimate to be like bankai / Passive type of cleave on all basic
// attacks + lifesteal + higher critical hit rate, all in one"). Rage's speed,
// cut and steadiness are in plainsUltimates.test.ts; here, what it adds.
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, isCrit, maxHp, newField, newFighter, steer, type Field, type FieldEvent, type Monster } from "./plains";
import { RAGE, ULTIMATES } from "./plainsUltimates";

const T0 = 1_000_000;

const warrior = () => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level: 15, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "warrior"));
  return field;
};

const monsters = (field: Field, spots: { x: number; z: number }[]) => {
  field.monsters = spots.map((at, n): Monster => ({ id: 100 + n, kind: "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: 100_000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: Infinity, push: null, bornAt: -Infinity }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
const awaken = (field: Field) => {
  field.fighters.me.ult = 1;
  askCast(field, "me", "rage", "cast", null);
  run(field, 600);
  expect(field.fighters.me.ultimate?.skill).toBe("rage");
};
/** One basic swing, facing +z: the events from the press until it has landed. */
const swing = (field: Field) => {
  steer(field, "me", { attack: true });
  const events = run(field, 700);
  steer(field, "me", { attack: false });
  return events;
};
// In front: one in the swing's 2-unit arc, one just past it, 1 unit behind the first, and one far off.
const PACK = [{ x: 0, z: 1.5 }, { x: 0, z: 2.5 }, { x: 4, z: 4 }];

describe("Awakening's name and words", () => {
  test("it is called Awakening and says all it does in one sentence", () => {
    expect(ULTIMATES.rage.name).toBe("Awakening");
    expect(ULTIMATES.rage.blurb).toMatch(/critical hits/);
    // Only basic swings cleave and heal: a skill's hit doesn't (CodeRabbit on #895).
    expect(ULTIMATES.rage.blurb).toMatch(/basic swings cleave/);
    expect(ULTIMATES.rage.blurb).toMatch(/and heal you\./);
    expect(RAGE).toMatchObject({ cleave: 0.55, cleaveRadius: 1.2, lifesteal: 0.18, stealCap: 0.06, crit: 0.25 });
  });
});

describe("cleave on every basic swing", () => {
  test("without Awakening, a swing hits only its arc", () => {
    const field = warrior();
    const [front, behind, far] = monsters(field, PACK);
    const hits = ofKind(swing(field), "hit");
    expect(hits.map((h) => h.monster)).toEqual([front.id]);
    expect([behind.hp, far.hp]).toEqual([100_000, 100_000]);
  });

  test("awake, the swing also cleaves into the monster beside the one it hit, for less, and once; not the one far off", () => {
    const field = warrior();
    const [front, behind, far] = monsters(field, PACK);
    awaken(field);
    const hits = ofKind(swing(field), "hit");
    expect(hits.map((h) => h.monster).sort()).toEqual([front.id, behind.id]);
    expect(far.hp).toBe(100_000);
    const main = hits.find((h) => h.monster === front.id);
    const cleaved = hits.find((h) => h.monster === behind.id);
    // 55% of the swing's share; a critical hit could lift one, so compare the plain rolls' range.
    expect(cleaved && main && !cleaved.crit && !main.crit ? cleaved.damage < main.damage : true).toBe(true);
    // The phone pushes the cleaved one away from the one beside it, as the room does, not away from the Warrior.
    expect(main?.pushedFrom).toBeUndefined();
    expect(cleaved?.pushedFrom).toEqual({ x: PACK[0].x, z: PACK[0].z });
  });

  test("once it ends, the swing hits only its arc again", () => {
    const field = warrior();
    const [front] = monsters(field, PACK);
    awaken(field);
    run(field, RAGE.lastsMs);
    expect(field.fighters.me.ultimate).toBeNull();
    expect(ofKind(swing(field), "hit").map((h) => h.monster)).toEqual([front.id]);
  });
});

describe("lifesteal", () => {
  test("a swing heals 18% of the damage it dealt, the cleave's too", () => {
    const field = warrior();
    monsters(field, PACK);
    awaken(field);
    const me = field.fighters.me;
    me.hp = 50;
    const events = swing(field);
    const dealt = ofKind(events, "hit").reduce((sum, h) => sum + h.damage, 0);
    const heals = ofKind(events, "heal");
    expect(heals).toEqual([{ kind: "heal", fighter: "me", by: "me", healed: Math.min(Math.round(dealt * RAGE.lifesteal), Math.round(maxHp(me.level, me.job) * RAGE.stealCap)) }]);
    expect(me.hp).toBe(50 + heals[0].healed);
  });

  test("a big pack heals no more than 6% of max HP a swing", () => {
    const field = warrior();
    // Eight in the arc, each with more beside it.
    monsters(field, Array.from({ length: 12 }, (_, n) => ({ x: -0.9 + (n % 4) * 0.6, z: 1 + Math.floor(n / 4) * 0.5 })));
    awaken(field);
    const me = field.fighters.me;
    me.hp = 20;
    const events = swing(field);
    const dealt = ofKind(events, "hit").reduce((sum, h) => sum + h.damage, 0);
    const cap = Math.round(maxHp(me.level, me.job) * RAGE.stealCap);
    expect(Math.round(dealt * RAGE.lifesteal)).toBeGreaterThan(cap);
    expect(ofKind(events, "heal").map((h) => h.healed)).toEqual([cap]);
  });

  test("at full HP nothing is healed, and without Awakening a swing never heals", () => {
    const awake = warrior();
    monsters(awake, PACK);
    awaken(awake);
    expect(ofKind(swing(awake), "heal")).toEqual([]);
    const plain = warrior();
    monsters(plain, PACK);
    plain.fighters.me.hp = 50;
    expect(ofKind(swing(plain), "heal")).toEqual([]);
  });
});

describe("critical hits", () => {
  test("awake, the Warrior crits about 30% of the time (5% + 25 points), and about 5% once it ends", () => {
    const field = warrior();
    awaken(field);
    const me = field.fighters.me;
    // The roll is a hash of who, what and the monster's HP: over many monsters and HPs it is close to the chance.
    const rolls = (now: number) => Array.from({ length: 4000 }, (_, n) => isCrit({ ...me, id: `p${n % 97}` }, { id: n % 40, hp: ((n * 7919) % 5000) + 1 }, "sword", now));
    const shareOf = (all: boolean[]) => all.filter(Boolean).length / all.length;
    const awake = rolls(field.now);
    const after = rolls(me.ultimate?.until ?? 0);
    expect(shareOf(awake)).toBeGreaterThan(0.26);
    expect(shareOf(awake)).toBeLessThan(0.34);
    expect(shareOf(after)).toBeGreaterThan(0.03);
    expect(shareOf(after)).toBeLessThan(0.07);
    // The same roll: whatever crits without it crits awake.
    expect(after.every((crit, n) => !crit || awake[n])).toBe(true);
  });
});
