import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { changeWithin, findSprite, judgeShots, SHOT_CHECKS, spritePixels } from "./iosShotChecks.mjs";

/** An 8 x 8 sprite with a see-through corner: a brown body, a cream left half of its top row (so it has a way round). */
const ART = (() => {
  const art = new PNG({ width: 8, height: 8 });
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const colour = x + y < 2 ? [0, 0, 0, 0] : y < 2 && x < 4 ? [240, 225, 190, 255] : [140, 80, 40, 255];
      art.data.set(colour, (y * 8 + x) * 4);
    }
  }
  return art;
})();

/** The button the test rule taps: pixels 100 to 140 across, 240 to 270 down, of a 200 x 300 screenshot. */
const BUTTON = { left: 0.5, top: 0.8, right: 0.7, bottom: 0.9 };

/**
 * A 200 x 300 grass-green screenshot with the sprite drawn at 16 pixels, turned clockwise, its box's top left at each
 * [x, y], and a light button, darkened when `pressed` as a cooldown darkens the app's.
 */
const shot = (...at) => {
  const image = new PNG({ width: 200, height: 300 });
  for (let i = 0; i < 200 * 300; i++) image.data.set([110, 180, 90, 255], i * 4);
  for (let y = 240; y < 270; y++) for (let x = 100; x < 140; x++) image.data.set([220, 230, 220, 255], (y * 200 + x) * 4);
  for (const [x, y, flip = false] of at) {
    for (const [dx, dy, r, g, b] of spritePixels(ART, 16, flip)) image.data.set([r, g, b, 255], ((y + dy) * 200 + x + dx) * 4);
  }
  return image;
};
const pressed = (image) => {
  for (let y = 240; y < 270; y++) for (let x = 100; x < 140; x++) image.data.set([60, 80, 60, 255], (y * 200 + x) * 4);
  return image;
};

describe("spritePixels", () => {
  test("keeps only the solid pixels, mirrored and turned clockwise as an upright screenshot shows a sideways game", () => {
    const flat = spritePixels(ART, 8, false, false);
    expect(flat).toHaveLength(64 - 3);
    expect(flat.find(([x, y]) => x === 0 && y === 0)).toBeUndefined();
    expect(flat.find(([x, y]) => x === 2 && y === 0)?.slice(2)).toEqual([240, 225, 190]);
    // Mirrored, the cream half is on the right.
    expect(spritePixels(ART, 8, true, false).find(([x, y]) => x === 5 && y === 0)?.slice(2)).toEqual([240, 225, 190]);
    // Turned clockwise, the sprite's top row is its right column, and its top left corner the top right.
    const turned = spritePixels(ART, 8, false);
    expect(turned.find(([x, y]) => x === 7 && y === 2)?.slice(2)).toEqual([240, 225, 190]);
    expect(turned.find(([x, y]) => x === 7 && y === 0)).toBeUndefined();
  });
});

describe("findSprite", () => {
  const all = { left: 0, top: 0, right: 200, bottom: 300 };

  test("finds the sprite's centre, either way round, and scores it near 0; grass alone scores far higher", () => {
    expect(findSprite(shot([40, 60]), ART, [16], all, { step: 1 })).toMatchObject({ x: 48, y: 68, size: 16, flip: false, score: 0 });
    expect(findSprite(shot([100, 200, true]), ART, [16], all, { step: 1 })).toMatchObject({ x: 108, y: 208, flip: true, score: 0 });
    expect(findSprite(shot(), ART, [16], all).score).toBeGreaterThan(100);
  });

  test("looks only inside the region", () => {
    expect(findSprite(shot([40, 60]), ART, [16], { left: 100, top: 0, right: 200, bottom: 300 }).score).toBeGreaterThan(100);
  });
});

describe("judgeShots", () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ios-shots-"));
    writeFileSync(join(dir, "art.png"), PNG.sync.write(ART));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const rules = {
    flier: { sprite: { art: "art.png", sizes: [16], region: { left: 0, top: 0, right: 1, bottom: 0.5 }, found: 30, moved: 10 }, button: { region: BUTTON, changed: 30 }, before: "s-0", after: ["s-1", "s-2"] },
  };
  const save = (shots) => Object.entries(shots).forEach(([name, image]) => writeFileSync(join(dir, `${name}.png`), PNG.sync.write(image)));
  const judged = () => judgeShots("flier", dir, rules, dir);
  const problems = () => judged().problems;

  test("passes when the sprite comes and moves", () => {
    save({ "s-0": shot(), "s-1": shot([39, 60]), "s-2": shot([69, 51, true]) });
    expect(problems()).toEqual([]);
  });

  test("a sprite frozen in place fails, however much else moves (Fable on #1043: a snail walking past)", () => {
    // A second, different blob moving through stands in for the snail; the sprite itself doesn't move.
    const snail = (x) => {
      const image = shot([39, 60]);
      for (let y = 100; y < 130; y++) for (let dx = 0; dx < 30; dx++) image.data.set([200, 230, 150, 255], (y * 200 + x + dx) * 4);
      return image;
    };
    save({ "s-0": shot(), "s-1": snail(100), "s-2": snail(150) });
    expect(problems()).toEqual(["art hung still: 0 pixels between s-1 and s-2, under the 10 it takes"]);
  });

  test("no sprite after the press fails, naming the shot and the closest score", () => {
    save({ "s-0": shot(), "s-1": shot(), "s-2": shot([39, 60]) });
    const [only, ...rest] = problems();
    expect(rest).toEqual([]);
    expect(only).toMatch(/^no art in s-1: the closest, \(.+\), scored \d+, over the 30 that counts$/);
  });

  test("nothing after a tap that went nowhere (the button unchanged) is worth one more run; nothing after a tap that landed isn't", () => {
    save({ "s-0": shot(), "s-1": shot(), "s-2": shot() });
    expect(judged()).toMatchObject({
      tapLost: true,
      problems: [expect.stringMatching(/^no art in s-1/), expect.stringMatching(/^no art in s-2/), "the button didn't change (0, under the 30 a tap makes): the tap went nowhere"],
    });
    // The tap landed, the cooldown darkened the button, and still nothing came: a failure that a rerun mustn't clear.
    save({ "s-1": pressed(shot()), "s-2": pressed(shot()) });
    expect(judged()).toMatchObject({ tapLost: false, problems: [expect.stringMatching(/^no art in s-1/), expect.stringMatching(/^no art in s-2/), expect.stringMatching(/^the tap landed \(the button changed by \d+\), so it isn't run again$/)] });
    // Anything short of nothing after, or a sprite already there before, isn't a lost tap either.
    save({ "s-1": shot(), "s-2": shot([39, 60]) });
    expect(judged().tapLost).toBe(false);
    save({ "s-1": shot([39, 60]) });
    expect(judged()).toEqual({ problems: ["art hung still: 0 pixels between s-1 and s-2, under the 10 it takes"], tapLost: false });
    save({ "s-0": shot([39, 60]), "s-1": shot(), "s-2": shot() });
    expect(judged().tapLost).toBe(false);
  });

  test("the button's change is measured inside its region only", () => {
    expect(changeWithin(shot(), shot([39, 60]), BUTTON)).toBe(0);
    expect(changeWithin(shot(), pressed(shot()), BUTTON)).toBe(160 + 150 + 160);
  });

  test("a screenshot that can't be read fails this check, naming why, instead of stopping the checks after it", () => {
    save({ "s-0": shot(), "s-1": shot([39, 60]), "s-2": shot([69, 51, true]) });
    writeFileSync(join(dir, "s-2.png"), "not a png");
    expect(judged()).toEqual({ problems: [expect.stringMatching(/^couldn't read art\.png or the screenshots: /)], tapLost: false });
  });

  test("a sprite already there before the press fails: it may be left from an earlier try, not this one", () => {
    save({ "s-0": shot([60, 39]), "s-1": shot([39, 60]), "s-2": shot([69, 51]) });
    expect(problems()).toEqual(["art was already there before: (68, 47), scored 0, at most 30 counts"]);
  });

  test("a missing screenshot fails, naming it; a check with no rule has nothing to fail", () => {
    save({ "s-0": shot(), "s-1": shot([39, 60]) });
    expect(problems()).toEqual(["no screenshot s-2"]);
    expect(judgeShots("some-other-check", dir, rules, dir)).toEqual({ problems: [], tapLost: false });
  });

  test("the hawk's rule reads plains-map-visit's FOURTH screenshots and the hawk the app draws", () => {
    const { sprite, button, before, after } = SHOT_CHECKS["plains-fourth-hawk"];
    expect([before, ...after]).toEqual(["check-plains-fourth-hawk-0", "check-plains-fourth-hawk-1", "check-plains-fourth-hawk-2"]);
    const flow = readFileSync(new URL("../verify/checks/flows/plains-map-visit.yaml", import.meta.url), "utf8");
    for (const n of [0, 1, 2]) expect(flow).toContain(`takeScreenshot: "\${OUT}/check-plains-fourth-\${FOURTH}-${n}"`);
    // The button the rule reads is the one the flow taps.
    const [x, y] = flow.match(/plains-fourth-\$\{FOURTH\}-0"[^]*?point: "(\d+)%, (\d+)%"/).slice(1).map((n) => Number(n) / 100);
    expect([button.region.left < x && x < button.region.right, button.region.top < y && y < button.region.bottom]).toEqual([true, true]);
    const fx = readFileSync(new URL("../../src/world/plains/ArcherFourthFx.tsx", import.meta.url), "utf8");
    expect(fx).toContain("MONSTER_ART.hawk.flying");
    const art = readFileSync(new URL("../../src/world/plains/plainsArt.ts", import.meta.url), "utf8");
    expect(art).toContain(`flying: require("../../../${sprite.art}")`);
  });
});
