import { afterEach, describe, expect, test, vi } from "vitest";
import { lineUp, targetOf } from "./plainsLineUp.mjs";
import { plainsGround } from "./plainsWalkToGate.mjs";

describe("lineUp's target, in The Ruins 2's four rooms", () => {
  // From the south-east room, (1, 0.5) is nearer but across the crossed wall's middle; (8, 5) is in the same room.
  const me = { x: 3, z: 5 };
  const behind = { x: 1, z: 0.5 };
  const open = { x: 8, z: 5 };

  test("passes over a nearer monster across the wall for one in the same room", async () => {
    const ground = await plainsGround();
    expect(Math.hypot(behind.x - me.x, behind.z - me.z)).toBeLessThan(Math.hypot(open.x - me.x, open.z - me.z));
    expect(targetOf(ground, "ruins2", me, [behind, open])).toBe(open);
  });

  test("none when every monster is behind a wall", async () => {
    expect(targetOf(await plainsGround(), "ruins2", me, [behind])).toBeNull();
  });

  test("on a map with no walls, the nearest", async () => {
    expect(targetOf(await plainsGround(), "plains1", me, [behind, open])).toBe(behind);
  });
});

describe("lineUp's `still`, for a check that must not be hurt by a throw already in the air", () => {
  afterEach(() => vi.unstubAllGlobals());

  const pageWhereAMoveEndsAt = (endsAt) => {
    const seen = { me: { x: 3, z: 5, heading: Math.PI / 2 }, now: 10_000, monsters: [] };
    const look = () => void (seen.monsters = [{ id: 1, x: 5.2, z: 4.75, bornAt: 0, inMove: seen.now < endsAt }]);
    look();
    vi.stubGlobal("window", { seen });
    const waitForFunction = async (ready, given) => {
      while (!ready(given)) {
        seen.now += 50;
        look();
      }
    };
    const down = async (key) => void (seen.me.z += key === "ArrowUp" ? -0.25 : key === "ArrowDown" ? 0.25 : 0);
    return { seen, page: { evaluate: async (fn, given) => fn(given), waitForFunction, waitForTimeout: async () => {}, keyboard: { down, up: async () => {} } } };
  };
  const asked = { side: 0.35, ahead: { min: 2.1, max: 2.45 }, spawnMs: 1000 };

  test("waits, lined up, until the monster's move is over", async () => {
    const { seen, page } = pageWhereAMoveEndsAt(12_000);
    expect(await lineUp(page, "plains1", { ...asked, still: true })).toBe("ArrowRight");
    expect(seen.now).toBeGreaterThanOrEqual(12_000);
  });

  test("without it, a monster mid-move is lined up on as before", async () => {
    const { seen, page } = pageWhereAMoveEndsAt(12_000);
    expect(await lineUp(page, "plains1", asked)).toBe("ArrowRight");
    expect(seen.now).toBeLessThan(12_000);
  });
});
