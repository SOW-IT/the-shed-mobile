import { expect, test } from "vitest";
import { artOf } from "../../../shared/plains";
import { BUTTERFLY_WING, butterfliesInSight, butterfliesOn, butterflyAt } from "./butterflies";
import { plainsCamera, sightAround, sightCell } from "./plainsCamera";

const ART = artOf("plains1");
const BUTTERFLIES = butterfliesOn(ART);

const SCREENS = [
  { width: 844, height: 390, bottomClear: 0 },
  { width: 1280, height: 800, bottomClear: 60 },
  { width: 667, height: 375, bottomClear: 0 },
];

const steps = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, n) => from + n * step);

const PATHS = BUTTERFLIES.map((b, i) => steps(0, 120, 0.2).map((t) => butterflyAt(b.x, b.z, i, t)));

test("a butterfly that can show on screen is always kept, wherever the camera is and whenever it is", () => {
  const missed: string[] = [];
  for (const { width, height, bottomClear } of SCREENS) {
    for (const fx of steps(ART.minX, ART.maxX, 0.7)) {
      for (const fz of steps(ART.minZ, ART.maxZ, 0.7)) {
        const cam = plainsCamera(width, height, { x: fx, z: fz }, ART, bottomClear);
        const kept = new Set(butterfliesInSight(BUTTERFLIES, sightAround(width, height, sightCell(cam))).map(({ i }) => i));
        const wing = BUTTERFLY_WING * cam.k;
        PATHS.forEach((path, i) => {
          if (kept.has(i)) return;
          const shows = path.some((at) => {
            const drawn = cam.project([at.x, at.y, at.z]);
            return drawn.x >= -wing && drawn.x <= width + wing && drawn.y >= -wing && drawn.y <= height + wing;
          });
          if (shows) missed.push(`${BUTTERFLIES[i].id} on ${width}x${height} at ${fx.toFixed(1)},${fz.toFixed(1)}`);
        });
      }
    }
  }
  expect(missed).toEqual([]);
});

test("butterflies far from the camera are left out", () => {
  // A phone now sees most of a map (plainsCamera.ts, SEEN_AREA), and every butterfly of a 24-unit map is always near
  // enough to keep: on a map twice the size, the far ones are left out.
  const big = { minX: ART.minX, maxX: ART.minX + 2 * (ART.maxX - ART.minX), minZ: ART.minZ, maxZ: ART.minZ + 2 * (ART.maxZ - ART.minZ) };
  const homes = butterfliesOn(big);
  const counts = steps(big.minX, big.maxX, 2).flatMap((x) =>
    steps(big.minZ, big.maxZ, 2).map((z) => {
      const cam = plainsCamera(844, 390, { x, z }, big);
      return butterfliesInSight(homes, sightAround(844, 390, sightCell(cam))).length;
    })
  );
  expect(Math.min(...counts)).toBeLessThan(homes.length);
  expect(Math.max(...counts)).toBeGreaterThan(0);
});

test("each kept butterfly keeps its own place in the list, so it flies the same path", () => {
  const cam = plainsCamera(844, 390, { x: ART.maxX, z: 0 }, ART);
  for (const { b, i } of butterfliesInSight(BUTTERFLIES, sightAround(844, 390, sightCell(cam)))) expect(BUTTERFLIES[i]).toBe(b);
});
