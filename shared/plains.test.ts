import { describe, expect, test } from "vitest";
import {
  arrivalSpot,
  isPlainsMap,
  questExp,
  questBefore,
  questGoal,
  questMark,
  questOpen,
  questsOn,
  QUESTS,
  QUEST_IDS,
  SPOILS,
  spoilPrice,
  expToNext,
  walkStep,
  isQuestId,
  questsAfterKills,
  acceptClaim,
  addFighter,
  advance,
  BUMP_GUARD_MS,
  CHECKPOINT_MS,
  deathPenalty,
  dealtMultiplier,
  EXP_TO_NEXT,
  gainExp,
  GIVE_UP_MS,
  HIT_AT_MS,
  HIT_STUN_MS,
  KNOCKBACK,
  MAX_LEVEL,
  maxHp,
  monsterCount,
  MONSTERS,
  newField,
  newFighter,
  NOTHING_PENDING,
  pendingAfter,
  PLAINS,
  recommendedLabel,
  askDrink,
  RESPAWN_MS,
  saveDue,
  steer,
  removeFighter,
  STEP_MS,
  SWING_MS,
  takenMultiplier,
  type Field,
  type FieldEvent,
  type Monster,
  type SpoilId,
  LOCK_RANGE,
  KNOCK_MS,
  fleeCost,
  PORTAL_STAND_MS,
  SPAWN_MS,
  spawning,
  lockOn,
  setAutoLock,
} from "./plains";
import { DRINK_GAP_MS, type Potions } from "./plainsPotions";
import { WALK_SPEED } from "./world";

const T0 = 1_000_000;

const fieldWith = (people: string[] = ["me"], seed = 7) => {
  const field = newField("plains1", T0, seed);
  for (const id of people) addFighter(field, newFighter(id, { level: 1, exp: 0 }, { x: 0, z: 0 }, T0));
  return field;
};

const only = (field: Field, at: { x: number; z: number }, patch: Partial<Monster> = {}) => {
  field.monsters = [{ ...field.monsters[0], x: at.x, z: at.z, hp: MONSTERS["green-snail"].hp, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, bornAt: -Infinity, ...patch }];
  field.respawns = [Infinity, ...Array.from({ length: 20 }, () => Infinity)];
  return field.monsters[0];
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

describe("levels and EXP", () => {
  test("leaving early costs a tenth of your EXP, rounded down", () => {
    expect(fleeCost(0)).toBe(0);
    expect(fleeCost(9)).toBe(0);
    expect(fleeCost(47)).toBe(4);
  });

  test("5,850 EXP takes you from level 1 to 10, where it stops", () => {
    expect(EXP_TO_NEXT.reduce((a, b) => a + b, 0)).toBe(5850);
    expect(gainExp({ level: 1, exp: 0 }, 5850)).toEqual({ level: MAX_LEVEL, exp: 0, levels: 9 });
    expect(gainExp({ level: 10, exp: 0 }, 500)).toEqual({ level: 10, exp: 0, levels: 0 });
  });

  test("one batch can carry you over a level with the rest left over", () => {
    expect(gainExp({ level: 1, exp: 40 }, 20)).toEqual({ level: 2, exp: 10, levels: 1 });
  });

  test("HP is 50 at level 1 and 10 more a level", () => {
    expect(maxHp(1)).toBe(50);
    expect(maxHp(3)).toBe(70);
  });

  test("dying takes half the EXP towards the next level and never a level", () => {
    expect(deathPenalty({ level: 3, exp: 131 })).toEqual({ level: 3, exp: 66, lost: 65 });
    expect(deathPenalty({ level: 2, exp: 0 })).toEqual({ level: 2, exp: 0, lost: 0 });
  });

  test("a monster above you takes 10% less from you a level, never under 20%, and hits 15% harder", () => {
    expect(dealtMultiplier(1, 1)).toBe(1);
    expect(dealtMultiplier(1, 3)).toBeCloseTo(0.8);
    expect(dealtMultiplier(1, 20)).toBe(0.2);
    expect(takenMultiplier(1, 3)).toBeCloseTo(1.3);
    expect(takenMultiplier(5, 3)).toBe(1);
  });

  test("the portal shows the map's recommended levels", () => {
    expect(recommendedLabel("plains1")).toBe("Lv. 1-3");
  });
});

describe("snails", () => {
  test("6 plus 2 a person, at most 20", () => {
    expect(monsterCount(1)).toBe(8);
    expect(monsterCount(3)).toBe(12);
    expect(monsterCount(20)).toBe(20);
    expect(fieldWith().monsters).toHaveLength(8);
  });

  test("they spawn away from everyone", () => {
    const field = fieldWith();
    for (const m of field.monsters) expect(Math.hypot(m.x, m.z)).toBeGreaterThanOrEqual(5);
  });

  test("they wander and don't chase someone standing close by", () => {
    const field = fieldWith();
    const snail = only(field, { x: 2, z: 0 }, { restUntil: T0 });
    run(field, 10_000);
    expect(snail.chasing).toBeNull();
  });

  test("a hit makes it chase whoever hit it, slower than you walk, so you can get away", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = Math.PI / 2;
    const snail = only(field, { x: 1.2, z: 0 });
    me.input.attack = true;
    run(field, HIT_AT_MS + STEP_MS);
    me.input.attack = false;
    expect(snail.chasing).toBe("me");
    me.x = -6;
    run(field, HIT_STUN_MS);
    const before = snail.x;
    run(field, 1000);
    expect(before - snail.x).toBeCloseTo(MONSTERS["green-snail"].chaseSpeed, 1);
    expect(MONSTERS["green-snail"].chaseSpeed).toBeLessThan(WALK_SPEED);
  });

  test("it gives up 5 seconds after you're more than 8 steps away, keeping its HP", () => {
    const field = fieldWith();
    const snail = only(field, { x: 0, z: 0 }, { chasing: "me", hp: 10 });
    Object.assign(field.fighters.me, { x: 11, z: 9 });
    const held = (ms: number) => {
      for (let t = 0; t < ms; t += STEP_MS) {
        Object.assign(snail, { x: 0, z: 0 });
        run(field, STEP_MS);
      }
    };
    held(GIVE_UP_MS - STEP_MS);
    expect(snail.chasing).toBe("me");
    held(2 * STEP_MS);
    expect(snail.chasing).toBeNull();
    expect(snail.hp).toBe(10);
  });

  test("a dead snail is replaced 4 seconds later", () => {
    const field = fieldWith();
    const before = field.monsters.length;
    const me = field.fighters.me;
    me.heading = 0;
    const first = field.monsters[0];
    Object.assign(first, { x: 0, z: 1, hp: 1, restUntil: Infinity, bornAt: -Infinity });
    for (const m of field.monsters.slice(1)) Object.assign(m, { x: 10, z: -8, restUntil: Infinity });
    me.input.attack = true;
    const events = run(field, HIT_AT_MS + STEP_MS);
    me.input.attack = false;
    expect(ofKind(events, "kill")).toHaveLength(1);
    expect(field.monsters).toHaveLength(before - 1);
    run(field, RESPAWN_MS - STEP_MS);
    expect(field.monsters).toHaveLength(before - 1);
    run(field, 2 * STEP_MS);
    expect(field.monsters).toHaveLength(before);
    const fresh = field.monsters[field.monsters.length - 1];
    expect(spawning(field, fresh)).toBe(true);
    Object.assign(fresh, { x: me.x, z: me.z + 0.5 });
    me.input.attack = true;
    expect(ofKind(run(field, SWING_MS), "hit")).toHaveLength(0);
    expect(me.hp).toBe(maxHp(1));
    me.input.attack = false;
    run(field, SPAWN_MS);
    expect(spawning(field, fresh)).toBe(false);
  });
});

describe("fighting", () => {
  test("holding attack swings every 0.6 s, kills a green snail and gives 2 EXP", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const snail = only(field, { x: 0, z: 1 });
    me.input.attack = true;
    const swings = run(field, 2 * SWING_MS);
    expect(ofKind(swings, "hit").map((hit) => hit.by)).toEqual(["me", "me"]);
    const events = [...swings, ...run(field, 8000)];
    const hits = ofKind(events, "hit");
    expect(hits.length).toBeGreaterThanOrEqual(3);
    for (const hit of hits) expect(hit.damage).toBeGreaterThanOrEqual(6);
    for (const hit of hits) expect(hit.damage).toBeLessThanOrEqual(9);
    expect(ofKind(events, "kill")).toMatchObject([{ monster: snail.id, exp: { me: 2 } }]);
    expect(me.exp).toBe(2);
  });

  test("nothing behind you or out of reach is hit", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = 0;
    only(field, { x: 0, z: -1 });
    me.input.attack = true;
    expect(ofKind(run(field, SWING_MS), "hit")).toHaveLength(0);
    only(field, { x: 0, z: 1.6 });
    expect(ofKind(run(field, SWING_MS), "hit")).toHaveLength(0);
  });

  test("bumping into a snail hurts and pushes you back a step, but your swing carries on, and it doesn't make the snail chase", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = Math.PI / 2;
    const snail = only(field, { x: 3, z: 0 }, { damage: {} });
    me.input.attack = true;
    run(field, STEP_MS);
    const started = me.swingAt;
    expect(started).not.toBeNull();
    snail.x = 0.4;
    const events = run(field, STEP_MS);
    const [hurt] = ofKind(events, "hurt");
    expect(hurt.damage).toBeGreaterThanOrEqual(8);
    expect(hurt.damage).toBeLessThanOrEqual(10);
    expect(me.hp).toBe(50 - hurt.damage);
    expect(me.x).toBeGreaterThan(-KNOCKBACK);
    run(field, KNOCK_MS);
    expect(me.x).toBeCloseTo(-KNOCKBACK, 5);
    expect(me.swingAt).toBe(started);
    expect(snail.chasing).toBeNull();
    me.input.attack = false;
    snail.x = me.x + 0.3;
    expect(ofKind(run(field, BUMP_GUARD_MS - 2 * STEP_MS), "hurt")).toHaveLength(0);
  });

  test("while you swing you stay put, and the stick only turns you", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    only(field, { x: 6, z: 6 });
    me.input.attack = true;
    run(field, STEP_MS);
    me.input.attack = false;
    steer(field, "me", { stick: { x: 1, z: 0 } });
    run(field, STEP_MS * 3);
    expect({ x: me.x, z: me.z, walking: me.walking }).toEqual({ x: 0, z: 0, walking: false });
    expect(me.heading).toBeCloseTo(Math.PI / 2);
    run(field, SWING_MS);
    expect(me.x).toBeGreaterThan(0);
  });

  test("locking on keeps you facing the snail whichever way you walk, until it's gone or far away", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const snail = only(field, { x: 0, z: 3 });
    lockOn(field, "me", 999);
    expect(me.lockedOn).toBeNull();
    lockOn(field, "me", snail.id);
    steer(field, "me", { stick: { x: 1, z: 0 } });
    run(field, STEP_MS * 4);
    expect(me.x).toBeGreaterThan(0);
    expect(me.heading).toBeCloseTo(Math.atan2(snail.x - me.x, snail.z - me.z));
    snail.x = LOCK_RANGE + 2;
    run(field, STEP_MS);
    expect(me.lockedOn).toBeNull();
    lockOn(field, "me", snail.id);
    lockOn(field, "me", null);
    expect(me.lockedOn).toBeNull();
  });

  test("a locked-on snail in reach is the one you hit, and hitting one locks on unless auto-lock is off", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = 0;
    const snail = only(field, { x: 0, z: 1 });
    me.input.attack = true;
    run(field, HIT_AT_MS + STEP_MS);
    expect(me.lockedOn).toBe(snail.id);
    const other = only(field, { x: 0, z: 1 });
    setAutoLock(field, "me", false);
    me.lockedOn = null;
    run(field, SWING_MS + HIT_AT_MS);
    expect(other.hitAt).toBeGreaterThan(0);
    expect(me.lockedOn).toBeNull();
    const behind = only(field, { x: 0, z: -1 });
    lockOn(field, "me", behind.id);
    expect(ofKind(run(field, SWING_MS), "hit").map((hit) => hit.monster)).toEqual([behind.id]);
    setAutoLock(field, "nobody", true);
    lockOn(field, "nobody", behind.id);
  });

  test("a locked-on snail that is still fading in can't be hit", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = 0;
    const snail = only(field, { x: 0, z: 1 }, { bornAt: field.now });
    lockOn(field, "me", snail.id);
    me.input.attack = true;
    expect(ofKind(run(field, HIT_AT_MS + STEP_MS), "hit")).toHaveLength(0);
    expect(me.lockedOn).toBe(snail.id);
  });

  test("holding attack starts the next swing the moment the last one ends", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    only(field, { x: 6, z: 6 });
    me.input.attack = true;
    run(field, STEP_MS);
    const first = field.now;
    expect(me.swingAt).toBe(first);
    run(field, SWING_MS);
    expect(me.swingAt).toBe(first + SWING_MS);
    me.input.attack = false;
    run(field, SWING_MS);
    expect(me.swingAt).toBeNull();
  });

  test("the stick walks you no faster than walking speed, whichever way it points", () => {
    for (const stick of [{ x: 1, z: 0.5 }, { x: 1, z: 1 }, { x: 0.3, z: 0.4 }]) {
      const field = fieldWith();
      const me = field.fighters.me;
      only(field, { x: 8, z: 8 });
      steer(field, "me", { stick });
      run(field, 1000);
      expect(Math.hypot(me.x, me.z), JSON.stringify(stick)).toBeCloseTo(WALK_SPEED * Math.min(1, Math.hypot(stick.x, stick.z)), 5);
    }
  });

  test("a bump on the step the portal wait would end keeps you in the field", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const pad = PLAINS.plains1.portals[0];
    const snail = only(field, { x: 0, z: 0 });
    Object.assign(me, { x: pad.x, z: pad.z });
    expect(ofKind(run(field, PORTAL_STAND_MS), "portal")).toHaveLength(0);
    Object.assign(snail, { x: me.x + 0.4, z: me.z });
    const events = run(field, STEP_MS);
    expect(ofKind(events, "hurt")).toHaveLength(1);
    expect(ofKind(events, "portal")).toHaveLength(0);
  });

  test("standing on the portal for 1.5 seconds takes you back, and a bump there starts the wait again", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const pad = PLAINS.plains1.portals[0];
    only(field, { x: 0, z: 0 });
    Object.assign(me, { x: pad.x, z: pad.z });
    expect(ofKind(run(field, PORTAL_STAND_MS - STEP_MS), "portal")).toHaveLength(0);
    const snail = field.monsters[0];
    Object.assign(snail, { x: me.x + 0.4, z: me.z });
    run(field, STEP_MS);
    Object.assign(snail, { x: 0, z: 0 });
    Object.assign(me, { x: pad.x, z: pad.z, push: null });
    expect(ofKind(run(field, PORTAL_STAND_MS - 2 * STEP_MS), "portal")).toHaveLength(0);
    expect(ofKind(run(field, 2 * STEP_MS), "portal")).toEqual([{ kind: "portal", fighter: "me", to: "garden" }]);
    me.x = 0;
    run(field, STEP_MS);
    expect(me.portalSince).toBeNull();
  });

  test("HP never comes back by itself in a map", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    only(field, { x: 10, z: 8 });
    me.hp = 40;
    run(field, 60_000);
    expect(me.hp).toBe(40);
  });

  test("a level up fills your HP", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.exp = 49;
    me.hp = 10;
    only(field, { x: 0, z: 1 }, { hp: 1 });
    me.input.attack = true;
    const events = run(field, SWING_MS);
    expect(ofKind(events, "level")).toEqual([{ kind: "level", fighter: "me", level: 2 }]);
    expect(me.hp).toBe(60);
    expect(me.exp).toBe(1);
  });

  test("dying halves the EXP towards the next level and snails stop chasing", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.exp = 31;
    me.hp = 3;
    const snail = only(field, { x: 0.3, z: 0 }, { chasing: "me" });
    const events = run(field, STEP_MS);
    expect(ofKind(events, "died")).toEqual([{ kind: "died", fighter: "me", lost: 15 }]);
    expect(me).toMatchObject({ dead: true, hp: 0, exp: 16 });
    expect(snail.chasing).toBeNull();
  });

  test("EXP is shared by damage and the spoil goes to whoever did the most", () => {
    const field = fieldWith(["a", "b"], 1);
    const snail = only(field, { x: 5, z: 5 }, { hp: 1, damage: { a: 15, b: 8 } });
    const a = field.fighters.a;
    Object.assign(a, { x: 5, z: 4, heading: 0 });
    Object.assign(field.fighters.b, { x: -8, z: -8 });
    let spoils: FieldEvent[] = [];
    let killedAt = { x: snail.x, z: snail.z };
    for (let seed = 1; seed < 400 && spoils.length === 0; seed++) {
      field.seed = seed;
      const copy: Field = structuredClone(field);
      copy.fighters.a.input.attack = true;
      const events = run(copy, HIT_AT_MS + STEP_MS);
      const kill = ofKind(events, "kill")[0];
      expect(kill.exp).toEqual({ a: 2, b: 0 });
      killedAt = { x: kill.x, z: kill.z };
      spoils = ofKind(events, "spoil");
    }
    expect(spoils).toMatchObject([{ item: "green-snail-shell", to: "a", ...killedAt }]);
  });

  test("a green snail drops a Bronze sword about once in 3,000 kills, to whoever did the most damage", () => {
    expect(PLAINS.plains1.gearDrop).toEqual({ id: "bronze-sword", chance: 1 / 3000 });
    const field = fieldWith(["a", "b"], 1);
    const snail = only(field, { x: 5, z: 5 }, { hp: 1, damage: { a: 15, b: 8 } });
    Object.assign(field.fighters.a, { x: 5, z: 4, heading: 0 });
    Object.assign(field.fighters.b, { x: -8, z: -8 });
    let drops: FieldEvent[] = [];
    let tries = 0;
    for (let seed = 1; seed < 40_000 && drops.length === 0; seed++) {
      tries = seed;
      field.seed = seed;
      const copy: Field = structuredClone(field);
      copy.fighters.a.input.attack = true;
      drops = ofKind(run(copy, HIT_AT_MS + STEP_MS), "gear");
    }
    expect(drops).toMatchObject([{ kind: "gear", item: "bronze-sword", to: "a", x: snail.x, z: snail.z }]);
    expect(tries).toBeGreaterThan(10);
  });

  test("a better sword hits harder and armour takes Defence off a snail's touch", () => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0, { sword: "steel-sword", helmet: "leather-cap", body: "padded-tunic" }));
    const me = field.fighters.me;
    only(field, { x: 0, z: 1 }, { hp: 999 });
    me.input.attack = true;
    const hits = ofKind(run(field, 6 * SWING_MS), "hit");
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) expect(hit.damage).toBeGreaterThanOrEqual(18);
    me.input.attack = false;
    const touches: number[] = [];
    for (let i = 0; i < 20; i++) {
      Object.assign(me, { hp: 50, guardUntil: field.now, push: null, x: 0, z: 0 });
      only(field, { x: 0, z: 0.3 });
      touches.push(...ofKind(run(field, STEP_MS), "hurt").map((h) => h.damage));
    }
    expect(touches.length).toBeGreaterThan(0);
    for (const d of touches) expect(d).toBeGreaterThanOrEqual(6);
    for (const d of touches) expect(d).toBeLessThanOrEqual(8);
  });

  test("someone who died before the kill gets no EXP, no kill and no spoil from it", () => {
    const field = fieldWith(["a", "b"], 1);
    const snail = only(field, { x: 5, z: 5 }, { hp: 1, damage: { a: 8, b: 15 } });
    Object.assign(field.fighters.a, { x: 5, z: 4, heading: 0 });
    Object.assign(field.fighters.b, { x: -8, z: -8, dead: true, hp: 0 });
    let spoils: FieldEvent[] = [];
    for (let seed = 1; seed < 400 && spoils.length === 0; seed++) {
      field.seed = seed;
      const copy: Field = structuredClone(field);
      copy.fighters.a.input.attack = true;
      const events = run(copy, HIT_AT_MS + STEP_MS);
      expect(ofKind(events, "kill")).toMatchObject([{ monster: snail.id }]);
      expect(ofKind(events, "kill")[0].exp).not.toHaveProperty("b");
      expect(pendingAfter(NOTHING_PENDING, events, "b")).toEqual(NOTHING_PENDING);
      expect(copy.fighters.b.exp).toBe(0);
      spoils = ofKind(events, "spoil");
    }
    expect(spoils).toMatchObject([{ item: "green-snail-shell", to: "a" }]);
  });

  test("steering changes only a living fighter's input", () => {
    const field = fieldWith();
    steer(field, "me", { attack: true });
    expect(field.fighters.me.input).toEqual({ stick: null, walkTo: null, attack: true });
    field.fighters.me.dead = true;
    steer(field, "me", { stick: { x: 1, z: 0 } });
    steer(field, "nobody", { attack: true });
    expect(field.fighters.me.input.stick).toBeNull();
  });

  test("a fighter who leaves is dropped, and snails chasing them go back to wandering", () => {
    const field = fieldWith(["me", "other"]);
    const snail = only(field, { x: 3, z: 3 }, { chasing: "other" });
    removeFighter(field, "other");
    expect(Object.keys(field.fighters)).toEqual(["me"]);
    expect(snail.chasing).toBeNull();
  });

  test("the same seed plays out the same on every device", () => {
    const one = fieldWith(["me"], 42);
    const two = fieldWith(["me"], 42);
    for (const f of [one, two]) f.fighters.me.input.stick = { x: 1, z: 0.5 };
    run(one, 8000);
    run(two, 8000);
    expect(one).toEqual(two);
  });
});

describe("what Convex accepts", () => {
  const saved = { level: 1, exp: 0, credit: 60, creditAt: T0, batch: 0 };

  test("a fair minute of kills is taken as sent", () => {
    const after = acceptClaim("plains1", saved, { batch: 1, exp: 60, kills: 30, spoils: { "green-snail-shell": 1 }, died: false }, T0 + 60_000);
    expect(after).toMatchObject({ level: 2, exp: 10, kills: 30, gained: 60, spoils: { "green-snail-shell": 1 } });
  });

  test("more kills than the map could give in the time are cut to what it could", () => {
    const after = acceptClaim("plains1", { ...saved, credit: 0 }, { batch: 1, exp: 9999, kills: 9999, spoils: { "green-snail-shell": 9999 }, died: false }, T0 + 30_000);
    expect(after.kills).toBe(PLAINS.plains1.maxKillsPerMinute / 2);
    expect(after.gained).toBe(60);
    expect(after.spoils).toEqual({ "green-snail-shell": 30 });
  });

  test("credit stops building after 10 minutes", () => {
    const after = acceptClaim("plains1", { ...saved, credit: 0 }, { batch: 1, exp: 99_999, kills: 99_999, spoils: {}, died: false }, T0 + 3_600_000);
    expect(after.kills).toBe(600);
  });

  test("a death in the batch takes half of what's left towards the next level", () => {
    const after = acceptClaim("plains1", { ...saved, exp: 20 }, { batch: 1, exp: 10, kills: 5, spoils: {}, died: true }, T0 + 60_000);
    expect(after).toMatchObject({ level: 1, exp: 15, lost: 15 });
  });

  test("leaving early costs a tenth of the EXP in the batch, taken before it levels you up", () => {
    const fled = { batch: 1, kills: 5, spoils: {}, died: false, fled: true };
    expect(acceptClaim("plains1", { ...saved, exp: 40 }, { ...fled, exp: 0, kills: 0 }, T0 + 60_000)).toMatchObject({ level: 1, exp: 40, lost: 0 });
    expect(acceptClaim("plains1", { ...saved, exp: 40 }, { ...fled, exp: 10 }, T0 + 60_000)).toMatchObject({ level: 1, exp: 49, lost: 1 });
    expect(acceptClaim("plains1", { ...saved, exp: 40 }, { ...fled, exp: 20, kills: 10 }, T0 + 60_000)).toMatchObject({ level: 2, exp: 8, lost: 2 });
  });

  test("unknown spoils are dropped", () => {
    const after = acceptClaim("plains1", saved, { batch: 1, exp: 2, kills: 1, spoils: { "gold-bar": 5 } as Partial<Record<SpoilId, number>>, died: false }, T0 + 60_000);
    expect(after.spoils).toEqual({});
  });
});

describe("what Convex accepts for dropped gear", () => {
  const saved = { level: 1, exp: 0, credit: 60, creditAt: T0, batch: 0 };

  test("no more swords than kills, and only gear a monster can drop", () => {
    const after = acceptClaim("plains1", saved, { batch: 1, exp: 4, kills: 2, spoils: {}, gear: { "bronze-sword": 5, "steel-plate": 1 }, died: false }, T0 + 60_000);
    expect(after.gear).toEqual({ "bronze-sword": 2 });
    expect(acceptClaim("plains1", saved, { batch: 1, exp: 4, kills: 2, spoils: {}, died: false }, T0 + 60_000).gear).toEqual({});
  });
});

describe("when the phone saves", () => {
  const kill = (exp: Record<string, number>): FieldEvent => ({ kind: "kill", monster: 1, monsterKind: "green-snail", x: 0, z: 0, exp });

  test("it adds up its own kills, EXP and spoils, and ignores other people's", () => {
    const events: FieldEvent[] = [
      kill({ me: 2 }),
      kill({ other: 2 }),
      { kind: "spoil", item: "green-snail-shell", to: "me", x: 0, z: 0 },
      { kind: "spoil", item: "green-snail-shell", to: "other", x: 0, z: 0 },
      { kind: "hurt", fighter: "me", damage: 4 },
    ];
    expect(pendingAfter(NOTHING_PENDING, events, "me")).toEqual({ exp: 2, kills: 1, killsBy: { "green-snail": 1 }, spoils: { "green-snail-shell": 1 }, gear: {}, potions: {}, levelled: false, died: false, fled: false });
  });

  test("it keeps the swords dropped for it", () => {
    const events: FieldEvent[] = [
      { kind: "gear", item: "bronze-sword", to: "me", x: 0, z: 0 },
      { kind: "gear", item: "bronze-sword", to: "other", x: 0, z: 0 },
    ];
    expect(pendingAfter(NOTHING_PENDING, events, "me").gear).toEqual({ "bronze-sword": 1 });
  });

  test("a level up or a death saves at once; kills wait for the minute", () => {
    expect(saveDue(pendingAfter(NOTHING_PENDING, [{ kind: "level", fighter: "me", level: 2 }], "me"), T0, T0)).toBe(true);
    expect(saveDue(pendingAfter(NOTHING_PENDING, [{ kind: "died", fighter: "me", lost: 3 }], "me"), T0, T0)).toBe(true);
    const killed = pendingAfter(NOTHING_PENDING, [kill({ me: 2 })], "me");
    expect(saveDue(killed, T0, T0 + CHECKPOINT_MS - 1)).toBe(false);
    expect(saveDue(killed, T0, T0 + CHECKPOINT_MS)).toBe(true);
    expect(saveDue(NOTHING_PENDING, T0, T0 + 10 * CHECKPOINT_MS)).toBe(false);
  });
});

describe("quests", () => {
  test("kills count toward accepted quests for their own monster only, and a quest finishes once", () => {
    expect(questsAfterKills({}, { "green-snail": 5 }, 1)).toEqual({ quests: {}, finished: [] });
    const started = { "snail-trouble": { kills: 10, acceptedAt: 1 } };
    expect(questsAfterKills(started, {}, 2)).toEqual({ quests: started, finished: [] });
    expect(questsAfterKills(started, { "blue-snail": 9 }, 2)).toEqual({ quests: started, finished: [] });
    expect(questsAfterKills(started, { "green-snail": 1 }, 2)).toEqual({ quests: { "snail-trouble": { kills: 11, acceptedAt: 1 } }, finished: [] });
    const done = questsAfterKills(started, { "green-snail": 5 }, 3);
    expect(done).toEqual({ quests: { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 3 } }, finished: ["snail-trouble"] });
    expect(questsAfterKills(done.quests, { "green-snail": 4 }, 4).finished).toEqual([]);
    expect(isQuestId("snail-trouble")).toBe(true);
    expect(isQuestId("toString")).toBe(false);
    expect(isQuestId(5)).toBe(false);
  });

  test("every map has a first quest and a follow-up for twice the kills and three times the coins", () => {
    for (const map of ["plains1", "plains2", "plains3"] as const) {
      const [first, next] = questsOn(map);
      expect(questsOn(map)).toHaveLength(2);
      expect(questBefore(next)).toBe(first);
      expect(QUESTS[next].count).toBe(2 * QUESTS[first].count);
      expect(QUESTS[next].coins).toBe(3 * QUESTS[first].coins);
      expect(QUESTS[first].monster).toBe(QUESTS[next].monster);
      expect(PLAINS[map].monsters).toContain(QUESTS[first].monster);
    }
    expect(QUESTS["more-snail-trouble"]).toMatchObject({ count: 24, coins: 9 });
    expect(questGoal("more-snail-trouble")).toBe("Beat 24 green snails in The Plains 1");
    expect(questGoal("stumped")).toBe("Beat 10 stumps in The Plains 3");
  });

  test("quest EXP is a tenth (first) or a fifth (follow-up) of the bar at the map's lowest recommended level", () => {
    expect(questExp("snail-trouble")).toBe(5);
    expect(questExp("more-snail-trouble")).toBe(10);
    expect(questExp("feeling-blue")).toBe(Math.round(expToNext(3) / 10));
    expect(questExp("still-feeling-blue")).toBe(Math.round(expToNext(3) / 5));
    expect(questExp("stumped")).toBe(75);
    expect(questExp("still-stumped")).toBe(150);
    for (const id of QUEST_IDS) expect(questExp(id)).toBeGreaterThan(0);
  });

  test("a follow-up opens once its first quest is done", () => {
    expect(questOpen("snail-trouble", {})).toBe(true);
    expect(questOpen("more-snail-trouble", {})).toBe(false);
    expect(questOpen("more-snail-trouble", { "snail-trouble": { kills: 3, acceptedAt: 1 } })).toBe(false);
    expect(questOpen("more-snail-trouble", { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 } })).toBe(true);
  });

  test("a signpost's mark is gold until accepted, grey until done, gold for the follow-up, then gone", () => {
    expect(questMark({}, "plains1")).toBe("gold");
    expect(questMark({ "snail-trouble": { kills: 3, acceptedAt: 1 } }, "plains1")).toBe("grey");
    expect(questMark({ "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 } }, "plains1")).toBe("gold");
    const both = { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 }, "more-snail-trouble": { kills: 5, acceptedAt: 3 } };
    expect(questMark(both, "plains1")).toBe("grey");
    expect(questMark({ ...both, "more-snail-trouble": { kills: 24, acceptedAt: 3, doneAt: 4 } }, "plains1")).toBeNull();
    expect(questMark(both, "plains2")).toBe("gold");
  });
});

describe("The Plains 2 and 3", () => {
  test("monsters have the agreed numbers, and new spoils sell for 2 coins", () => {
    expect(MONSTERS["blue-snail"]).toMatchObject({ level: 3, hp: 45, touch: { min: 11, max: 13 }, exp: 4 });
    expect(MONSTERS["red-snail"]).toMatchObject({ level: 5, hp: 70, touch: { min: 15, max: 18 }, exp: 7 });
    expect(MONSTERS.stump).toMatchObject({ level: 7, hp: 110, touch: { min: 20, max: 24 }, exp: 12 });
    expect(MONSTERS.stump.chaseSpeed).toBeLessThan(MONSTERS["green-snail"].chaseSpeed);
    expect(spoilPrice("green-snail-shell")).toBe(1);
    for (const id of ["blue-snail-shell", "red-snail-shell", "tree-branch"] as const) expect(spoilPrice(id)).toBe(2);
    for (const spec of Object.values(MONSTERS)) expect(Object.hasOwn(SPOILS, spec.spoil.id)).toBe(true);
  });

  test("each map's monsters, recommended levels and sword drop", () => {
    expect(PLAINS.plains2).toMatchObject({ recommended: [3, 6], gearDrop: { id: "iron-sword", chance: 1 / 3000 } });
    expect(new Set(PLAINS.plains2.monsters)).toEqual(new Set(["blue-snail", "red-snail"]));
    expect(PLAINS.plains3).toMatchObject({ recommended: [6, 9], gearDrop: { id: "steel-sword", chance: 1 / 3000 } });
    expect(new Set(PLAINS.plains3.monsters)).toEqual(new Set(["red-snail", "stump"]));
    expect(recommendedLabel("plains2")).toBe("Lv. 3-6");
    expect(isPlainsMap("plains3")).toBe(true);
  });

  test("edge portals join the maps both ways, with a signpost by each portal into the next map", () => {
    expect(PLAINS.plains1.portals.map((p) => p.to)).toEqual(["garden", "plains2"]);
    expect(PLAINS.plains2.portals.map((p) => p.to)).toEqual(["plains1", "plains3"]);
    expect(PLAINS.plains3.portals.map((p) => p.to)).toEqual(["plains2"]);
    for (const map of ["plains1", "plains2"] as const) {
      const sign = PLAINS[map].signpost;
      const portal = PLAINS[map].portals.find((p) => p.to === sign?.quests);
      expect(sign && portal && Math.hypot(sign.x - portal.x, sign.z - portal.z)).toBeLessThan(3);
    }
  });

  test("you arrive beside the portal you came through, not on it", () => {
    const back = arrivalSpot("plains2", "plains3");
    const portal = PLAINS.plains2.portals.find((p) => p.to === "plains3") ?? { x: Infinity, z: Infinity };
    const gap = Math.hypot(back.x - portal.x, back.z - portal.z);
    expect(gap).toBeGreaterThan(1);
    expect(gap).toBeLessThan(2.5);
    expect(arrivalSpot("plains2", "garden")).toEqual(PLAINS.plains2.start);
    expect(arrivalSpot("plains1", undefined)).toEqual(PLAINS.plains1.start);
  });

  test("a kill in The Plains 2 counts by kind, and Convex keeps only kinds that live in that map", () => {
    const events: FieldEvent[] = [
      { kind: "kill", monster: 1, monsterKind: "blue-snail", x: 0, z: 0, exp: { me: 4 } },
      { kind: "kill", monster: 2, monsterKind: "red-snail", x: 0, z: 0, exp: { me: 7 } },
      { kind: "kill", monster: 3, monsterKind: "blue-snail", x: 0, z: 0, exp: { me: 4 } },
    ];
    expect(pendingAfter(NOTHING_PENDING, events, "me")).toMatchObject({ kills: 3, exp: 15, killsBy: { "blue-snail": 2, "red-snail": 1 } });
    const saved = { level: 3, exp: 0, credit: 40, creditAt: T0, batch: 0 };
    const after = acceptClaim("plains2", saved, { batch: 1, exp: 15, kills: 3, killsBy: { "blue-snail": 2, "red-snail": 5, stump: 1 }, spoils: {}, died: false }, T0);
    expect(after.killsBy).toEqual({ "blue-snail": 2, "red-snail": 1 });
    expect(after.gained).toBe(15);
    expect(acceptClaim("plains2", saved, { batch: 1, exp: 15, kills: 3, spoils: {}, died: false }, T0).killsBy).toEqual({});
    expect(acceptClaim("plains1", saved, { batch: 1, exp: 4, kills: 2, spoils: {}, died: false }, T0).killsBy).toEqual({ "green-snail": 2 });
  });

  test("a map's EXP cap follows its own monsters, and only its own sword drops", () => {
    const saved = { level: 1, exp: 0, credit: 60, creditAt: T0, batch: 0 };
    expect(acceptClaim("plains1", saved, { batch: 1, exp: 100, kills: 2, spoils: {}, died: false }, T0).gained).toBe(4);
    expect(acceptClaim("plains3", saved, { batch: 1, exp: 100, kills: 2, spoils: {}, died: false }, T0).gained).toBe(24);
    expect(acceptClaim("plains2", saved, { batch: 1, exp: 8, kills: 2, spoils: {}, gear: { "bronze-sword": 1, "iron-sword": 1 }, died: false }, T0).gear).toEqual({ "iron-sword": 1 });
  });

  test("a stump hits harder and a Plains 3 kill can drop a Steel sword", () => {
    const field = newField("plains3", T0, 3);
    addFighter(field, newFighter("me", { level: 7, exp: 0 }, { x: 0, z: 0 }, T0));
    only(field, { x: 0, z: 1 }, { kind: "stump", hp: 1 });
    Object.assign(field.fighters.me, { heading: 0 });
    let drops: FieldEvent[] = [];
    for (let i = 0; i < 6000 && drops.length === 0; i++) {
      const copy = structuredClone(field);
      copy.seed = i;
      copy.fighters.me.input.attack = true;
      drops = ofKind(run(copy, HIT_AT_MS + STEP_MS), "gear");
    }
    expect(drops[0]).toMatchObject({ item: "steel-sword", to: "me" });
  });
});

describe("one walking step", () => {
  test("follows the stick at walking speed, stays on the map, and ignores a stick inside the dead zone", () => {
    expect(walkStep({ x: 0, z: 0 }, { x: 0.05, z: 0 }, 0.05)).toBeNull();
    expect(walkStep({ x: 0, z: 0 }, { x: 1, z: 0 }, 1)?.x).toBeCloseTo(WALK_SPEED);
    expect(walkStep({ x: 0, z: 0 }, { x: 0, z: 1 }, 1000)?.z).toBeLessThan(1000);
  });
});

describe("potions", () => {
  const withPotions = (red: number) => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0, undefined, { "red-potion": red }));
    only(field, { x: 10, z: 8 });
    return { field, me: field.fighters.me };
  };

  test("a red potion heals 50 HP, never past your most, and counts down", () => {
    const { field, me } = withPotions(3);
    me.hp = 5;
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toEqual([{ kind: "drink", fighter: "me", potion: "red-potion", healed: 45, left: 2 }]);
    expect(me.hp).toBe(maxHp(1));
    expect(me.potions).toEqual({ "red-potion": 2 });
  });

  test("half a second between drinks, and none at full HP, when dead or with none left", () => {
    const { field, me } = withPotions(1);
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(0);
    me.hp = 1;
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(1);
    me.hp = 1;
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(0);
    run(field, DRINK_GAP_MS);
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(0);
    expect(me.hp).toBe(1);
    const other = withPotions(5);
    other.me.hp = 0;
    other.me.dead = true;
    askDrink(other.field, "me", "red-potion");
    expect(ofKind(run(other.field, STEP_MS), "drink")).toHaveLength(0);
  });

  test("a blue potion does nothing until there is MP", () => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0, undefined, { "blue-potion": 4 }));
    field.fighters.me.hp = 1;
    askDrink(field, "me", "blue-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(0);
  });

  test("drinking keeps you walking", () => {
    const { field, me } = withPotions(2);
    me.hp = 10;
    steer(field, "me", { stick: { x: 1, z: 0 } });
    askDrink(field, "me", "red-potion");
    run(field, 500);
    expect(me.hp).toBe(maxHp(1));
    expect(me.x).toBeGreaterThan(0.5);
  });

  test("potions drunk go in the next save, and alone they wait for the checkpoint", () => {
    const drank = pendingAfter(NOTHING_PENDING, [{ kind: "drink", fighter: "me", potion: "red-potion", healed: 50, left: 4 }, { kind: "drink", fighter: "b", potion: "red-potion", healed: 50, left: 4 }], "me");
    expect(drank.potions).toEqual({ "red-potion": 1 });
    expect(saveDue(drank, T0, T0 + CHECKPOINT_MS - 1)).toBe(false);
    expect(saveDue(drank, T0, T0 + CHECKPOINT_MS)).toBe(true);
  });

  test("Convex keeps only known potions, as whole counts", () => {
    const saved = { level: 1, exp: 0, credit: 100, creditAt: T0, batch: 0 };
    const after = acceptClaim("plains1", saved, { batch: 1, exp: 0, kills: 0, spoils: {}, potions: JSON.parse('{"red-potion":2.7,"gold-potion":3}') as Potions, died: false }, T0);
    expect(after.potions).toEqual({ "red-potion": 2 });
  });
});
