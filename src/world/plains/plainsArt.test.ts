import { describe, expect, test, vi } from "vitest";
import { isBossKind, MINI_BOSSES, PLAINS, PLAINS_MAPS, type MiniKind } from "../../../shared/plains";

// Metro turns a required picture into a number; Node would try to run it.
vi.hoisted(() => {
  for (const picture of [".png", ".jpg", ".webp"])
    require.extensions[picture] = (module) => {
      module.exports = 0;
    };
});
// The app's own path alias, which vitest does not know.
vi.mock("@shared/plains", () => import("../../../shared/plains"));

const { areaBossOf, MONSTER_ART } = await import("./plainsArt");
const MINIS = Object.keys(MINI_BOSSES) as (keyof typeof MINI_BOSSES)[];
const big = (of: (typeof MINIS)[number]) => MONSTER_ART[`big-${of}` satisfies MiniKind];

describe("a mini boss's size", () => {
  test.each(MINIS)("the big %s is drawn bigger than its monster and smaller than its area's boss", (of) => {
    const boss = areaBossOf(of);
    expect(isBossKind(boss)).toBe(true);
    const [plain, mini, final] = [MONSTER_ART[of], big(of), MONSTER_ART[boss]];
    expect(mini.width).toBeGreaterThan(plain.width);
    expect(mini.width).toBeLessThan(final.width);
    expect(mini.width).toBeCloseTo((plain.width + final.width) / 2, 6);
    if (plain.flyingWidth !== undefined) {
      expect(mini.flyingWidth).toBeGreaterThan(plain.flyingWidth);
      expect(mini.flyingWidth).toBeLessThan(final.width);
    }
  });

  test("is measured against the boss of its own area, The Beach's against The Forest's and The Cloudtop's against The Mountains'", () => {
    for (const of of MINIS) {
      const home = PLAINS_MAPS.find((map) => PLAINS[map].boss?.kind === areaBossOf(of))?.replace(/\d+$/, "");
      const area = MINI_BOSSES[of].map.replace(/\d+$/, "");
      expect(home, of).toBe(area === "beach" ? "forest" : area === "cloudtop" ? "mountains" : area);
    }
  });

  test("comes to the sizes Daniel was shown", () => {
    expect(big("green-snail").width).toBeCloseTo(1.35, 6);
    expect(big("deer").width).toBeCloseTo(1.725, 6);
    expect(big("scorpion").width).toBeCloseTo(2, 6);
    expect(big("vulture").flyingWidth).toBeCloseTo(2.2, 6);
  });
});
