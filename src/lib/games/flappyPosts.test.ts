import { expect, test, vi } from "vitest";
import { fixedColours } from "../../theme";
import { flappyColours, type FlappyPalette } from "./flappy";
import { POST_COLOURS, postOutline } from "./flappyPosts";
import { contrast } from "./hop";

// The palette reads the platform (vi.mock is hoisted above the imports).
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));

const { flappy: c, glider: g } = fixedColours.games;
const GREEN: FlappyPalette = { ...c, sky: g.sky, sun: g.sun, sunset: g.sunset, night: g.night };

test("the posts stand out from the sky at least as well as the green pipes did, day and night", () => {
  const seen = Array.from({ length: 81 }, (_, i) => {
    const gaps = i * 3;
    const green = flappyColours(gaps, GREEN);
    const post = flappyColours(gaps, { ...GREEN, ...POST_COLOURS });
    const best = (...tones: string[]) => Math.max(...tones.map((tone) => contrast(tone, green.sky)));
    return { gaps, day: green.day, now: best(postOutline(post), post.pipe), before: best(green.outline, green.pipe) };
  });
  expect(seen.filter(({ now, before }) => now < Math.min(before, 4.5))).toEqual([]);
});
