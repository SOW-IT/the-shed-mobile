import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  arrivalSpot,
  askCast,
  buried,
  type FieldEvent,
  levelToEnter,
  lockOn,
  maxHp,
  MONSTERS,
  monsterSetOf,
  newField,
  newFighter,
  PLAINS,
  questsOn,
  QUESTS,
  recommendedLabel,
  SHELL_TAKES,
  shellTakes,
  STEP_MS,
  TOUCH_RANGE,
  type Field,
  type Monster,
  type MonsterKind,
  type PlainsMap,
  questGoalOf,
} from "./plains";
import { isBlocked } from "./plainsGround";
import { upgradeFrom } from "./plainsJobs";
import { RAGE } from "./plainsUltimates";
import { seenMonster } from "./plainsRoom";

const START = 50_000;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** A spot on a map drawn as in docs/plains/plans/caverns/layouts.mjs: x right and z down from its top-left corner. */
const on = (map: PlainsMap, x: number, z: number) => ({ x: PLAINS[map].layout.edges.minX + x, z: PLAINS[map].layout.edges.minZ + z });

const quiet = (map: PlainsMap) => {
  const field = newField(map, START, 3);
  field.monsters = [];
  field.respawns = [];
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

/** A fighter who doesn't go down while a test runs: their HP topped up before each step. */
const sturdy = (field: Field, id: string, at: { x: number; z: number }, heading = EAST) => {
  addFighter(field, newFighter(id, { level: 55, exp: 0 }, at, field.now));
  field.fighters[id].heading = heading;
};

const run = (field: Field, ms: number, each?: (events: FieldEvent[]) => void) => {
  const until = field.now + ms;
  while (field.now < until) {
    for (const f of Object.values(field.fighters)) f.hp = Math.max(f.hp, 5000);
    const events = advance(field, Math.min(until, field.now + STEP_MS));
    each?.(events);
  }
};

const swing = (field: Field, id = "me") => {
  field.fighters[id].input.attack = true;
  const events: FieldEvent[] = [];
  run(field, 700, (step) => events.push(...step));
  field.fighters[id].input.attack = false;
  return events.filter((e): e is Extract<FieldEvent, { kind: "hit" }> => e.kind === "hit");
};

describe("The Caverns 2 and 3 (docs/plains/plans/caverns.md, build plan, 3)", () => {
  test("gates: The Caverns 1's west to The Lantern Camp and on to The Caverns 2's east (14 Dec), its west to The Caverns 3's east, and its roof up to The Desert 2's sinkhole, each with a way back", () => {
    expect(PLAINS.caverns1.portals.map((p) => [p.to, p.side])).toEqual([["mountains3", "E"], ["cavecamp", "W"]]);
    expect(PLAINS.caverns2.portals.map((p) => [p.to, p.side])).toEqual([["cavecamp", "E"], ["caverns3", "W"], ["desert2", "N"]]);
    // Its west gate, on to The Caverns 4, came with that map (shared/plainsCaverns4.test.ts).
    expect(PLAINS.caverns3.portals.map((p) => [p.to, p.side])).toEqual([["caverns2", "E"], ["caverns4", "W"]]);
    expect(PLAINS.desert2.portals.find((p) => p.to === "caverns2")).toMatchObject({ side: "S", title: "The Caverns 2" });
    const pairs: [PlainsMap, PlainsMap][] = [["caverns1", "cavecamp"], ["cavecamp", "caverns2"], ["caverns2", "caverns3"], ["caverns2", "desert2"]];
    for (const [a, b] of pairs) {
      for (const [map, from] of [[a, b], [b, a]] as const) {
        const at = arrivalSpot(map, from);
        expect(isBlocked(PLAINS[map].layout, at), `${map} from ${from}`).toBe(false);
        expect(distance(at, PLAINS[map].portals.find((p) => p.to === from) ?? { x: Number.NaN, z: Number.NaN }), `${map} from ${from}`).toBeCloseTo(1.7, 6);
      }
    }
  });

  test("Lv. 50-55 and 55-60, teleport from Lv. 50 and 55; dark, with crystals on open ground, and daylight only under The Desert 2's sinkhole", () => {
    expect(["caverns2", "caverns3"].map((map) => recommendedLabel(map as PlainsMap))).toEqual(["Lv. 50-55", "Lv. 55-60"]);
    expect(levelToEnter("caverns2")).toBe(50);
    expect(levelToEnter("caverns3")).toBe(55);
    for (const map of ["caverns2", "caverns3"] as const) {
      const spec = PLAINS[map];
      for (const spot of [spec.start, spec.signpost ?? spec.start, ...(spec.cave?.crystals ?? [])]) expect(isBlocked(spec.layout, spot), `${map} ${JSON.stringify(spot)}`).toBe(false);
    }
    expect(PLAINS.caverns2.cave?.crystals).toHaveLength(3);
    expect(PLAINS.caverns3.cave?.crystals).toHaveLength(4);
    expect(PLAINS.caverns2.cave?.daylight).toMatchObject(on("caverns2", 16.5, 0.6));
    expect(PLAINS.caverns3.cave?.daylight).toBeUndefined();
  });

  test("three of the easiest, two of the middle and one of the hardest on each; five quests each (they span 5 levels, 15 Dec), 8/5/2, 15/10/5, 24/16/8, 27/18/9 and 33/22/11 kills of the map's mix, still the goals an older phone gets", () => {
    expect(PLAINS.caverns2.monsters).toEqual(["glow-worm", "glow-worm", "glow-worm", "mole", "mole", "pale-newt", "glowcap"]);
    expect(PLAINS.caverns3.monsters).toEqual(["pale-newt", "pale-newt", "pale-newt", "crystal-crab", "crystal-crab", "boulder-bug", "quartz-tortoise"]);
    for (const map of ["caverns2", "caverns3"] as const) {
      const kinds = [...new Set(PLAINS[map].monsters.filter((kind) => monsterSetOf(kind) === 0))];
      expect(questsOn(map).map((id) => kinds.map((kind) => questGoalOf(id, {})[kind]))).toEqual([
        [8, 5, 2],
        [15, 10, 5],
        [24, 16, 8],
        [27, 18, 9],
        [33, 22, 11],
      ]);
    }
    expect(questsOn("caverns2").map((id) => QUESTS[id].coins)).toEqual([1, 1, 1, 1, 1]);
    expect(questsOn("caverns3").map((id) => QUESTS[id].coins)).toEqual([1, 1, 1, 1, 1]);
  });
});

describe("the mole: under ground until it comes up under you", () => {
  const MIDDLE = on("caverns2", 16.5, 9);

  test("under ground nobody can hit it or lock on to it; it hunts whoever comes within 6, comes up under them after its ring, and hurts them", () => {
    const field = quiet("caverns2");
    sturdy(field, "me", { x: MIDDLE.x - 1.2, z: MIDDLE.z });
    field.monsters = [monster("mole", MIDDLE)];
    const mole = field.monsters[0];
    expect(buried(mole, field.now)).toBe(true);
    lockOn(field, "me", mole.id);
    expect(field.fighters.me.lockedOn).toBeNull();
    // A swing right at it in its first moments passes over the mound.
    expect(swing(field).filter((hit) => hit.monster === mole.id)).toEqual([]);
    expect(mole.chasing).toBe("me");
    const landed: FieldEvent[] = [];
    run(field, 2000, (events) => landed.push(...events.filter((e) => e.kind === "landed" || e.kind === "hurt")));
    expect(landed.some((e) => e.kind === "landed" && e.monster === mole.id && e.move === "burrow")).toBe(true);
    expect(landed.some((e) => e.kind === "hurt" && e.fighter === "me")).toBe(true);
  });

  test("it comes up dizzy for 2.5 seconds, the time to hit it, then digs back down", () => {
    const field = quiet("caverns2");
    sturdy(field, "me", { x: MIDDLE.x - 3, z: MIDDLE.z });
    field.monsters = [monster("mole", MIDDLE)];
    const mole = field.monsters[0];
    let upAt: number | null = null;
    run(field, 3000, () => {
      if (upAt === null && !buried(mole, field.now)) upAt = field.now;
    });
    expect(upAt).not.toBeNull();
    const up = upAt ?? 0;
    expect(mole.dazedUntil).toBe(up + (MONSTERS.mole.digs?.upMs ?? 0));
    // Up: a swing lands, and it can be locked on to.
    field.fighters.me.x = mole.x - 1.2;
    field.fighters.me.z = mole.z;
    field.fighters.me.heading = EAST;
    lockOn(field, "me", mole.id);
    expect(field.fighters.me.lockedOn).toBe(mole.id);
    expect(swing(field).some((hit) => hit.monster === mole.id)).toBe(true);
    run(field, up + 2500 - field.now + STEP_MS);
    expect(buried(mole, field.now)).toBe(true);
  });
});

describe("the pale newt: blind, it hunts in the dark and sleeps in the light", () => {
  const map = "caverns2";
  const crystal = PLAINS.caverns2.cave?.crystals[1] ?? { id: "", x: 0, z: 0 };
  const near = { x: crystal.x + 1.5, z: crystal.z - 1 };

  test("in the dark it goes after whoever is within 5 without being hit", () => {
    const field = quiet(map);
    sturdy(field, "me", { x: near.x + 3, z: near.z });
    field.monsters = [monster("pale-newt", near)];
    run(field, 200);
    expect(field.monsters[0].chasing).toBe("me");
    expect(field.monsters[0].asleep).toBeUndefined();
  });

  test("in a lit crystal's light it lets go and sleeps where it is; hit, it wakes and fights back, light or not", () => {
    const field = quiet(map);
    sturdy(field, "me", { x: near.x + 3, z: near.z });
    field.monsters = [monster("pale-newt", near)];
    const newt = field.monsters[0];
    run(field, 200);
    expect(newt.chasing).toBe("me");
    field.lit = { [crystal.id]: field.now + 60_000 };
    run(field, 1000);
    expect(newt.chasing).toBeNull();
    expect(newt.asleep).toBe(true);
    expect(seenMonster(newt).asleep).toBe(true);
    const asleepAt = { x: newt.x, z: newt.z };
    run(field, 3000);
    expect({ x: newt.x, z: newt.z }).toEqual(asleepAt);
    field.fighters.me.x = newt.x - 1.2;
    field.fighters.me.z = newt.z;
    field.fighters.me.heading = EAST;
    expect(swing(field).some((hit) => hit.monster === newt.id)).toBe(true);
    expect(newt.asleep).toBeUndefined();
    run(field, 1000);
    expect(newt.chasing).toBe("me");
    expect(newt.asleep).toBeUndefined();
    expect(seenMonster(newt).asleep).toBeUndefined();
  });
});

describe("the crystal crab: its shell takes 40% of a hit from the front or sides, none from behind", () => {
  const at = on("caverns3", 24, 10);

  test("shellTakes: from ahead or either side, not from behind it", () => {
    const crab = { kind: "crystal-crab" as const, ...at, heading: EAST, move: null };
    expect(shellTakes(crab, { x: at.x + 1, z: at.z })).toBe(true);
    expect(shellTakes(crab, { x: at.x, z: at.z + 1 })).toBe(true);
    expect(shellTakes(crab, { x: at.x, z: at.z - 1 })).toBe(true);
    expect(shellTakes(crab, { x: at.x - 1, z: at.z })).toBe(false);
    expect(shellTakes(crab, { x: at.x - 1, z: at.z + 0.6 })).toBe(false);
    expect(shellTakes({ ...crab, kind: "pale-newt" }, { x: at.x + 1, z: at.z })).toBe(false);
  });

  test("a swing from in front is marked as the shell's and lands 60% of what the same roll from behind does", () => {
    const hitFrom = (side: number) => {
      const field = quiet("caverns3");
      sturdy(field, "me", { x: at.x + side * 1.2, z: at.z }, side > 0 ? WEST : EAST);
      field.monsters = [monster("crystal-crab", at, EAST)];
      return swing(field).find((hit) => hit.monster === 7);
    };
    const front = hitFrom(1);
    const behind = hitFrom(-1);
    expect(front?.shell).toBe(true);
    expect(behind?.shell).toBeUndefined();
    // The same seed rolls the same hit on both sides.
    expect(front?.damage).toBe(Math.max(1, Math.round((behind?.damage ?? 0) * (1 - SHELL_TAKES))));
  });

  test("it turns to face whoever it chases; after its claw snap it is stuck for 1.5 seconds and can't turn", () => {
    const field = quiet("caverns3");
    sturdy(field, "me", { x: at.x + 2, z: at.z });
    field.monsters = [monster("crystal-crab", at, WEST)];
    const crab = field.monsters[0];
    crab.chasing = "me";
    run(field, 100);
    expect(crab.heading).toBeCloseTo(EAST, 6);
    let landedAt: number | null = null;
    run(field, 3000, (events) => {
      if (landedAt === null && events.some((e) => e.kind === "landed" && e.monster === crab.id)) landedAt = field.now;
    });
    expect(landedAt).not.toBeNull();
    expect(crab.stunUntil).toBeGreaterThanOrEqual((landedAt ?? 0) + 1500);
  });

  test("stuck after the snap, it keeps facing where it snapped as you walk behind it, and turns once it is free", () => {
    const field = quiet("caverns3");
    sturdy(field, "me", { x: at.x + 2, z: at.z });
    field.monsters = [monster("crystal-crab", at, EAST)];
    const crab = field.monsters[0];
    crab.chasing = "me";
    let landed = false;
    run(field, 3000, (events) => {
      landed ||= events.some((e) => e.kind === "landed" && e.monster === crab.id);
    });
    expect(landed).toBe(true);
    // Run until the next snap lands, then step round behind it at once.
    landed = false;
    while (!landed) run(field, STEP_MS, (events) => (landed = events.some((e) => e.kind === "landed" && e.monster === crab.id)));
    const facing = crab.heading;
    const free = crab.stunUntil;
    field.fighters.me.x = crab.x - Math.sin(facing) * 1.2;
    field.fighters.me.z = crab.z - Math.cos(facing) * 1.2;
    run(field, 1000);
    expect(crab.heading).toBe(facing);
    run(field, free - field.now + 300);
    expect(Math.cos(crab.heading - facing)).toBeLessThan(0);
  });
});

describe("the boulder bug: it curls up, rolls, bounces off a wall once and ends on its back", () => {
  test("its roll stopped short by a wall turns off it and rolls on for what is left; then it lies on its back for 2 seconds", () => {
    const field = quiet("caverns3");
    const wall = PLAINS.caverns3.layout.edges.maxX;
    const at = { x: wall - 3, z: on("caverns3", 0, 10).z };
    sturdy(field, "me", { x: wall - 0.6, z: at.z });
    field.monsters = [monster("boulder-bug", { x: at.x - 1, z: at.z }, EAST)];
    const bug = field.monsters[0];
    bug.chasing = "me";
    const steps: number[] = [];
    let ended: number | null = null;
    let curledHit = false;
    run(field, 4000, (events) => {
      if (bug.move?.step !== undefined && !steps.includes(bug.move.step)) steps.push(bug.move.step);
      if (bug.move && shellTakes(bug, field.fighters.me)) curledHit = true;
      if (ended === null && events.some((e) => e.kind === "landed" && e.monster === bug.id) && bug.move === null && steps.includes(2)) ended = field.now;
    });
    expect(steps).toContain(2);
    expect(curledHit).toBe(true);
    expect(bug.x).toBeLessThan(wall - 1);
    expect(ended).not.toBeNull();
    expect(bug.dazedUntil).toBe((ended ?? 0) + (MONSTERS["boulder-bug"].move?.recoverMs ?? 0));
    expect(shellTakes(bug, field.fighters.me)).toBe(false);
  });
});

describe("review fixes (CodeRabbit on #938)", () => {
  const at = on("caverns3", 24, 10);
  /** A Warrior with War Cry learned (at its upgrade's rank 10, as plainsMountains.test.ts does). */
  const warrior = (field: Field, spot: { x: number; z: number }) =>
    addFighter(field, newFighter("w", { level: 55, exp: 0 }, spot, field.now, undefined, {}, [], "warrior", [{ id: upgradeFrom("warcry") ?? "warcry", level: 10 }, { id: "warcry", level: 1 }]));
  /** A map with no monsters but the test's, and none coming: a mole spawned mid-test would hurt the fighter itself. */
  const still = (map: PlainsMap) => {
    const field = quiet(map);
    field.respawns = Array.from({ length: 30 }, () => Number.POSITIVE_INFINITY);
    return field;
  };

  test("Awakening's lifesteal heals from what the shell let through, not the whole roll", () => {
    const field = still("caverns3");
    addFighter(field, newFighter("me", { level: 15, exp: 0 }, { x: at.x + 1.2, z: at.z }, field.now, undefined, {}, [], "warrior"));
    const me = field.fighters.me;
    me.heading = WEST;
    // At a fixed HP: a hit's critical roll reads the monster's HP, and a critical one would pass the cap below (its
    // HP grew with the Mage's layer 3, PR 3 of the skills rework, and the roll turned critical).
    field.monsters = [{ ...monster("crystal-crab", at, EAST), hp: 30_599 }];
    me.ult = 1;
    askCast(field, "me", "rage", "cast", null);
    advance(field, field.now + 600);
    expect(me.ultimate?.skill).toBe("rage");
    me.hp = 20;
    me.input.attack = true;
    const events: FieldEvent[] = [];
    for (let n = 0; n * STEP_MS < 700; n += 1) events.push(...advance(field, field.now + STEP_MS));
    me.input.attack = false;
    const hit = events.find((e): e is Extract<FieldEvent, { kind: "hit" }> => e.kind === "hit" && e.monster === 7);
    const heal = events.find((e): e is Extract<FieldEvent, { kind: "heal" }> => e.kind === "heal");
    expect(hit?.shell).toBe(true);
    const cap = Math.round(maxHp(me.level, me.job) * RAGE.stealCap);
    const fromShell = Math.round((hit?.damage ?? 0) * RAGE.lifesteal);
    // Under the cap, so the cap can't hide which damage the heal came from.
    expect(fromShell).toBeLessThan(cap);
    expect(fromShell).toBeGreaterThan(0);
    expect(heal?.healed).toBe(fromShell);
  });

  test("a pale newt asleep in the light doesn't hurt whoever walks into it", () => {
    const crystal = PLAINS.caverns2.cave?.crystals[1] ?? { id: "", x: 0, z: 0 };
    const near = { x: crystal.x + 1.5, z: crystal.z - 1 };
    const field = still("caverns2");
    field.lit = { [crystal.id]: field.now + 60_000 };
    sturdy(field, "me", { x: near.x + 4, z: near.z });
    field.monsters = [monster("pale-newt", near)];
    run(field, 500);
    expect(field.monsters[0].asleep).toBe(true);
    field.fighters.me.x = near.x + TOUCH_RANGE / 2;
    field.fighters.me.z = near.z;
    const hurts: FieldEvent[] = [];
    run(field, 2000, (events) => hurts.push(...events.filter((e) => e.kind === "hurt")));
    expect(hurts).toEqual([]);
    expect(field.monsters[0].asleep).toBe(true);
  });

  test("War Cry holds a hunting pale newt on the Warrior when the light comes on", () => {
    const crystal = PLAINS.caverns2.cave?.crystals[1] ?? { id: "", x: 0, z: 0 };
    const near = { x: crystal.x + 1.5, z: crystal.z - 1 };
    const field = still("caverns2");
    warrior(field, { x: near.x + 2, z: near.z });
    field.monsters = [monster("pale-newt", near)];
    const newt = field.monsters[0];
    run(field, 200);
    expect(newt.chasing).toBe("w");
    expect(newt.hunting).toBe(true);
    askCast(field, "w", "warcry", "cast", null);
    run(field, STEP_MS);
    expect(newt.taunt?.fighter).toBe("w");
    field.lit = { [crystal.id]: field.now + 60_000 };
    run(field, 1000);
    expect(newt.chasing).toBe("w");
    expect(newt.asleep).toBeUndefined();
  });

  test("War Cry wakes a pale newt asleep in the light and turns it on the Warrior", () => {
    const crystal = PLAINS.caverns2.cave?.crystals[1] ?? { id: "", x: 0, z: 0 };
    const near = { x: crystal.x + 1.5, z: crystal.z - 1 };
    const field = still("caverns2");
    field.lit = { [crystal.id]: field.now + 60_000 };
    warrior(field, { x: near.x + 2, z: near.z });
    field.monsters = [monster("pale-newt", near)];
    const newt = field.monsters[0];
    run(field, 500);
    expect(newt.asleep).toBe(true);
    askCast(field, "w", "warcry", "cast", null);
    run(field, 1000);
    expect(newt.chasing).toBe("w");
    expect(newt.asleep).toBeUndefined();
  });

  test("a boulder bug dazed for longer than its rest on its back keeps the longer daze", () => {
    const field = still("caverns3");
    const wall = PLAINS.caverns3.layout.edges.maxX;
    const start = { x: wall - 4, z: on("caverns3", 0, 10).z };
    sturdy(field, "me", { x: wall - 0.6, z: start.z });
    field.monsters = [monster("boulder-bug", start, EAST)];
    const bug = field.monsters[0];
    bug.chasing = "me";
    let stunnedTill: number | null = null;
    let ended = false;
    run(field, 4000, (events) => {
      // A Stunning Charge's 3 seconds landing just before the roll ends.
      if (stunnedTill === null && bug.move?.step === 2) {
        stunnedTill = field.now + 3000;
        bug.dazedUntil = stunnedTill;
      }
      ended ||= stunnedTill !== null && events.some((e) => e.kind === "landed" && e.monster === bug.id) && bug.move === null;
    });
    expect(ended).toBe(true);
    expect(bug.dazedUntil).toBe(stunnedTill);
  });
});
