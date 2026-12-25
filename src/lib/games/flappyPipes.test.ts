import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { expect, test, vi } from "vitest";
import { fixedColours } from "../../theme";
import { flappyColours, type FlappyPalette } from "./flappy";
import { coastOpacity, pipeShine } from "./flappyPipes";
import { blend } from "./glider";
import { contrast } from "./hop";

// The palette reads the platform (vi.mock is hoisted above the imports).
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));

const { flappy: c, glider: g } = fixedColours.games;
const PALETTE: FlappyPalette = { ...c, sky: g.sky, sun: g.sun, sunset: g.sunset, night: g.night };
const hex = (rgb: Iterable<number>) => `#${[...rgb].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const coast = PNG.sync.read(readFileSync(new URL("../../../assets/images/arcade/flap-coast.png", import.meta.url)));

/** Every colour the coast is painted in, with how solid it is there. */
const PAINTS = new Map<string, [colour: string, alpha: number]>();
for (let i = 0; i < coast.data.length; i += 4) {
  const [colour, alpha] = [hex(coast.data.subarray(i, i + 3)), coast.data[i + 3]];
  PAINTS.set(`${colour} ${alpha}`, [colour, alpha / 255]);
}

/** How well a pipe, by its face, its edge or its shine, shows against each colour of the coast behind it. */
const seenAt = (gaps: number) => {
  const tone = flappyColours(gaps, PALETTE);
  const shown = coastOpacity(tone.day);
  const behind = new Set([tone.sky]);
  for (const [colour, alpha] of PAINTS.values()) behind.add(blend(tone.sky, colour, alpha * shown));
  return Math.min(...[...behind].map((colour) => Math.max(...[tone.pipe, tone.outline, pipeShine(tone)].map((paint) => contrast(paint, colour)))));
};

test("the pipes stand out from the coast and the sky at every hour", () => {
  const all = Array.from({ length: 41 }, (_, i) => ({ gaps: i * 6, seen: seenAt(i * 6) }));
  // The least, 1.69, is over the darkest trees by day. As night falls it was 1.5 even on a plain sky, before the shine.
  expect(all.filter(({ gaps, seen }) => seen < (gaps < 78 ? 1.65 : 2))).toEqual([]);
});
