import { describe, expect, test } from "vitest";
import { acceptClaim, addFighter, advance, dungeonHp, expToNext, inBounds, maxHp, newField, newFighter, PLAINS, removeFighter, spoilPrice, steer, STEP_MS, type Field, type FieldEvent, type Monster } from "./plains";
import {
  afterWin,
  ANGRY_IDOL_KIND,
  dungeonArrival,
  dungeonLevel,
  dungeonRefusal,
  dungeonSeen,
  DUNGEON_CHAMBERS,
  DUNGEON_GATHER_MS,
  DUNGEON_GONE_MS,
  leaveDungeon,
  REVIVE_GRACE_MS,
  DUNGEON_LOST_MS,
  DUNGEON_MASK,
  DUNGEON_ONWARD_MS,
  DUNGEON_REST_MS,
  DUNGEON_WAVES,
  DUNGEON_WON_MS,
  IDOL_ARM_KINDS,
  IDOL_KIND,
  idolExp,
  isIdol,
  isIdolArm,
  mobExp,
  REVIVE_MS,
  waveSize,
  winsToday,
  type DungeonMember,
} from "./plainsDungeon";
import { sydneyDayKey } from "./calendar";
import { isBlocked } from "./plainsGround";

const START = 100_000;
const LEVEL = 45;
const GROUND = PLAINS.temple.dungeon ?? { chambers: [], hall: { box: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, arrive: { x: 0, z: 0 }, idol: { x: 0, z: 0 }, arms: [] } };

const party = (size: number, { first = true, over = false } = {}) => {
  const field = newField("temple", START, 7, { id: "run", level: LEVEL, size, ...(over ? { over: true } : {}) });
  const run = field.dungeon;
  if (!run) throw new Error("the temple has no run");
  for (let i = 0; i < size; i++) {
    addFighter(field, newFighter(`p${i}`, { level: LEVEL, exp: 0 }, inBounds(dungeonArrival(run, GROUND, i), "temple"), START));
    if (!first) run.wonOn[`p${i}`] = sydneyDayKey(START);
  }
  return { field, run };
};

const pass = (field: Field, ms: number, each?: () => void) => {
  const events: FieldEvent[] = [];
  const until = field.now + ms;
  while (field.now < until) {
    each?.();
    events.push(...advance(field, field.now + STEP_MS));
  }
  return events;
};

const unhurt = (field: Field) => () => {
  for (const f of Object.values(field.fighters)) if (!f.dead) f.hp = maxHp(f.level, f.job);
};

const fell = (field: Field, m: Monster) => {
  const hitter = field.fighters.p0;
  Object.assign(hitter, { x: m.x, z: m.z + 0.8, heading: Math.PI, push: null });
  m.hp = 1;
  const events: FieldEvent[] = [];
  for (let i = 0; i < 80 && field.monsters.includes(m); i++) {
    unhurt(field)();
    m.hp = Math.min(m.hp, 1);
    Object.assign(hitter, { x: m.x, z: m.z + 0.8 });
    hitter.lockedOn = m.id;
    steer(field, "p0", { attack: true, stick: null, walkTo: null });
    events.push(...advance(field, field.now + STEP_MS));
  }
  steer(field, "p0", { attack: false });
  expect(field.monsters.includes(m)).toBe(false);
  return events;
};

const clearRoom = (field: Field) => {
  const events: FieldEvent[] = [];
  while (field.dungeon?.stage === "chamber") {
    const m = field.monsters[0];
    events.push(...(m ? fell(field, m) : advance(field, field.now + STEP_MS)));
  }
  return events;
};

const toHall = (field: Field) => {
  pass(field, DUNGEON_GATHER_MS);
  const events: FieldEvent[] = [];
  for (const _ of DUNGEON_CHAMBERS) {
    events.push(...clearRoom(field), ...pass(field, DUNGEON_ONWARD_MS + STEP_MS));
  }
  return events;
};

const toArms = (field: Field) => {
  toHall(field);
  pass(field, DUNGEON_REST_MS);
};

const toIdolFrom = (field: Field) => {
  while (field.monsters.some((m) => isIdolArm(m.kind))) fell(field, field.monsters.filter((m) => isIdolArm(m.kind))[0]);
  pass(field, STEP_MS);
  const idol = field.monsters.find((m) => isIdol(m.kind));
  if (!idol) throw new Error("no idol");
  field.monsters = [idol];
  return { idol };
};

const toIdol = (field: Field) => {
  toArms(field);
  return toIdolFrom(field);
};

const said = (events: readonly FieldEvent[]) => events.flatMap((e) => (e.kind === "temple" ? [e.what] : []));

describe("who may start a run", () => {
  const member = (userId: string, level: number, place = "outpost"): DungeonMember => ({ userId, name: userId, level, place });
  const crew = [member("anna", 45), member("ben", 50)];

  test("a party of two at The Outpost, both Lv. 30 or higher and close in level", () => {
    expect(dungeonRefusal("anna", "anna", crew, "outpost")).toBeNull();
    expect(dungeonRefusal("anna", "anna", [member("anna", 30), member("ben", 45)], "outpost")).toBeNull();
  });

  test.each([
    ["nobody without a party", "anna", null, [], { why: "needParty" }],
    ["nobody alone", "anna", "anna", [member("anna", 45)], { why: "needMore" }],
    ["only the leader", "ben", "anna", crew, { why: "needLeader", name: "anna" }],
    ["nobody below Lv. 30", "anna", "anna", [member("anna", 40), member("ben", 29)], { why: "needLevel", name: "ben" }],
    ["nobody more than 15 levels apart", "anna", "anna", [member("anna", 30), member("ben", 46)], { why: "needClose" }],
    ["nobody who is elsewhere", "anna", "anna", [member("anna", 45), member("ben", 45, "garden")], { why: "needHere", name: "ben" }],
  ] as const)("%s", (_title, me, leader, members, refusal) => {
    expect(dungeonRefusal(me, leader, members, "outpost")).toEqual(refusal);
  });

  test("monsters are at the party's average level", () => {
    expect(dungeonLevel([30, 45])).toBe(38);
    expect(dungeonLevel([40, 41, 42, 45])).toBe(42);
  });

  test("a day's wins start again the next day", () => {
    const won = afterWin(undefined, "2026-12-24");
    expect(winsToday(won, "2026-12-24")).toBe(1);
    expect(winsToday(won, "2026-12-25")).toBe(0);
    expect(afterWin(won, "2026-12-24").wins).toBe(2);
    expect(afterWin(won, "2026-12-25").wins).toBe(1);
  });
});

describe("the temple's ground", () => {
  test("everywhere the party is put is open, and no room leads into another", () => {
    const spots = [...GROUND.chambers.map((c) => c.arrive), GROUND.hall.arrive, GROUND.hall.idol, ...GROUND.hall.arms];
    expect(spots.map((spot) => isBlocked(PLAINS.temple.layout, spot))).toEqual(spots.map(() => false));
    const [a, b] = GROUND.chambers;
    for (let z = a.box.minZ; z <= GROUND.hall.box.minZ; z += 0.05) {
      const between = { x: (a.box.maxX + b.box.minX) / 2, z };
      expect(isBlocked(PLAINS.temple.layout, between), `z ${z}`).toBe(true);
    }
    for (let x = a.box.minX; x <= GROUND.chambers[2].box.maxX; x += 0.05) expect(isBlocked(PLAINS.temple.layout, { x, z: a.box.maxZ + 1 })).toBe(true);
  });

  test("walking at a wall for a minute keeps you in your room", () => {
    const { field, run } = party(2);
    run.until = START + 10 * 60_000;
    for (const to of [GROUND.chambers[1].arrive, GROUND.hall.arrive, { x: 40, z: a0().maxZ }]) {
      pass(field, 20_000, () => steer(field, "p0", { walkTo: to, stick: null }));
      expect(field.fighters.p0.x).toBeLessThanOrEqual(a0().maxX);
      expect(field.fighters.p0.z).toBeLessThanOrEqual(a0().maxZ);
    }
  });
  const a0 = () => GROUND.chambers[0].box;
});

describe("a run", () => {
  test("three rooms, each in waves sized to the party, then the quiet room", () => {
    for (const size of [2, 4]) {
      const { field, run } = party(size);
      expect(field.monsters).toEqual([]);
      expect(said(pass(field, DUNGEON_GATHER_MS))).toEqual(["chamber"]);
      expect(field.monsters).toHaveLength(waveSize(size));
      expect(new Set(field.monsters.map((m) => m.level))).toEqual(new Set([LEVEL]));
      const events = clearRoom(field);
      expect(events.filter((e) => e.kind === "kill")).toHaveLength(waveSize(size) * DUNGEON_WAVES);
      expect(run.stage).toBe("onward");
      pass(field, DUNGEON_ONWARD_MS + STEP_MS);
      expect(run.chamber).toBe(1);
      const { box } = GROUND.chambers[1];
      for (const f of Object.values(field.fighters)) expect(f.x >= box.minX && f.x <= box.maxX && f.z <= box.maxZ).toBe(true);
    }
  });

  test("resting heals, and the body stays sealed until six arms are gone", () => {
    const { field, run } = party(2);
    toHall(field);
    expect(run.stage).toBe("rest");
    field.fighters.p1.hp = 10;
    pass(field, DUNGEON_REST_MS - 2 * STEP_MS);
    expect(field.fighters.p1.hp).toBe(maxHp(LEVEL));
    pass(field, 3 * STEP_MS);
    expect(field.monsters.filter((m) => isIdolArm(m.kind)).map((m) => m.kind)).toEqual([...IDOL_ARM_KINDS]);
    const idol = field.monsters.find((m) => m.kind === IDOL_KIND);
    if (!idol) throw new Error("no idol");
    expect(idol.sealed).toBe(true);
    const hp = idol.hp;
    pass(field, 3000, () => {
      unhurt(field)();
      Object.assign(field.fighters.p0, { x: idol.x, z: idol.z + 0.8, heading: Math.PI });
      steer(field, "p0", { attack: true, stick: null, walkTo: null });
    });
    expect(idol.hp).toBe(hp);
    expect(dungeonSeen(field)).toMatchObject({ stage: "boss", arms: 6, awake: false });
  });

  test("the mending arm heals another arm, and the calling arm brings monsters", () => {
    const { field } = party(2);
    toArms(field);
    const slam = field.monsters.find((m) => m.kind === "idol-slam");
    if (!slam) throw new Error("no arm");
    slam.hp = Math.round(slam.hp / 2);
    const hurt = slam.hp;
    pass(field, 20_000, unhurt(field));
    expect(slam.hp).toBeGreaterThan(hurt);
    expect(field.monsters.some((m) => m.called)).toBe(true);
  });

  test("with two arms hurt, the mending arm heals the worse one first", () => {
    const { field, run } = party(2);
    toArms(field);
    const [slam, sweep] = ["idol-slam", "idol-sweep"].map((kind) => field.monsters.find((m) => m.kind === kind));
    if (!slam || !sweep) throw new Error("no arms");
    slam.hp = Math.round(slam.hp * 0.8);
    sweep.hp = Math.round(sweep.hp * 0.3);
    const before = { slam: slam.hp, sweep: sweep.hp };
    pass(field, run.mendAt - field.now + 2 * STEP_MS, unhurt(field));
    expect(sweep.hp).toBeGreaterThan(before.sweep);
    expect(slam.hp).toBe(before.slam);
  });

  test("the body wakes when the arms are gone and gets angry at 30%", () => {
    const { field } = party(2);
    const { idol } = toIdol(field);
    expect(idol.sealed).toBeUndefined();
    expect(dungeonSeen(field)?.awake).toBe(true);
    idol.hp = Math.floor((idol.top ?? 0) * 0.3);
    expect(said(pass(field, 2 * STEP_MS, unhurt(field)))).toEqual(["angry"]);
    expect(idol.kind).toBe(ANGRY_IDOL_KIND);
  });

  test("the arms and the body are bigger for a bigger party", () => {
    for (const kind of ["idol-slam", IDOL_KIND] as const) {
      expect(dungeonHp(kind, LEVEL, 2)).toBeLessThan(dungeonHp(kind, LEVEL, 3));
      expect(dungeonHp(kind, LEVEL, 3)).toBeLessThan(dungeonHp(kind, LEVEL, 4));
    }
  });
});

describe("what a run pays", () => {
  test("a day's first win is about 65% of a level at the party's average, and a later one much less", () => {
    const bar = expToNext(LEVEL);
    for (const size of [2, 3, 4]) {
      const rooms = mobExp(bar, size) * waveSize(size) * DUNGEON_WAVES * DUNGEON_CHAMBERS.length;
      expect((rooms + idolExp(bar, true)) / bar).toBeCloseTo(0.65, 1);
      expect((rooms + idolExp(bar, false)) / bar).toBeLessThan(0.3);
    }
  });

  test("everyone is paid, someone who is down too, and Convex takes the claim", () => {
    const { field, run } = party(3);
    const { idol } = toIdol(field);
    run.down.p2 = true;
    Object.assign(field.fighters.p2, { dead: true, hp: 0, x: GROUND.hall.arrive.x, z: GROUND.hall.arrive.z });
    const events = fell(field, idol);
    const kill = events.find((e) => e.kind === "kill" && isIdol(e.monsterKind));
    if (kill?.kind !== "kill") throw new Error("no kill");
    const exp = idolExp(expToNext(LEVEL), true);
    expect(kill.exp).toEqual({ p0: exp, p1: exp, p2: exp });
    expect(field.fighters.p2.dead).toBe(false);
    const saved = { level: 40, exp: 0, batch: 0, credit: 100, creditAt: START, spoils: {}, gear: {} };
    const after = acceptClaim("temple", saved, { batch: 1, exp, kills: 1, killsBy: { [IDOL_KIND]: 1 }, spoils: {}, gear: { "runed-helmet": 1, [DUNGEON_MASK]: 1 }, died: false }, START);
    expect(after.gained).toBe(exp);
    expect(after.gear).toEqual({ "runed-helmet": 1, [DUNGEON_MASK]: 1 });
  });

  test("gear is rolled apart for each player: about 1 in 2 on the first win, 1 in 10 after", () => {
    const rate = (first: boolean) => {
      let gear = 0;
      let both = 0;
      const wins = 300;
      const { field } = party(2, { first });
      const { idol } = toIdol(field);
      for (let i = 0; i < wins; i++) {
        const copy = structuredClone(field);
        copy.seed = i * 7919 + 1;
        const target = copy.monsters.find((m) => m.id === idol.id);
        if (!target) throw new Error("no idol");
        const drops = fell(copy, target).flatMap((e) => (e.kind === "gear" && e.item !== DUNGEON_MASK ? [e.to] : []));
        gear += drops.length;
        if (drops.length === 2) both += 1;
      }
      return { each: gear / (2 * wins), both: both / wins };
    };
    const first = rate(true);
    expect(first.each).toBeGreaterThan(0.4);
    expect(first.each).toBeLessThan(0.6);
    expect(first.both).toBeLessThan(0.4);
    const later = rate(false);
    expect(later.each).toBeGreaterThan(0.04);
    expect(later.each).toBeLessThan(0.17);
  });

  test("the idol leaves other maps' spoil prices alone", () => {
    expect(spoilPrice("golem-core")).toBeGreaterThan(0);
  });
});

describe("going down", () => {
  const knockOut = (field: Field, id: string) => {
    field.fighters[id].dead = true;
    field.fighters[id].hp = 0;
    if (field.dungeon) field.dungeon.down[id] = true;
  };

  test("costs no EXP, and a teammate beside you for three seconds gets you up", () => {
    const { field } = party(2);
    pass(field, DUNGEON_GATHER_MS);
    const { p0, p1 } = field.fighters;
    p0.exp = 5000;
    p0.hp = 1;
    p0.safe = null;
    const [m] = field.monsters;
    field.monsters = [m];
    const events = pass(field, 15_000, () => {
      p1.hp = maxHp(LEVEL);
      Object.assign(p1, { x: GROUND.chambers[0].box.minX, z: GROUND.chambers[0].box.minZ });
      if (!p0.dead) Object.assign(m, { x: p0.x + 0.3, z: p0.z });
    });
    expect(events.filter((e) => e.kind === "down")).toHaveLength(1);
    expect(events.some((e) => e.kind === "died")).toBe(false);
    expect(p0.exp).toBe(5000);
    Object.assign(m, { x: 100, z: 100, stunUntil: field.now + 60_000 });
    const half = pass(field, REVIVE_MS - 500, () => Object.assign(p1, { x: p0.x + 0.5, z: p0.z }));
    expect(half.some((e) => e.kind === "revived")).toBe(false);
    const done = pass(field, 1000, () => p0.dead && Object.assign(p1, { x: p0.x + 0.5, z: p0.z }));
    expect(done).toContainEqual({ kind: "revived", fighter: "p0", by: "p1" });
    expect(p0.dead).toBe(false);
    expect(p0.hp).toBeGreaterThan(0);
  });

  test("being knocked aside for a second doesn't start it again", () => {
    const { field } = party(2);
    knockOut(field, "p0");
    const { p0, p1 } = field.fighters;
    pass(field, 1500);
    Object.assign(p1, { x: p0.x + 4, z: p0.z });
    pass(field, REVIVE_GRACE_MS - 500);
    expect(p0.dead).toBe(true);
    Object.assign(p1, { x: p0.x + 0.5, z: p0.z });
    pass(field, 1000);
    expect(p0.dead).toBe(false);
  });

  test("walking off before three seconds starts it again", () => {
    const { field } = party(2);
    knockOut(field, "p0");
    const { p0, p1 } = field.fighters;
    pass(field, 2000);
    Object.assign(p1, { x: p0.x + 4, z: p0.z });
    pass(field, REVIVE_GRACE_MS + 200);
    expect(p0.reviveSince).toBeUndefined();
    Object.assign(p1, { x: p0.x + 0.5, z: p0.z });
    pass(field, 2000);
    expect(p0.dead).toBe(true);
  });

  test("everyone down at once ends the run and sends the party back to The Outpost", () => {
    const { field, run } = party(2);
    pass(field, DUNGEON_GATHER_MS);
    knockOut(field, "p0");
    knockOut(field, "p1");
    expect(said(pass(field, STEP_MS))).toEqual(["lost"]);
    expect(run.stage).toBe("lost");
    expect(field.monsters).toEqual([]);
    const out = pass(field, DUNGEON_LOST_MS + STEP_MS);
    expect(out.filter((e) => e.kind === "portal")).toEqual([
      { kind: "portal", fighter: "p0", to: "outpost" },
      { kind: "portal", fighter: "p1", to: "outpost" },
    ]);
  });

  test("leaving and coming back doesn't get you up", () => {
    const { field } = party(2);
    knockOut(field, "p0");
    delete field.fighters.p0;
    addFighter(field, newFighter("p0", { level: LEVEL, exp: 0 }, GROUND.chambers[0].arrive, field.now));
    expect(field.fighters.p0.dead).toBe(true);
  });
});

test("a run already won only lets the party stay a minute", () => {
  const { field } = party(2, { over: true });
  expect(dungeonSeen(field)?.stage).toBe("won");
  const events = pass(field, DUNGEON_WON_MS + STEP_MS);
  expect(field.monsters).toEqual([]);
  expect(events.filter((e) => e.kind === "portal")).toHaveLength(2);
});

describe("a phone that drops for a moment", () => {
  const drop = (field: Field, id: string) => {
    const gone = field.fighters[id];
    removeFighter(field, id);
    if (field.dungeon) field.dungeon.gone[id] = field.now;
    return gone;
  };

  test("the last one standing has 30 seconds to come back before the run is lost", () => {
    const { field, run } = party(2);
    field.fighters.p0.dead = true;
    run.down.p0 = true;
    const back = drop(field, "p1");
    pass(field, DUNGEON_GONE_MS - 1000);
    expect(run.stage).not.toBe("lost");
    addFighter(field, back);
    pass(field, 2000, unhurt(field));
    expect(run.stage).not.toBe("lost");
    drop(field, "p1");
    pass(field, DUNGEON_GONE_MS + 1000);
    expect(run.stage).toBe("lost");
  });

  test("someone down when they dropped doesn't hold the run open", () => {
    const { field, run } = party(2);
    for (const id of ["p0", "p1"]) {
      field.fighters[id].dead = true;
      run.down[id] = true;
    }
    drop(field, "p1");
    pass(field, STEP_MS);
    expect(run.stage).toBe("lost");
  });

  test("back just after the idol fell, they are paid once like everyone else", () => {
    const { field } = party(2);
    const { idol } = toIdol(field);
    const back = drop(field, "p1");
    fell(field, idol);
    expect(field.dungeon?.stage).toBe("won");
    addFighter(field, back);
    const events = pass(field, 1000);
    const kills = events.flatMap((e) => (e.kind === "kill" ? [e] : []));
    expect(kills.map((e) => e.when)).toEqual([field.dungeon?.wonAt]);
    const paid = kills.map((e) => e.exp);
    expect(paid).toEqual([{ p1: idolExp(expToNext(LEVEL), true) }]);
    expect(events.filter((e) => e.kind === "temple" && e.what === "won")).toHaveLength(1);
  });
});

test("when someone leaves for good, the idol wakes with the health for those still there", () => {
  const { field, run } = party(3);
  toArms(field);
  const top = () => field.monsters.find((m) => isIdol(m.kind))?.top;
  expect(top()).toBe(dungeonHp(IDOL_KIND, LEVEL, 3));
  removeFighter(field, "p2");
  leaveDungeon(run, "p2");
  toIdolFrom(field);
  expect(top()).toBe(dungeonHp(IDOL_KIND, LEVEL, 2));
});
