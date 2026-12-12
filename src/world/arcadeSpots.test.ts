import { describe, expect, test } from "vitest";
import { arrivalSpot, clampTarget, clearSpot, coversPadLabel, distance, halfWidthAt, inWater, OBSTACLES, PLACES, PORTAL_RADIUS, PORTALS, spawnFor, WALK_BOUNDS } from "../../shared/world";
import { ARCADE_SPOT_COUNT, ARCADE_SPOTS, arcadeSpot, arcadeSpotAt, arcadeSpotFor, arcadeSpotToMove, faceArcade, freeArcadeSpot, type ArcadeClaim } from "./arcadeSpots";

const every = Array.from({ length: ARCADE_SPOT_COUNT }, (_, n) => arcadeSpot(n));
const ARCADE = OBSTACLES.find((o) => o.id === "arcade")!;
const claim = (id: string, n: number, at = 0): ArcadeClaim => ({ id, ...arcadeSpot(n), at });

describe("the arcade's spots", () => {
  test("six of them, and room for a whole room going round", () => {
    expect(ARCADE_SPOTS).toHaveLength(6);
    expect(ARCADE_SPOT_COUNT).toBeGreaterThanOrEqual(20);
  });

  test("each is somewhere you can stand: in the courtyard, clear of everything, out of the pond and off the pads", () => {
    for (const spot of every) {
      expect(clampTarget(spot.x, spot.z, "garden")).toEqual(spot);
      expect(spot.z).toBeLessThanOrEqual(WALK_BOUNDS.maxZ);
      expect(Math.abs(spot.x)).toBeLessThanOrEqual(halfWidthAt(spot.z));
      expect(inWater("garden", spot)).toBe(false);
      for (const pad of PORTALS.garden) expect(Math.hypot(pad.x - spot.x, pad.z - spot.z)).toBeGreaterThan(PORTAL_RADIUS);
    }
  });

  test("the first is where everyone used to stand", () => {
    const old = clampTarget(ARCADE.x + 0.9, ARCADE.z + 0.9, "garden");
    expect(Math.hypot(old.x - arcadeSpot(0).x, old.z - arcadeSpot(0).z)).toBeLessThan(0.1);
  });

  test("the first time round, each is a body's width from the rest, on the cabinet's right", () => {
    for (const [i, a] of ARCADE_SPOTS.entries()) {
      expect(a.x).toBeGreaterThan(ARCADE.x + ARCADE.rx);
      for (const b of ARCADE_SPOTS.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(1.25);
    }
  });

  test("no two spots, all the way round, are the same", () => {
    for (const [i, a] of every.entries()) for (const b of every.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.4);
  });

  test("past the last, it goes round again: the same spot, behind and to the right", () => {
    const first = arcadeSpot(0);
    const again = arcadeSpot(ARCADE_SPOTS.length);
    expect(again.x).toBeGreaterThan(first.x);
    expect(again.z).toBeLessThan(first.z);
    expect(arcadeSpot(ARCADE_SPOT_COUNT)).toEqual(first);
  });

  test("someone on a spot, or headed to one, is on it; anywhere else is none", () => {
    expect(arcadeSpotAt(arcadeSpot(3))).toBe(3);
    expect(arcadeSpotAt({ x: arcadeSpot(3).x + 0.05, z: arcadeSpot(3).z })).toBe(3);
    expect(arcadeSpotAt(arcadeSpot(9))).toBe(9);
    expect(arcadeSpotAt({ x: 0, z: 0 })).toBeNull();
  });

  test("everyone at the arcade faces the cabinet", () => {
    const right = faceArcade({ x: ARCADE.x + 2, z: ARCADE.z });
    expect(Math.sin(right)).toBeCloseTo(-1);
  });
});

describe("picking a spot", () => {
  test("the first free one, from the cabinet out", () => {
    expect(freeArcadeSpot([])).toBe(0);
    expect(freeArcadeSpot([arcadeSpot(0)])).toBe(1);
    expect(freeArcadeSpot([arcadeSpot(0), arcadeSpot(1), { x: 0, z: 0 }])).toBe(2);
  });

  test("a spot someone left is the next one taken, and nobody else moves into it", () => {
    expect(freeArcadeSpot([arcadeSpot(0), arcadeSpot(2), arcadeSpot(3)])).toBe(1);
  });

  test("with every spot of the first time round taken, the next goes round again", () => {
    const full = ARCADE_SPOTS.map((_, n) => arcadeSpot(n));
    expect(freeArcadeSpot(full)).toBe(ARCADE_SPOTS.length);
    expect(arcadeSpotFor(null, full)).toEqual(arcadeSpot(ARCADE_SPOTS.length));
  });

  test("already on a spot, or headed to one, you keep it", () => {
    expect(arcadeSpotFor(arcadeSpot(4), [arcadeSpot(0)])).toEqual(arcadeSpot(4));
    expect(arcadeSpotFor({ x: 0, z: 0 }, [arcadeSpot(0)])).toEqual(arcadeSpot(1));
  });

  test("someone arriving or leaving moves nobody", () => {
    // Your spot comes from where you're headed, whoever else comes and goes.
    const mine = arcadeSpot(3);
    expect(arcadeSpotFor(mine, [])).toEqual(mine);
    expect(arcadeSpotFor(mine, [arcadeSpot(0), arcadeSpot(1), arcadeSpot(2), arcadeSpot(4)])).toEqual(mine);
  });
});

describe("arriving in the Garden, then opening the arcade", () => {
  // Every spot a first visit can start on (spawnFor spreads people over a
  // small grid by who they are), and every way in from another place.
  const spawns = [...new Map(Array.from({ length: 5000 }, (_, i) => spawnFor(`person${i}@example.com`)).map((s) => [`${s.x.toFixed(2)},${s.z.toFixed(2)}`, s])).values()];
  const starts = [...spawns, ...PLACES.filter((p) => p !== "garden").map((p) => arrivalSpot(p, "garden"))];
  // As the server lands them: alone, or with someone already standing there.
  const land = (start: { x: number; z: number }, taken: { x: number; z: number }[]) => clearSpot("garden", start, { taken, labels: !coversPadLabel("garden", start) });
  const arrivals = starts.flatMap((start) => {
    const alone = land(start, []);
    return [alone, land(start, [alone])];
  });

  test("some arrival spots are right beside an overflow spot, so this is worth testing", () => {
    expect(spawns).toHaveLength(21 * 9);
    expect(arrivals.filter((at) => arcadeSpotAt(at) !== null).length).toBeGreaterThan(0);
  });

  test("from every one of them, you're sent to the first free spot, never left where you arrived", () => {
    expect(arrivals.filter((at) => distance(arcadeSpotFor(at, []), arcadeSpot(0)) > 0)).toEqual([]);
  });

  test("someone who walked to a spot, overflow ones too, stays on it", () => {
    for (const spot of every) expect(arcadeSpotFor(clampTarget(spot.x, spot.z, "garden"), [arcadeSpot(0)])).toEqual(spot);
  });
});

describe("two people on one spot", () => {
  const NOW = 100_000;

  test("alone on yours, or not at the arcade, you stay", () => {
    expect(arcadeSpotToMove(claim("b", 2, NOW), [claim("a", 1, NOW)], NOW)).toBeNull();
    expect(arcadeSpotToMove({ id: "b", x: 0, z: 0, at: NOW }, [claim("a", 1, NOW)], NOW)).toBeNull();
  });

  test("someone settled there keeps it; you, just come, take the first free one", () => {
    expect(arcadeSpotToMove(claim("a", 1, NOW), [claim("z", 1, NOW - 10_000), claim("y", 0, NOW - 10_000)], NOW)).toBe(2);
  });

  test("you, settled there, keep it over someone just come, whatever your ids", () => {
    expect(arcadeSpotToMove(claim("z", 1, NOW - 10_000), [claim("a", 1, NOW)], NOW)).toBeNull();
  });

  test("two who came together: the lower id keeps it, whichever phone works it out", () => {
    expect(arcadeSpotToMove(claim("a", 1, NOW), [claim("b", 1, NOW - 200)], NOW)).toBeNull();
    expect(arcadeSpotToMove(claim("b", 1, NOW - 200), [claim("a", 1, NOW)], NOW)).toBe(0);
  });

  test("two moving off taken spots at once go to different free ones", () => {
    const others = [claim("a", 0, NOW - 10_000), claim("b", 1, NOW - 10_000), claim("c", 0, NOW), claim("d", 1, NOW)];
    const c = arcadeSpotToMove(claim("c", 0, NOW), others, NOW);
    const d = arcadeSpotToMove(claim("d", 1, NOW), others, NOW);
    expect(c).toBe(2);
    expect(d).toBe(3);
  });

  test("a free spot is one nobody has picked, not only one nobody keeps", () => {
    // e picked 1 but is worked out after c (by id), so 1 isn't kept yet when
    // c moves off 0: c still skips it, for 2.
    const others = [claim("a", 0, NOW - 10_000), claim("e", 1, NOW)];
    expect(arcadeSpotToMove(claim("c", 0, NOW), others, NOW)).toBe(2);
    expect(arcadeSpotToMove(claim("e", 1, NOW), [claim("a", 0, NOW - 10_000), claim("c", 0, NOW)], NOW)).toBeNull();
  });
});
