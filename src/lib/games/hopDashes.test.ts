import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { describe, expect, test, vi } from "vitest";
import { fixedColours } from "../../theme";
import { blend } from "./glider";
import { contrast, DASH_CONTRAST_FLOOR, dashEdge, hopPage, isHopPreview, ONE_BOUNCE_LOOK, pagePoints, previewHop, speedTone } from "./hop";
import { HOP_SKY } from "./hopSky";
import { HOP_SPEED_TONES, HOP_STAGES } from "./hopTuning";

// The palette lives in src/theme.ts, which reads the platform (vi.mock is hoisted above the imports).
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));

const c = fixedColours.games.hop;
/** HopGame's chalk: the light half of a track's dashes. */
const CHALK = c.page.night.ink;
const TONES = { slow: c.moving, mid: c.movingMid, fast: c.movingFast };

/** Every height from the ground to well past the aurora, in small steps. */
const LAST = HOP_STAGES[HOP_STAGES.length - 1].at + 5000;
const HEIGHTS = Array.from({ length: LAST / 5 + 1 }, (_, i) => i * 5);
const SPEEDS = Array.from({ length: 22 }, (_, i) => HOP_SPEED_TONES.slow + ((HOP_SPEED_TONES.fast - HOP_SPEED_TONES.slow) * i) / 21);

/** The heights where a stroke stands out less than the floor, with how much, for the failure message. */
const below = (stroke: (paper: string) => number) =>
  HEIGHTS.flatMap((points) => {
    const paper = hopPage(points, HOP_SKY).paper;
    const seen = stroke(paper);
    return seen < DASH_CONTRAST_FLOOR ? [`${points}: ${seen.toFixed(2)}`] : [];
  });

/** A two-tone stroke shows as well as its tone that stands out more. */
const twoTone = (a: string, b: string) => (paper: string) => Math.max(contrast(a, paper), contrast(b, paper));

describe("a moving platform's track stands out from the page at every height", () => {
  test("contrast is the WCAG ratio", () => {
    // eslint-disable-next-line no-restricted-syntax -- black on white, WCAG's own 21:1 reference
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21);
    // eslint-disable-next-line no-restricted-syntax -- the same pair the other way round
    expect(contrast("#FFFFFF", "#000000")).toBeCloseTo(21);
    expect(contrast(c.outline, c.outline)).toBe(1);
  });

  test.each(SPEEDS)("a track's dashes with their edge, at speed %d", (speed) => {
    expect(below((paper) => twoTone(speedTone(speed, TONES), dashEdge(paper, c.outline, CHALK))(paper))).toEqual([]);
  });

  test("the edge is the ink by day and the chalk by night, swapping once, part way from dusk to night", () => {
    const edges = HEIGHTS.map((points) => dashEdge(hopPage(points, HOP_SKY).paper, c.outline, CHALK));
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

/**
 * The one-bounce platform's cream pill or its dashes stand out from the page
 * at least this much. It is the old look's own worst (2.95:1 near 4,545,
 * where the dashes fade and the cream takes over), held so a palette change
 * can't make it fainter. It sits just under DASH_CONTRAST_FLOOR on purpose:
 * Daniel wanted the platform as it was (1 Dec 2026).
 */
const ONE_BOUNCE_FLOOR = 2.9;

describe("a one-bounce platform looks as it did before #688", () => {
  test("a cream pill with an inked dashed border 2 wide, at 85%", () => {
    expect(ONE_BOUNCE_LOOK).toEqual({ borderWidth: 2, borderStyle: "dashed", opacity: 0.85 });
    // eslint-disable-next-line no-restricted-syntax -- pins the cream it was drawn in
    expect(c.oneBounce).toBe("#EDEBDF");
    // eslint-disable-next-line no-restricted-syntax -- pins the ink its dashes were drawn in
    expect(c.outline).toBe("#2B2A26");
  });

  test("its cream or its dashes, as drawn at 85%, stand out from the page at every height", () => {
    const seen = (paper: string) => {
      const drawn = (colour: string) => blend(paper, colour, ONE_BOUNCE_LOOK.opacity);
      return Math.max(contrast(drawn(c.oneBounce), paper), contrast(drawn(c.outline), paper));
    };
    const faint = HEIGHTS.flatMap((points) => {
      const paper = hopPage(points, HOP_SKY).paper;
      return seen(paper) < ONE_BOUNCE_FLOOR ? [`${points}: ${seen(paper).toFixed(2)}`] : [];
    });
    expect(faint).toEqual([]);
  });

  test("its dashes show on its own cream", () => {
    expect(contrast(c.outline, c.oneBounce)).toBeGreaterThanOrEqual(DASH_CONTRAST_FLOOR);
  });
});

describe("platforms stand out from the paintings, not only the sky behind them", () => {
  const hex = (rgb: number[]) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  const painting = (name: string) => PNG.sync.read(readFileSync(new URL(`../../../assets/images/arcade/${name}.png`, import.meta.url)));
  /** Every colour a painting shows over the sky at a height, a sample every few pixels. */
  const seenIn = (name: string, points: number) => {
    const { data } = painting(name);
    const paper = hopPage(points, HOP_SKY).paper;
    const colours = new Set<string>();
    for (let i = 0; i < data.length; i += 4 * 37) colours.add(blend(paper, hex([...data.subarray(i, i + 3)]), data[i + 3] / 255));
    return [...colours];
  };
  /** Each kind shows by its flat colour or its inked edge, whichever is clearer. */
  const PILLS = { normal: c.normal, breakable: c.breakable, slow: c.moving, middling: c.movingMid, fast: c.movingFast };
  /** The old palette's own worst, over the darkest trees and the night's ridge. */
  const PILL_FLOOR = 2;

  test.each([["hop-valley", 0], ["hop-mist", 1100], ["hop-mist", 2500], ["hop-mist", 4000], ["hop-crest", 6500]] as const)("%s at %d", (name, points) => {
    const faint = seenIn(name, points).filter((behind) => {
      const drawn = (colour: string) => blend(behind, colour, ONE_BOUNCE_LOOK.opacity);
      const once = Math.max(contrast(drawn(c.oneBounce), behind), contrast(drawn(c.outline), behind));
      const pills = Object.values(PILLS).map((colour) => Math.max(contrast(colour, behind), contrast(c.outline, behind)));
      return once < 2.5 || Math.min(...pills) < PILL_FLOOR;
    });
    expect(faint).toEqual([]);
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
