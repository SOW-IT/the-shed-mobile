import { describe, expect, test } from "vitest";
import {
  addFighter,
  arrivalSpot,
  HUNTING_MAPS,
  inBounds,
  levelToEnter,
  nearLevelShares,
  plantGrows,
  newField,
  newFighter,
  PLAINS,
  PLAINS_MAPS,
  PORTAL_STAND_MS,
  portalAt,
  questsOn,
  recommendedLabel,
  removeFighter,
  tooLowFor,
  walksInAtAnyLevel,
} from "./plains";
import { DANIEL_KIM, isDungeonPlace, PORTALS } from "./world";
import { START, stepTo } from "../test/plainsField";
import { BONFIRE, FOUNTAIN_REACH } from "./plainsFountain";
import { isClearBy } from "./plainsGround";

const BACK = "ruins2" as const;

const outpostWith = (people: number, level = 30) => {
  const field = newField("outpost", START, 3);
  for (let i = 0; i < people; i++) addFighter(field, newFighter(`p${i}`, { level, exp: 0 }, { x: -2 + i * 0.6, z: 2 }, START));
  return field;
};

describe("The Outpost: a field with no monsters (Daniel, 8 Dec, Q14)", () => {
  test("is a map with no monsters, no signpost, no quests and no boss, open from Lv. 30", () => {
    const spec = PLAINS.outpost;
    expect(spec.title).toBe("The Outpost");
    expect(spec.monsters).toEqual([]);
    expect(spec.signpost).toBeUndefined();
    expect(spec.boss).toBeUndefined();
    expect(questsOn("outpost")).toEqual([]);
    expect(levelToEnter("outpost")).toBe(30);
    expect(recommendedLabel("outpost")).toBe("Lv. 30+");
    expect(HUNTING_MAPS).toEqual(PLAINS_MAPS.filter((map) => map !== "outpost" && map !== "cavecamp" && !isDungeonPlace(map)));
  });

  test("spawns no monster however many people are in it, and none comes back over time", () => {
    for (const people of [0, 1, 4, 8]) {
      const field = outpostWith(people);
      expect(field.monsters, `${people} people`).toEqual([]);
      expect(nearLevelShares([...PLAINS.outpost.monsters], 12, []).size).toBe(0);
      stepTo(field, START + 20_000);
      expect(field.monsters, `${people} people`).toEqual([]);
      expect(field.respawns).toEqual([]);
    }
  });

  test("people come and go without a monster appearing", () => {
    const field = outpostWith(2);
    addFighter(field, newFighter("late", { level: 31, exp: 0 }, { x: 1, z: 1 }, START));
    removeFighter(field, "p0");
    stepTo(field, START + 5000);
    expect(field.monsters).toEqual([]);
  });

  test("its portals join the four maps round it (three from Daniel, 10 Dec, and The Blossom Terraces west), the first back the way you came, and you arrive beside it", () => {
    expect(PLAINS.outpost.portals.map((portal) => portal.to)).toEqual([BACK, "mountains1", "highlands3", "terraces1"]);
    expect(PORTALS.outpost.map((pad) => pad.to)).toEqual([BACK, "mountains1", "highlands3", "terraces1"]);
    const back = PLAINS.outpost.portals[0];
    const spot = arrivalSpot("outpost", BACK);
    expect(Math.hypot(spot.x - back.x, spot.z - back.z)).toBeGreaterThan(1);
    expect(Math.hypot(spot.x - back.x, spot.z - back.z)).toBeLessThan(2.5);
    expect(arrivalSpot("outpost", "garden")).toEqual(PLAINS.outpost.start);
  });

  test("standing on its portal takes anyone home, a Lv. 25 too", () => {
    const back = PLAINS.outpost.portals[0];
    const field = newField("outpost", START, 3);
    addFighter(field, newFighter("low", { level: 25, exp: 0 }, { x: back.x, z: back.z }, START));
    const events = stepTo(field, START + PORTAL_STAND_MS + 500);
    expect(events.filter((e) => e.kind === "portal")).toEqual([{ kind: "portal", fighter: "low", to: BACK }]);
  });
});

describe("who may come in (Daniel, 8 Dec, Q13: \"can teleport once you are past lvl 30, but if not you need to walk your way through the portal\")", () => {
  test("a teleport needs Lv. 30", () => {
    expect(tooLowFor(29, "outpost")).toBe(true);
    expect(tooLowFor(30, "outpost")).toBe(false);
    expect(tooLowFor(50, "outpost")).toBe(false);
  });

  test("a portal into it never says your level is too low: only maps with no monsters", () => {
    expect(walksInAtAnyLevel("outpost")).toBe(true);
    for (const map of HUNTING_MAPS) expect(walksInAtAnyLevel(map), map).toBe(false);
    expect(walksInAtAnyLevel("garden")).toBe(false);
  });
});

describe("Daniel Kim stands in The Outpost", () => {
  test("clear of the portal and where you arrive, and solid like a tree trunk", () => {
    const spot = { x: DANIEL_KIM.x, z: DANIEL_KIM.z };
    expect(PLAINS.outpost.keeper).toEqual(spot);
    expect(portalAt("outpost", spot)).toBeNull();
    for (const portal of PLAINS.outpost.portals) expect(Math.hypot(spot.x - portal.x, spot.z - portal.z)).toBeGreaterThan(3);
    expect(Math.hypot(spot.x - PLAINS.outpost.start.x, spot.z - PLAINS.outpost.start.z)).toBeGreaterThan(3);
    for (const tree of PLAINS.outpost.trees) expect(Math.hypot(spot.x - tree.x, spot.z - tree.z), tree.id).toBeGreaterThan(2.5);
    const pushed = inBounds(spot, "outpost");
    expect(Math.hypot(pushed.x - spot.x, pushed.z - spot.z)).toBeGreaterThan(0.3);
    // On a map with nothing standing there (The Plains 1 keeps its first, open shape), the same spot is left alone.
    expect(inBounds(spot, "plains1")).toEqual(spot);
  });

  test("a fighter walking into him stops at his edge", () => {
    const field = newField("outpost", START, 3);
    addFighter(field, newFighter("me", { level: 30, exp: 0 }, { x: DANIEL_KIM.x - 2, z: DANIEL_KIM.z }, START));
    field.fighters.me.input = { stick: { x: 1, z: 0 }, walkTo: null, attack: false };
    stepTo(field, START + 3000);
    const me = field.fighters.me;
    expect(me.x).toBeGreaterThan(DANIEL_KIM.x - 1);
    expect(Math.hypot(me.x - DANIEL_KIM.x, me.z - DANIEL_KIM.z)).toBeGreaterThan(0.4);
  });
});

describe("room for a crowd (1 Jan 2027)", () => {
  const { layout, keeper, trees } = PLAINS.outpost;

  test("the palisade stands well back from the bonfire's reach and from Daniel Kim, and no tree grows in the yard", () => {
    expect(isClearBy(layout, BONFIRE, FOUNTAIN_REACH + 2.4)).toBe(true);
    expect(keeper && isClearBy(layout, keeper, 1.5)).toBe(true);
    expect(trees).toEqual([]);
  });

  test("no plant grows on the trodden earth round the bonfire and the shop, and some do beyond it", () => {
    for (const at of [BONFIRE, { x: BONFIRE.x - 3, z: BONFIRE.z }, { x: DANIEL_KIM.x, z: DANIEL_KIM.z + 1.5 }, PLAINS.outpost.start]) expect(plantGrows("outpost", at)).toBe(false);
    expect(plantGrows("outpost", { x: -7, z: 2.2 })).toBe(true);
  });
});
