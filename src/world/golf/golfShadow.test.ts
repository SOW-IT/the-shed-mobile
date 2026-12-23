import { expect, test } from "vitest";
import { between, ringAt, shadowOn, type Spot } from "./golfShadow";

const SQUARE: Spot[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const flat = () => 0;

test("a block's shadow keeps its foot and reaches away from the sun with its height", () => {
  const low = shadowOn(between(SQUARE, 0, 0.5), flat) ?? [];
  const tall = shadowOn(between(SQUARE, 0, 1), flat) ?? [];
  const west = (shape: readonly Spot[]) => Math.min(...shape.map(([x]) => x));
  expect(low).toContainEqual([1, 1]);
  expect(west(low)).toBeCloseTo(-0.3);
  expect(west(tall)).toBeCloseTo(-0.6);
});

test("nothing below the ground it would fall on leaves a shadow", () => {
  expect(shadowOn(between(SQUARE, -0.5, 0), (_, z) => z * 0.3)).toBeNull();
  expect(shadowOn(ringAt(0, 0.5, 0, 0.2), () => 0.5)).toBeNull();
});
