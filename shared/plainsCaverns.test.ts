import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  arrivalSpot,
  askCast,
  CAVE_REACH,
  CRYSTAL_LIT_MS,
  gaitLift,
  gaitPace,
  inLight,
  levelToEnter,
  litCrystals,
  lockOn,
  MONSTERS,
  newField,
  newFighter,
  PLAINS,
  questsOn,
  QUESTS,
  recommendedLabel,
  STEP_MS,
  SWORD_REACH,
  TREE_EDGE_CLEAR,
  TREE_TRUNK,
  walkStep,
  type Field,
  type Monster,
  type MonsterKind,
} from "./plains";
import { isBlocked } from "./plainsGround";
import { cleaveArea, JOB_BASICS } from "./plainsJobs";

const START = 50_000;
const LEVEL = 49;
const CAVE = (() => {
  const cave = PLAINS.caverns1.cave;
  if (!cave?.daylight) throw new Error("The Caverns 1 is a cave with daylight at its mouth");
  return { ...cave, daylight: cave.daylight };
})();
const [CRYSTAL, IN_THE_DARK] = CAVE.crystals;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const quiet = () => {
  const field = newField("caverns1", START, 3);
  field.monsters = [];
  field.respawns = [];
  return field;
};

/** "me" just west of the first crystal, facing it (or away), with the sword. */
const besideCrystal = (field: Field, heading = EAST, id = "me") => {
  addFighter(field, newFighter(id, { level: LEVEL, exp: 0 }, { x: CRYSTAL.x - 1.2, z: CRYSTAL.z }, field.now));
  field.fighters[id].heading = heading;
};

const swing = (field: Field, id = "me") => {
  field.fighters[id].input.attack = true;
  advance(field, field.now + 700);
  field.fighters[id].input.attack = false;
};

const monster = (kind: MonsterKind, at: { x: number; z: number }, id = 7): Monster => ({
  id,
  kind,
  x: at.x,
  z: at.z,
  heading: 0,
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

describe("The Caverns 1 (docs/plains/plans/caverns.md, build plan, 2)", () => {
  test("a gate on The Mountains 3's west side leads in, on The Caverns 1's east, and back; Lv. 48-50, teleport from Lv. 48", () => {
    const into = PLAINS.mountains3.portals.find((p) => p.to === "caverns1");
    const back = PLAINS.caverns1.portals.find((p) => p.to === "mountains3");
    expect(into).toMatchObject({ side: "W", title: "The Caverns 1" });
    expect(back).toMatchObject({ side: "E", title: "The Mountains 3" });
    expect(PLAINS.caverns1.portals.map((p) => p.to)).toEqual(["mountains3", "cavecamp"]);
    expect(recommendedLabel("caverns1")).toBe("Lv. 48-50");
    expect(levelToEnter("caverns1")).toBe(48);
    // You arrive a step inside each gate, on open ground.
    for (const [map, from] of [["caverns1", "mountains3"], ["mountains3", "caverns1"]] as const) {
      const at = arrivalSpot(map, from);
      expect(isBlocked(PLAINS[map].layout, at), map).toBe(false);
      expect(distance(at, PLAINS[map].portals.find((p) => p.to === from) ?? { x: Number.NaN, z: Number.NaN }), map).toBeCloseTo(1.7, 6);
    }
  });

  test("one kind of monster, the glow-worm: Lv. 49, it inches, it glows, spits glow from a few steps off, and its spoil is a glow sac", () => {
    expect(PLAINS.caverns1.monsters).toEqual(["glow-worm"]);
    const worm = MONSTERS["glow-worm"];
    expect(worm).toMatchObject({ level: 49, gait: "inch", glows: true, spoil: { id: "glow-sac", chance: 0.025 } });
    expect(worm.move).toMatchObject({ kind: "throw", minRange: 2.5, triggerRange: 5 });
    expect(worm.moves).toBeUndefined();
    // An inch: it moves while it stretches and stops while it pulls its tail up, at its own pace on average.
    const paces = Array.from({ length: 1100 }, (_, ms) => gaitPace("glow-worm", 3, ms));
    expect(paces.filter((pace) => pace === 0).length).toBeGreaterThan(400);
    expect(paces.reduce((sum, pace) => sum + pace, 0) / paces.length).toBeCloseTo(1, 1);
    // Its stretch, 0 to 1: out while it moves, all the way out as it stops, then back in as it pulls its tail up.
    const stretch = Array.from({ length: 1100 }, (_, ms) => gaitLift("glow-worm", 3, ms));
    expect(Math.min(...stretch)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...stretch)).toBeCloseTo(1, 2);
    const moving = stretch.filter((_, ms) => paces[ms] > 0);
    const resting = stretch.filter((_, ms) => paces[ms] === 0);
    expect(moving.length).toBeGreaterThan(0);
    expect(resting.length).toBeGreaterThan(0);
    expect(Math.min(...moving)).toBeLessThan(0.1);
    expect(Math.min(...resting)).toBeLessThan(0.1);
    expect(gaitLift("scorpion", 3, 500)).toBe(0);
  });

  test("three quests at its signpost (it spans 2 levels, and every signpost has at least three): 15, 30 and 48 glow-worms, paying 6, 6 and 7 coins (The Desert 1's 9, 9 and 11 of before its fourth and fifth quest shared them, less 23 Dec's 30%)", () => {
    const quests = questsOn("caverns1");
    expect(quests.map((id) => QUESTS[id].goal)).toEqual([{ "glow-worm": 15 }, { "glow-worm": 30 }, { "glow-worm": 48 }]);
    expect(quests.map((id) => QUESTS[id].coins)).toEqual([6, 6, 7]);
  });

  test("the signpost and where you start stand in the daylight at the mouth; the crystals stand out of it, two past the tunnel", () => {
    const daylight = CAVE.daylight;
    expect(distance(PLAINS.caverns1.signpost ?? { x: Number.NaN, z: Number.NaN }, daylight)).toBeLessThan(daylight.reach);
    expect(distance(PLAINS.caverns1.start, daylight)).toBeLessThan(daylight.reach);
    for (const crystal of CAVE.crystals) expect(distance(crystal, daylight), crystal.id).toBeGreaterThan(daylight.reach);
    expect(CAVE.crystals.filter((crystal) => distance(crystal, daylight) > daylight.reach + CAVE_REACH.crystal)).toHaveLength(2);
  });

  test("a crystal is solid like a trunk, and stands TREE_EDGE_CLEAR from every block, so nothing is wedged beside one", () => {
    for (const crystal of CAVE.crystals) {
      for (const block of PLAINS.caverns1.layout.blocks) {
        if (block.shape !== "box") throw new Error("a box");
        const dx = Math.max(block.minX - crystal.x, 0, crystal.x - block.maxX);
        const dz = Math.max(block.minZ - crystal.z, 0, crystal.z - block.maxZ);
        expect(Math.hypot(dx, dz) - TREE_TRUNK, crystal.id).toBeGreaterThanOrEqual(TREE_EDGE_CLEAR);
      }
    }
    let at = { x: CRYSTAL.x - 2, z: CRYSTAL.z };
    for (let t = 0; t < 2000; t += 16) at = walkStep(at, { x: 1, z: 0 }, 0.016, "caverns1") ?? at;
    expect(distance(at, CRYSTAL)).toBeGreaterThanOrEqual(TREE_TRUNK - 1e-9);
  });
});

describe("crystals: any hit lights one for everyone, for 20 seconds (caverns.md, \"Crystals\")", () => {
  test("a swing at it lights it until 20 seconds on, and the room sends that; then it goes dark", () => {
    const field = quiet();
    besideCrystal(field);
    expect(litCrystals(field)).toBeNull();
    swing(field);
    const lit = litCrystals(field);
    expect(lit).not.toBeNull();
    const until = lit?.[CRYSTAL.id] ?? 0;
    expect(until).toBeGreaterThan(field.now + CRYSTAL_LIT_MS - 1000);
    expect(until).toBeLessThanOrEqual(field.now + CRYSTAL_LIT_MS);
    expect(Object.keys(lit ?? {})).toEqual([CRYSTAL.id]);
    advance(field, until + STEP_MS);
    expect(litCrystals(field)).toBeNull();
  });

  test("hitting it again while it is lit starts the 20 seconds again", () => {
    const field = quiet();
    besideCrystal(field);
    swing(field);
    const first = litCrystals(field)?.[CRYSTAL.id] ?? 0;
    advance(field, field.now + 10_000);
    swing(field);
    const again = litCrystals(field)?.[CRYSTAL.id] ?? 0;
    expect(again - first).toBeGreaterThanOrEqual(10_000);
  });

  test("a swing facing away, or from out of reach, lights nothing", () => {
    const away = quiet();
    besideCrystal(away, WEST);
    swing(away);
    expect(litCrystals(away)).toBeNull();
    const far = quiet();
    addFighter(far, newFighter("me", { level: LEVEL, exp: 0 }, { x: CRYSTAL.x - 3, z: CRYSTAL.z }, far.now));
    far.fighters.me.heading = EAST;
    swing(far);
    expect(litCrystals(far)).toBeNull();
  });

  test("a skill lights it too: a dash cast at it", () => {
    const field = quiet();
    addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, { x: CRYSTAL.x - 1.2, z: CRYSTAL.z }, field.now, undefined, {}, [{ id: "dash", level: 1 }]));
    askCast(field, "me", "dash", "cast", { x: 1, z: 0 });
    advance(field, field.now + STEP_MS);
    expect(litCrystals(field)?.[CRYSTAL.id]).toBeGreaterThan(field.now);
  });

  // CodeRabbit on #935: the cast's start lit only within a swing's reach, so a charged Cleave reaching further missed it.
  test("an area skill lights what its own shape reaches: a fully charged Cleave from past a swing's reach", () => {
    const from = 2.6;
    const swingReach = Math.max(SWORD_REACH, JOB_BASICS.warrior.reach) + TREE_TRUNK;
    expect(from).toBeGreaterThan(swingReach);
    expect(from).toBeLessThan(cleaveArea(1, Number.POSITIVE_INFINITY).reach + TREE_TRUNK);
    const cleaveFrom = (west: number) => {
      const field = quiet();
      addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, { x: CRYSTAL.x - west, z: CRYSTAL.z }, field.now, undefined, {}, [], "warrior", [{ id: "cleave", level: 1 }]));
      field.fighters.me.heading = EAST;
      askCast(field, "me", "cleave", "charge", { x: 1, z: 0 });
      advance(field, field.now + 3000);
      askCast(field, "me", "cleave", "release", { x: 1, z: 0 }, false, 3000);
      advance(field, field.now + 1000);
      return litCrystals(field)?.[CRYSTAL.id] ?? 0;
    };
    expect(cleaveFrom(from)).toBeGreaterThan(START);
    // Past the Cleave's own reach it lights nothing.
    expect(cleaveFrom(cleaveArea(1, Number.POSITIVE_INFINITY).reach + TREE_TRUNK + 0.4)).toBe(0);
  });

  test("an Archer's arrow lights one from further off, as far as the arrow reaches", () => {
    const field = quiet();
    addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, { x: CRYSTAL.x - 5, z: CRYSTAL.z }, field.now, undefined, {}, [], "archer"));
    field.fighters.me.heading = EAST;
    field.fighters.me.input.attack = true;
    advance(field, field.now + 1600);
    expect(litCrystals(field)?.[CRYSTAL.id]).toBeGreaterThan(field.now);
  });
});

describe("what you can see in the dark, as the room reckons it for auto-lock", () => {
  test("near anyone, near a lit crystal, in the daylight, or glowing: and on a map that isn't dark, everywhere", () => {
    const field = quiet();
    besideCrystal(field);
    const far = { x: 0, z: 0 };
    expect(inLight(field, { kind: "scorpion", ...far })).toBe(false);
    expect(inLight(field, { kind: "glow-worm", ...far })).toBe(true);
    expect(inLight(field, { kind: "scorpion", x: field.fighters.me.x + CAVE_REACH.own - 0.1, z: field.fighters.me.z })).toBe(true);
    expect(inLight(field, { kind: "scorpion", ...CAVE.daylight })).toBe(true);
    const byCrystal = { kind: "scorpion" as const, x: IN_THE_DARK.x + 0.5, z: IN_THE_DARK.z + CAVE_REACH.crystal - 0.3 };
    field.fighters.me.x = 0;
    field.fighters.me.z = 0;
    expect(inLight(field, byCrystal)).toBe(false);
    field.lit = { [IN_THE_DARK.id]: field.now + 1000 };
    expect(inLight(field, byCrystal)).toBe(true);
    expect(inLight(newField("desert1", START, 3), { kind: "scorpion", ...far })).toBe(true);
  });

  test("auto-lock takes a monster an arrow hits only if it is in light, and the arrow lands either way", () => {
    // Mid-chamber, west: out of every crystal's reach (lit or not) and five units from the Archer, past their own light.
    const at = { x: -9, z: 0 };
    for (const crystal of CAVE.crystals) expect(distance(at, crystal)).toBeGreaterThan(CAVE_REACH.crystal);
    for (const friendNear of [false, true]) {
      const field = quiet();
      addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, { x: at.x - 5, z: at.z }, field.now, undefined, {}, [], "archer"));
      // A friend beside it lights it with their own light.
      if (friendNear) addFighter(field, newFighter("friend", { level: LEVEL, exp: 0 }, { x: at.x + 1, z: at.z + 1 }, field.now));
      field.fighters.me.heading = EAST;
      field.monsters = [monster("scorpion", at)];
      lockOn(field, "me", null);
      field.fighters.me.input.attack = true;
      advance(field, field.now + 1600);
      expect(field.monsters[0].hp, `friend near: ${friendNear}`).toBeLessThan(MONSTERS.scorpion.hp);
      expect(field.fighters.me.lockedOn, `friend near: ${friendNear}`).toBe(friendNear ? 7 : null);
    }
  });
});
