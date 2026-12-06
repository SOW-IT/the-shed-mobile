import { describe, expect, it } from "vitest";
import { maxHp } from "../../../shared/plains";
import { fighterHpShare, hpShare } from "./overheadHp";

describe("hpShare", () => {
  it("is the part of the bar still full", () => {
    expect(hpShare(3, 12)).toBe(0.25);
    expect(hpShare(12, 12)).toBe(1);
  });

  it("stays inside the bar", () => {
    expect(hpShare(-4, 12)).toBe(0);
    expect(hpShare(20, 12)).toBe(1);
    expect(hpShare(5, 0)).toBe(0);
  });
});

describe("fighterHpShare", () => {
  it("measures another player against the most HP their level and class give", () => {
    const top = maxHp(4, "warrior");
    expect(fighterHpShare({ hp: top / 2, level: 4, job: "warrior", dead: false })).toBe(0.5);
    expect(fighterHpShare({ hp: 24, level: 2, dead: false })).toBe(24 / maxHp(2));
  });

  it("fills again when they drink, heal or come back to life at full HP", () => {
    expect(fighterHpShare({ hp: maxHp(7), level: 7, dead: false })).toBe(1);
  });

  it("shows no bar while they're down", () => {
    expect(fighterHpShare({ hp: 0, level: 3, dead: true })).toBeNull();
  });
});
