import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  addFighter,
  advance,
  arrivalSpot,
  bossDrops,
  bossPrizeFor,
  CAVE_REACH,
  CRYSTAL_SPIDER_BANNER,
  CRYSTAL_SPIDER_KIND,
  DIMMED_SHARE,
  type FieldEvent,
  hawkHeight,
  inLight,
  isBossKind,
  levelToEnter,
  lockOn,
  MONSTERS,
  newField,
  newFighter,
  onRoof,
  ownLightShare,
  PLAINS,
  questsOn,
  QUESTS,
  recommendedLabel,
  ROOF_HIGH,
  STEP_MS,
  type Field,
  type Monster,
  type MonsterKind,
  type PlainsMap,
  questGoalOf,
} from "./plains";
import { clearWay, isBlocked } from "./plainsGround";
import { seenMonster } from "./plainsRoom";

const START = 50_000;
const EAST = Math.PI / 2;

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** A spot on a map drawn as in docs/plains/plans/caverns/layouts.mjs: x right and z down from its top-left corner. */
const on = (map: PlainsMap, x: number, z: number) => ({ x: PLAINS[map].layout.edges.minX + x, z: PLAINS[map].layout.edges.minZ + z });

/** The Caverns 4 with no monsters but the test's, and none coming. */
const quiet = () => {
  const field = newField("caverns4", START, 3);
  field.monsters = [];
  field.respawns = Array.from({ length: 30 }, () => Number.POSITIVE_INFINITY);
  field.bossAt = Number.POSITIVE_INFINITY;
  return field;
};

const monster = (kind: MonsterKind, at: { x: number; z: number }, heading = 0, id = 7): Monster => ({
  id,
  kind,
  x: at.x,
  z: at.z,
  heading,
  moving: false,
  hp: MONSTERS[kind].hp,
  chasing: null,
  farSince: null,
  wanderTo: null,
  restUntil: Number.POSITIVE_INFINITY,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt: START - 5000,
});

const fighter = (field: Field, id: string, at: { x: number; z: number }, heading = EAST) => {
  addFighter(field, newFighter(id, { level: 62, exp: 0 }, at, field.now));
  field.fighters[id].heading = heading;
};

/** Runs the room `ms`, keeping every fighter up, and returns what happened. */
const run = (field: Field, ms: number) => {
  const events: FieldEvent[] = [];
  const until = field.now + ms;
  while (field.now < until) {
    for (const f of Object.values(field.fighters)) f.hp = Math.max(f.hp, 5000);
    events.push(...advance(field, Math.min(until, field.now + STEP_MS)));
  }
  return events;
};

const crystals = () => PLAINS.caverns4.cave?.crystals ?? [];
/** The hollow's crystal at (15.5, 7) on the drawing, the nearest of the ring to where the spider wakes. */
const ringCrystal = () => crystals()[2];

describe("The Caverns 4 (docs/plains/plans/caverns.md, build plan, 4)", () => {
  test("its layout: an antechamber, one tunnel and a round hollow, as drawn; Lv. 60-65; its one gate goes back east to The Caverns 3, whose west gate leads here", () => {
    expect(recommendedLabel("caverns4")).toBe("Lv. 60-65");
    expect(levelToEnter("caverns4")).toBe(60);
    expect(PLAINS.caverns4.layout.edges).toEqual({ minX: -17, maxX: 17, minZ: -8, maxZ: 12 });
    expect(PLAINS.caverns4.portals.map((p) => [p.to, p.side])).toEqual([["caverns3", "E"]]);
    expect(PLAINS.caverns3.portals.find((p) => p.to === "caverns4")).toMatchObject({ side: "W", title: "The Caverns 4" });
    for (const [map, from] of [["caverns3", "caverns4"], ["caverns4", "caverns3"]] as const) {
      const spot = arrivalSpot(map, from);
      expect(isBlocked(PLAINS[map].layout, spot), `${from} to ${map}`).toBe(false);
      expect(spot.x, `${from} to ${map}`).toBeGreaterThan(PLAINS[map].layout.edges.minX);
    }
  });

  test("three of the easiest, two of the middle, one of the hardest; five quests on their counts (it spans 5 levels, 15 Dec), paying 1 coin each, still the goals an older phone gets", () => {
    expect(PLAINS.caverns4.monsters).toEqual(["boulder-bug", "boulder-bug", "boulder-bug", "cave-wisp", "cave-wisp", "spiderling", "stalagmite"]);
    expect(questsOn("caverns4").map((id) => [questGoalOf(id, {}), QUESTS[id].coins])).toEqual([
      [{ "boulder-bug": 8, "cave-wisp": 5, spiderling: 2 }, 1],
      [{ "boulder-bug": 15, "cave-wisp": 10, spiderling: 5 }, 1],
      [{ "boulder-bug": 24, "cave-wisp": 16, spiderling: 8 }, 1],
      [{ "boulder-bug": 27, "cave-wisp": 18, spiderling: 9 }, 1],
      [{ "boulder-bug": 33, "cave-wisp": 22, spiderling: 11 }, 1],
    ]);
  });

  test("six crystals, one in the antechamber and five in a ring round where the Crystal Spider wakes, each solid and 3 units clear of the rock", () => {
    const boss = PLAINS.caverns4.boss;
    expect(boss).toMatchObject({ kind: CRYSTAL_SPIDER_KIND, banner: CRYSTAL_SPIDER_BANNER, at: on("caverns4", 10, 10) });
    const ring = crystals().slice(1);
    expect(ring).toHaveLength(5);
    for (const crystal of ring) {
      expect(distance(crystal, boss?.at ?? { x: 0, z: 0 })).toBeGreaterThan(4.5);
      expect(distance(crystal, boss?.at ?? { x: 0, z: 0 })).toBeLessThan(7);
    }
    for (const crystal of crystals()) {
      for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) expect(isBlocked(PLAINS.caverns4.layout, { x: crystal.x + dx, z: crystal.z + dz }), crystal.id).toBe(false);
    }
  });

  test("the hollow is the spider's: it keeps to the round room west of the tunnel", () => {
    const keep = PLAINS.caverns4.boss?.keep;
    expect(keep).toEqual({ minX: -17, maxX: 2, minZ: -8, maxZ: 12 });
    for (const crystal of crystals().slice(1)) expect(crystal.x).toBeLessThan(keep?.maxX ?? 0);
  });
});

describe("the cave wisp", () => {
  test("it blinks every few seconds to a spot about 4 units off, never through rock, and phones are told when", () => {
    const field = quiet();
    const at = on("caverns4", 28, 10);
    field.monsters = [monster("cave-wisp", at)];
    const wisp = field.monsters[0];
    const spots: { x: number; z: number }[] = [{ x: wisp.x, z: wisp.z }];
    let last = wisp.blinkAt;
    for (let n = 0; n < 60; n++) {
      run(field, 250);
      if (wisp.blinkAt !== last) {
        const from = spots.at(-1) ?? at;
        expect(distance(from, wisp)).toBeGreaterThanOrEqual((MONSTERS["cave-wisp"].blinks?.reach ?? 0) / 2);
        expect(clearWay(PLAINS.caverns4.layout, from, wisp)).toBe(true);
        expect(isBlocked(PLAINS.caverns4.layout, wisp)).toBe(false);
        spots.push({ x: wisp.x, z: wisp.z });
        last = wisp.blinkAt;
        expect(seenMonster(wisp).blinkAt).toBe(wisp.blinkAt);
      }
    }
    // 15 seconds, a blink every 3 to 5.
    expect(spots.length - 1).toBeGreaterThanOrEqual(3);
    expect(spots.length - 1).toBeLessThanOrEqual(5);
  });

  test("beside the rock between the hollow and the antechamber, its blinks never take it through to the other side", () => {
    let blinks = 0;
    for (const [x, z] of [[19.6, 4], [19.6, 16], [24.4, 4], [24.4, 16], [22, 8], [22, 12]]) {
      for (let n = 0; n < 40; n++) {
        const field = quiet();
        const from = on("caverns4", x, z);
        field.now += n * 137;
        field.monsters = [{ ...monster("cave-wisp", from), nextBlinkAt: field.now }];
        run(field, STEP_MS);
        const wisp = field.monsters[0];
        if (wisp.blinkAt === undefined) continue;
        blinks += 1;
        expect(clearWay(PLAINS.caverns4.layout, from, wisp), `from ${x}, ${z} to ${wisp.x}, ${wisp.z}`).toBe(true);
      }
    }
    expect(blinks).toBeGreaterThan(200);
  });

  test("it keeps its distance from whoever it chases and throws sparks at them", () => {
    const field = quiet();
    const at = on("caverns4", 28, 10);
    fighter(field, "me", { x: at.x + 1, z: at.z });
    field.monsters = [{ ...monster("cave-wisp", at), chasing: "me", nextBlinkAt: Number.POSITIVE_INFINITY }];
    const wisp = field.monsters[0];
    const events = run(field, 3000);
    expect(distance(wisp, field.fighters.me)).toBeGreaterThan(2.8);
    expect(events.some((e) => e.kind === "landed" && e.monster === wisp.id && e.move === "throw")).toBe(true);
  });

  test("a spark leads a fighter locked on to it along the way they step, not the way lock-on turns them to face (Fable on #984)", () => {
    const field = quiet();
    const at = on("caverns4", 28, 10);
    fighter(field, "me", { x: at.x - 3, z: at.z });
    const me = field.fighters.me;
    me.input.stick = { x: 0, z: 1 };
    const wisp = { ...monster("cave-wisp", at), chasing: "me", nextBlinkAt: Infinity, nextMoveAt: 0 };
    field.monsters = [wisp];
    me.lockedOn = wisp.id;
    run(field, STEP_MS);
    // Lock-on has turned them to face the wisp (to their east) as they step north.
    expect(Math.sin(me.heading)).toBeGreaterThan(0.9);
    expect(wisp.move?.to.x).toBeCloseTo(me.x);
    expect(wisp.move?.to.z).toBeCloseTo(me.z + 0.9);
  });

  test("a spark leads a walker once and the wisp blinks away after impact", () => {
    const field = quiet();
    const at = on("caverns4", 28, 10);
    fighter(field, "me", { x: at.x - 3, z: at.z });
    const me = field.fighters.me;
    me.input.stick = { x: 1, z: 0 };
    const wisp = { ...monster("cave-wisp", at), chasing: "me", nextBlinkAt: Infinity, nextMoveAt: 0 };
    field.monsters = [wisp];
    run(field, STEP_MS);
    const mark = wisp.move?.to;
    expect(mark?.x).toBeCloseTo(me.x + 0.9);
    me.input.stick = null;
    const events = run(field, 1250);
    expect(events).toContainEqual(expect.objectContaining({ kind: "landed", move: "throw", ...mark }));
    expect(wisp.blinkAt).toBeUndefined();
    const from = { x: wisp.x, z: wisp.z };
    run(field, STEP_MS);
    expect(wisp.blinkAt).toBe(field.now);
    expect(clearWay(PLAINS.caverns4.layout, from, wisp)).toBe(true);
    expect(distance(me, wisp)).toBeGreaterThan(1);
  });

  test("it is a light: seen in the dark, and it lights what is near it", () => {
    const field = quiet();
    const wisp = monster("cave-wisp", on("caverns4", 28, 10));
    const bug = monster("boulder-bug", { x: wisp.x + 2, z: wisp.z }, 0, 8);
    const far = monster("boulder-bug", { x: wisp.x + 3, z: wisp.z + 4 }, 0, 9);
    field.monsters = [wisp, bug, far];
    expect(inLight(field, wisp)).toBe(true);
    expect(inLight(field, bug)).toBe(true);
    expect(inLight(field, far)).toBe(false);
  });

  test("with no clear way anywhere, it stays where it is", () => {
    const field = quiet();
    // In the middle of the rock between the hollow and the antechamber, where only a knock could put it.
    const from = on("caverns4", 22, 3);
    expect(isBlocked(PLAINS.caverns4.layout, from)).toBe(true);
    field.monsters = [{ ...monster("cave-wisp", from), nextBlinkAt: field.now }];
    run(field, STEP_MS);
    expect(field.monsters[0].blinkAt).toBeUndefined();
  });

  test("of two lit crystals in sight it goes to the nearer", () => {
    const field = quiet();
    const [near, far] = [crystals()[2], crystals()[1]];
    const start = { x: near.x + 0.3 * (far.x - near.x), z: near.z + 0.3 * (far.z - near.z) };
    field.monsters = [{ ...monster("cave-wisp", start), restUntil: 0, nextBlinkAt: Number.POSITIVE_INFINITY }];
    field.lit = { [near.id]: field.now + 60_000, [far.id]: field.now + 60_000 };
    run(field, 8000);
    expect(distance(field.monsters[0], near)).toBeLessThan(distance(field.monsters[0], far));
    expect(distance(field.monsters[0], near)).toBeLessThan(3);
  });

  test("a lit crystal draws it in: wandering, it goes to drift about just round the crystal", () => {
    const field = quiet();
    const crystal = crystals()[0];
    field.monsters = [{ ...monster("cave-wisp", { x: crystal.x - 1, z: crystal.z - 6 }), restUntil: 0, nextBlinkAt: Number.POSITIVE_INFINITY }];
    field.lit = { [crystal.id]: field.now + 60_000 };
    const wisp = field.monsters[0];
    run(field, 12_000);
    expect(distance(wisp, crystal)).toBeLessThan(3);
  });
});

describe("webs", () => {
  test("the spiderling's web slows whoever it catches for 3 s, as the Great Yeti's breath does", () => {
    const field = quiet();
    const at = on("caverns4", 28, 10);
    fighter(field, "me", { x: at.x + 4.5, z: at.z });
    field.monsters = [{ ...monster("spiderling", at), chasing: "me", nextMoveAt: 0 }];
    const events = run(field, 1500);
    const landed = events.find((e) => e.kind === "landed" && e.move === "throw");
    expect(landed).toBeDefined();
    expect(field.fighters.me.chilledUntil).toBeGreaterThan(field.now);
    expect(field.fighters.me.chilledUntil).toBeLessThanOrEqual(field.now + 3000);
  });

  test("up close it pounces instead, 3 units at you", () => {
    const field = quiet();
    const at = on("caverns4", 28, 10);
    fighter(field, "me", { x: at.x + 2.5, z: at.z });
    field.monsters = [{ ...monster("spiderling", at), chasing: "me", nextMoveAt: 0 }];
    const events = run(field, 1200);
    expect(events.some((e) => e.kind === "landed" && e.move === "lunge")).toBe(true);
  });
});

describe("the Crystal Spider (docs/plains/plans/caverns.md, \"The Crystal Spider\")", () => {
  const spiderField = () => {
    const field = quiet();
    const at = PLAINS.caverns4.boss?.at ?? { x: 0, z: 0 };
    // West of it, deeper in the hollow: a touch knocks them away from it, and east that is out of the hollow it keeps
    // to, where it gives up on them.
    fighter(field, "me", { x: at.x - 5, z: at.z }, -EAST);
    field.monsters = [{ ...monster(CRYSTAL_SPIDER_KIND, at), chasing: "me", nextMoveAt: Number.POSITIVE_INFINITY, nextStompAt: Number.POSITIVE_INFINITY }];
    return { field, spider: field.monsters[0] };
  };

  test("a boss of Lv. 66 that no hit stuns or pushes, dropping the Sand Wyrm's armour or a Lv. 60 class weapon, and its own Crystal helmet", () => {
    expect(isBossKind(CRYSTAL_SPIDER_KIND)).toBe(true);
    expect(MONSTERS[CRYSTAL_SPIDER_KIND]).toMatchObject({ level: 66, steady: true });
    expect(bossDrops(CRYSTAL_SPIDER_KIND)).toEqual(["sunforged-helmet", "sunforged-plate", "sunfire-staff", "sunstrike-bow", "sunfang-dagger", "sunforged-greatsword", "crystal-helmet"]);
  });

  test("about every 25 s of a fight it screeches for 1.5 s: every lit crystal goes dark, everyone's own light halves for 8 s, and it climbs to the roof where nothing can hit it", () => {
    const { field, spider } = spiderField();
    field.lit = Object.fromEntries(crystals().map((crystal) => [crystal.id, field.now + 60_000]));
    run(field, 24_900);
    expect(spider.move?.kind).not.toBe("screech");
    run(field, 200);
    expect(spider.move?.kind).toBe("screech");
    expect(seenMonster(spider).move?.kind).toBe("screech");
    run(field, 1400);
    expect(field.lit).toBeDefined();
    const events = run(field, 200);
    expect(events.some((e) => e.kind === "landed" && e.move === "screech")).toBe(true);
    expect(field.lit).toBeUndefined();
    expect(field.fighters.me.dimmedUntil).toBe((spider.aloftSince ?? 0) + 8000);
    expect(ownLightShare(field.fighters.me, field.now)).toBe(DIMMED_SHARE);
    expect(onRoof(spider, field.now)).toBe(true);
    // Nothing can lock on to it or hit it up there.
    lockOn(field, "me", spider.id);
    expect(field.fighters.me.lockedOn).not.toBe(spider.id);
  });

  test("on the roof a second, it crosses above whoever it chases and drops on them: a ring 1.2 s first, then it lands there and comes down", () => {
    const { field, spider } = spiderField();
    spider.nextLightsOutAt = field.now;
    run(field, 1600);
    expect(onRoof(spider, field.now)).toBe(true);
    expect(hawkHeight(spider, field.now + 600)).toBeCloseTo(ROOF_HIGH, 5);
    const me = field.fighters.me;
    run(field, 1000);
    expect(spider.move?.kind).toBe("drop");
    expect(distance(spider.move?.to ?? spider, me)).toBeLessThan(0.01);
    const hp = me.hp;
    const events = run(field, 1600);
    expect(events.some((e) => e.kind === "landed" && e.move === "drop")).toBe(true);
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "me")).toBe(true);
    expect(me.hp).toBeLessThanOrEqual(Math.max(hp, 5000));
    expect(onRoof(spider, field.now)).toBe(false);
  });

  test("it lowers a little over its ring as the drop winds up, then falls", () => {
    const { field, spider } = spiderField();
    spider.nextLightsOutAt = field.now;
    run(field, 2600);
    expect(spider.move?.kind).toBe("drop");
    const drop = MONSTERS[CRYSTAL_SPIDER_KIND].lightsOut;
    const at = spider.move?.at ?? 0;
    expect(hawkHeight(spider, at)).toBeCloseTo(ROOF_HIGH, 5);
    expect(hawkHeight(spider, at + (drop?.drop.windupMs ?? 0))).toBeCloseTo(0.7 * ROOF_HIGH, 5);
    expect(hawkHeight(spider, at + (drop?.drop.windupMs ?? 0) + (drop?.drop.flightMs ?? 0))).toBeCloseTo(0, 5);
  });

  test("on the roof with whoever it chased beaten, it drops on the nearest of the rest", () => {
    const { field, spider } = spiderField();
    const at = PLAINS.caverns4.boss?.at ?? { x: 0, z: 0 };
    fighter(field, "far", { x: at.x, z: at.z + 6 });
    fighter(field, "near", { x: at.x, z: at.z - 3 });
    spider.nextLightsOutAt = field.now;
    run(field, 1600);
    expect(onRoof(spider, field.now)).toBe(true);
    field.fighters.me.dead = true;
    run(field, 1000);
    expect(spider.move?.kind).toBe("drop");
    expect(distance(spider.move?.to ?? spider, field.fighters.near)).toBeLessThan(0.01);
  });

  test("on the roof with nobody left to drop on, it comes down where it is", () => {
    const { field, spider } = spiderField();
    spider.nextLightsOutAt = field.now;
    run(field, 1600);
    expect(onRoof(spider, field.now)).toBe(true);
    const where = { x: spider.x, z: spider.z };
    field.fighters.me.dead = true;
    run(field, 1000);
    expect(onRoof(spider, field.now)).toBe(false);
    expect(spider.move ?? null).toBeNull();
    expect({ x: spider.x, z: spider.z }).toEqual(where);
  });

  test("a crystal lit while it stands in that crystal's light dazzles it for 3 s: it stops what it was doing and stands still; each crystal does so once between two lights-outs", () => {
    const { field, spider } = spiderField();
    const crystal = ringCrystal();
    spider.x = crystal.x - 2;
    spider.z = crystal.z;
    spider.nextMoveAt = 0;
    fighter(field, "lamp", { x: crystal.x + 1.4, z: crystal.z }, -EAST);
    field.fighters.lamp.input.attack = true;
    run(field, 400);
    field.fighters.lamp.input.attack = false;
    expect(field.lit?.[crystal.id]).toBeGreaterThan(field.now);
    expect(spider.dazedUntil).toBeGreaterThan(field.now + 2000);
    expect(spider.move ?? null).toBeNull();
    const still = { x: spider.x, z: spider.z };
    run(field, 2000);
    expect(distance(spider, still)).toBe(0);
    expect(spider.move ?? null).toBeNull();
    // The same crystal again does nothing more.
    run(field, 1500);
    const until = spider.dazedUntil ?? 0;
    field.fighters.lamp.input.attack = true;
    run(field, 400);
    field.fighters.lamp.input.attack = false;
    expect(spider.dazedUntil ?? 0).toBe(until);
    expect(spider.dazzledBy).toEqual([crystal.id]);
  });

  test("its lights out lets every crystal dazzle it again", () => {
    const { field, spider } = spiderField();
    spider.dazzledBy = [ringCrystal().id];
    spider.nextLightsOutAt = field.now;
    run(field, 1600);
    expect(spider.dazzledBy).toEqual([]);
  });

  test("the Crystal helmet is its own roll, 1 in 20 to the top damage dealer, beside the boss's drop", () => {
    const rolls = Array.from({ length: 4000 }, (_, n) => bossPrizeFor(CRYSTAL_SPIDER_KIND, n, "me", START + n));
    const won = rolls.filter((item) => item === "crystal-helmet").length / rolls.length;
    expect(won).toBeGreaterThan(0.04);
    expect(won).toBeLessThan(0.06);
    expect(bossPrizeFor("sand-wyrm", 1, "me", START)).toBeNull();
  });

  test("the save takes a Crystal helmet won in The Caverns 4, and from nowhere else", () => {
    const saved = { level: 62, exp: 0, credit: 60, creditAt: START, batch: 0 };
    const claim = { batch: 1, exp: 0, kills: 1, spoils: {}, gear: { "crystal-helmet": 1 }, died: false };
    expect(acceptClaim("caverns4", saved, claim, START).gear).toEqual({ "crystal-helmet": 1 });
    expect(acceptClaim("desert3", saved, claim, START).gear).toEqual({});
  });
});

describe("your own light", () => {
  test("a Crystal helmet takes it to 4.5 units; the Crystal Spider's lights out halves it", () => {
    expect(ownLightShare({ gear: { helmet: "crystal-helmet" } }, START) * CAVE_REACH.own).toBeCloseTo(4.5, 6);
    expect(ownLightShare({ gear: { helmet: "sunforged-helmet" } }, START)).toBe(1);
    expect(ownLightShare({ gear: { helmet: null }, dimmedUntil: START + 1 }, START)).toBe(DIMMED_SHARE);
    expect(ownLightShare({ gear: { helmet: null }, dimmedUntil: START }, START)).toBe(1);
  });

  test("the room counts it so: a monster 4 units off is in a helmeted fighter's light and out of a bare one's", () => {
    const field = quiet();
    const at = on("caverns4", 28, 10);
    fighter(field, "me", at);
    const bug = monster("boulder-bug", { x: at.x + 4, z: at.z });
    field.monsters = [bug];
    expect(inLight(field, bug)).toBe(false);
    field.fighters.me.gear = { ...field.fighters.me.gear, helmet: "crystal-helmet" };
    expect(inLight(field, bug)).toBe(true);
  });
});
