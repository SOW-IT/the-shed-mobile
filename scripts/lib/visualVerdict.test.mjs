import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { describe, expect, test } from "vitest";
import { compareImages } from "./imageDiff.mjs";
import { describeScreens, judgeScreens, parseNoise, screenRoute, touched } from "./visualVerdict.mjs";

/** A width x height PNG, white, with `paint(x, y)` returning [r, g, b, a] where it draws. */
const png = (width, height, paint = () => null) => {
  const image = new PNG({ width, height });
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) image.data.set(paint(x, y) ?? [255, 255, 255, 255], (y * width + x) * 4);
  return PNG.sync.write(image);
};

describe("compareImages", () => {
  test("identical screens: nothing changed, no diff image", () => {
    const a = png(10, 10, (x) => (x < 5 ? [20, 40, 60, 255] : null));
    expect(compareImages(a, a)).toEqual({ sameSize: true, changed: 0, pixels: 100, ratio: 0, box: null, diff: null });
  });

  test("a colour shift too small to see doesn't count", () => {
    expect(compareImages(png(4, 4, () => [100, 100, 100, 255]), png(4, 4, () => [103, 101, 100, 255])).changed).toBe(0);
  });

  test("counts changed pixels, bounds them, and marks them red in the diff", () => {
    const result = compareImages(png(10, 10), png(10, 10, (x, y) => (x >= 2 && x < 4 && y === 7 ? [0, 0, 0, 255] : null)));
    expect(result).toMatchObject({ sameSize: true, changed: 2, ratio: 0.02, box: { x: 2, y: 7, width: 2, height: 1 } });
    const diff = PNG.sync.read(result.diff);
    expect([...diff.data.subarray((7 * 10 + 2) * 4, (7 * 10 + 2) * 4 + 4)]).toEqual([255, 0, 0, 255]);
    expect(diff.data[0]).toBeGreaterThan(240);
  });

  test("transparent pixels are judged on white", () => {
    expect(compareImages(png(2, 2, () => [0, 0, 0, 0]), png(2, 2)).changed).toBe(0);
  });

  test("a different size is a whole-screen change", () => {
    expect(compareImages(png(4, 4), png(4, 5))).toMatchObject({ sameSize: false, ratio: 1, diff: null });
  });
});

const map = {
  static: ["docs/**"],
  core: ["src/theme.ts"],
  smoke: ["/", "/org"],
  fullOnlyRoutes: ["/no-such-page"],
  areas: {
    world: { files: ["src/world/**"], routes: ["/world", "/world?sheet=arcade"] },
    calendar: { files: ["src/calendar/**"], routes: ["/calendar", "/org"] },
  },
};

describe("screenRoute", () => {
  test("finds the route and its areas from a screenshot's name", () => {
    expect(screenRoute("admin-world_sheet_arcade", map)).toEqual({ template: "/world?sheet=arcade", areas: ["world"] });
    expect(screenRoute("out-org", map)).toEqual({ template: "/org", areas: ["calendar"] });
    expect(screenRoute("out-root", map)).toEqual({ template: "/", areas: [] });
    expect(screenRoute("admin-gone", map)).toEqual({ template: null, areas: [] });
  });
});

describe("touched", () => {
  test("areas of the changed files; core or unmapped means everything", () => {
    expect(touched(["src/world/a.tsx", "docs/x.md"], map)).toEqual({ core: false, areas: ["world"] });
    expect(touched(["src/theme.ts"], map).core).toBe(true);
    expect(touched(["somewhere/else.ts"], map).core).toBe(true);
  });
});

describe("judgeScreens", () => {
  const pairs = [
    { platform: "web", name: "admin-world", ratio: 0.2 },
    { platform: "web", name: "admin-calendar", ratio: 0.05 },
    { platform: "ios", name: "out-root", ratio: 0.0004 },
    { platform: "web", name: "staff-org", ratio: 0.3 },
    { platform: "web", name: "admin-world_sheet_arcade", ratio: null, side: "after" },
    { platform: "ios", name: "admin-calendar", ratio: null, side: "before" },
  ];
  const noise = [{ route: "/org", reason: "shows the time" }];

  test("a change on a screen the diff reaches is expected; elsewhere it is not", () => {
    expect(judgeScreens(pairs, { map, changed: ["src/world/Stage.tsx"], noise }).map((r) => r.verdict)).toEqual(["changed", "unexpected", "same", "noisy", "new", "gone"]);
  });

  test("a core change expects every screen to change", () => {
    expect(judgeScreens(pairs.slice(0, 2), { map, changed: ["src/theme.ts"], noise: [] }).map((r) => r.verdict)).toEqual(["changed", "changed"]);
  });

  test("describes the counts and names the screens to look at", () => {
    const results = judgeScreens(pairs, { map, changed: ["src/world/Stage.tsx"], noise });
    expect(describeScreens(results)).toBe("1 of 6 screens the same; changed where the diff reaches: web admin-world 20.00%; changed where the diff doesn't reach: web admin-calendar 5.00%; 1 noisy (in visual-noise.json); web admin-world_sheet_arcade new, ios admin-calendar gone");
  });
});

describe("parseNoise", () => {
  test("reads entries", () => {
    expect(parseNoise(JSON.stringify([{ route: "/org", reason: "time" }]), map)).toEqual([{ route: "/org", reason: "time" }]);
  });
  test("rejects a route the map doesn't have, or no reason", () => {
    expect(() => parseNoise(JSON.stringify([{ route: "/nope", reason: "x" }]), map)).toThrow(/isn't a route/);
    expect(() => parseNoise(JSON.stringify([{ route: "/org", reason: " " }]), map)).toThrow(/needs a "reason"/);
  });
  test("the committed list is valid against the committed map", () => {
    const realMap = JSON.parse(readFileSync(new URL("../verify/feature-map.json", import.meta.url), "utf8"));
    expect(() => parseNoise(readFileSync(new URL("../verify/visual-noise.json", import.meta.url), "utf8"), realMap)).not.toThrow();
  });
});
