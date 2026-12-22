import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { changedWithin } from "./imageDiff.mjs";
import { SHOT_CHECKS, shotProblems } from "./iosShotChecks.mjs";

/** A 100 x 200 grass-green screenshot with a dark 10 x 10 square (a hawk) at each [x, y] given. */
const shot = (...hawks) => {
  const image = new PNG({ width: 100, height: 200 });
  for (let y = 0; y < 200; y++) {
    for (let x = 0; x < 100; x++) {
      const hawk = hawks.some(([hx, hy]) => x >= hx && x < hx + 10 && y >= hy && y < hy + 10);
      image.data.set(hawk ? [90, 60, 30, 255] : [120, 190, 90, 255], (y * 100 + x) * 4);
    }
  }
  return PNG.sync.write(image);
};

describe("changedWithin", () => {
  test("counts only the changed pixels inside the box, given in shares of the screenshot", () => {
    const box = { left: 0.5, right: 1, top: 0, bottom: 0.5 };
    expect(changedWithin(shot(), shot([60, 20]), box)).toEqual({ changed: 100, pixels: 5000 });
    expect(changedWithin(shot(), shot([10, 20]), box)).toEqual({ changed: 0, pixels: 5000 });
    expect(changedWithin(shot(), shot([45, 20]), box)).toEqual({ changed: 50, pixels: 5000 });
  });

  test("screenshots of different sizes can't be compared", () => {
    const wide = new PNG({ width: 200, height: 200 });
    expect(changedWithin(shot(), PNG.sync.write(wide), { left: 0, right: 1, top: 0, bottom: 1 })).toBeNull();
  });
});

describe("shotProblems", () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ios-shots-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const rules = {
    flier: [
      { what: "it came", before: "s-0", after: "s-1", box: { left: 0.5, right: 1, top: 0, bottom: 0.5 }, least: 60 },
      { what: "it moved", before: "s-1", after: "s-2", box: { left: 0.5, right: 1, top: 0, bottom: 0.5 }, least: 60 },
    ],
  };
  const save = (shots) => Object.entries(shots).forEach(([name, png]) => writeFileSync(join(dir, `${name}.png`), png));

  test("passes when the flier comes and moves inside the box", () => {
    save({ "s-0": shot(), "s-1": shot([60, 20]), "s-2": shot([80, 40]) });
    expect(shotProblems("flier", dir, rules)).toEqual([]);
  });

  test("fails when it never comes, or comes and hangs still (Fable on #1041)", () => {
    save({ "s-0": shot(), "s-1": shot(), "s-2": shot() });
    expect(shotProblems("flier", dir, rules)).toEqual([
      "it came: only 0 pixels changed where it flies, of the 60 it takes",
      "it moved: only 0 pixels changed where it flies, of the 60 it takes",
    ]);
    save({ "s-1": shot([60, 20]), "s-2": shot([60, 20]) });
    expect(shotProblems("flier", dir, rules)).toEqual(["it moved: only 0 pixels changed where it flies, of the 60 it takes"]);
  });

  test("something moving outside the box doesn't count", () => {
    save({ "s-0": shot(), "s-1": shot([10, 150]), "s-2": shot([20, 170]) });
    expect(shotProblems("flier", dir, rules)).toHaveLength(2);
  });

  test("a missing screenshot fails, naming it; a check with no rules has nothing to fail", () => {
    save({ "s-0": shot(), "s-1": shot([60, 20]) });
    expect(shotProblems("flier", dir, rules)).toEqual(["it moved: no screenshot s-2"]);
    expect(shotProblems("some-other-check", dir, rules)).toEqual([]);
  });

  test("the hawk's rules read the screenshots plains-map-visit takes with FOURTH: hawk, inside the screenshot", () => {
    const names = SHOT_CHECKS["plains-fourth-hawk"].flatMap(({ before, after }) => [before, after]);
    expect([...new Set(names)].sort()).toEqual(["check-plains-fourth-hawk-0", "check-plains-fourth-hawk-1", "check-plains-fourth-hawk-2"]);
    for (const { box, least } of SHOT_CHECKS["plains-fourth-hawk"]) {
      expect(0 <= box.left && box.left < box.right && box.right <= 1 && 0 <= box.top && box.top < box.bottom && box.bottom <= 1).toBe(true);
      expect(least).toBeGreaterThan(0);
    }
  });
});
