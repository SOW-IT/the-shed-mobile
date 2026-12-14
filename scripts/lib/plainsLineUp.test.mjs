import { describe, expect, test } from "vitest";
import { targetOf } from "./plainsLineUp.mjs";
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
