// The Plains web checks read the numbers that float over hits. From 17 Dec 2026 they are written short
// (src/world/plains/damageNumber.ts: "9,690", "12.4K", "1.2M"), and a check that still wanted bare digits saw none of a
// Lv. 50's hits: plains-hpbar-now found "fewer than 4 damage numbers". This holds the checks to the format.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { damageNumber } from "../../src/world/plains/damageNumber";

const sourceOf = (check) => readFileSync(new URL(`../verify/checks/${check}.web.mjs`, import.meta.url), "utf8");
const SAMPLES = [7, 640, 1_234, 9_690, 12_449, 640_499, 1_249_999];

describe("the Plains checks read damage numbers as the app writes them", () => {
  test("plains-hpbar-now's pattern takes every form of a hit's number", () => {
    const found = /e\.kind === "damage" && !e\.mine && \/(.+?)\/\.test\(e\.text\)/.exec(sourceOf("plains-hpbar-now"));
    expect(found, "plains-hpbar-now: no damage-number pattern").not.toBeNull();
    const pattern = new RegExp(found[1]);
    for (const damage of SAMPLES) expect(pattern.test(damageNumber(damage)), damageNumber(damage)).toBe(true);
    for (const text of ["Blocked", "🛡12", "0"]) expect(pattern.test(text), text).toBe(false);
  });

  test("plains-caverns-deep's pattern takes a shell's hit, the shield and the number, in every form", () => {
    const found = /const shield = (\/\^🛡.+?\$\/);/u.exec(sourceOf("plains-caverns-deep"));
    expect(found, "plains-caverns-deep: no shell-number pattern").not.toBeNull();
    const pattern = new RegExp(found[1].slice(1, -1), "u");
    for (const damage of SAMPLES) expect(pattern.test(`🛡${damageNumber(damage)}`), damageNumber(damage)).toBe(true);
    expect(pattern.test(damageNumber(640)), "a hit with no shield").toBe(false);
  });

  test("plains-group-heal reads a hurt of 1,000 or more as its number", () => {
    expect(sourceOf("plains-group-heal")).toContain('Number(effect.text.replace(/,/g, ""))');
    expect(Number(damageNumber(1_234).replace(/,/g, ""))).toBe(1_234);
  });
});
