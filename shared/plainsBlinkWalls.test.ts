// The Mage's blinks over walls (Daniel, 23 Dec 2026: "allow magicians to teleport over the walls if they are able to
// [step] in the areas"): where they land, the walls that stay shut, and what chases them after.
import { describe, expect, test } from "vitest";
import { DUNGEON_PLACES, isDungeonPlace } from "./world";
import { addFighter, advance, askCast, BLINK_PAST, blinkEnd, edgesOf, inBounds, isDungeon, MONSTERS, moveTo, newField, newFighter, PLAINS, PLAINS_MAPS, pushEnd, spot2, STEP_MS, teleportEnd, TOUCH_RANGE, treesOf, wallsStopBlinks, type FieldEvent, type Monster, type MonsterKind, type PlainsMap, type Push } from "./plains";
import { isBlocked } from "./plainsGround";
import { onWalledRuins } from "../test/walledRuins";
import { isBlinkSkill, jobDistance, JOB_SKILL_IDS, JOB_SKILL_TABLE, upgradeFrom, type JobSkillId, type LearnedJobSkills } from "./plainsJobs";

const T0 = 1_000_000;
type Spot = { x: number; z: number };
const BLINKS = JOB_SKILL_IDS.filter(isBlinkSkill);
const FURTHEST = Math.max(...BLINKS.map((id) => jobDistance(id, 5)));
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const going = (angle: number, left: number): Push => ({ x: Math.sin(angle), z: Math.cos(angle), speed: left / 0.05, left, wait: 0 });
const EAST = Math.PI / 2;

/** mulberry32: the same spots every run. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const spotOn = (map: PlainsMap, random: () => number): Spot => {
  const { minX, maxX, minZ, maxZ } = edgesOf(map);
  return inBounds({ x: minX + random() * (maxX - minX), z: minZ + random() * (maxZ - minZ) }, map);
};

/** Ground reached on foot from where you start, found by flooding a grid: nothing of the route finder the blink asks. */
const CELL = 0.25;
const footing = (map: PlainsMap) => {
  const { minX, minZ, maxX, maxZ } = edgesOf(map);
  const wide = Math.floor((maxX - minX) / CELL) + 1;
  const deep = Math.floor((maxZ - minZ) / CELL) + 1;
  const at = (i: number, j: number) => ({ x: minX + i * CELL, z: minZ + j * CELL });
  const cell = (p: Spot) => [Math.round((p.x - minX) / CELL), Math.round((p.z - minZ) / CELL)] as const;
  const walked = new Set<number>();
  const queue = [cell(PLAINS[map].start)];
  for (let next = queue.pop(); next; next = queue.pop()) {
    const [i, j] = next;
    if (i < 0 || j < 0 || i >= wide || j >= deep || walked.has(j * wide + i) || isBlocked(PLAINS[map].layout, at(i, j))) continue;
    walked.add(j * wide + i);
    queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  /** Within a cell of ground you can walk to. */
  return (p: Spot) => {
    const [i, j] = cell(p);
    return [-1, 0, 1].some((di) => [-1, 0, 1].some((dj) => walked.has((j + dj) * wide + i + di)));
  };
};

const learned = (skill: JobSkillId): LearnedJobSkills => {
  const parent = upgradeFrom(skill);
  return parent === undefined ? [{ id: skill, level: 5 }] : [...learned(parent), { id: skill, level: 5 }];
};
const mageOn = (map: PlainsMap, at: Spot, skill: JobSkillId = "blink") => {
  const field = newField(map, T0, 11);
  addFighter(field, newFighter("me", { level: 80, exp: 0 }, at, T0, undefined, {}, [], "mage", learned(skill)));
  field.monsters = [];
  field.respawns = Array.from({ length: 40 }, () => Infinity);
  field.bossAt = null;
  return field;
};
const chaser = (kind: MonsterKind, at: Spot): Monster => ({ id: 100, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 10_000_000, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: { me: 1 }, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity });

// The Ruins 1's wall: 1.5 units thick, x -1 to 0.5, from the fence down to z -2.5.
const GATEHOUSE_WALL = { west: -1, east: 0.5, z: -5 };

describe("where a blink lands", () => {
  onWalledRuins();

  test("over a wall: its full distance, when that is open ground", () => {
    const from = { x: -2, z: GATEHOUSE_WALL.z };
    expect(gap(blinkEnd(from, going(EAST, 3.4), "ruins1"), { x: 1.4, z: from.z })).toBeLessThan(1e-9);
    expect(pushEnd(from, going(EAST, 3.4), "ruins1").x).toBeCloseTo(GATEHOUSE_WALL.west, 9);
  });

  test("inside a wall: just past its far side when that is within reach, a little off it", () => {
    const landed = blinkEnd({ x: -2.7, z: GATEHOUSE_WALL.z }, going(EAST, 2.8), "ruins1");
    expect(landed.x).toBeGreaterThanOrEqual(GATEHOUSE_WALL.east + 0.1 - 1e-9);
    expect(landed.x).toBeLessThan(GATEHOUSE_WALL.east + 0.2);
  });

  test("just past a wall with no room to stand clear of it: only where an older app, which drew you at the near side, will jump there", () => {
    // Its slack is 1.5 units, the wall's own width: on the far border it would ease into the wall for good.
    const from = { x: -2, z: GATEHOUSE_WALL.z };
    expect(blinkEnd(from, going(EAST, 1.9 + 1e-9), "ruins1").x).toBeCloseTo(GATEHOUSE_WALL.west, 9);
    expect(blinkEnd(from, going(EAST, 1.95), "ruins1").x).toBeCloseTo(0.55, 9);
  });

  test("inside a wall whose far side is out of reach: the near side, as before", () => {
    const from = { x: -3.5, z: GATEHOUSE_WALL.z };
    const push = going(EAST, GATEHOUSE_WALL.east - from.x - BLINK_PAST - 0.1);
    expect(blinkEnd(from, push, "ruins1")).toEqual(pushEnd(from, push, "ruins1"));
    expect(blinkEnd(from, push, "ruins1").x).toBeCloseTo(GATEHOUSE_WALL.west, 9);
  });

  test("over one wall and into a second: the ground between them, as far along as there is", () => {
    const { layout } = PLAINS.ruins1;
    // A second wall 1.5 east of the first, too thick to come out of.
    PLAINS.ruins1.layout = { ...layout, blocks: [...layout.blocks, { shape: "box", minX: 2, maxX: 6, minZ: -8, maxZ: -2.5 }] };
    try {
      const landed = blinkEnd({ x: -1.2, z: GATEHOUSE_WALL.z }, going(EAST, FURTHEST), "ruins1");
      expect(landed.x).toBeLessThanOrEqual(1.9 + 1e-9);
      expect(landed.x).toBeGreaterThan(1.8);
    } finally {
      PLAINS.ruins1.layout = layout;
    }
  });

  test("a wall too thick to cross, the crag in The Highlands 2's north-west, keeps you in front of it", () => {
    const from = { x: -12.5, z: -4 };
    const landed = blinkEnd(from, going(-EAST, FURTHEST), "highlands2");
    expect(landed.x).toBeCloseTo(pushEnd(from, going(-EAST, FURTHEST), "highlands2").x, 1);
    expect(landed.x).toBeGreaterThan(-15);
  });

  test("a corner: over it when the far side is open, though a push slides along it", () => {
    // The end of The Ruins 1's wall, cut across on the slant.
    const from = { x: -1.5, z: -4 };
    const push = going(Math.PI / 4, 3.4);
    const straight = { x: from.x + push.x * 3.4, z: from.z + push.z * 3.4 };
    expect(gap(blinkEnd(from, push, "ruins1"), straight)).toBeLessThan(1e-9);
    expect(gap(pushEnd(from, push, "ruins1"), straight)).toBeGreaterThan(0.1);
  });

  test("over water: the end of The Plains 2's pond", () => {
    const from = { x: -1.8, z: 0.2 };
    const landed = blinkEnd(from, going(Math.PI / 4, 3.4), "plains2");
    expect(isBlocked(PLAINS.plains2.layout, { x: 0, z: 2 })).toBe(true);
    expect(gap(landed, from)).toBeGreaterThan(2.5);
  });

  test("with nothing between, exactly as before, trees and all", () => {
    for (const tree of treesOf("plains1")) {
      const from = { x: tree.x - 1, z: tree.z };
      const push = going(EAST, 1.2);
      expect(blinkEnd(from, push, "plains1")).toEqual(moveTo(from, { x: from.x + 1.2, z: from.z }, "plains1"));
    }
  });

  test("the map's edge: never past it, nor into the rock that runs along it", () => {
    const { minX, maxX, minZ, maxZ } = edgesOf("ruins1");
    expect(blinkEnd({ x: maxX - 1, z: 5 }, going(EAST, FURTHEST), "ruins1").x).toBe(maxX);
    expect(blinkEnd({ x: minX + 1, z: 5 }, going(-EAST, FURTHEST), "ruins1").x).toBe(minX);
    expect(blinkEnd({ x: -6, z: minZ + 1 }, going(Math.PI, FURTHEST), "ruins1").z).toBe(minZ);
    expect(blinkEnd({ x: -6, z: maxZ - 1 }, going(0, FURTHEST), "ruins1").z).toBe(maxZ);
    const hollow = { x: -6.5, z: 9 };
    expect(blinkEnd(hollow, going(-EAST, FURTHEST), "plains3")).toEqual(pushEnd(hollow, going(-EAST, FURTHEST), "plains3"));
    expect(gap(blinkEnd(hollow, going(-EAST, FURTHEST), "plains3"), hollow)).toBeLessThan(1.5);
  });

  test("a pocket sealed off by its walls is never landed in", () => {
    const { layout } = PLAINS.ruins1;
    // A ring of rock on the open east court, 2 by 2 inside.
    const ring = ([[4, 7, 0, 0.5], [4, 7, 2.5, 3], [4, 4.5, 0, 3], [6.5, 7, 0, 3]] as const).map(([minX, maxX, minZ, maxZ]) => ({ shape: "box" as const, minX, maxX, minZ, maxZ }));
    PLAINS.ruins1.layout = { ...layout, blocks: [...layout.blocks, ...ring] };
    try {
      const from = { x: 3.5, z: 1.5 };
      expect(blinkEnd(from, going(EAST, 2), "ruins1").x).toBeCloseTo(4, 9);
      expect(blinkEnd(from, going(EAST, 3.8), "ruins1").x).toBeCloseTo(7.3, 9);
    } finally {
      PLAINS.ruins1.layout = layout;
    }
  });
});

describe("every map", () => {
  test.each(PLAINS_MAPS.filter((map) => !isDungeon(map)))("%s: no sealed pocket, and random blinks land on open ground you can walk to, inside the map", (map) => {
    const onFoot = footing(map);
    const random = seeded(23);
    const { minX, maxX, minZ, maxZ } = edgesOf(map);
    for (let n = 0; n < 4000; n++) {
      const from = spotOn(map, random);
      expect(onFoot(from), `${map} has ground nobody can walk to at ${JSON.stringify(from)}`).toBe(true);
      const left = 2.5 + random() * (FURTHEST - 2.5);
      const push = going(random() * 2 * Math.PI, left);
      const landed = blinkEnd(from, push, map);
      const said = `${map}: ${JSON.stringify({ from, push, landed })}`;
      expect(gap(inBounds(landed, map), landed), said).toBeLessThan(1e-6);
      expect(landed.x >= minX && landed.x <= maxX && landed.z >= minZ && landed.z <= maxZ, said).toBe(true);
      expect(onFoot(landed), said).toBe(true);
      // Never further than its distance and the little past it, but for a step out of a trunk.
      expect(gap(from, landed), said).toBeLessThanOrEqual(left + BLINK_PAST + 0.9);
    }
  });
});

describe("the walls that stay shut", () => {
  test("those of the halls whose boss can't leave them: The Ruins 3, The Mountains 3, The Caverns 4, The Metro 4 and the party dungeons", () => {
    expect(PLAINS_MAPS.filter(wallsStopBlinks)).toEqual(expect.arrayContaining(["ruins3", "mountains3", "caverns4", "metro4", ...DUNGEON_PLACES]));
    expect(PLAINS_MAPS.filter(wallsStopBlinks)).toHaveLength(4 + DUNGEON_PLACES.length);
  });

  test.each(PLAINS_MAPS.filter(wallsStopBlinks))("%s: a blink goes nowhere there that a push doesn't", (map) => {
    const random = seeded(5);
    for (let n = 0; n < 2000; n++) {
      const from = spotOn(map, random);
      const push = going(random() * 2 * Math.PI, FURTHEST);
      expect(blinkEnd(from, push, map)).toEqual(pushEnd(from, push, map));
    }
  });

  test("The Mountains 3's ice horn and The Metro 4's fallen roof hold a Mage right against them", () => {
    const inThePass = { x: -8.4, z: -5 };
    expect(blinkEnd(inThePass, going(EAST, FURTHEST), "mountains3")).toEqual(pushEnd(inThePass, going(EAST, FURTHEST), "mountains3"));
    expect(blinkEnd(inThePass, going(EAST, FURTHEST), "mountains3").x).toBeLessThan(-7);
    const inTheConcourse = { x: 13, z: -4 };
    expect(blinkEnd(inTheConcourse, going(-EAST, FURTHEST), "metro4")).toEqual(pushEnd(inTheConcourse, going(-EAST, FURTHEST), "metro4"));
    expect(blinkEnd(inTheConcourse, going(-EAST, FURTHEST), "metro4").x).toBeGreaterThan(11);
  });
});

test("Blink's text names every map whose walls stop it", () => {
  for (const map of PLAINS_MAPS) expect(JOB_SKILL_TABLE.blink.blurb.includes(isDungeonPlace(map) ? "party dungeons" : PLAINS[map].title), map).toBe(wallsStopBlinks(map));
});

describe("in the room", () => {
  onWalledRuins();

  test.each(BLINKS)("%s crosses The Ruins 1's wall, and phones are told the spot it lands on", (skill) => {
    const from = { x: -1.5, z: GATEHOUSE_WALL.z };
    const field = mageOn("ruins1", from, skill);
    expect(askCast(field, "me", skill, "cast", { x: 1, z: 0 })).not.toBe(false);
    const cast = advance(field, field.now + STEP_MS).find((e): e is Extract<FieldEvent, { kind: "cast" }> => e.kind === "cast");
    const lands = teleportEnd(skill, from, going(EAST, jobDistance(skill, 5)), "ruins1");
    expect(field.fighters.me.x).toBeGreaterThan(GATEHOUSE_WALL.east);
    expect(gap(field.fighters.me, lands)).toBeLessThan(1e-9);
    expect(gap(cast?.to ?? from, lands)).toBeLessThan(0.01);
  });

  test("only the Mage: Backstab's teleport still stops at a wall", () => {
    const push = going(EAST, 3.4);
    for (const skill of ["backstab", "assassinate"] as const) expect(teleportEnd(skill, { x: -2, z: GATEHOUSE_WALL.z }, push, "ruins1").x).toBeCloseTo(GATEHOUSE_WALL.west, 9);
  });

  test("Backstab and Assassinate land where they did before blinks crossed walls, on every map", () => {
    const random = seeded(11);
    for (const map of PLAINS_MAPS)
      for (let n = 0; n < 300; n++) {
        const from = spotOn(map, random);
        const push = going(random() * 2 * Math.PI, 1 + random() * 4);
        for (const skill of ["backstab", "assassinate"] as const) expect(teleportEnd(skill, from, push, map), JSON.stringify({ map, from, push })).toEqual(pushEnd(from, push, map));
      }
  });
});

/**
 * A monster beside a Mage who blinks over a wall and stands still: it is never stuck. Within the time to walk the
 * longest way round it has either hurt the Mage or let them go.
 */
const FOLLOW_MS = 40_000;
const crossings = (map: PlainsMap, random: () => number, want: number) => {
  const found: { from: Spot; to: Spot }[] = [];
  for (let n = 0; n < 20_000 && found.length < want; n++) {
    const from = spotOn(map, random);
    const push = going(random() * 2 * Math.PI, FURTHEST);
    const to = blinkEnd(from, push, map);
    if (gap(to, pushEnd(from, push, map)) > 1) found.push({ from, to });
  }
  return found;
};
const OPEN = PLAINS_MAPS.filter((map) => !wallsStopBlinks(map) && PLAINS[map].layout.blocks.length > 0 && PLAINS[map].monsters.length > 0);
const followers = (map: PlainsMap) => [...new Set([...PLAINS[map].monsters, ...(PLAINS[map].boss ? [PLAINS[map].boss.kind] : [])])].filter((kind) => MONSTERS[kind].chaseSpeed > 0);

test("a hawk strafes prey pressed against a cliff as readily as any other", () => {
  const random = seeded(3);
  for (let n = 0; n < 2000; n++) {
    const prey = moveTo({ x: 8, z: -6 + random() * 4 }, { x: 3, z: -6 + random() * 4 }, "highlands2");
    const angle = 0.5 + random() * (Math.PI - 1);
    const hawk = { x: prey.x + Math.sin(angle) * 4, z: prey.z + Math.cos(angle) * 4 };
    if (gap(inBounds(hawk, "highlands2"), hawk) > 1e-6) continue;
    const field = mageOn("highlands2", prey);
    field.monsters = [{ ...chaser("hawk", hawk), aloftSince: T0 - 60_000, nextMoveAt: T0 }];
    advance(field, T0 + STEP_MS);
    expect(field.monsters[0].move, JSON.stringify({ prey, hawk })).toBeTruthy();
  }
});

describe("what chases a Mage over a wall", () => {
  test.each(OPEN)("%s: every monster gets round to them and hurts them, or gives up", (map) => {
    const spots = crossings(map, seeded(9), 12);
    for (const kind of followers(map)) {
      for (const { from, to } of spots) {
        const field = mageOn(map, to);
        field.monsters = [chaser(kind, from)];
        let done = false;
        for (let t = 0; t < FOLLOW_MS && !done; t += STEP_MS) {
          Object.assign(field.fighters.me, { x: to.x, z: to.z, hp: 1000, dead: false, push: null });
          const events = advance(field, field.now + STEP_MS);
          done = field.monsters[0].chasing === null || events.some((e) => e.kind === "hurt");
        }
        expect(done, `${kind} from ${JSON.stringify(spot2(from))} to ${JSON.stringify(spot2(to))}`).toBe(true);
      }
    }
  });

  const bosses = OPEN.flatMap((map) => (PLAINS[map].boss ? [{ map, boss: PLAINS[map].boss.kind }] : []));
  test.each(bosses)("$map: a blink over its rock wins no more than a walk round it, so its boss is never left behind a wall", ({ map, boss }) => {
    for (const { from, to } of crossings(map, seeded(31), 12)) {
      const field = mageOn(map, to);
      field.monsters = [{ ...chaser(boss, from), nextMoveAt: Infinity, nextStompAt: Infinity }];
      const m = field.monsters[0];
      const reachBy = (2 * gap(from, to) * 1000) / MONSTERS[boss].chaseSpeed + 1000;
      let there = false;
      for (let t = 0; t < reachBy && !there; t += STEP_MS) {
        Object.assign(field.fighters.me, { x: to.x, z: to.z, hp: 1000, dead: false, push: null });
        advance(field, field.now + STEP_MS);
        there = gap(m, to) < TOUCH_RANGE;
      }
      expect(there, `${boss} from ${JSON.stringify(spot2(from))} to ${JSON.stringify(spot2(to))}`).toBe(true);
    }
  });
});
