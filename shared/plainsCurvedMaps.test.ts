import { describe, expect, test } from "vitest";
import { inBounds, PLAINS, walkStep, type PlainsMap } from "./plains";
import { isBlocked } from "./plainsGround";

const CURVED = ["plains1", "plains2", "plains3", "forest1", "forest2", "forest3", "beach1", "beach2", "highlands1", "highlands2", "highlands3", "ruins1", "ruins2", "ruins3", "outpost", "mountains1", "mountains2", "mountains3", "desert1", "desert2", "desert3", "terraces1", "terraces2", "terraces3", "terraces4", "caverns1", "caverns2", "caverns3", "caverns4", "cavecamp", "metro1", "metro2", "metro3", "metro4", "cloudtop", "cloudtop2", "cloudtop3", "temple", "cellar", "quarry"] as const satisfies readonly PlainsMap[];
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const WAYS = Array.from({ length: 16 }, (_, i) => ({ x: Math.sin((i * Math.PI) / 8), z: Math.cos((i * Math.PI) / 8) }));

const spotsBy = (map: PlainsMap) => {
  const { edges } = PLAINS[map].layout;
  const spots: { x: number; z: number }[] = [];
  for (let x = edges.minX; x <= edges.maxX; x += 1.3) for (let z = edges.minZ; z <= edges.maxZ; z += 1.3) spots.push(inBounds({ x, z }, map));
  return spots;
};
const walk = (map: PlainsMap, from: { x: number; z: number }, way: { x: number; z: number }, seconds: number, step: number) => {
  let at = from;
  for (let t = 0; t < seconds - 1e-9; t += step) at = walkStep(at, way, step, map) ?? at;
  return at;
};

describe.each(CURVED)("walking on %s's curved ground", (map) => {
  const { layout } = PLAINS[map];

  test("held into any wall, the phone's small steps and the room's big ones end together, on open ground", () => {
    let worst = 0;
    for (const from of spotsBy(map))
      for (const way of WAYS) {
        const phone = walk(map, from, way, 1.2, 1 / 60);
        const room = walk(map, from, way, 1.2, 0.05);
        expect(isBlocked(layout, phone) || isBlocked(layout, room), JSON.stringify({ from, way })).toBe(false);
        worst = Math.max(worst, apart(phone, room));
      }
    expect(worst).toBeLessThan(0.75);
  });
});
