import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  arrivalSpot,
  HUNTING_MAPS,
  inBounds,
  layoutRound,
  levelToEnter,
  maxHp,
  nearLevelShares,
  newField,
  newFighter,
  PLAINS,
  PORTAL_STAND_MS,
  portalAt,
  questsOn,
  recommendedLabel,
  STEP_MS,
  steer,
  tooLowFor,
  treesOf,
  walksInAtAnyLevel,
  type FieldEvent,
  type PlainsMap,
} from "./plains";
import { isBlocked } from "./plainsGround";
import { CAMPFIRE, FOUNTAIN_EVERY_MS, FOUNTAIN_REACH, healingSpotAt, healPerTick } from "./plainsFountain";
import { fieldKeeperIdIn, fieldKeeperIn } from "./plainsShops";
import { canTravel, PLACE_TITLES, PORTALS, WILFRED, WILFRED_CAMP } from "./world";

// The Lantern Camp (Daniel, 14 Dec 2026: "between caverns 1 and 2, add a resting place similar to the outpost but for
// lvl 50+ and have wilfred sell weapons and armour for lvl 60+").

const T0 = 1_000_000;
const gateOf = (map: PlainsMap, to: string) => {
  const gate = PLAINS[map].portals.find((p) => p.to === to);
  if (!gate) throw new Error(`no gate from ${map} to ${to}`);
  return gate;
};

/**
 * Arrives in `map` from `from`, as the room sets you down, walks by tap to its gate to `to` and stands there: the gates
 * the room sends you through, in order. The map's monsters are taken away so only the walk is tested.
 */
const walkThrough = (map: PlainsMap, from: string, to: string) => {
  const field = newField(map, T0, 5);
  field.monsters = [];
  field.respawns = Array.from({ length: 40 }, () => Infinity);
  const start = arrivalSpot(map, from);
  expect(isBlocked(PLAINS[map].layout, start), `${map} from ${from}`).toBe(false);
  addFighter(field, newFighter("me", { level: 60, exp: 0 }, start, T0));
  const gate = gateOf(map, to);
  steer(field, "me", { walkTo: { x: gate.x, z: gate.z } });
  const events: FieldEvent[] = [];
  while (field.now < T0 + 30_000 && !events.some((e) => e.kind === "portal")) events.push(...advance(field, field.now + STEP_MS));
  return events.flatMap((e) => (e.kind === "portal" ? [e.to] : []));
};

describe("The Lantern Camp: a rest place between The Caverns 1 and 2", () => {
  test("has no monsters, no signpost, no quests and no boss, and opens at Lv. 50", () => {
    const spec = PLAINS.cavecamp;
    expect(spec.title).toBe("The Lantern Camp");
    expect(PLACE_TITLES.cavecamp).toBe("The Lantern Camp");
    expect(spec.monsters).toEqual([]);
    expect(spec.maxKillsPerMinute).toBe(0);
    expect(spec.signpost).toBeUndefined();
    expect(spec.boss).toBeUndefined();
    expect(spec.cave).toBeUndefined();
    expect(questsOn("cavecamp")).toEqual([]);
    expect(nearLevelShares([...PLAINS.cavecamp.monsters], 12, []).size).toBe(0);
    expect(HUNTING_MAPS).not.toContain("cavecamp");
    expect(levelToEnter("cavecamp")).toBe(50);
    expect(recommendedLabel("cavecamp")).toBe("Lv. 50+");
    expect(tooLowFor(49, "cavecamp")).toBe(true);
    expect(tooLowFor(50, "cavecamp")).toBe(false);
    expect(walksInAtAnyLevel("cavecamp")).toBe(true);
  });

  test("no monster ever comes, with people in it or not", () => {
    const field = newField("cavecamp", T0, 3);
    addFighter(field, newFighter("me", { level: 50, exp: 0 }, PLAINS.cavecamp.start, T0));
    while (field.now < T0 + 20_000) advance(field, field.now + STEP_MS);
    expect(field.monsters).toEqual([]);
  });

  test("The Caverns 1's west gate leads in, its own east gate back; its west gate on to The Caverns 2, whose east gate leads back; the sinkhole stays", () => {
    expect(gateOf("caverns1", "cavecamp")).toMatchObject({ side: "W", title: "The Lantern Camp" });
    expect(gateOf("cavecamp", "caverns1")).toMatchObject({ side: "E", title: "The Caverns 1" });
    expect(gateOf("cavecamp", "caverns2")).toMatchObject({ side: "W", title: "The Caverns 2" });
    expect(gateOf("caverns2", "cavecamp")).toMatchObject({ side: "E", title: "The Lantern Camp" });
    expect(PLAINS.caverns1.portals.some((p) => p.to === "caverns2")).toBe(false);
    expect(PLAINS.caverns2.portals.some((p) => p.to === "caverns1")).toBe(false);
    expect(gateOf("caverns2", "desert2")).toMatchObject({ side: "N" });
    expect(gateOf("desert2", "caverns2")).toMatchObject({ title: "The Caverns 2" });
    expect(PORTALS.cavecamp.map((pad) => pad.to)).toEqual(["caverns1", "caverns2"]);
  });

  test("a walk from The Mountains 3's cave mouth, through The Caverns 1 and the camp to The Caverns 2, and all the way back", () => {
    expect(walkThrough("caverns1", "mountains3", "cavecamp")).toEqual(["cavecamp"]);
    expect(walkThrough("cavecamp", "caverns1", "caverns2")).toEqual(["caverns2"]);
    expect(walkThrough("caverns2", "cavecamp", "cavecamp")).toEqual(["cavecamp"]);
    expect(walkThrough("cavecamp", "caverns2", "caverns1")).toEqual(["caverns1"]);
    expect(walkThrough("caverns1", "cavecamp", "mountains3")).toEqual(["mountains3"]);
    // Convex lets each of those trips through, and you come out a step inside the gate that leads back.
    for (const [from, to] of [["caverns1", "cavecamp"], ["cavecamp", "caverns2"], ["caverns2", "cavecamp"], ["cavecamp", "caverns1"]] as const) {
      expect(canTravel(from, to, "garden"), `${from} to ${to}`).toBe(true);
      const spot = arrivalSpot(to, from);
      const back = gateOf(to, from);
      expect(Math.hypot(spot.x - back.x, spot.z - back.z), `${from} to ${to}`).toBeLessThan(2.5);
      expect(portalAt(to, spot), `${from} to ${to}`).toBeNull();
    }
  });

  test("a gate into it takes a Lv. 48 from The Caverns 1, as The Outpost's take anyone", () => {
    const field = newField("caverns1", T0, 3);
    field.monsters = [];
    field.respawns = Array.from({ length: 40 }, () => Infinity);
    const gate = gateOf("caverns1", "cavecamp");
    addFighter(field, newFighter("low", { level: 48, exp: 0 }, { x: gate.x, z: gate.z }, T0));
    const events: FieldEvent[] = [];
    while (field.now < T0 + PORTAL_STAND_MS + 500) events.push(...advance(field, field.now + STEP_MS));
    expect(events.filter((e) => e.kind === "portal")).toEqual([{ kind: "portal", fighter: "low", to: "cavecamp" }]);
  });

  test("The Caverns 1 and 2 are drawn anew, so a phone with their old gates is turned away to update; Convex still takes the old walk from a room on the old gates", () => {
    expect(layoutRound("caverns1")).toBeGreaterThanOrEqual(3);
    expect(layoutRound("caverns2")).toBeGreaterThanOrEqual(2);
    expect(layoutRound("cavecamp")).toBeGreaterThanOrEqual(2);
    expect(canTravel("caverns1", "caverns2", "garden")).toBe(true);
    expect(canTravel("caverns2", "caverns1", "garden")).toBe(true);
  });
});

describe("its campfire heals like The Outpost's bonfire", () => {
  test("heals a hurt fighter standing by it, and is clear of the gates, the start and Wilfred", () => {
    for (const portal of PLAINS.cavecamp.portals) expect(Math.hypot(portal.x - CAMPFIRE.x, portal.z - CAMPFIRE.z)).toBeGreaterThan(FOUNTAIN_REACH + 3);
    expect(healingSpotAt("cavecamp", PLAINS.cavecamp.start)).toBeNull();
    expect(healingSpotAt("cavecamp", WILFRED_CAMP)).toBeNull();
    expect(isBlocked(PLAINS.cavecamp.layout, CAMPFIRE)).toBe(false);
    for (const tree of treesOf("cavecamp")) expect(Math.hypot(tree.x - CAMPFIRE.x, tree.z - CAMPFIRE.z), tree.id).toBeGreaterThan(FOUNTAIN_REACH + 1);

    const most = maxHp(55);
    const field = newField("cavecamp", T0, 3);
    addFighter(field, newFighter("me", { level: 55, exp: 0 }, { x: CAMPFIRE.x + 1, z: CAMPFIRE.z }, T0));
    field.fighters.me.hp = most - 50;
    const events: FieldEvent[] = [];
    while (field.now < T0 + FOUNTAIN_EVERY_MS + STEP_MS) events.push(...advance(field, field.now + STEP_MS));
    expect(events.filter((e) => e.kind === "heal")).toEqual([{ kind: "heal", fighter: "me", by: "me", healed: Math.min(50, healPerTick(most)), rest: true }]);
  });
});

describe("Wilfred keeps a stall in it", () => {
  test("Wilfred Teh, as in the Garden, standing solid on open ground clear of the gates, the start and the campfire", () => {
    expect(fieldKeeperIdIn("cavecamp")).toBe("wilfredcamp");
    expect(fieldKeeperIn("cavecamp")).toBe(WILFRED_CAMP);
    expect(WILFRED_CAMP.name).toBe(WILFRED.name);
    expect(WILFRED_CAMP.look).toBe(WILFRED.look);
    expect(WILFRED_CAMP.id).not.toBe(WILFRED.id);
    const spot = { x: WILFRED_CAMP.x, z: WILFRED_CAMP.z };
    expect(PLAINS.cavecamp.keeper).toEqual(spot);
    expect(isBlocked(PLAINS.cavecamp.layout, spot)).toBe(false);
    for (const portal of PLAINS.cavecamp.portals) expect(Math.hypot(spot.x - portal.x, spot.z - portal.z)).toBeGreaterThan(3);
    expect(Math.hypot(spot.x - PLAINS.cavecamp.start.x, spot.z - PLAINS.cavecamp.start.z)).toBeGreaterThan(3);
    expect(Math.hypot(spot.x - CAMPFIRE.x, spot.z - CAMPFIRE.z)).toBeGreaterThan(FOUNTAIN_REACH + 2);
    const pushed = inBounds(spot, "cavecamp");
    expect(Math.hypot(pushed.x - spot.x, pushed.z - spot.z)).toBeGreaterThan(0.3);
  });
});
