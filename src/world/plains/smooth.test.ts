import { describe, expect, test } from "vitest";
import { HIT_KNOCKBACK, KNOCK_MS } from "../../../shared/plains";
import type { SeenMonster } from "../../../shared/plainsRoom";
import { AHEAD_MAX_MS, CONFIRM_MS, hitSpent, keepSnapshot, landHit, sampleAt, serverAhead, withHits, type Snapshot } from "./smooth";

const snail = (id: number, x: number, z = 0): SeenMonster => ({ id, kind: "green-snail", x, z, heading: 0, moving: true, hp: 30, hitAt: 0, bornAt: 0 });
const snap = (at: number, monsters: SeenMonster[]): Snapshot => ({ at, fighters: [], monsters });
const monsters = (s: Snapshot) => s.monsters;

describe("drawing the room between its updates", () => {
  const buffer = [snap(1000, [snail(1, 0)]), snap(1100, [snail(1, 1)]), snap(1200, [snail(1, 2)])];

  test("a time between two updates blends their positions", () => {
    expect(sampleAt(buffer, monsters, 1050)[0].x).toBeCloseTo(0.5);
    expect(sampleAt(buffer, monsters, 1175)[0].x).toBeCloseTo(1.75);
  });

  test("past the newest update it carries on briefly, then holds", () => {
    expect(sampleAt(buffer, monsters, 1250)[0].x).toBeCloseTo(2.5);
    expect(sampleAt(buffer, monsters, 1200 + AHEAD_MAX_MS * 5)[0].x).toBeCloseTo(2 + AHEAD_MAX_MS / 100);
  });

  test("before the oldest update, or with one update, it shows what it has", () => {
    expect(sampleAt(buffer, monsters, 900)[0].x).toBe(0);
    expect(sampleAt([buffer[0]], monsters, 1500)[0].x).toBe(0);
    expect(sampleAt([], monsters, 1500)).toEqual([]);
  });

  test("a monster that jumps far, or is new, isn't slid there", () => {
    const jumped = [snap(1000, [snail(1, 0)]), snap(1100, [snail(1, 5), snail(2, 3)])];
    expect(sampleAt(jumped, monsters, 1050).map((m) => m.x)).toEqual([5, 3]);
  });

  test("old and out-of-order updates are dropped", () => {
    const kept = keepSnapshot(keepSnapshot(keepSnapshot([], snap(1000, [])), snap(2100, [])), snap(2000, []));
    expect(kept.map((s) => s.at)).toEqual([2000]);
  });

  test("the room's clock follows the quickest update and slowly lets go", () => {
    expect(serverAhead(null, 50)).toBe(50);
    expect(serverAhead(50, 80)).toBe(80);
    expect(serverAhead(80, 20)).toBe(79);
  });
});

describe("hits shown before the room confirms them", () => {
  const me = { x: 0, z: 0, heading: 0 };

  test("the snail flashes and is pushed away at once", () => {
    const hit = landHit(me, { x: 1, z: 0 }, 5000);
    const [shown] = withHits([snail(1, 1)], new Map([[1, hit]]), 5000 + KNOCK_MS);
    expect(shown.x).toBeCloseTo(1 + HIT_KNOCKBACK);
    expect(shown.hitAt).toBe(5000);
  });

  test("once confirmed, the push hands over to the room's own", () => {
    const hit = { ...landHit(me, { x: 1, z: 0 }, 5000), confirmedAt: 5100 };
    expect(hitSpent(hit, 5100)).toBe(false);
    expect(hitSpent(hit, 6000)).toBe(true);
  });

  test("a hit the room never confirms is quietly undone", () => {
    const hit = landHit(me, { x: 1, z: 0 }, 5000);
    const [late] = withHits([snail(1, 1)], new Map([[1, hit]]), 5000 + CONFIRM_MS + 50);
    expect(late.hitAt).toBe(0);
    expect(late.x).toBeLessThan(1 + HIT_KNOCKBACK);
    expect(hitSpent(hit, 5000 + CONFIRM_MS + 1000)).toBe(true);
  });

  test("a snail on top of you is pushed the way you face", () => {
    const hit = landHit({ x: 0, z: 0, heading: Math.PI / 2 }, { x: 0, z: 0 }, 0);
    expect(hit.dx).toBeCloseTo(1);
    expect(hit.dz).toBeCloseTo(0);
  });
});
