import { describe, expect, test, vi } from "vitest";
import { fixedColours } from "../../theme";
import { contrast, DASH_CONTRAST_FLOOR, dashEdge, hopPage, isHopPreview, pagePoints, previewHop, speedTone } from "./hop";
import { HOP_SPEED_TONES, HOP_STAGES } from "./hopTuning";

// The palette lives in src/theme.ts, which reads the platform (vi.mock is hoisted above the imports).
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));

const c = fixedColours.games.hop;
/** HopGame's chalk: the light half of every dashed stroke. */
const CHALK = c.page.night.ink;
const TONES = { slow: c.moving, mid: c.movingMid, fast: c.movingFast };

/** Every height from the ground to well past the aurora, in small steps. */
const LAST = HOP_STAGES[HOP_STAGES.length - 1].at + 5000;
const HEIGHTS = Array.from({ length: LAST / 5 + 1 }, (_, i) => i * 5);
const SPEEDS = Array.from({ length: 22 }, (_, i) => HOP_SPEED_TONES.slow + ((HOP_SPEED_TONES.fast - HOP_SPEED_TONES.slow) * i) / 21);

/** The heights where a stroke stands out less than the floor, with how much, for the failure message. */
const below = (stroke: (paper: string) => number) =>
  HEIGHTS.flatMap((points) => {
    const paper = hopPage(points, c.page).paper;
    const seen = stroke(paper);
    return seen < DASH_CONTRAST_FLOOR ? [`${points}: ${seen.toFixed(2)}`] : [];
  });

/** A two-tone stroke shows as well as its tone that stands out more. */
const twoTone = (a: string, b: string) => (paper: string) => Math.max(contrast(a, paper), contrast(b, paper));

describe("Hop's dashed strokes stand out from the page at every height", () => {
  test("contrast is the WCAG ratio", () => {
    // eslint-disable-next-line no-restricted-syntax -- black on white, WCAG's own 21:1 reference
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21);
    // eslint-disable-next-line no-restricted-syntax -- the same pair the other way round
    expect(contrast("#FFFFFF", "#000000")).toBeCloseTo(21);
    expect(contrast(c.outline, c.outline)).toBe(1);
  });

  test("a one-bounce platform's inked dashes and chalk rim, through day, dusk, night and the aurora", () => {
    expect(below(twoTone(c.outline, CHALK))).toEqual([]);
  });

  test("its dashes show on its own cream, between them", () => {
    expect(contrast(c.outline, c.oneBounce)).toBeGreaterThanOrEqual(DASH_CONTRAST_FLOOR);
  });

  test("the BEST line's red dashes with their edge", () => {
    expect(below((paper) => twoTone(c.best, dashEdge(paper, c.outline, CHALK))(paper))).toEqual([]);
  });

  test.each(SPEEDS)("a track's dashes with their edge, at speed %d", (speed) => {
    expect(below((paper) => twoTone(speedTone(speed, TONES), dashEdge(paper, c.outline, CHALK))(paper))).toEqual([]);
  });

  test("the edge is the ink by day and the chalk by night, swapping once, part way from dusk to night", () => {
    const edges = HEIGHTS.map((points) => dashEdge(hopPage(points, c.page).paper, c.outline, CHALK));
    const swaps = HEIGHTS.filter((_, i) => i > 0 && edges[i] !== edges[i - 1]);
    expect(edges[0]).toBe(c.outline);
    expect(edges[edges.length - 1]).toBe(CHALK);
    expect(swaps).toHaveLength(1);
    const dusk = HOP_STAGES.filter((stop) => stop.stage === "dusk").at(-1)!.at;
    const night = HOP_STAGES.find((stop) => stop.stage === "night")!.at;
    expect(swaps[0]).toBeGreaterThan(dusk);
    expect(swaps[0]).toBeLessThan(night);
  });

  test("a track's colour runs slow, through the middle, to fast", () => {
    expect(speedTone(HOP_SPEED_TONES.slow, TONES)).toBe(c.moving.toLowerCase());
    expect(speedTone((HOP_SPEED_TONES.slow + HOP_SPEED_TONES.fast) / 2, TONES)).toBe(c.movingMid.toLowerCase());
    expect(speedTone(HOP_SPEED_TONES.fast, TONES)).toBe(c.movingFast.toLowerCase());
  });
});

describe("the page at any height (?preview=at4500)", () => {
  test.each([1000, 4000, 4300, 4500, 4700, 5000, 6500])("at%d is coloured for that height, with a one-bounce platform and a track in sight", (height) => {
    const name = `at${height}`;
    expect(isHopPreview(name)).toBe(true);
    const state = previewHop(name as `at${number}`, 390, 700);
    expect(pagePoints(state)).toBeCloseTo(height, 0);
    expect(state.over).toBe(false);
    const inSight = state.platforms.filter((p) => p.y > state.camera && p.y < state.camera + state.height);
    expect(inSight.some((p) => p.kind === "oneBounce" && !p.track)).toBe(true);
    expect(inSight.some((p) => p.kind === "oneBounce" && p.track)).toBe(true);
    expect(state.best).toBeGreaterThan(height);
  });

  test("only digits make a height", () => {
    expect(isHopPreview("at")).toBe(false);
    expect(isHopPreview("at-5")).toBe(false);
    expect(isHopPreview("at4500x")).toBe(false);
    expect(isHopPreview("at1234567")).toBe(false);
  });
});
