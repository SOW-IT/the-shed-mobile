import { describe, expect, it } from "vitest";
import { backTaken, DEALT, dealPackets, dealtSoFar, frontSpot, frontTaken, stackBox, stackOffset, WALL_TILES, wallStacks } from "./wall";

const sum = (stacks: { left: number }[]) => stacks.reduce((n, s) => n + s.left, 0);

describe("the wall's stacks", () => {
  it("starts as 68 stacks of two, every tile there", () => {
    const stacks = wallStacks({ dealer: 0, breakAt: 7, front: 0, back: 0 });
    expect(stacks).toHaveLength(68);
    expect(stacks.every((s) => s.left === 2)).toBe(true);
    expect(new Set(stacks.map((s) => s.key)).size).toBe(68);
    expect(sum(stacks)).toBe(WALL_TILES);
  });

  it("empties from the break onwards as the hand is dealt", () => {
    const stacks = wallStacks({ dealer: 0, breakAt: 7, front: DEALT, back: 0 });
    expect(sum(stacks)).toBe(WALL_TILES - DEALT);
    expect(stacks.slice(0, 26).every((s) => s.left === 0)).toBe(true);
    expect(stacks[26].left).toBe(1);
    expect(stacks.slice(27).every((s) => s.left === 2)).toBe(true);
  });

  it("takes a kong's replacement from the other side of the break", () => {
    const stacks = wallStacks({ dealer: 0, breakAt: 7, front: 0, back: 3 });
    expect(sum(stacks)).toBe(WALL_TILES - 3);
    expect(stacks.at(-1)?.left).toBe(0);
    expect(stacks.at(-2)?.left).toBe(1);
  });

  it("breaks the wall past the end of a side when the dice say 17 or 18", () => {
    // 17 from the dealer (seat 0) counts to the dealer's own side, and 17 stacks along it is the next side's start.
    expect(frontSpot({ dealer: 0, breakAt: 17, n: 0 })).toEqual({ side: 1, along: 0 });
    // 18 counts to seat 1's side, and 18 along it is one into seat 2's.
    expect(frontSpot({ dealer: 0, breakAt: 18, n: 0 })).toEqual({ side: 2, along: 1 });
    // Below 17 nothing changes: 9 from the dealer is seat 0's side, 9 along.
    expect(frontSpot({ dealer: 0, breakAt: 9, n: 0 })).toEqual({ side: 0, along: 9 });
  });

  it("counts what has gone from the front and from the back", () => {
    expect(frontTaken(83, 0)).toBe(53);
    expect(frontTaken(80, 1)).toBe(55);
    expect(backTaken(2)).toBe(2);
    expect(frontTaken(136, 5)).toBe(0);
  });

  it("draws the next tile off the stack the live wall starts at, two to a stack", () => {
    const first = wallStacks({ dealer: 0, breakAt: 7, front: 0, back: 0 })[0];
    const second = wallStacks({ dealer: 0, breakAt: 7, front: 0, back: 0 })[1];
    const spot = (n: number) => frontSpot({ dealer: 0, breakAt: 7, n });
    expect(spot(0)).toEqual({ side: first.side, along: first.along });
    expect(spot(1)).toEqual(spot(0));
    expect(spot(2)).toEqual({ side: second.side, along: second.along });
  });
});

describe("where a stack is drawn", () => {
  it("keeps every stack inside the wall's square, from any seat", () => {
    for (let viewer = 0; viewer < 4; viewer++) {
      for (let side = 0; side < 4; side++) {
        for (let along = 0; along < 17; along++) {
          const box = stackBox({ side, along }, viewer, 60);
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.y).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(60.001);
          expect(box.y + box.height).toBeLessThanOrEqual(60.001);
        }
      }
    }
  });

  it("puts your side along the bottom and the one across along the top", () => {
    for (let viewer = 0; viewer < 4; viewer++) {
      const mine = stackBox({ side: viewer, along: 5 }, viewer, 60);
      const across = stackBox({ side: (viewer + 2) % 4, along: 5 }, viewer, 60);
      expect(mine.y + mine.height).toBeCloseTo(60);
      expect(across.y).toBe(0);
      expect(stackOffset({ side: viewer, along: 5 }, viewer, 60).y).toBeGreaterThan(0);
      expect(stackOffset({ side: (viewer + 2) % 4, along: 5 }, viewer, 60).y).toBeLessThan(0);
    }
  });
});

describe("the deal", () => {
  it("goes out in fours from the dealer round, then ones, then the dealer's extra", () => {
    const packets = dealPackets(1);
    expect(packets).toHaveLength(17);
    expect(packets.reduce((n, p) => n + p.tiles, 0)).toBe(DEALT);
    expect(packets[0].seat).toBe(1);
    expect(packets.at(-1)?.seat).toBe(1);
    packets.forEach((p, i) => {
      if (i > 0) expect(p.at).toBeGreaterThan(packets[i - 1].at);
      expect(p.at).toBeLessThan(1);
      expect(p.first).toBe(packets.slice(0, i).reduce((n, q) => n + q.tiles, 0));
    });
  });

  it("empties the wall steadily from none to the whole deal", () => {
    expect(dealtSoFar(0, 0)).toBe(0);
    expect(dealtSoFar(0, 1)).toBe(DEALT);
    let last = 0;
    for (let i = 0; i <= 100; i++) {
      const now = dealtSoFar(0, i / 100);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
    expect(dealtSoFar(0, 0.5)).toBeGreaterThanOrEqual(20);
    expect(dealtSoFar(0, 0.5)).toBeLessThanOrEqual(36);
  });
});
