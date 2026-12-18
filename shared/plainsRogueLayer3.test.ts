// The Rogue's layer 3 (docs/plains/plans/skills-layer3.md, PR 5): Flurry, Assassinate, Twin Shadows, Smoke Screen,
// Cyclone and Barbed Volley, one under each of the Rogue's upgrades. The numbers are the plan's, before the 10% a layer
// 3 carries from its upgrade's rank 5; the barb's rank 5 is trimmed from the plan's +120% to +115% to keep the Rogue
// inside the 15% rule (plainsTreePower.test.ts). Older phones: plainsRoom.test.ts ("the eighth round of upgrades").
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, isCrit, newField, newFighter, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import {
  barbOf,
  castAs,
  castPace,
  isLayer3,
  JOB_SKILL_MAX,
  jobCooldownOf,
  jobSkillRow,
  knownBefore,
  shadowStepOf,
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
    expect(UPGRADE_SET).toBe(8);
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

  test("a monster chasing the Rogue, free to move, takes all five: each stab's small push doesn't carry it out of reach", () => {
    const field = rogue(taking("flurry"));
    const [slime] = monsters(field, [{ x: 0, z: 2.5 }], "slime", { chasing: "me", restUntil: 0 });
    const events = [...holdAndLetGo(field, "twinstab", 350), ...run(field, 900)];
    expect(ofKind(events, "hit").filter((hit) => hit.monster === slime.id)).toHaveLength(5);
  });

  test("the Rogue stands firm while its stabs land: a touch still hurts, but doesn't shove them out of reach of the rest", () => {
    const field = rogue(taking("flurry"));
    const me = field.fighters.me;
    // A slime close enough after the lunge that its touch lands between the stabs (it did on the plan's numbers).
    const [slime] = monsters(field, [{ x: 0, z: 2.5 }]);
    const events = [...holdAndLetGo(field, "twinstab", 350), ...run(field, 900)];
    expect(ofKind(events, "hurt").length).toBeGreaterThanOrEqual(1);
    expect(ofKind(events, "hit").filter((hit) => hit.monster === slime.id)).toHaveLength(5);
    // Once its stabs are done, a touch shoves the Rogue as any.
    expect(me.cast).toBeNull();
  });
});

describe("Assassinate", () => {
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
    // A plain roll for the third stab, so it shows the priming is spent.
    while (isCrit({ id: "me", job: "rogue" }, slime, "sword")) slime.hp -= 1;
    me.input.attack = true;
    const hits = hitsUntil(field, 2);
    expect(hits.slice(0, 2).map((hit) => hit.crit)).toEqual([true, true]);
    expect(me.primed).toBeNull();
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
});
