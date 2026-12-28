import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  hawkHeight,
  bossDropFor,
  addFighter,
  advance,
  BOSS_FIRST_MAX_MS,
  BOSS_FIRST_MIN_MS,
  gapAfter,
  hasMeadow,
  isBossKind,
  levelToEnter,
  monstersFor,
  monsterSetOf,
  arrivalSpot,
  MAX_LEVEL,
  maxHp,
  MONSTERS,
  MONSTERS_BEFORE,
  monsterExp,
  moveSpecOf,
  newField,
  newFighter,
  PLAINS,
  PLAINS_MAPS,
  PORTAL_STAND_MS,
  questBefore,
  questExp,
  questGoal,
  questsOn,
  questTargets,
  QUESTS,
  recommendedLabel,
  SAND_WYRM_BANNER,
  SAND_WYRM_KIND,
  saveDue,
  SIGNPOST_REACH,
  spoilPrice,
  starMarks,
  STEP_MS,
  tooLowFor,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type PlainsMap,
} from "./plains";
import { canEquip, defenceOf, GEAR, gearDropsAt } from "./plainsGear";
import { isBlocked } from "./plainsGround";
import { isDungeonPlace, isPlace } from "./world";

const START = 50_000;
const LEVEL = 50;
const DESERT = ["desert1", "desert2", "desert3"] as const satisfies readonly PlainsMap[];
const KINDS: readonly MonsterKind[] = ["scorpion", "sand-worm", "vulture"];

const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const monster = (kind: MonsterKind, at: { x: number; z: number }, chasing: string | null, extra: Partial<Monster> = {}): Monster => ({
  id: 7,
  kind,
  x: at.x,
  z: at.z,
  heading: 0,
  moving: false,
  hp: MONSTERS[kind].hp,
  chasing,
  farSince: null,
  wanderTo: null,
  restUntil: START + 60_000,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt: START - 5000,
  ...extra,
});

const fieldWith = (map: PlainsMap, fighters: { id: string; at: { x: number; z: number } }[], m: Monster | null) => {
  const field = newField(map, START, 3);
  for (const f of fighters) addFighter(field, newFighter(f.id, { level: LEVEL, exp: 0 }, f.at, START));
  field.monsters = m ? [m] : [];
  field.respawns = [];
  // Past the ids given here, so what fills the map beside them never shares one.
  field.nextId = 100;
  field.bossAt = null;
  return field;
};

const stepTo = (field: Field, until: number) => {
  const events: FieldEvent[] = [];
  while (field.now + STEP_MS <= until) events.push(...advance(field, field.now + STEP_MS));
  return events;
};

describe("The Desert 1 to 3 (Daniel, 9 Dec: \"a new area to go from the highlands which is 5 levels per area and has 3 types of monsters\")", () => {
  test("The Mountains 3's far gate leads to The Desert 1, then on to 2 and 3 and back, Lv. 47-52, 52-57 and 57-62", () => {
    expect(PLAINS.highlands3.portals.some((p) => p.to === "desert1")).toBe(false);
    expect(PLAINS.desert1.portals.map((p) => p.to)).toEqual(["mountains3", "desert2"]);
    expect(PLAINS.desert2.portals.map((p) => p.to)).toEqual(["desert1", "desert3", "caverns2"]);
    expect(PLAINS.desert3.portals.map((p) => p.to)).toEqual(["desert2", "metro1"]);
    expect(DESERT.map(recommendedLabel)).toEqual(["Lv. 47-52", "Lv. 52-57", "Lv. 57-62"]);
    expect(DESERT.map(levelToEnter)).toEqual([47, 52, 57]);
    expect(tooLowFor(46, "desert1")).toBe(true);
    expect(tooLowFor(47, "desert1")).toBe(false);
    expect(tooLowFor(50, "desert2")).toBe(true);
    expect(DESERT.map((map) => PLAINS[map].title)).toEqual(["The Desert 1", "The Desert 2", "The Desert 3"]);
    for (const map of DESERT) expect(PLAINS[map]).toMatchObject({ maxKillsPerMinute: 20, signpost: { quests: map } });
    for (const map of DESERT) expect(isPlace(map)).toBe(true);
    expect(PLAINS.highlands3.shut).toBeUndefined();
  });

  test("a Lv. 1 fighter on The Mountains 3's far gate is taken to The Desert 1: portals take anyone", () => {
    const gate = PLAINS.mountains3.portals.find((p) => p.to === "desert1") ?? { x: NaN, z: NaN };
    const field = fieldWith("mountains3", [{ id: "me", at: { x: gate.x, z: gate.z } }], null);
    field.fighters.me.level = 1;
    expect(ofKind(stepTo(field, START + PORTAL_STAND_MS + 100), "portal")[0]).toMatchObject({ fighter: "me", to: "desert1" });
  });

  test("two of the easier monster for each harder one in The Desert 1 and 2; The Desert 3 is the vultures', with a sand worm for each two", () => {
    expect(PLAINS.desert1.monsters).toEqual(["scorpion", "scorpion", "scorpion", "scorpion", "sand-worm", "sand-worm", "tumbleweed"]);
    expect(PLAINS.desert2.monsters).toEqual(["sand-worm", "sand-worm", "sand-worm", "sand-worm", "vulture", "vulture", "prickly-pear"]);
    expect(PLAINS.desert3.monsters).toEqual(["vulture", "vulture", "vulture", "vulture", "sand-worm", "sand-worm", "dust-devil"]);
    for (const map of DESERT) {
      for (const kind of PLAINS[map].monsters) expect(MONSTERS[kind].level, `${map} ${kind}`).toBeLessThanOrEqual(PLAINS[map].recommended[1] ?? 0);
      expect(MONSTERS[PLAINS[map].monsters[0]].level, map).toBeGreaterThanOrEqual(PLAINS[map].recommended[0]);
    }
  });

  test("cacti and palms along the edges, none near a gate, the signpost or the start", () => {
    for (const map of DESERT) {
      const spec = PLAINS[map];
      expect(spec.trees.some((t) => t.kind === "cactus"), map).toBe(true);
      for (const tree of spec.trees) {
        expect(["cactus", "palm"]).toContain(tree.kind);
        for (const gate of spec.portals) expect(distance(tree, gate), `${map} ${tree.id}`).toBeGreaterThanOrEqual(2.2);
        expect(distance(tree, spec.start), `${map} ${tree.id}`).toBeGreaterThanOrEqual(2.2);
        if (spec.signpost) expect(distance(tree, spec.signpost), `${map} ${tree.id}`).toBeGreaterThan(SIGNPOST_REACH);
      }
    }
  });

  test("the ladder: scorpion 47, sand worm 52, vulture 57, each with more HP, touching harder and paying monsterExp of its level", () => {
    expect(KINDS.map((kind) => MONSTERS[kind].level)).toEqual([47, 52, 57]);
    // The HP and EXP as agreed; MONSTERS grows the HP with the 17 Dec curve (`monsterHp`) and cuts the EXP (`killExpShare`).
    expect(KINDS.map((kind) => MONSTERS_BEFORE[kind].hp)).toEqual([4100, 4800, 8700]);
    expect(KINDS.map((kind) => MONSTERS[kind].touch)).toEqual([
      { min: 99, max: 112 },
      { min: 109, max: 123 },
      { min: 119, max: 134 },
    ]);
    for (let i = 0; i < KINDS.length; i++) {
      expect(MONSTERS_BEFORE[KINDS[i]].exp).toBe(monsterExp(MONSTERS[KINDS[i]].level));
      expect(isBossKind(KINDS[i])).toBe(false);
      if (i === 0) continue;
      expect(MONSTERS[KINDS[i]].hp).toBeGreaterThan(MONSTERS[KINDS[i - 1]].hp);
      expect(MONSTERS[KINDS[i]].touch.min).toBeGreaterThan(MONSTERS[KINDS[i - 1]].touch.min);
      expect(MONSTERS[KINDS[i]].exp).toBeGreaterThan(MONSTERS[KINDS[i - 1]].exp);
    }
    expect(MONSTERS.scorpion.hp).toBeGreaterThan(MONSTERS["stone-golem"].hp);
    expect(MONSTERS.scorpion.touch.min).toBeGreaterThan(MONSTERS["golem-king"].touch.max);
  });
});

describe("the scorpion's poison (\"a hit leaves a short damage-over-time\")", () => {
  const poison = MONSTERS.scorpion.poison;

  test("four more hits of 14 to 17, a second apart, about half a touch in all", () => {
    expect(poison).toEqual({ damage: { min: 14, max: 17 }, ticks: 4, everyMs: 1000 });
    for (const kind of ["sand-worm", "vulture", SAND_WYRM_KIND] as const) expect(MONSTERS[kind].poison).toBeUndefined();
  });

  test("a sting hurts at once, then four poison hits land a second apart, which armour doesn't stop and which don't knock you back", () => {
    const m = monster("scorpion", { x: 0, z: 0.5 }, "me", { restUntil: START + 60_000 });
    const field = fieldWith("desert1", [{ id: "me", at: { x: 0, z: 0 } }], m);
    const me = field.fighters.me;
    me.hp = 10_000;
    me.gear = { sword: "champion-greatsword", helmet: "runed-helmet", body: "runed-plate" };
    const sting = stepTo(field, START + STEP_MS);
    expect(ofKind(sting, "hurt")).toHaveLength(1);
    expect(me.poison).toMatchObject({ kind: "scorpion", left: 4, next: START + STEP_MS + 1000 });
    field.monsters = [];
    me.push = null;
    const hp = me.hp;
    const events = stepTo(field, START + STEP_MS + 4000);
    const ticks = ofKind(events, "hurt");
    expect(ticks).toHaveLength(4);
    for (const tick of ticks) {
      expect(tick.poison).toBe(true);
      // 14 to 17, 15% harder since 17 Dec 2026 (`MONSTER_STRENGTH`).
      expect(tick.damage).toBeGreaterThanOrEqual(16);
      expect(tick.damage).toBeLessThanOrEqual(20);
    }
    expect(me.hp).toBe(hp - ticks.reduce((sum, tick) => sum + tick.damage, 0));
    expect(me.push).toBeNull();
    expect(me.poison ?? null).toBeNull();
    expect(ofKind(stepTo(field, START + 8000), "hurt")).toHaveLength(0);
  });

  test("poison can finish you, and a fallen fighter is poisoned no more", () => {
    const m = monster("scorpion", { x: 0, z: 0.5 }, "me");
    const field = fieldWith("desert1", [{ id: "me", at: { x: 0, z: 0 } }], m);
    const me = field.fighters.me;
    me.hp = 200;
    stepTo(field, START + STEP_MS);
    field.monsters = [];
    me.hp = 5;
    const events = stepTo(field, START + 1200);
    expect(ofKind(events, "died")).toHaveLength(1);
    expect(me.dead).toBe(true);
    expect(me.poison ?? null).toBeNull();
  });

  test("a fighter whose phone has gone away is no longer poisoned", () => {
    const m = monster("scorpion", { x: 0, z: 0.5 }, "me");
    const field = fieldWith("desert1", [{ id: "me", at: { x: 0, z: 0 } }], m);
    field.fighters.me.hp = 10_000;
    stepTo(field, START + STEP_MS);
    field.monsters = [];
    field.fighters.me.away = true;
    expect(ofKind(stepTo(field, START + 3000), "hurt")).toHaveLength(0);
    expect(field.fighters.me.poison ?? null).toBeNull();
  });
});

describe("how many monsters The Desert holds (map-layouts.md: 1.5 times the monsters at most, and never above the cap)", () => {
  test.each([
    ["desert1", [9, 12, 21, 24]],
    ["desert2", [7, 12, 21, 24]],
    ["desert3", [7, 10, 17, 24]],
  ] as const)("%s with 1, 2, 4 and 7 people", (map, counts) => {
    expect([1, 2, 4, 7].map((people) => monstersFor(map, people))).toEqual(counts);
    for (const [i, people] of [1, 2, 4, 7].entries()) expect(counts[i]).toBeLessThanOrEqual(Math.max(people === 1 ? (PLAINS[map].alone ?? 0) : 0, Math.ceil(monstersFor("plains1", people) * 1.55)));
  });
});

describe("the sand worm burrows (\"burrow and burst up under a player after a warning mark on the ground\")", () => {
  const burrow = moveSpecOf("sand-worm", "burrow");

  test("a 1 s wind-up over a 1.3 ring, half a second under the sand, harder than its touch, not at someone already beside it", () => {
    expect(burrow).toMatchObject({ kind: "burrow", windupMs: 1000, flightMs: 500, radius: 1.3, minRange: 2.5, triggerRange: 7 });
    if (!burrow) return;
    expect(burrow.damage.min).toBeGreaterThan(MONSTERS["sand-worm"].touch.max);
  });

  test("it marks where its target stands, stays put while it sinks, runs under the sand and bursts up there, hurting whoever is in the ring and not someone just outside", () => {
    if (!burrow) throw new Error("expected a burrow");
    const m = monster("sand-worm", { x: 5, z: 0 }, "target", { restUntil: 0, nextMoveAt: START + 100 });
    const field = fieldWith("desert1", [{ id: "target", at: { x: 0, z: 0 } }, { id: "near", at: { x: 0, z: 1 } }, { id: "far", at: { x: 0, z: -1.6 } }], m);
    for (const f of Object.values(field.fighters)) f.hp = 10_000;
    stepTo(field, START + 100);
    expect(m.move).toMatchObject({ kind: "burrow", at: START + 100, to: { x: 0, z: 0 } });
    const began = START + 100;
    const sank = { x: m.x, z: m.z };
    expect(sank.x).toBeGreaterThan(4);
    field.fighters.target.x = 3;
    stepTo(field, began + burrow.windupMs);
    expect({ x: m.x, z: m.z }).toEqual(sank);
    stepTo(field, began + burrow.windupMs + burrow.flightMs / 2);
    expect(m.x).toBeGreaterThan(0);
    expect(m.x).toBeLessThan(sank.x);
    const events = stepTo(field, began + burrow.windupMs + burrow.flightMs);
    expect(ofKind(events, "landed")).toEqual([{ kind: "landed", monster: 7, move: "burrow", x: 0, z: 0, radius: 1.3 }]);
    expect({ x: m.x, z: m.z }).toEqual({ x: 0, z: 0 });
    expect(field.fighters.near.hp).toBeLessThan(10_000);
    expect(field.fighters.far.hp).toBe(10_000);
    expect(field.fighters.target.hp).toBe(10_000);
    expect(m.move ?? null).toBeNull();
    expect(m.nextMoveAt).toBe(field.now + gapAfter(burrow.gapMs, 7, field.now));
  });

  test("no burrow under a block: across The Desert 1's oasis it walks round instead (Fable on #958)", () => {
    // The oasis spans x -7.8 to -2.2 on z 0: the worm and its target stand either side of it, 6.8 apart.
    const m = monster("sand-worm", { x: -8.4, z: 0 }, "target", { restUntil: 0, nextMoveAt: START + 100 });
    const field = fieldWith("desert1", [{ id: "target", at: { x: -1.6, z: 0 } }], m);
    field.fighters.target.hp = 10_000;
    const moves: string[] = [];
    for (let t = START + 100; t <= START + 2_000; t += STEP_MS) {
      stepTo(field, t);
      if (m.move) moves.push(m.move.kind);
    }
    expect(moves).not.toContain("burrow");
  });

  test("up close it bites instead: no burrow at someone within 2.5", () => {
    const m = monster("sand-worm", { x: 2, z: 0 }, "target", { restUntil: 0, nextMoveAt: 0 });
    const field = fieldWith("desert1", [{ id: "target", at: { x: 0, z: 0 } }], m);
    stepTo(field, START + 200);
    expect(m.move ?? null).toBeNull();
  });
});

// "Vultures (circle overhead, then dive like the hawk/eagle)"; since Daniel, 19 Dec 2026 ("have more different flying
// patterns and attack patterns based on the monster's type"), it drops bones on you from its circle instead.
describe("the vulture circles high and drops bones on you", () => {
  const bones = moveSpecOf("vulture", "barrage");

  test("three bones from further off than the hawk strafes, all three together hurting more than its touch, then it comes down", () => {
    if (!bones?.shots) throw new Error("expected bones");
    expect(bones).toMatchObject({ windupMs: 600, flightMs: 550, shots: { count: 3, everyMs: 450 }, high: 2.7, lowMs: 2800, passes: 3 });
    expect(bones.triggerRange).toBeGreaterThan(moveSpecOf("hawk", "charge")?.triggerRange ?? Infinity);
    expect(bones.damage.min).toBeLessThan(MONSTERS.vulture.touch.min);
    expect(3 * bones.damage.max).toBeGreaterThan(MONSTERS.vulture.touch.max);
    expect(MONSTERS.vulture.gait).toBe("hop");
  });

  test("it takes off when it chases and, once its wait is over, lets three bones go as it glides on over you, each at where you stand then and from where it is then; then it lands beside the last, low", () => {
    if (!bones?.shots) throw new Error("expected bones");
    const m = monster("vulture", { x: 3.5, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("desert2", [{ id: "target", at: { x: 0, z: 0 } }], m);
    field.fighters.target.hp = 10_000;
    stepTo(field, START + 500);
    const began = m.move?.at ?? 0;
    expect(m.move).toMatchObject({ kind: "barrage", chases: "target" });
    // Its mark is on the ground from the start of the wind-up, and follows them until the first bone goes (Fable on #984).
    field.fighters.target.x = 0.4;
    stepTo(field, began + bones.windupMs / 2);
    expect(m.move?.to).toEqual({ x: 0.4, z: 0 });
    field.fighters.target.x = 0;
    stepTo(field, began + bones.windupMs);
    const first = m.move?.shots?.[0];
    expect(first?.to).toEqual({ x: 0, z: 0 });
    // It keeps gliding as it drops them, high up: nothing has landed on anyone yet.
    field.fighters.target.x = 1;
    stepTo(field, began + bones.windupMs + bones.shots.everyMs);
    const second = m.move?.shots?.[1];
    expect(second?.to).toEqual({ x: 1, z: 0 });
    expect(distance(second?.from ?? m, first?.from ?? m)).toBeGreaterThan(0.3);
    expect(hawkHeight(m, field.now)).toBeCloseTo(bones.high ?? 0);
    expect(field.fighters.target.hp).toBe(10_000);
    // The first lands where they stood, not on them now: a step aside is a dodge.
    const landed = ofKind(stepTo(field, began + bones.windupMs + bones.flightMs), "landed");
    expect(landed).toEqual([{ kind: "landed", monster: 7, move: "barrage", x: 0, z: 0, radius: bones.radius }]);
    expect(field.fighters.target.hp).toBe(10_000);
    const end = began + bones.windupMs + 2 * bones.shots.everyMs + bones.flightMs;
    stepTo(field, end - STEP_MS);
    expect(field.fighters.target.hp).toBeLessThan(10_000);
    expect(m.aloftSince).not.toBeNull();
    expect(hawkHeight(m, field.now)).toBeLessThan(0.5);
    stepTo(field, end);
    expect(m.move ?? null).toBeNull();
    expect(m.aloftSince).toBeNull();
    expect(m.lowUntil).toBe(end + (bones.lowMs ?? 0));
    // Beside the last bone, near enough to hit, not off on its pass.
    expect(distance(m, { x: 1, z: 0 })).toBeLessThan(0.6);
  });

  // CodeRabbit on #984: bones already falling land on whoever stands under them, even once the one it chased is gone.
  test("once whoever it chases falls, it drops no more bones, the ones falling still land, and it comes down", () => {
    if (!bones?.shots) throw new Error("expected bones");
    const m = monster("vulture", { x: 3.5, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("desert2", [{ id: "target", at: { x: 0, z: 0 } }, { id: "near", at: { x: 0, z: 0.3 } }], m);
    for (const f of Object.values(field.fighters)) f.hp = 10_000;
    stepTo(field, START + 500);
    const began = m.move?.at ?? 0;
    stepTo(field, began + bones.windupMs);
    expect(m.move?.shots).toHaveLength(1);
    field.fighters.target.dead = true;
    const events = stepTo(field, began + bones.windupMs + bones.flightMs);
    expect(ofKind(events, "landed")).toHaveLength(1);
    expect(field.fighters.near.hp).toBeLessThan(10_000);
    expect(m.move ?? null).toBeNull();
    expect(m.aloftSince).toBeNull();
  });

  test("pinned while it drops its bones, it hangs where it is and they still land", () => {
    if (!bones?.shots) throw new Error("expected bones");
    const m = monster("vulture", { x: 3.5, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("desert2", [{ id: "target", at: { x: 0, z: 0 } }], m);
    field.fighters.target.hp = 10_000;
    stepTo(field, START + 500 + bones.windupMs);
    m.pinnedUntil = field.now + 1000;
    const held = { x: m.x, z: m.z };
    // On past the first bone's landing, 550 ms after it was let go.
    const events = stepTo(field, field.now + bones.flightMs + STEP_MS);
    expect({ x: m.x, z: m.z }).toEqual(held);
    expect(m.moving).toBe(false);
    expect(ofKind(events, "landed")).toHaveLength(1);
  });

  test("between drops it glides in straight passes back and forth over you, never round and round", () => {
    const m = monster("vulture", { x: 3.5, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 60_000 });
    const field = fieldWith("desert2", [{ id: "target", at: { x: 0, z: 0 } }], m);
    const bearings: number[] = [];
    let near = Infinity;
    while (field.now < START + 12_000) {
      advance(field, field.now + STEP_MS);
      field.fighters.target.x = 0;
      field.fighters.target.z = 0;
      near = Math.min(near, Math.hypot(m.x, m.z));
      // Right over you the bearing means little: judge it from 1 unit out.
      // And from its second pass: it starts off its line, where it took off.
      if (Math.hypot(m.x, m.z) > 1 && field.now > START + 4000) bearings.push(Math.atan2(m.x, m.z));
    }
    // It flies right over you, and its bearing from you only ever flips across: it never sweeps round you.
    expect(near).toBeLessThan(0.6);
    const along = Math.atan2(Math.sin(7 * 2.4), Math.cos(7 * 2.4));
    const offLine = bearings.map((b) => Math.abs(Math.sin(b - along)));
    expect(offLine.filter((off) => off > 0.5).length / offLine.length).toBeLessThan(0.15);
  });

  test("its bones never hurt a phone from before 19 Dec, which is sent the vulture gliding and no bones", () => {
    const m = monster("vulture", { x: 3.5, z: 0 }, "old", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("desert2", [{ id: "old", at: { x: 0, z: 0 } }], m);
    field.fighters.old.hp = 10_000;
    field.fighters.old.flyersBefore = true;
    // Up to the step before it lands beside its last bone (from then on its touch hurts as ever).
    stepTo(field, START + 500 + 600 + 2 * 450 + 550 - STEP_MS);
    expect(m.move?.kind).toBe("barrage");
    expect(field.fighters.old.hp).toBe(10_000);
  });
});

describe("the Sand Wyrm, The Desert 3's boss", () => {
  const wyrm = MONSTERS[SAND_WYRM_KIND];

  test("Lv. 63, one above The Desert 3, with the vulture's EXP per HP; it comes to The Desert 3 with its banner", () => {
    // The HP and EXP as agreed; MONSTERS grows the HP with the 17 Dec curve (`monsterHp`) and cuts the EXP (`killExpShare`).
    const agreed = MONSTERS_BEFORE[SAND_WYRM_KIND];
    expect([wyrm.level, agreed.hp, wyrm.touch]).toEqual([63, 75000, { min: 137, max: 154 }]);
    expect(wyrm.level).toBe((PLAINS.desert3.recommended[1] ?? 0) + 1);
    expect(agreed.exp).toBe(Math.round((agreed.hp * MONSTERS_BEFORE.vulture.exp) / MONSTERS_BEFORE.vulture.hp / 100) * 100);
    expect(agreed.hp / MONSTERS_BEFORE.vulture.hp).toBeCloseTo(MONSTERS_BEFORE["golem-king"].hp / MONSTERS_BEFORE["stone-golem"].hp, 0);
    expect(wyrm.steady).toBe(true);
    expect(isBossKind(SAND_WYRM_KIND)).toBe(true);
    expect(wyrm.spoil).toEqual({ id: "worm-tooth", chance: 0.2 });
    expect(PLAINS.desert3.boss).toMatchObject({ kind: SAND_WYRM_KIND, banner: SAND_WYRM_BANNER, dropChance: 0.1, weaponLevel: 60 });
    expect(SAND_WYRM_BANNER).toBe("The sand shifts in The Desert 3...");
    for (const map of ["desert1", "desert2"] as const) expect(PLAINS[map].boss).toBeUndefined();
  });

  test("it wakes in the middle of The Sink, on open ground and out of its burrow's reach of the gate (map-layouts.md; Fable on #958)", () => {
    const at = PLAINS.desert3.boss?.at ?? { x: NaN, z: NaN };
    const { layout } = PLAINS.desert3;
    const burrow = moveSpecOf(SAND_WYRM_KIND, "burrow");
    if (!burrow) throw new Error("expected the Wyrm's burrow");
    expect(isBlocked(layout, at)).toBe(false);
    // The bowl's middle: within 3 of the centre of the map's edges.
    const middle = { x: (layout.edges.minX + layout.edges.maxX) / 2, z: (layout.edges.minZ + layout.edges.maxZ) / 2 };
    expect(distance(at, middle)).toBeLessThanOrEqual(3);
    // Coming through the only gate, or at the map's start, you stand further off than its burrow carries.
    expect(distance(at, arrivalSpot("desert3", "desert2"))).toBeGreaterThan(burrow.triggerRange);
    expect(distance(at, PLAINS.desert3.start)).toBeGreaterThan(burrow.triggerRange);
    const field = newField("desert3", START, 7);
    addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, PLAINS.desert3.start, START));
    field.fighters.a.hp = 1e9;
    advance(field, (field.bossAt ?? 0) + STEP_MS);
    const wyrmThere = field.monsters.find((m) => m.kind === SAND_WYRM_KIND);
    if (!wyrmThere) throw new Error("the Sand Wyrm came");
    expect([wyrmThere.x, wyrmThere.z]).toEqual([at.x, at.z]);
  });

  test("it drops a Sunforged helmet, a Sunforged plate or the killer's Lv. 60 class weapon, a third each, 1 kill in 10", () => {
    expect(PLAINS.desert3.boss?.drops).toEqual(["sunforged-helmet", "sunforged-plate"]);
    const drops = Array.from({ length: 3000 }, (_, i) => bossDropFor(SAND_WYRM_KIND, i, "a@sow.org.au", START, "warrior"));
    const got = drops.filter((drop) => drop !== null);
    expect(got.length / drops.length).toBeGreaterThan(0.08);
    expect(got.length / drops.length).toBeLessThan(0.12);
    expect(new Set(got)).toEqual(new Set(["sunforged-helmet", "sunforged-plate", "sunforged-greatsword"]));
  });

  test("Sunforged is a Lv. 60 set above Dragonscale (41 Defence, 32% of a vulture's touch), worn from Lv. 60 only", () => {
    expect([GEAR["sunforged-helmet"], GEAR["sunforged-plate"]].map(({ level, tier, defence }) => [level, tier, defence])).toEqual([[60, 9, 18], [60, 9, 23]]);
    const set = defenceOf({ helmet: "sunforged-helmet", body: "sunforged-plate" });
    expect(set).toBeGreaterThan(defenceOf({ helmet: "dragonscale-helmet", body: "dragonscale-plate" }));
    expect(set / ((MONSTERS.vulture.touch.min + MONSTERS.vulture.touch.max) / 2)).toBeCloseTo(0.324, 2);
    expect(canEquip("sunforged-plate", 59, "warrior")).toBe(false);
    expect(canEquip("sunforged-plate", 60, "warrior")).toBe(true);
  });

  test("vultures drop Sunforged too, as any Lv. 57 monster would; scorpions and sand worms drop Dragonscale", () => {
    expect(gearDropsAt(MONSTERS.vulture.level, undefined).sort()).toEqual(["sunforged-helmet", "sunforged-plate"]);
    expect(gearDropsAt(MONSTERS["sand-worm"].level, undefined).sort()).toEqual(["dragonscale-helmet", "dragonscale-plate"]);
    expect(gearDropsAt(MONSTERS.scorpion.level, undefined).sort()).toEqual(["dragonscale-helmet", "dragonscale-plate"]);
  });

  test("it first comes 1 to 1.5 minutes after the room opens, once", () => {
    const waits = [1, 7, 42, 99, 2024].map((seed) => (newField("desert3", START, seed).bossAt ?? 0) - START);
    for (const wait of waits) expect(wait).toBeGreaterThanOrEqual(BOSS_FIRST_MIN_MS);
    for (const wait of waits) expect(wait).toBeLessThanOrEqual(BOSS_FIRST_MAX_MS);
    const field = newField("desert3", START, 7);
    addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, { x: -9.4, z: 6.4 }, START));
    const events = advance(field, (field.bossAt ?? 0) + STEP_MS);
    expect(ofKind(events, "boss")).toEqual([{ kind: "boss", monsterKind: SAND_WYRM_KIND, message: SAND_WYRM_BANNER }]);
    expect(field.monsters.filter((m) => m.kind === SAND_WYRM_KIND)).toHaveLength(1);
  });

  test("up close it thrashes a 3.2 ring round itself; from 3 units off it burrows at you, blasts sand at you or sends it up all round it, and from 7 to 9 it only burrows", () => {
    expect(wyrm.stomp).toMatchObject({ windupMs: 1300, radius: 3.2, triggerRange: 3 });
    const burrow = moveSpecOf(SAND_WYRM_KIND, "burrow");
    const star = moveSpecOf(SAND_WYRM_KIND, "star");
    expect(burrow).toMatchObject({ minRange: 3, triggerRange: 9, radius: 2 });
    expect(star).toMatchObject({ minRange: 3, triggerRange: 7, rays: { count: 8 } });
    if (!star) return;
    expect(starMarks(star, { from: { x: 0, z: 0 }, to: { x: 0, z: 3 } }, "desert3")).toHaveLength(16);
    const kindsAt = (gap: number) => {
      const kinds = new Set<string>();
      for (let id = 1; id <= 40; id++) {
        const m = monster(SAND_WYRM_KIND, { x: 0, z: -4 }, "a", { id, restUntil: 0, nextMoveAt: 0, nextStompAt: 0, stompAt: null });
        const field = fieldWith("desert3", [{ id: "a", at: { x: 0, z: -4 + gap } }], m);
        advance(field, field.now + STEP_MS);
        if (m.stompAt !== null && m.stompAt !== undefined) kinds.add("stomp");
        if (m.move) kinds.add(m.move.kind);
      }
      return [...kinds].sort();
    };
    expect(kindsAt(2)).toEqual(["stomp"]);
    expect(kindsAt(5)).toEqual(["breath", "burrow", "star"]);
    expect(kindsAt(8)).toEqual(["burrow"]);
    expect(kindsAt(9.5)).toEqual([]);
  });

  test("a kill is saved at once, and Convex takes its EXP as The Desert 3's best kill", () => {
    const pending = { died: false, fled: false, levelled: false, kills: 1, killsBy: { [SAND_WYRM_KIND]: 1 }, spoils: {}, gear: {}, potions: {} };
    expect(saveDue(pending as Parameters<typeof saveDue>[0], START, START)).toBe(true);
    const saved = { level: LEVEL, exp: 0, credit: 30, creditAt: START, batch: 0 };
    // Its EXP before 10 Dec (18900), kept as the ceiling while rooms on the old numbers finish (LEGACY_EXP_PER_KILL).
    expect(acceptClaim("desert3", saved, { batch: 1, exp: 999_999, kills: 2, spoils: {}, died: false }, START).gained).toBe(2 * Math.max(wyrm.exp, 18900));
  });
});

describe("the Desert's ground", () => {
  test("has no grass tufts, flowers or butterflies, nor has The Metro's platform or The Cloudtop; every other map keeps them", () => {
    for (const map of PLAINS_MAPS) expect(hasMeadow(map), map).toBe(!map.startsWith("desert") && !map.startsWith("metro") && map !== "cloudtop" && !isDungeonPlace(map));
  });
});

describe("Desert quests and spoils", () => {
  test("five quests on each signpost (it spans 5 levels, 15 Dec), each after the one before, coins never falling along it", () => {
    for (const map of DESERT) {
      const ids = questsOn(map);
      expect(ids).toHaveLength(5);
      expect(questBefore(ids[0])).toBeNull();
      for (let i = 1; i < ids.length; i++) {
        expect(questBefore(ids[i])).toBe(ids[i - 1]);
        expect(QUESTS[ids[i]].coins).toBeGreaterThanOrEqual(QUESTS[ids[i - 1]].coins);
        expect(questExp(ids[i])).toBeGreaterThan(questExp(ids[i - 1]));
        for (const [kind, count] of questTargets(ids[i], {})) expect(count).toBeGreaterThan(questTargets(ids[i - 1], {}).find(([k]) => k === kind)?.[1] ?? Infinity);
      }
      for (const id of ids) expect(new Set(questTargets(id, {}).map(([kind]) => kind))).toEqual(new Set(PLAINS[map].monsters.filter((kind) => monsterSetOf(kind) === 0)));
    }
    expect(DESERT.map((map) => questsOn(map).map((id) => QUESTS[id].coins))).toEqual([
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
    ]);
    expect(DESERT.map((map) => questsOn(map).map(questExp))).toEqual([
      [29580, 35495, 42595, 51115, 61340],
      [45515, 54615, 65540, 78645, 94375],
      [70025, 84035, 100840, 121005, 145210],
    ]);
    const total = (map: PlainsMap) => questsOn(map).reduce((sum, id) => sum + QUESTS[id].coins, 0);
    expect(DESERT.map(total)).toEqual([5, 5, 5]);
    expect(total("desert1")).toBeGreaterThan(total("mountains3"));
    expect(questGoal("sting-operation")).toBe("Beat 10 scorpions and 5 sand worms in The Desert 1");
    expect(questGoal("lord-of-the-dunes")).toBe("Beat 32 vultures and 16 sand worms in The Desert 3");
    expect(questGoal("mirage")).toBe("Beat 44 vultures and 22 sand worms in The Desert 3");
  });

  test("three new 2-coin spoils, and Convex keeps a map's own kills only", () => {
    expect(KINDS.map((kind) => MONSTERS[kind].spoil.id)).toEqual(["scorpion-stinger", "worm-tooth", "vulture-talon"]);
    for (const kind of KINDS) {
      expect(spoilPrice(MONSTERS[kind].spoil.id)).toBe(2);
      expect(MONSTERS[kind].spoil.chance).toBe(0.025);
    }
    const saved = { level: LEVEL, exp: 0, credit: 30, creditAt: START, batch: 0 };
    const after = acceptClaim("desert1", saved, { batch: 1, exp: 4000, kills: 4, killsBy: { scorpion: 2, "sand-worm": 1, bat: 1 }, spoils: { "scorpion-stinger": 1 }, died: false }, START);
    expect(after.killsBy).toEqual({ scorpion: 2, "sand-worm": 1 });
  });
});

describe("the cap", () => {
  test("the cap is past The Desert 3's top, so its maps open in turn: a Lv. 50 fighter may teleport to The Desert 1 only, a Lv. 52 one to 2 and a Lv. 57 one to 3", () => {
    expect(MAX_LEVEL).toBeGreaterThanOrEqual(PLAINS.desert3.recommended[1] ?? 0);
    expect(DESERT.map((map) => !tooLowFor(52, map))).toEqual([true, true, false]);
    expect(DESERT.map((map) => !tooLowFor(57, map))).toEqual([true, true, true]);
    expect(tooLowFor(LEVEL, "desert1")).toBe(false);
    expect(tooLowFor(LEVEL, "desert2")).toBe(true);
    expect(tooLowFor(LEVEL, "desert3")).toBe(true);
    expect(maxHp(LEVEL)).toBeGreaterThan(0);
  });
});
