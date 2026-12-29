import { describe, expect, it } from "vitest";
import { MONSTERS, type MonsterKind } from "../../../shared/plains";
import { latestHurt, sameHurt, showsPain } from "./hurtLook";

const hit = (at: number, over: { mine?: boolean; poison?: true } = {}) => ({ kind: "damage", at, mine: true, ...over });

describe("the hurt that lights the screen's edge", () => {
  it("is your own latest one, once it has landed", () => {
    expect(latestHurt([hit(100), hit(300), hit(200)], 1000)).toEqual({ at: 300, gentle: false });
    expect(latestHurt([hit(100), hit(300)], 250)).toEqual({ at: 100, gentle: false });
    expect(latestHurt([hit(300)], 299)).toBeNull();
  });

  it("isn't what you or anyone else dealt, nor a heal", () => {
    expect(latestHurt([hit(100, { mine: false }), { kind: "heal", at: 100 }, { kind: "corpse", at: 100 }], 1000)).toBeNull();
  });

  it("is gentler for poison", () => {
    expect(latestHurt([hit(100), hit(200, { poison: true })], 1000)).toEqual({ at: 200, gentle: true });
  });

  it("is one hurt until another lands", () => {
    expect(sameHurt({ at: 1, gentle: false }, { at: 1, gentle: false })).toBe(true);
    expect(sameHurt({ at: 1, gentle: false }, { at: 2, gentle: false })).toBe(false);
    expect(sameHurt(null, null)).toBe(true);
    expect(sameHurt(null, { at: 1, gentle: false })).toBe(false);
  });
});

describe("a monster's pained face", () => {
  it("is shown by a mini boss as by its monster", () => {
    expect(showsPain("green-snail")).toBe(true);
    expect(showsPain("big-green-snail")).toBe(true);
  });

  it("isn't shown by one whose beaten picture lies down or turns over", () => {
    const lying: MonsterKind[] = ["blossom-hare", "drum-panda", "tile-gecko", "wolf", "yeti", "hawk", "skeleton"];
    for (const kind of lying) {
      expect(MONSTERS[kind], kind).toBeDefined();
      expect(showsPain(kind), kind).toBe(false);
    }
  });
});
