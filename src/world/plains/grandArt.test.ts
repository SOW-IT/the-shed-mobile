import { expect, it, vi } from "vitest";
import { tallerOf } from "./grandPaint";

// Metro turns a required picture into a number; Node would try to run it.
vi.hoisted(() => {
  require.extensions[".webp"] = (module) => {
    module.exports = 0;
  };
});
const { GRAND_ART } = await import("./grandArt");

it("knows how tall every picture is for its width, so one on a monster can be kept to its size", () => {
  const arts = Object.keys(GRAND_ART) as (keyof typeof GRAND_ART)[];
  expect(Object.fromEntries(arts.map((art) => [art, tallerOf(art)]))).toEqual(Object.fromEntries(arts.map((art) => [art, GRAND_ART[art].tall / GRAND_ART[art].wide])));
});
