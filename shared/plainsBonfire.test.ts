import { describe, expect, test } from "vitest";
import { addFighter, advance, GATE_SPOTS, maxHp, newField, newFighter, PLAINS, PLAINS_MAPS, STEP_MS, type Field, type FieldEvent, type PlainsMap } from "./plains";
import { BONFIRE, CAMPFIRE, FOUNTAIN, FOUNTAIN_EVERY_MS, FOUNTAIN_REACH, HEALING_SPOTS, healingSpotAt, healPerTick, byFountain } from "./plainsFountain";
import { DANIEL_KIM, isDungeonPlace, PORTALS, WORLD_PLACE } from "./world";

const START = 50_000;
const LEVEL = 35;

const fieldAt = (map: PlainsMap, at: { x: number; z: number }, hp: number) => {
  const field = newField(map, START, 3);
  addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, at, START));
  field.fighters.me.hp = hp;
  field.monsters = [];
  field.respawns = [];
  field.bossAt = null;
  return field;
};

const stepTo = (field: Field, until: number) => {
  const events: FieldEvent[] = [];
  while (field.now + STEP_MS <= until) events.push(...advance(field, field.now + STEP_MS));
  return events;
};

const heals = (events: readonly FieldEvent[]) => events.filter((e): e is Extract<FieldEvent, { kind: "heal" }> => e.kind === "heal");

describe("The Highlands 3 no longer joins The Desert 1 (Daniel, 11 Dec: \"for highlands 3, it shouldn't connect directly to desert 1, so remove that link\")", () => {
  test("no gate either way, in the room or in the world's travel rules", () => {
    expect(PLAINS.highlands3.portals.map((p) => p.to)).toEqual(["highlands2", "outpost"]);
    expect(PLAINS.desert1.portals.map((p) => p.to)).toEqual(["mountains3", "desert2"]);
    expect(PORTALS.highlands3.some((p) => p.to === "desert1")).toBe(false);
    expect(PORTALS.desert1.some((p) => p.to === "highlands3")).toBe(false);
  });

  test("the gates left: no hole where the Desert's stood. The Highlands 3 is drawn as an L, in at its foot and out west past the Giant Bull", () => {
    expect(PLAINS.highlands3.portals.map(({ to, side }) => ({ to, side }))).toEqual([{ to: "highlands2", side: "S" }, { to: "outpost", side: "W" }]);
    // The Desert 1's two: in from The Mountains 3 on its south edge, on east to The Desert 2.
    expect(PLAINS.desert1.portals.map(({ to, side }) => ({ to, side }))).toEqual([{ to: "mountains3", side: "S" }, { to: "desert2", side: "E" }]);
  });

  test("every map is still reachable from The Plains 1, and every gate has one back", () => {
    const seen = new Set<PlainsMap>(["plains1"]);
    const queue: PlainsMap[] = ["plains1"];
    for (let map = queue.shift(); map !== undefined; map = queue.shift()) {
      for (const portal of PLAINS[map].portals) {
        const to = portal.to as PlainsMap;
        if (!PLAINS_MAPS.includes(to) || seen.has(to)) continue;
        seen.add(to);
        queue.push(to);
      }
    }
    // The Blossom Terraces open with their last PR (docs/plains/plans/new-area.md): until then no gate may lead there.
    expect([...seen].sort()).toEqual(PLAINS_MAPS.filter((map) => !isDungeonPlace(map) && !map.startsWith("terraces")).sort());
    for (const map of PLAINS_MAPS)
      for (const portal of PLAINS[map].portals) if (PLAINS_MAPS.includes(portal.to as PlainsMap)) expect(PLAINS[portal.to as PlainsMap].portals.some((p) => p.to === map), `${map} -> ${portal.to}`).toBe(true);
  });
});

describe("The Outpost's bonfire heals like the Garden's fountain (Daniel, 11 Dec: \"make the bonfire like the fountain in the garden and going near it allows you to be healed\")", () => {
  test("one list of healing spots: the fountain in the Garden and the bonfire in The Outpost, with the fountain's reach", () => {
    expect(HEALING_SPOTS).toEqual([
      { place: WORLD_PLACE, ...FOUNTAIN, reach: FOUNTAIN_REACH },
      { place: "outpost", ...BONFIRE, reach: FOUNTAIN_REACH },
      { place: "cavecamp", ...CAMPFIRE, reach: FOUNTAIN_REACH },
    ]);
    expect(healingSpotAt("outpost", BONFIRE)?.place).toBe("outpost");
    expect(healingSpotAt("outpost", { x: BONFIRE.x + FOUNTAIN_REACH + 0.01, z: BONFIRE.z })).toBeNull();
    expect(healingSpotAt("desert1", BONFIRE)).toBeNull();
    // The Garden's rule is unchanged, and the bonfire isn't a fountain there.
    expect(byFountain(WORLD_PLACE, FOUNTAIN)).toBe(true);
    expect(byFountain("outpost", BONFIRE)).toBe(false);
  });

  test("the bonfire is clear of the gates, the start and Daniel Kim, so resting there gets in nobody's way", () => {
    for (const gate of GATE_SPOTS) expect(Math.hypot(gate.x - BONFIRE.x, gate.z - BONFIRE.z)).toBeGreaterThan(FOUNTAIN_REACH + 0.8);
    expect(healingSpotAt("outpost", PLAINS.outpost.start)).toBeNull();
    expect(healingSpotAt("outpost", DANIEL_KIM)).toBeNull();
  });

  test("standing at it heals the fountain's amount every FOUNTAIN_EVERY_MS from arriving, up to full", () => {
    const most = maxHp(LEVEL);
    const per = healPerTick(most);
    const field = fieldAt("outpost", { x: BONFIRE.x + 1, z: BONFIRE.z }, most - 2 * per - 3);
    expect(heals(stepTo(field, START + FOUNTAIN_EVERY_MS - STEP_MS))).toEqual([]);
    const first = heals(stepTo(field, START + FOUNTAIN_EVERY_MS + STEP_MS));
    expect(first).toEqual([{ kind: "heal", fighter: "me", by: "me", healed: per, rest: true }]);
    expect(field.fighters.me.hp).toBe(most - per - 3);
    stepTo(field, START + 2 * FOUNTAIN_EVERY_MS + STEP_MS);
    expect(field.fighters.me.hp).toBe(most - 3);
    const last = heals(stepTo(field, START + 3 * FOUNTAIN_EVERY_MS + STEP_MS));
    expect(last.map((e) => e.healed)).toEqual([3]);
    expect(field.fighters.me.hp).toBe(most);
    expect(heals(stepTo(field, START + 6 * FOUNTAIN_EVERY_MS))).toEqual([]);
  });

  test("out of its reach, or anywhere else, nothing heals; stepping away restarts the count", () => {
    const most = maxHp(LEVEL);
    const away = fieldAt("outpost", { x: BONFIRE.x + FOUNTAIN_REACH + 0.5, z: BONFIRE.z }, most - 50);
    expect(heals(stepTo(away, START + 3 * FOUNTAIN_EVERY_MS))).toEqual([]);
    const elsewhere = fieldAt("highlands3", BONFIRE, most - 50);
    expect(heals(stepTo(elsewhere, START + 3 * FOUNTAIN_EVERY_MS))).toEqual([]);

    const field = fieldAt("outpost", BONFIRE, most - 50);
    stepTo(field, START + FOUNTAIN_EVERY_MS - 1000);
    field.fighters.me.x = BONFIRE.x + FOUNTAIN_REACH + 1;
    stepTo(field, START + FOUNTAIN_EVERY_MS - 500);
    field.fighters.me.x = BONFIRE.x;
    expect(heals(stepTo(field, START + 2 * FOUNTAIN_EVERY_MS - 1000))).toEqual([]);
    expect(heals(stepTo(field, START + 2 * FOUNTAIN_EVERY_MS))).toHaveLength(1);
  });

  test("a fighter whose phone has gone quiet still heals; the dead don't", () => {
    const most = maxHp(LEVEL);
    const quiet = fieldAt("outpost", BONFIRE, most - 50);
    quiet.fighters.me.away = true;
    expect(heals(stepTo(quiet, START + FOUNTAIN_EVERY_MS + STEP_MS))).toHaveLength(1);
    const dead = fieldAt("outpost", BONFIRE, 1);
    dead.fighters.me.dead = true;
    expect(heals(stepTo(dead, START + 2 * FOUNTAIN_EVERY_MS))).toEqual([]);
  });
});
