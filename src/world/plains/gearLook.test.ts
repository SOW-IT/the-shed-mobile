import { describe, expect, test } from "vitest";
import { BARE } from "../../../shared/plainsGear";
import { customRgb, randomLook } from "../../../shared/world";
import { bladeOf, gearColour, gearedLook } from "./gearLook";

const LOOK = { ...randomLook(() => 0.5), hat: 4 };

describe("gear as drawn in a map", () => {
  test("no armour leaves the look alone", () => {
    expect(gearedLook(LOOK, BARE)).toEqual({ look: LOOK });
  });

  test("a helmet replaces the hat, in its metal", () => {
    const worn = gearedLook(LOOK, { ...BARE, helmet: "iron-helmet" });
    expect(worn.look.hat).toBe(1);
    expect(worn.capColour).toBe(gearColour("iron-helmet"));
  });

  test("body armour tints the top", () => {
    const worn = gearedLook(LOOK, { ...BARE, body: "bronze-mail" });
    expect(customRgb(worn.look.shirt)).toBe(parseInt(gearColour("bronze-mail").slice(1), 16));
    expect(worn.look.hat).toBe(4);
  });

  test("each sword tier has its own blade, and steel a gold guard", () => {
    expect(new Set(["starter-sword", "bronze-sword", "iron-sword", "steel-sword"].map((id) => bladeOf(id as "starter-sword").blade)).size).toBe(4);
    expect(bladeOf("steel-sword").guard).not.toBe(bladeOf("starter-sword").guard);
  });
});
