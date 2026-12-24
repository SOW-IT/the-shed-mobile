import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  addFighter,
  advance,
  BOSS_FIRST_MAX_MS,
  BOSS_FIRST_MIN_MS,
  bossDropFor,
  bossDrops,
  DRAIN_SHOWN_MS,
  gapAfter,
  GOLEM_KING_BANNER,
  GOLEM_KING_KIND,
  isBossKind,
  levelToEnter,
  maxHp,
  MONSTERS,
  MONSTERS_BEFORE,
  monsterExp,
  moveSpecOf,
  newField,
  newFighter,
  outOfReach,
  PLAINS,
  PORTAL_STAND_MS,
  questBefore,
  questExp,
  questGoal,
  questsAfterKills,
  questsOn,
  questTargets,
  QUESTS,
  recommendedLabel,
  saveDue,
  SIGNPOST_REACH,
  spoilPrice,
  starMarks,
  steer,
  STEP_MS,
  tooLowFor,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type PlainsMap,
} from "./plains";
import { isPlace } from "./world";

const START = 50_000;
const LEVEL = 31;
const RUINS = ["ruins1", "ruins2", "ruins3"] as const satisfies readonly PlainsMap[];
const KINDS: readonly MonsterKind[] = ["bat", "skeleton", "mummy", "stone-golem"];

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

describe("The Ruins 1 to 3 (guide #862, work item 2a)", () => {
  test("The Highlands 2's branch gate leads to The Ruins 1, then on to 2 and 3 and back, Lv. 23-27, 27-31 and 31-35 (Daniel, 8 Dec, Q1)", () => {
    expect(PLAINS.highlands2.portals.find((p) => p.to === "ruins1")).toMatchObject({ side: "S", title: "The Ruins 1" });
    expect(PLAINS.ruins1.portals.map((p) => p.to)).toEqual(["highlands2", "ruins2"]);
    expect(PLAINS.ruins2.portals.map((p) => p.to)).toEqual(["ruins1", "ruins3", "outpost"]);
    expect(PLAINS.ruins3.portals.map((p) => p.to)).toEqual(["ruins2"]);
    expect(RUINS.map(recommendedLabel)).toEqual(["Lv. 23-27", "Lv. 27-31", "Lv. 31-35"]);
    expect(RUINS.map(levelToEnter)).toEqual([23, 27, 31]);
    expect(tooLowFor(22, "ruins1")).toBe(true);
    expect(tooLowFor(23, "ruins1")).toBe(false);
    expect(tooLowFor(30, "ruins3")).toBe(true);
    expect(RUINS.map((map) => PLAINS[map].title)).toEqual(["The Ruins 1", "The Ruins 2", "The Ruins 3"]);
    for (const map of RUINS) expect(PLAINS[map]).toMatchObject({ maxKillsPerMinute: 20, signpost: { quests: map } });
    for (const map of RUINS) expect(isPlace(map)).toBe(true);
  });

  test("a Lv. 1 fighter on The Highlands 2's branch gate is taken to The Ruins 1: portals take anyone", () => {
    const gate = PLAINS.highlands2.portals.find((p) => p.to === "ruins1");
    if (!gate) throw new Error("The Highlands 2 has a gate to The Ruins 1");
    const field = fieldWith("highlands2", [{ id: "me", at: { x: gate.x, z: gate.z } }], null);
    field.fighters.me.level = 1;
    expect(ofKind(stepTo(field, START + PORTAL_STAND_MS + 100), "portal")[0]).toMatchObject({ fighter: "me", to: "ruins1" });
  });

  test("two of the easier monster spawn for each harder one: bats and skeletons, skeletons and mummies, mummies and stone golems (Q5)", () => {
    expect(PLAINS.ruins1.monsters).toEqual(["bat", "bat", "skeleton"]);
    expect(PLAINS.ruins2.monsters).toEqual(["skeleton", "skeleton", "mummy"]);
    expect(PLAINS.ruins3.monsters).toEqual(["mummy", "mummy", "stone-golem"]);
    for (const map of RUINS) {
      const [easy, , hard] = PLAINS[map].monsters;
      expect(MONSTERS[hard].level - MONSTERS[easy].level, map).toBeGreaterThanOrEqual(2);
      expect(MONSTERS[hard].level, map).toBeLessThanOrEqual(PLAINS[map].recommended[1] ?? 0);
    }
  });

  test("pines and round trees along the edges, none near a gate, the signpost or the start", () => {
    for (const map of RUINS) {
      const spec = PLAINS[map];
      expect(new Set(spec.trees.map((t) => t.kind))).toEqual(new Set(["pine", "round"]));
      for (const tree of spec.trees) {
        for (const gate of spec.portals) expect(distance(tree, gate), `${map} ${tree.id}`).toBeGreaterThanOrEqual(2.2);
        expect(distance(tree, spec.start), `${map} ${tree.id}`).toBeGreaterThanOrEqual(2.2);
        if (spec.signpost) expect(distance(tree, spec.signpost), `${map} ${tree.id}`).toBeGreaterThan(SIGNPOST_REACH);
      }
    }
  });

  test("the ladder: bat 24, skeleton 26, mummy 30, stone golem 34, each with more HP, touching harder and paying monsterExp of its level", () => {
    expect(KINDS.map((kind) => MONSTERS[kind].level)).toEqual([24, 26, 30, 34]);
    // The HP and EXP as agreed; MONSTERS grows the HP with the 17 Dec curve (`monsterHp`) and cuts the EXP (`killExpShare`).
    expect(KINDS.map((kind) => MONSTERS_BEFORE[kind].hp)).toEqual([680, 770, 1120, 1400]);
    for (let i = 0; i < KINDS.length; i++) {
      expect(MONSTERS_BEFORE[KINDS[i]].exp).toBe(monsterExp(MONSTERS[KINDS[i]].level));
      if (i === 0) continue;
      expect(MONSTERS[KINDS[i]].hp).toBeGreaterThan(MONSTERS[KINDS[i - 1]].hp);
      expect(MONSTERS[KINDS[i]].touch.min).toBeGreaterThan(MONSTERS[KINDS[i - 1]].touch.min);
      expect(MONSTERS[KINDS[i]].exp).toBeGreaterThan(MONSTERS[KINDS[i - 1]].exp);
    }
    // The bat is in reach only part of the time, as the hawk is: less HP than the bull beside it in level.
    expect(MONSTERS.bat.hp).toBeGreaterThan(MONSTERS.hawk.hp);
    expect(MONSTERS.bat.hp).toBeLessThan(MONSTERS.bull.hp);
    expect(MONSTERS.bat.touch.min).toBeGreaterThan(MONSTERS.hawk.touch.min);
    expect(MONSTERS.mummy.touch).toEqual({ min: 65, max: 74 });
  });

  test("golems are the slowest walkers of the Ruins and hit hardest (Q5: \"slow heavy hitters\")", () => {
    for (const kind of ["bat", "skeleton", "mummy"] as const) {
      expect(MONSTERS["stone-golem"].chaseSpeed).toBeLessThan(MONSTERS[kind].chaseSpeed);
      expect(MONSTERS["stone-golem"].wanderSpeed).toBeLessThanOrEqual(MONSTERS[kind].wanderSpeed);
    }
    expect(MONSTERS["stone-golem"].stomp?.damage.min).toBeGreaterThan(MONSTERS["stone-golem"].touch.max);
    expect(isBossKind("stone-golem")).toBe(false);
  });
});

describe("the bat darts in and out (Q5: \"bats dart in/out like the hawk dive\")", () => {
  const bat = moveSpecOf("bat", "dive");

  // Daniel, 19 Dec 2026: "have more different flying patterns and attack patterns based on the monster's type".
  test("it bites in bursts: three quick swoops in a row, the next two with a short wind-up, each healing it a quarter of what it takes", () => {
    if (!bat) throw new Error("expected a dive");
    expect(bat).toMatchObject({ windupMs: 600, flightMs: 250, chain: { count: 3, windupMs: 300 }, radius: 0.9, drains: 1 / 4 });
    expect(bat.damage.min).toBeLessThan(MONSTERS.bat.touch.min);
  });

  test("a perched bat is hit by a swing and takes off as it is struck", () => {
    const m = monster("bat", { x: 0, z: 0 }, null);
    const field = fieldWith("ruins1", [{ id: "hitter", at: { x: 0, z: 1 } }], m);
    field.fighters.hitter.heading = Math.PI;
    field.fighters.hitter.input.attack = true;
    let hitAt: number | null = null;
    while (hitAt === null && field.now < START + 1000) {
      if (ofKind(advance(field, field.now + STEP_MS), "hit").length > 0) hitAt = field.now;
    }
    expect(hitAt).not.toBeNull();
    expect(m.chasing).toBe("hitter");
    expect(m.aloftSince).toBe(hitAt);
    expect(m.push).toBeNull();
  });

  test("its burst: a ring where the target stands landing 850 ms after it starts, then two more, each at where they stand then and 550 ms apart; it heals, and then it is low for 2.4 s", () => {
    if (!bat?.chain) throw new Error("expected a burst");
    const m = monster("bat", { x: 2.4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500, hp: 100 });
    const field = fieldWith("ruins1", [{ id: "target", at: { x: 0, z: 0 } }, { id: "near", at: { x: 0, z: 0.8 } }, { id: "far", at: { x: 0, z: -1.3 } }], m);
    for (const f of Object.values(field.fighters)) f.hp = 10_000;
    stepTo(field, START + 500);
    expect(m.move).toMatchObject({ kind: "dive", at: START + 500, to: { x: 0, z: 0 } });
    const began = START + 500;
    expect(ofKind(stepTo(field, began + bat.windupMs + bat.flightMs - STEP_MS), "landed")).toHaveLength(0);
    expect(outOfReach(m, field.now)).toBe(true);
    const first = stepTo(field, began + bat.windupMs + bat.flightMs);
    expect(ofKind(first, "landed")).toEqual([{ kind: "landed", monster: 7, move: "dive", x: 0, z: 0, radius: bat.radius }]);
    expect(field.fighters.near.hp).toBeLessThan(10_000);
    expect(field.fighters.far.hp).toBe(10_000);
    const taken = 10_000 - field.fighters.target.hp + (10_000 - field.fighters.near.hp);
    expect(m.hp).toBe(100 + Math.floor((10_000 - field.fighters.target.hp) / 4) + Math.floor((10_000 - field.fighters.near.hp) / 4));
    expect(m.drained).toEqual({ at: field.now, hp: m.hp - 100, from: ["target", "near"] });
    expect(taken).toBeGreaterThan(0);
    // The next nip starts at once, at where the target stands now, with its short wind-up.
    field.fighters.target.x = 0.5;
    const second = field.now;
    expect(m.move).toMatchObject({ kind: "dive", at: second, step: 1, chases: "target", to: { x: 0, z: 0 } });
    stepTo(field, second + STEP_MS);
    const third = second + bat.chain.windupMs + bat.flightMs;
    const landings = ofKind(stepTo(field, third), "landed");
    expect(landings).toHaveLength(1);
    expect(m.move).toMatchObject({ step: 2, at: third });
    expect(distance(m.move?.to ?? m, field.fighters.target)).toBeLessThan(0.1);
    expect(m.move?.to).not.toEqual({ x: 0, z: 0 });
    expect(m.aloftSince).not.toBeNull();
    const aim = m.move?.to;
    const last = ofKind(stepTo(field, third + bat.chain.windupMs + bat.flightMs), "landed");
    expect(last).toEqual([{ kind: "landed", monster: 7, move: "dive", x: aim?.x, z: aim?.z, radius: bat.radius, step: 2 }]);
    expect(m.move ?? null).toBeNull();
    expect(m.aloftSince).toBeNull();
    expect(m.lowUntil).toBe(field.now + 2400);
    expect(m.nextMoveAt).toBe(field.now + gapAfter(bat.gapMs, 7, field.now));
    // The heal shows over it for DRAIN_SHOWN_MS after its last bite, then is forgotten.
    expect(m.drained?.at).toBe(field.now);
    stepTo(field, field.now + DRAIN_SHOWN_MS);
    expect(m.drained).toBeUndefined();
  });

  // CodeRabbit on #984: only the guard its own bite left lets the next bite through, not another monster's.
  test("a guard another monster left in the same step stops the burst's next bite", () => {
    if (!bat?.chain) throw new Error("expected a burst");
    const m = monster("bat", { x: 2.4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("ruins1", [{ id: "target", at: { x: 0, z: 0 } }], m);
    const me = field.fighters.target;
    me.hp = 10_000;
    stepTo(field, START + 500 + bat.windupMs + bat.flightMs);
    const bitten = me.hp;
    expect(bitten).toBeLessThan(10_000);
    // Something else hits them just as the next bite starts: its guard is running, not the bat's.
    me.guardUntil = field.now + 1000;
    me.guardBy = 99;
    me.hurtAt = m.move?.at ?? null;
    stepTo(field, field.now + bat.chain.windupMs + bat.flightMs);
    expect(me.hp).toBe(bitten);
  });

  test("a bite that a Lifeward saves them from still heals the bat what it took", () => {
    if (!bat) throw new Error("expected a dive");
    const m = monster("bat", { x: 2.4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500, hp: 100 });
    const field = fieldWith("ruins1", [{ id: "target", at: { x: 0, z: 0 } }], m);
    const me = field.fighters.target;
    me.hp = 20;
    me.ward = { until: START + 60_000, heal: 0.5, by: "mage" };
    stepTo(field, START + 500 + bat.windupMs + bat.flightMs);
    expect(me.dead).toBe(false);
    expect(me.hp).toBeGreaterThan(20);
    expect(m.hp).toBe(100 + Math.floor(20 * (bat.drains ?? 0)));
  });

  test("its burst ends early when whoever it bites gets out of its reach", () => {
    if (!bat) throw new Error("expected a dive");
    const m = monster("bat", { x: 2.4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("ruins1", [{ id: "target", at: { x: 0, z: 0 } }], m);
    field.fighters.target.hp = 10_000;
    stepTo(field, START + 500 + bat.windupMs + bat.flightMs - STEP_MS);
    field.fighters.target.x = bat.reach + 0.5;
    stepTo(field, field.now + STEP_MS);
    expect(m.move ?? null).toBeNull();
    expect(m.lowUntil).toBe(field.now + 2400);
  });

  test("its burst ends when a bite fells whoever it bites: it lands there, low, and bites nobody else", () => {
    if (!bat) throw new Error("expected a dive");
    const m = monster("bat", { x: 2.4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("ruins1", [{ id: "target", at: { x: 0, z: 0 } }], m);
    field.fighters.target.hp = 1;
    stepTo(field, START + 500 + bat.windupMs + bat.flightMs);
    expect(field.fighters.target.dead).toBe(true);
    expect(m.move ?? null).toBeNull();
    expect(m.aloftSince).toBeNull();
    expect(m.lowUntil).toBe(field.now + (bat.lowMs ?? 0));
  });

  test("a phone from before 19 Dec is bitten by the first nip of a burst, which it draws, and not by the two after", () => {
    if (!bat) throw new Error("expected a dive");
    const m = monster("bat", { x: 2.4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 500 });
    const field = fieldWith("ruins1", [{ id: "target", at: { x: 0, z: 0 } }], m);
    const me = field.fighters.target;
    me.hp = 10_000;
    me.flyersBefore = true;
    stepTo(field, START + 500 + bat.windupMs + bat.flightMs);
    const bitten = me.hp;
    expect(bitten).toBeLessThan(10_000);
    // Up to the step before its last nip lands: mid-burst its body touches nobody, so only a nip could hurt.
    stepTo(field, field.now + 2 * (bat.chain?.windupMs ?? 0) + 2 * bat.flightMs - STEP_MS);
    expect(m.move?.step).toBe(2);
    expect(me.hp).toBe(bitten);
    stepTo(field, field.now + STEP_MS);
    expect(m.move ?? null).toBeNull();
  });

  test("a dive whose target falls mid-flight ends where the bat is: nobody standing at the old mark is hurt", () => {
    const m = monster("bat", { x: 2.4, z: 0 }, "target", { aloftSince: START - 1000, nextMoveAt: START + 100 });
    const field = fieldWith("ruins1", [{ id: "target", at: { x: 0, z: 0 } }, { id: "near", at: { x: 0, z: 0.5 } }], m);
    stepTo(field, START + 200);
    expect(m.move?.kind).toBe("dive");
    field.fighters.target.dead = true;
    const events = stepTo(field, START + 2000);
    expect(ofKind(events, "landed")).toHaveLength(0);
    expect(field.fighters.near.hp).toBe(maxHp(LEVEL));
    expect(m.move ?? null).toBeNull();
  });
});

describe("the stone golem's slam", () => {
  test("up close it stands still for 1 s over a 1.5 ring, then hurts whoever is still in it and not someone just outside", () => {
    const slam = MONSTERS["stone-golem"].stomp;
    if (!slam) throw new Error("expected a slam");
    const m = monster("stone-golem", { x: 0, z: 0 }, "target", { restUntil: 0, nextStompAt: 0 });
    const field = fieldWith("ruins3", [{ id: "target", at: { x: 0, z: 1 } }, { id: "out", at: { x: 1.7, z: 0 } }], m);
    for (const f of Object.values(field.fighters)) f.hp = 10_000;
    advance(field, field.now + STEP_MS);
    const began = m.stompAt;
    expect(began).toBe(field.now);
    const before = { x: m.x, z: m.z };
    const early = stepTo(field, (began ?? 0) + slam.windupMs - STEP_MS);
    expect(ofKind(early, "stomp")).toHaveLength(0);
    expect({ x: m.x, z: m.z }).toEqual(before);
    const events = stepTo(field, (began ?? 0) + slam.windupMs);
    expect(ofKind(events, "stomp")).toEqual([{ kind: "stomp", monster: 7, x: 0, z: 0, radius: 1.5 }]);
    expect(ofKind(events, "hurt").map((e) => e.fighter)).toEqual(["target"]);
    expect(field.fighters.out.hp).toBe(10_000);
    expect(m.nextStompAt).toBeGreaterThanOrEqual(field.now + 3500);
    expect(m.nextStompAt).toBeLessThanOrEqual(field.now + 6000);
  });

  test("a hit during the wind-up hurts it but neither stuns nor pushes it out of the slam", () => {
    const m = monster("stone-golem", { x: 0, z: 0 }, "hitter", { restUntil: 0, nextStompAt: 0 });
    const field = fieldWith("ruins3", [{ id: "hitter", at: { x: 0, z: 1 } }], m);
    field.fighters.hitter.hp = 10_000;
    field.fighters.hitter.heading = Math.PI;
    advance(field, field.now + STEP_MS);
    expect(m.stompAt).not.toBeNull();
    steer(field, "hitter", { attack: true });
    let hit = false;
    while (!hit && field.now < START + 900) hit = ofKind(advance(field, field.now + STEP_MS), "hit").length > 0;
    expect(hit).toBe(true);
    expect(m.hp).toBeLessThan(MONSTERS["stone-golem"].hp);
    expect(m.stunUntil).toBe(0);
    expect(m.push).toBeNull();
    expect(ofKind(stepTo(field, START + 1500), "stomp")).toHaveLength(1);
  });
});

describe("the Golem King (Q7, Q16)", () => {
  const king = MONSTERS[GOLEM_KING_KIND];

  test("Lv. 36, one above The Ruins 3, with the stone golem's EXP per HP; it comes to The Ruins 3 with its banner", () => {
    // The HP and EXP as agreed; MONSTERS grows the HP with the 17 Dec curve (`monsterHp`) and cuts the EXP (`killExpShare`).
    expect([king.level, MONSTERS_BEFORE[GOLEM_KING_KIND].hp, king.touch]).toEqual([36, 12000, { min: 84, max: 95 }]);
    expect(king.level).toBe((PLAINS.ruins3.recommended[1] ?? 0) + 1);
    expect(MONSTERS_BEFORE[GOLEM_KING_KIND].exp).toBe(Math.round((MONSTERS_BEFORE[GOLEM_KING_KIND].hp * MONSTERS_BEFORE["stone-golem"].exp) / MONSTERS_BEFORE["stone-golem"].hp / 10) * 10);
    expect(king.hp).toBeGreaterThan(MONSTERS["giant-bull"].hp);
    expect(king.steady).toBe(true);
    expect(isBossKind(GOLEM_KING_KIND)).toBe(true);
    expect(king.spoil).toEqual({ id: "golem-core", chance: 0.2 });
    expect(PLAINS.ruins3.boss).toMatchObject({ kind: GOLEM_KING_KIND, banner: GOLEM_KING_BANNER, dropChance: 0.1, weaponLevel: 30 });
    expect(GOLEM_KING_BANNER).toBe("Stone grinds on stone in The Ruins 3...");
    for (const map of ["ruins1", "ruins2"] as const) expect(PLAINS[map].boss).toBeUndefined();
  });

  test("it first comes 1 to 1.5 minutes after the room opens, once", () => {
    const waits = [1, 7, 42, 99, 2024].map((seed) => (newField("ruins3", START, seed).bossAt ?? 0) - START);
    for (const wait of waits) expect(wait).toBeGreaterThanOrEqual(BOSS_FIRST_MIN_MS);
    for (const wait of waits) expect(wait).toBeLessThanOrEqual(BOSS_FIRST_MAX_MS);
    const field = newField("ruins3", START, 7);
    addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, { x: -9.4, z: 6.4 }, START));
    const events = advance(field, (field.bossAt ?? 0) + STEP_MS);
    expect(ofKind(events, "boss")).toEqual([{ kind: "boss", monsterKind: GOLEM_KING_KIND, message: GOLEM_KING_BANNER }]);
    expect(field.monsters.filter((m) => m.kind === GOLEM_KING_KIND)).toHaveLength(1);
  });

  test("it wakes at the hall's far end and keeps to the hall: it won't follow you out into the passage (map-layouts.md, boss ground)", () => {
    const keep = PLAINS.ruins3.boss?.keep ?? { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
    const at = PLAINS.ruins3.boss?.at ?? { x: NaN, z: NaN };
    expect(keep.minX).toBe(3);
    expect([at.x > keep.minX, at.x < keep.maxX, at.z > keep.minZ, at.z < keep.maxZ]).toEqual([true, true, true, true]);
    const field = newField("ruins3", START, 7);
    // You stand in the passage, a step and a half out of the hall, and it comes for you walking (its throws and slam
    // held off, which would stop it short): with no ground of its own it follows you down the passage.
    addFighter(field, newFighter("a", { level: LEVEL, exp: 0 }, { x: keep.minX - 1.5, z: at.z }, START));
    field.fighters.a.hp = 1e9;
    advance(field, (field.bossAt ?? 0) + STEP_MS);
    const king = field.monsters.find((m) => m.kind === GOLEM_KING_KIND);
    if (!king) throw new Error("the Golem King came");
    expect([king.x, king.z]).toEqual([at.x, at.z]);
    const walkOnly = () => Object.assign(king, { nextMoveAt: Number.POSITIVE_INFINITY, nextStompAt: Number.POSITIVE_INFINITY });
    Object.assign(king, { chasing: "a" });
    walkOnly();
    let now = field.now;
    for (let i = 0; i < 120; i++) {
      advance(field, (now += 250));
      walkOnly();
      expect(king.x).toBeGreaterThanOrEqual(keep.minX);
    }
    expect(king.chasing).toBeNull();
  });

  test("up close it slams a 3.2 ring round itself or throws boulders all round it, by turns; from 3 to 7 units off it throws them at you or, twice as often, all round it", () => {
    expect(king.stomp).toMatchObject({ windupMs: 1300, radius: 3.2, triggerRange: 3 });
    const barrage = moveSpecOf(GOLEM_KING_KIND, "barrage");
    const star = moveSpecOf(GOLEM_KING_KIND, "star");
    expect(barrage).toMatchObject({ minRange: 3, triggerRange: 7, shots: { count: 4 } });
    expect(star).toMatchObject({ triggerRange: 7, rays: { count: 6 }, volleys: 2, weight: 2 });
    expect(star?.minRange).toBeUndefined();
    if (!star) return;
    // In the hall, where it keeps: the walls round the passage stop a ray as they stop anything (map-layouts.md).
    const hall = PLAINS.ruins3.boss?.at ?? { x: NaN, z: NaN };
    expect(starMarks(star, { from: hall, to: { x: hall.x, z: hall.z + 3 } }, "ruins3")).toHaveLength(12);
    const kindsAt = (gap: number, slammedLast?: true) => {
      const kinds = new Map<string, number>();
      for (let id = 1; id <= 300; id++) {
        const m = monster(GOLEM_KING_KIND, { x: 0, z: 0 }, "a", { id, restUntil: 0, nextMoveAt: 0, nextStompAt: 0, stompAt: null, ...(slammedLast ? { slammedLast } : {}) });
        const field = fieldWith("ruins3", [{ id: "a", at: { x: 0, z: gap } }], m);
        advance(field, field.now + STEP_MS);
        const kind = m.stompAt !== null && m.stompAt !== undefined ? "stomp" : m.move?.kind;
        if (kind) kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
      }
      return Object.fromEntries([...kinds].sort());
    };
    expect(kindsAt(2)).toEqual({ stomp: 300 });
    expect(kindsAt(2, true)).toEqual({ star: 300 });
    const far = kindsAt(5);
    expect(Object.keys(far)).toEqual(["barrage", "star"]);
    expect((far.star ?? 0) / 300).toBeGreaterThan(0.6);
    expect((far.star ?? 0) / 300).toBeLessThan(0.73);
    expect(kindsAt(7.5)).toEqual({});
  });

  test("a 1 in 10 drop of a Runed piece or the killer's Lv. 30 class weapon; someone with no class gets a Runed piece", () => {
    const pieces = new Map<string, number>();
    let drops = 0;
    for (let id = 0; id < 6000; id++) {
      const warrior = bossDropFor(GOLEM_KING_KIND, id, "top", 1000 + id, "warrior");
      const beginner = bossDropFor(GOLEM_KING_KIND, id, "top", 1000 + id);
      if (warrior === null) {
        expect(beginner).toBeNull();
        continue;
      }
      drops += 1;
      pieces.set(warrior, (pieces.get(warrior) ?? 0) + 1);
      expect(["runed-helmet", "runed-plate"]).toContain(beginner);
    }
    expect(drops / 6000).toBeGreaterThan(0.08);
    expect(drops / 6000).toBeLessThan(0.12);
    expect([...pieces.keys()].sort()).toEqual(["champion-greatsword", "runed-helmet", "runed-plate"]);
    expect(bossDrops(GOLEM_KING_KIND).sort()).toEqual(["archmage-staff", "champion-greatsword", "phantom-dagger", "ranger-bow", "runed-helmet", "runed-plate"]);
  });

  test("a kill is saved at once, and Convex takes its EXP as The Ruins 3's best kill", () => {
    const pending = { died: false, fled: false, levelled: false, kills: 1, killsBy: { [GOLEM_KING_KIND]: 1 }, spoils: {}, gear: {}, potions: {} };
    expect(saveDue(pending as Parameters<typeof saveDue>[0], START, START)).toBe(true);
    const saved = { level: LEVEL, exp: 0, credit: 30, creditAt: START, batch: 0 };
    // Its EXP before 10 Dec (2110), kept as the ceiling while rooms on the old numbers finish (LEGACY_EXP_PER_KILL).
    expect(acceptClaim("ruins3", saved, { batch: 1, exp: 99_999, kills: 2, spoils: {}, died: false }, START).gained).toBe(2 * Math.max(king.exp, 2110));
  });
});


describe("Ruins quests and spoils", () => {
  test("four quests on each signpost (it spans 4 levels, 15 Dec), each after the one before, coins never falling along it and more all told each map, carrying on from The Highlands", () => {
    for (const map of RUINS) {
      const ids = questsOn(map);
      expect(ids).toHaveLength(4);
      expect(questBefore(ids[0])).toBeNull();
      for (let i = 1; i < ids.length; i++) {
        expect(questBefore(ids[i])).toBe(ids[i - 1]);
        expect(QUESTS[ids[i]].coins, ids[i]).toBeGreaterThanOrEqual(QUESTS[ids[i - 1]].coins);
        expect(questExp(ids[i])).toBeGreaterThan(questExp(ids[i - 1]));
        for (const [kind, count] of questTargets(ids[i])) expect(count).toBeGreaterThan(questTargets(ids[i - 1]).find(([k]) => k === kind)?.[1] ?? Infinity);
      }
      for (const id of ids) expect(new Set(questTargets(id).map(([kind]) => kind))).toEqual(new Set(PLAINS[map].monsters));
    }
    expect(RUINS.map((map) => questsOn(map).map((id) => QUESTS[id].coins))).toEqual([
      [2, 2, 3, 3],
      [2, 3, 3, 3],
      [2, 2, 3, 4],
    ]);
    expect(RUINS.map((map) => questsOn(map).map(questExp))).toEqual([
      [4695, 5635, 6765, 8115],
      [5705, 6845, 8210, 9855],
      [7555, 9070, 10885, 13060],
    ]);
    expect(questExp("bats-in-the-belfry")).toBeGreaterThan(questExp("seeing-red"));
    // Four quests share what three paid (Fable on #974), so a Ruins quest can pay less than a Highlands one; the signpost
    // all told pays more.
    const total = (map: PlainsMap) => questsOn(map).reduce((sum, id) => sum + QUESTS[id].coins, 0);
    expect(RUINS.map(total)).toEqual([10, 11, 11]);
    expect(total("ruins1")).toBeGreaterThan(total("highlands3"));
    expect(questGoal("bats-in-the-belfry")).toBe("Beat 10 bats and 5 skeletons in The Ruins 1");
    expect(questGoal("heart-of-stone")).toBe("Beat 32 mummies and 16 stone golems in The Ruins 3");
    expect(questGoal("stone-cold")).toBe("Beat 36 mummies and 18 stone golems in The Ruins 3");
  });

  test("a quest counts only kills saved in its own map", () => {
    const started = { "under-wraps": { kills: 0, acceptedAt: 0 } };
    expect(questsAfterKills(started, { skeleton: 3 }, undefined, "ruins1").quests).toEqual(started);
    expect(questsAfterKills(started, { skeleton: 3 }, undefined, "ruins2").quests["under-wraps"]).toMatchObject({ kills: 3 });
  });

  test("four new spoils, 1 coin from the maps under Lv. 30 and 2 from The Ruins 3, and Convex keeps a map's own kills only", () => {
    expect(KINDS.map((kind) => MONSTERS[kind].spoil.id)).toEqual(["bat-wing", "old-bone", "linen-wrap", "golem-core"]);
    expect(KINDS.map((kind) => spoilPrice(MONSTERS[kind].spoil.id))).toEqual([1, 1, 2, 2]);
    for (const kind of KINDS) {
      expect(MONSTERS[kind].spoil.chance).toBe(0.025);
    }
    const saved = { level: LEVEL, exp: 0, credit: 30, creditAt: START, batch: 0 };
    const after = acceptClaim("ruins3", saved, { batch: 1, exp: 800, kills: 5, killsBy: { mummy: 3, "stone-golem": 1, bat: 1 }, spoils: { "golem-core": 1 }, died: false }, START);
    expect(after.killsBy).toEqual({ mummy: 3, "stone-golem": 1 });
  });
});
