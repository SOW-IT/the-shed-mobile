// The Rogue's layer 3 (docs/plains/plans/skills-layer3.md, PR 5): Flurry, Assassinate, Twin Shadows, Smoke Screen,
// Cyclone and Barbed Volley, one under each of the Rogue's upgrades. Their shapes are the plan's; their damage is cut so
// that each damage line adds about the same over its upgrade at rank 5 and the Rogue keeps inside the 15% rule
// (plainsTreePower.test.ts), with Twin Shadows' primed stabs counted (Fable on #1020). Older phones: plainsRoom.test.ts
// ("the eighth round: the Rogue's layer 3").
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, isCrit, newField, newFighter, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import {
  barbOf,
  castAs,
  castPace,
  flurryFirmUntil,
  isLayer3,
  JOB_SKILL_MAX,
  jobCooldownOf,
  jobSkillRow,
  knownBefore,
  shadowStepOf,
  skillLineDps,
  smokeScreenOf,
  UPGRADE_SET,
  upgradeFrom,
  upgradesOf,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const LAYER3 = ["flurry", "assassinate", "twinshadows", "smokescreen", "cyclone", "barbedvolley"] as const;
type Layer3 = (typeof LAYER3)[number];
const UPGRADE_OF: Record<Layer3, JobSkillId> = { flurry: "triplestab", assassinate: "backstab", twinshadows: "shadowstep", smokescreen: "smokebomb", cyclone: "bladestorm", barbedvolley: "daggervolley" };
/** The class skill, its upgrade at rank 5, and the layer 3 at `level`. */
const taking = (id: Layer3, level = 1): LearnedJobSkills => {
  const upgrade = UPGRADE_OF[id];
  return [{ id: upgradeFrom(upgrade) ?? upgrade, level: JOB_SKILL_MAX }, { id: upgrade, level: JOB_SKILL_MAX }, { id, level }];
};

const rogue = (learned: LearnedJobSkills, id = "me", at = { x: 0, z: 0 }, field = newField("plains1", T0, 11)) => {
  // The Plains 1 keeps open ground round (0, 0).
  addFighter(field, newFighter(id, { level: 30, exp: 0 }, at, T0, undefined, {}, [], "rogue", learned));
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
const press = (field: Field, skill: JobSkillId) => askCast(field, "me", skill, "cast", null);
const holdAndLetGo = (field: Field, skill: JobSkillId, heldMs: number) => {
  askCast(field, "me", skill, "charge", null);
  const charged = run(field, heldMs);
  askCast(field, "me", skill, "release", null, false, heldMs);
  return [...charged, ...run(field, STEP_MS)];
};
/** Sets the monster's HP to one at which a hit `prefix` doesn't crit by the class's chance, so its roll is the plain one. */
const plainRollAt = (m: Monster, prefix: string) => {
  while (isCrit({ id: "me", job: "rogue" }, m, prefix)) m.hp -= 1;
};
/** Runs on until `count` hits have landed, or 3 s have passed. */
const hitsUntil = (field: Field, count: number) => {
  let hits: Extract<FieldEvent, { kind: "hit" }>[] = [];
  for (let ms = 0; ms < 3000 && hits.length < count; ms += STEP_MS) hits = [...hits, ...ofKind(run(field, STEP_MS), "hit")];
  return hits;
};

describe("the Rogue's layer 3 in the tree", () => {
  test("one under each upgrade, in the eighth round", () => {
    for (const id of LAYER3) {
      expect(upgradesOf(UPGRADE_OF[id]), id).toEqual([id]);
      expect(isLayer3(id), id).toBe(true);
      expect(jobSkillRow(id).set, id).toBe(8);
      expect(jobSkillRow(id).job, id).toBe("rogue");
    }
    expect(UPGRADE_SET).toBeGreaterThanOrEqual(8);
  });

  test("each damage line's rank 1 beats its upgrade's rank 5, and at rank 5 each adds about 0.17 weapon hits a second over it", () => {
    const line = (id: JobSkillId, rank: number) => skillLineDps("rogue", id, rank).dps;
    for (const id of ["flurry", "assassinate", "twinshadows", "cyclone", "barbedvolley"] as const) {
      // Twin Shadows is counted as what it adds over a rank-5 Shadow Step, which the model counts as nothing.
      const upgrade = line(UPGRADE_OF[id], JOB_SKILL_MAX);
      expect(line(id, 1), id).toBeGreaterThan(upgrade);
      expect(line(id, JOB_SKILL_MAX) - upgrade, id).toBeGreaterThan(0.15);
      expect(line(id, JOB_SKILL_MAX) - upgrade, id).toBeLessThan(0.2);
    }
  });

  test("a press of the class skill, or of the upgrade (an older phone's), casts the layer 3", () => {
    for (const id of LAYER3) {
      const upgrade = UPGRADE_OF[id];
      const skill = upgradeFrom(upgrade) ?? upgrade;
      expect(castAs({ jobSkills: taking(id) }, skill), id).toBe(id);
      expect(castAs({ jobSkills: taking(id) }, upgrade), id).toBe(id);
    }
  });

  test("a phone that can't draw the eighth round is told the upgrade, and one before upgrades the class skill", () => {
    for (const id of LAYER3) {
      expect(knownBefore(id, 7), id).toBe(UPGRADE_OF[id]);
      expect(knownBefore(id, 3), id).toBe(upgradeFrom(UPGRADE_OF[id]));
    }
  });
});

describe("Flurry", () => {
  test("hold and let go: a lunge and four more stabs, every one on the monster lunged at", () => {
    const field = rogue(taking("flurry"));
    const [slime] = monsters(field, [{ x: 0, z: 2.5 }]);
    const events = [...holdAndLetGo(field, "twinstab", 350), ...run(field, 900)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "flurry", target: slime.id }]);
    const hits = ofKind(events, "hit");
    expect(hits.map((hit) => hit.skill)).toEqual(["flurry", "flurry", "flurry", "flurry", "flurry"]);
    expect(hits.every((hit) => hit.monster === slime.id)).toBe(true);
  });

  test("a lunge as long as it goes (a monster 3.5 off) still lands all five: the cast lasts to its last stab (CodeRabbit on #1020)", () => {
    const field = rogue(taking("flurry"));
    const [slime] = monsters(field, [{ x: 0, z: 3.5 }]);
    const events = [...holdAndLetGo(field, "twinstab", 350), ...run(field, 1000)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "flurry", target: slime.id }]);
    expect(ofKind(events, "hit").filter((hit) => hit.monster === slime.id)).toHaveLength(5);
  });

  test("a monster chasing the Rogue, free to move, takes all five: each stab's small push doesn't carry it out of reach", () => {
    const field = rogue(taking("flurry"));
    const [slime] = monsters(field, [{ x: 0, z: 2.5 }], "slime", { chasing: "me", restUntil: 0 });
    const events = [...holdAndLetGo(field, "twinstab", 350), ...run(field, 900)];
    expect(ofKind(events, "hit").filter((hit) => hit.monster === slime.id)).toHaveLength(5);
  });

  test("the Rogue stands firm while its stabs land: a touch still hurts, but doesn't shove them back", () => {
    const field = rogue(taking("flurry"));
    const me = field.fighters.me;
    // A slime close enough after the lunge that its touch lands between the stabs (it did on the plan's numbers).
    const [slime] = monsters(field, [{ x: 0, z: 2.5 }]);
    let events = holdAndLetGo(field, "twinstab", 350);
    const cast = me.cast;
    expect(cast?.skill).toBe("flurry");
    // Through the lunge, then step by step to the last stab: once forward, the Rogue never goes back.
    events = [...events, ...run(field, 250)];
    const landed = me.z;
    let back = 0;
    while (me.cast?.hitsAt && me.cast.hitsAt.length > 0) {
      events = [...events, ...run(field, STEP_MS)];
      back = Math.max(back, landed - me.z);
    }
    expect(ofKind(events, "hurt").length).toBeGreaterThanOrEqual(1);
    expect(back).toBe(0);
    expect(ofKind(events, "hit").filter((hit) => hit.monster === slime.id)).toHaveLength(5);
    // The phone stands firm as long (usePlainsRoom): to the last stab, which the room lands at the step it falls in.
    const lastStab = ofKind(events, "hit").at(-1)?.at ?? 0;
    const firmUntil = flurryFirmUntil(cast?.at ?? 0, cast?.moveMs ?? 0);
    expect(lastStab - firmUntil).toBeGreaterThanOrEqual(0);
    expect(lastStab - firmUntil).toBeLessThan(STEP_MS);
  });
});

describe("Assassinate", () => {
  test("lands just behind its monster, and phones are told that spot", () => {
    const field = rogue(taking("assassinate"));
    monsters(field, [{ x: 0, z: 3 }]);
    press(field, "backstab");
    const [cast] = ofKind(run(field, STEP_MS), "cast");
    expect(field.fighters.me.x).toBeCloseTo(0, 6);
    expect(field.fighters.me.z).toBeCloseTo(3.9, 6);
    expect(cast.to?.x).toBeCloseTo(0, 6);
    expect(cast.to?.z).toBeCloseTo(3.9, 6);
  });

  test("a kill makes it ready again at once, and the hit says so; a monster that lives leaves the cooldown running", () => {
    const field = rogue(taking("assassinate"));
    const me = field.fighters.me;
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    slime.hp = 1;
    press(field, "backstab");
    const killed = [...run(field, STEP_MS), ...run(field, 400)];
    expect(ofKind(killed, "cast")).toMatchObject([{ skill: "assassinate", target: slime.id }]);
    expect(ofKind(killed, "hit")).toMatchObject([{ skill: "assassinate", monster: slime.id, again: true }]);
    expect(me.readyAt.assassinate ?? 0).toBeLessThanOrEqual(field.now);

    const [tough] = monsters(field, [{ x: me.x, z: me.z + 3 }]);
    me.heading = 0;
    press(field, "backstab");
    const lived = [...run(field, STEP_MS), ...run(field, 400)];
    expect(ofKind(lived, "hit")).toMatchObject([{ skill: "assassinate", monster: tough.id }]);
    expect(ofKind(lived, "hit")[0].again).toBeUndefined();
    expect(me.readyAt.assassinate).toBeGreaterThan(field.now + jobCooldownOf("assassinate", 1) / 2);
  });
});

describe("Assassinate and a barb (CodeRabbit on #1020)", () => {
  /** A Rogue with both, a slime in front barbed by their own volley, then Assassinate at `hp`. */
  const assassinateBarbed = (hp: number) => {
    const field = rogue([...taking("assassinate"), ...taking("barbedvolley").slice(1)]);
    const me = field.fighters.me;
    const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
    press(field, "fanofknives");
    run(field, STEP_MS);
    run(field, 400);
    slime.hp = hp;
    me.readyAt.assassinate = 0;
    press(field, "backstab");
    const events = [...run(field, STEP_MS), ...run(field, 400)];
    return { field, me, slime, hits: ofKind(events, "hit").filter((hit) => hit.monster === slime.id) };
  };

  test("the barb torn by Assassinate's stab comes after it, as its own hit: the stab keeps what marks it", () => {
    const { slime, hits } = assassinateBarbed(50_000);
    expect(slime.barb).toBeUndefined();
    expect(hits.map((hit) => [hit.skill, hit.torn ?? false])).toEqual([["assassinate", false], ["barbedvolley", true]]);
  });

  test("a kill the barb makes, after a stab that left the monster alive, doesn't make Assassinate ready again", () => {
    // The HP at which the stab leaves it alive and the barb kills it: searched, as each roll depends on the HP.
    let found: ReturnType<typeof assassinateBarbed> | undefined;
    const { hits: big } = assassinateBarbed(50_000);
    const [stab, tear] = big.map((hit) => hit.damage);
    for (let hp = stab - 40; hp < stab + tear + 40 && !found; hp++) {
      const tried = assassinateBarbed(hp);
      const [stab, tear] = tried.hits;
      if (stab?.skill === "assassinate" && (stab.left ?? 0) > 0 && tear?.torn && tear.left === 0) found = tried;
    }
    expect(found).toBeDefined();
    if (!found) return;
    expect(found.hits.some((hit) => hit.again)).toBe(false);
    expect(found.me.readyAt.assassinate).toBeGreaterThan(found.field.now);
  });
});

describe("a volley onto a monster that already has a barb", () => {
  const volley = (field: Field, id: string) => {
    field.fighters[id].readyAt.barbedvolley = 0;
    askCast(field, id, "fanofknives", "cast", null);
    return ofKind([...run(field, STEP_MS), ...run(field, 400)], "hit").map((hit) => [hit.by, hit.torn ?? false]);
  };

  test("tears the barb that was there, for whoever threw it, and leaves its own in", () => {
    const field = rogue(taking("barbedvolley"));
    rogue(taking("barbedvolley"), "two", { x: 0, z: 0.2 }, field);
    const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
    expect(volley(field, "me")).toEqual([["me", false]]);
    expect(volley(field, "two")).toEqual([["two", false], ["me", true]]);
    expect(slime.barb?.by).toBe("two");
    // The next hit tears the second Rogue's.
    expect(volley(field, "me")).toEqual([["me", false], ["two", true]]);
    expect(slime.barb?.by).toBe("me");
  });

  test("a barb past its time is replaced, untorn, and the new one stays for the next hit", () => {
    const field = rogue(taking("barbedvolley"));
    const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
    volley(field, "me");
    run(field, barbOf(1).ms + STEP_MS);
    slime.x = 0;
    slime.z = 1.2;
    expect(volley(field, "me")).toEqual([["me", false]]);
    expect(slime.barb?.until).toBeGreaterThan(field.now);
  });
});

describe("a barb torn by another class's skill (CodeRabbit on #1020)", () => {
  test("a Mage's Fireball on a barbed monster keeps its burst on its own hit; the tear is a hit of its own after it", () => {
    const field = rogue(taking("barbedvolley"));
    addFighter(field, newFighter("mage", { level: 30, exp: 0 }, { x: 0, z: -1.5 }, T0, undefined, {}, [], "mage", [{ id: "twinclaw", level: JOB_SKILL_MAX }, { id: "blink", level: JOB_SKILL_MAX }, { id: "groupheal", level: JOB_SKILL_MAX }, { id: "fireball", level: JOB_SKILL_MAX }]));
    const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
    press(field, "fanofknives");
    run(field, STEP_MS);
    run(field, 400);
    expect(slime.barb?.by).toBe("me");
    askCast(field, "mage", "twinclaw", "cast", null);
    let events: FieldEvent[] = [];
    for (let ms = 0; ms < 2000 && !events.some((e) => e.kind === "hit" && e.torn); ms += STEP_MS) events = [...events, ...run(field, STEP_MS)];
    const hits = ofKind(events, "hit").filter((hit) => hit.monster === slime.id);
    const ball = hits.find((hit) => hit.by === "mage" && hit.skill === "fireball");
    const torn = hits.find((hit) => hit.torn);
    expect(ball?.burst).toBeGreaterThan(0);
    expect(torn?.by).toBe("me");
    expect(torn?.burst).toBeUndefined();
    expect(hits.findIndex((hit) => hit.torn)).toBeGreaterThan(hits.findIndex((hit) => hit.by === "mage" && hit.skill === "fireball"));
  });
});

describe("Twin Shadows", () => {
  test("a sidestep, then the next two stabs are sure critical hits, and the third rolls as any", () => {
    const field = rogue(taking("twinshadows"));
    const me = field.fighters.me;
    press(field, "dodge");
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "twinshadows" }]);
    const step = shadowStepOf(1, "twinshadows");
    expect(me.primed).toEqual({ until: cast[0].at + step.ms, bonus: step.bonus, left: 2 });
    run(field, 200);
    const [slime] = monsters(field, [{ x: me.x + Math.sin(me.heading), z: me.z + Math.cos(me.heading) }]);
    me.input.attack = true;
    const hits = hitsUntil(field, 2);
    expect(hits.slice(0, 2).map((hit) => hit.crit)).toEqual([true, true]);
    expect(me.primed).toBeNull();
    // The third rolls as any stab: at an HP where the roll is a plain one, it is.
    plainRollAt(slime, "sword");
    const [third] = hitsUntil(field, 1);
    me.input.attack = false;
    expect(third.crit).toBeUndefined();
  });
});

describe("Smoke Screen", () => {
  test("a cloud where the Rogue stepped from: a teammate in it is lost to what chases them, one outside isn't, nor a boss", () => {
    const field = rogue(taking("smokescreen"));
    rogue([], "inside", { x: 1, z: 0 }, field);
    rogue([], "outside", { x: 9, z: 0 }, field);
    const [onInside, onOutside] = monsters(field, [{ x: 4, z: 4 }, { x: 12, z: 4 }], "slime", { restUntil: 0 });
    onInside.chasing = "inside";
    onOutside.chasing = "outside";
    field.monsters.push({ ...onInside, id: 300, kind: "giant-snail", x: -4, z: -4, chasing: "inside", nextStompAt: Infinity });
    const boss = field.monsters[2];
    press(field, "dodge");
    const cast = ofKind(run(field, STEP_MS), "cast");
    const cloud = smokeScreenOf(1);
    expect(cast).toMatchObject([{ skill: "smokescreen", spot: { x: 0, z: 0 }, size: cloud.radius, lasts: cloud.ms }]);
    expect([onInside.chasing, onOutside.chasing, boss.chasing]).toEqual([null, "outside", "inside"]);
    // The cloud stays its whole time, then the chase is taken up again half a second after.
    run(field, cloud.ms - 200);
    expect(onInside.chasing).toBeNull();
    run(field, 900);
    expect(onInside.chasing).toBe("inside");
  });
});

describe("Smoke Screen, hit from inside", () => {
  test("a teammate in the cloud who hits a monster is found by it, and it stays on them while they're in the cloud; the others it lost stay lost", () => {
    const field = rogue(taking("smokescreen"));
    rogue([], "inside", { x: 1, z: 0 }, field);
    const [hit, other] = monsters(field, [{ x: 1, z: 1.4 }, { x: -3, z: 3 }], "slime", { restUntil: 0, chasing: "inside" });
    // Lost in the cloud, it doesn't wander out of the teammate's reach.
    hit.restUntil = Infinity;
    other.chasing = "me";
    press(field, "dodge");
    run(field, STEP_MS);
    expect([hit.chasing, other.chasing]).toEqual([null, null]);
    // The teammate swings at the slime beside them, from inside the cloud.
    const inside = field.fighters.inside;
    inside.heading = 0;
    inside.input.attack = true;
    let landed = false;
    for (let ms = 0; ms < 1500 && !landed; ms += STEP_MS) landed = ofKind(run(field, STEP_MS), "hit").some((e) => e.monster === hit.id && e.by === "inside");
    inside.input.attack = false;
    expect(landed).toBe(true);
    run(field, 600);
    expect(hit.chasing).toBe("inside");
    expect(other.chasing).toBeNull();
  });
});

describe("Cyclone", () => {
  test("five hits on what is round the Rogue, who can walk while spinning, at 60% of their pace", () => {
    const field = rogue(taking("cyclone"));
    const [near, out] = monsters(field, [{ x: 0, z: 2 }, { x: 0, z: 4.5 }]);
    press(field, "fanofknives");
    const events = [...run(field, STEP_MS), ...run(field, 1300)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "cyclone", size: 3.8, lasts: 1200 }]);
    expect(ofKind(events, "hit").filter((hit) => hit.monster === near.id)).toHaveLength(5);
    expect(out.hp).toBe(50_000);
    expect(castPace("cyclone")).toBe(0.6);
  });

  test("the Rogue walks at 60% of their pace while it spins", () => {
    const walked = (spin: boolean) => {
      const field = rogue(taking("cyclone"));
      monsters(field, []);
      const me = field.fighters.me;
      if (spin) {
        press(field, "fanofknives");
        run(field, STEP_MS);
      }
      const from = { x: me.x, z: me.z };
      me.input.stick = { x: 1, z: 0 };
      run(field, 500);
      return Math.hypot(me.x - from.x, me.z - from.z);
    };
    expect(walked(true) / walked(false)).toBeCloseTo(0.6, 2);
  });

  test("a monster chasing the Rogue, free to move, takes nearly every spin: the push is small enough to keep it in", () => {
    const field = rogue(taking("cyclone"));
    const [slime] = monsters(field, [{ x: 0, z: 2 }], "slime", { chasing: "me", restUntil: 0 });
    press(field, "fanofknives");
    const events = [...run(field, STEP_MS), ...run(field, 1300)];
    expect(ofKind(events, "hit").filter((hit) => hit.monster === slime.id).length).toBeGreaterThanOrEqual(4);
  });
});

describe("Barbed Volley", () => {
  test("a barb in each monster hit; the Rogue's next hit on one tears it out, for more; one left 5 s falls out unused", () => {
    const field = rogue(taking("barbedvolley"));
    const me = field.fighters.me;
    const [close, far] = monsters(field, [{ x: 0, z: 1.2 }, { x: 0.4, z: 5 }]);
    press(field, "fanofknives");
    const thrown = [...run(field, STEP_MS), ...run(field, 400)];
    expect(ofKind(thrown, "hit").map((hit) => hit.monster).sort()).toEqual([close.id, far.id]);
    expect(close.barb).toMatchObject({ by: "me", more: barbOf(1).more });
    expect(far.barb?.until).toBe(ofKind(thrown, "hit")[0].at + barbOf(1).ms);
    // A stab on the close one: its hit, then the barb torn out, a second hit marked `torn`.
    me.input.attack = true;
    const stabbed = hitsUntil(field, 2);
    me.input.attack = false;
    expect(stabbed.filter((hit) => hit.monster === close.id && hit.torn)).toHaveLength(1);
    expect(close.barb).toBeUndefined();
    run(field, barbOf(1).ms);
    me.input.attack = false;
    expect(far.barb).toBeDefined();
    // Past its 5 s the next hit tears nothing.
    me.x = far.x;
    me.z = far.z - 1;
    me.heading = 0;
    me.input.attack = true;
    const late = hitsUntil(field, 2);
    expect(late.filter((hit) => hit.torn)).toEqual([]);
  });

  test("another player's hit tears it: the extra is the Rogue's, and the monster stays on the one who tore it", () => {
    const field = rogue(taking("barbedvolley"));
    rogue([], "ally", { x: 0, z: 2.6 }, field);
    const [slime] = monsters(field, [{ x: 0, z: 1.6 }], "slime", { restUntil: 0 });
    press(field, "fanofknives");
    run(field, STEP_MS);
    run(field, 400);
    expect(slime.barb?.by).toBe("me");
    // The ally, beyond the slime, turns and stabs it.
    const ally = field.fighters.ally;
    ally.heading = Math.PI;
    ally.input.attack = true;
    let events: FieldEvent[] = [];
    for (let ms = 0; ms < 1500 && !events.some((e) => e.kind === "hit" && e.torn); ms += STEP_MS) events = [...events, ...run(field, STEP_MS)];
    ally.input.attack = false;
    const hits = ofKind(events, "hit").filter((hit) => hit.monster === slime.id);
    expect(hits.find((hit) => hit.by === "ally" && !hit.torn)).toBeDefined();
    expect(hits.find((hit) => hit.torn)?.by).toBe("me");
    expect(slime.barb).toBeUndefined();
    expect(slime.chasing).toBe("ally");
  });
});
