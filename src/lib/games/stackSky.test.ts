import { expect, test, vi } from "vitest";
import { worldColours } from "../../worldColours";
import { contrast } from "./hop";
import { stackSky } from "./stackSky";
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

test("the run starts in daylight and climbs into the night", () => {
  expect(heights[0]).toMatchObject({ sky: worldColours.sky, night: 0, dark: false });
  expect(heights.at(-1)).toMatchObject({ night: 1, dark: true });
});
