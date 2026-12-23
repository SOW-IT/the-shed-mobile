import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { expect, test, vi } from "vitest";
import { worldColours } from "../../worldColours";
import { blend } from "./glider";
import { contrast } from "./hop";
import { STACK_MOON, stackSky } from "./stackSky";
import { STACK } from "./stackTuning";

// The palette reads the platform (vi.mock is hoisted above the imports).
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));

const c = worldColours.stack;
const heights = Array.from({ length: 121 }, (_, i) => ({ bales: i / 2, ...stackSky({ camera: (i / 2) * STACK.baleHeight }) }));

test("a bale's edge stands out from the sky at every height", () => {
  const edge = (sky: string) => Math.max(contrast(c.hay, sky), contrast(c.palletDark, sky));
  expect(heights.filter(({ sky }) => edge(sky) < 2.2)).toEqual([]);
});

test("the score and buttons can be read against the sky at every height", () => {
  expect(heights.filter(({ sky, dark }) => contrast(dark ? c.perfect : c.ink, sky) < 3.3)).toEqual([]);
});

test("the score can be read over the moon, whose disc stays below it", () => {
  const { data, width } = PNG.sync.read(readFileSync(new URL("../../../assets/images/arcade/runner-moon.png", import.meta.url)));
  const { sky, dark } = stackSky({ camera: 60 * STACK.baleHeight });
  const hex = (rgb: number[]) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  // Only the part of the picture above the board's top can be behind the score.
  const rows = Math.floor((-STACK_MOON.top * width) / STACK_MOON.size);
  const seen = Array.from({ length: rows * width }, (_, i) => data.subarray(i * 4, i * 4 + 4));
  const worst = Math.min(...seen.map((p) => contrast(dark ? c.perfect : c.ink, blend(sky, hex([...p.subarray(0, 3)]), p[3] / 255))));
  expect(worst).toBeGreaterThan(4.5);
});

test("the run starts in daylight and climbs into the night", () => {
  expect(heights[0]).toMatchObject({ sky: worldColours.sky, night: 0, dark: false });
  expect(heights.at(-1)).toMatchObject({ night: 1, dark: true });
});
