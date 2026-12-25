import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  DEEP_SNOW_PACE,
  hasFence,
  hasMeadow,
  HUNTING_MAPS,
  isBossKind,
  isMiniKind,
  levelToEnter,
  MAX_LEVEL,
  miniOn,
  MONSTERS,
  monstersFor,
  newField,
  newFighter,
  PLAINS,
  questsOn,
  recommendedLabel,
  snowPace,
  STEP_MS,
  tooLowFor,
  walkStep,
} from "./plains";

const T0 = 50_000;
const HERE = PLAINS.cloudtop;
const KINDS = ["cloud-lamb", "sky-ray", "thunderhead"] as const;

describe("The Cloudtop (docs/plains/plans/cloudtop.md)", () => {
  test("is up The Mountains 1's north gate and back, for Lv. 70 to the cap, with no final boss of its own", () => {
    expect(PLAINS.mountains1.portals.find((p) => p.to === "cloudtop")).toMatchObject({ side: "N", title: "The Cloudtop" });
    expect(HERE.portals).toEqual([expect.objectContaining({ to: "mountains1", side: "S", title: "The Mountains 1" })]);
    expect(recommendedLabel("cloudtop")).toBe("Lv. 70-75");
    expect(HERE.recommended[1]).toBe(MAX_LEVEL);
    expect(levelToEnter("cloudtop")).toBe(70);
    expect([tooLowFor(69, "cloudtop"), tooLowFor(70, "cloudtop")]).toEqual([true, false]);
    expect(HUNTING_MAPS).toContain("cloudtop");
    expect(HERE.boss).toBeUndefined();
    expect(miniOn("cloudtop")).toBe("big-cloud-lamb");
  });

  test("is open sky: no fence along the top, no grass, no trees", () => {
    expect([hasFence("cloudtop"), hasMeadow("cloudtop"), HERE.trees.length]).toEqual([false, false, 0]);
  });

  test("has lambs, rays and thunderheads and nothing else, each with its own spoil and own move, inside the map's levels", () => {
    expect(new Set(HERE.monsters)).toEqual(new Set(KINDS));
    expect(new Set(KINDS.map((kind) => MONSTERS[kind].spoil.id)).size).toBe(KINDS.length);
    expect(KINDS.map((kind) => MONSTERS[kind].move?.kind)).toEqual(["charge", "throw", "star"]);
    for (const kind of KINDS) {
      expect(isBossKind(kind)).toBe(false);
      expect(MONSTERS[kind].level).toBeGreaterThanOrEqual(HERE.recommended[0]);
      expect(MONSTERS[kind].level).toBeLessThanOrEqual(MAX_LEVEL);
    }
  });

  test("its five quests ask for all three kinds, so none is left alone", () => {
    expect(questsOn("cloudtop")).toEqual(["counting-sheep", "head-in-the-clouds", "silver-lining", "storm-in-a-teacup", "steal-their-thunder"]);
  });

  test("a walk through soft cloud is a wade, and firm cloud isn't", () => {
    const patch = (HERE.snow ?? [])[0];
    expect(snowPace("cloudtop", patch)).toBe(DEEP_SNOW_PACE);
    expect(snowPace("cloudtop", HERE.start)).toBe(1);
  });

  test("nobody walks off the cloud, whichever way they go", () => {
    const { edges } = HERE.layout;
    for (let i = 0; i < 16; i++) {
      const dir = { x: Math.cos((i * Math.PI) / 8), z: Math.sin((i * Math.PI) / 8) };
      let at: { x: number; z: number } = HERE.start;
      for (let step = 0; step < 300; step++) at = walkStep(at, dir, 0.2, "cloudtop") ?? at;
      expect(at.x).toBeGreaterThanOrEqual(edges.minX);
      expect(at.x).toBeLessThanOrEqual(edges.maxX);
      expect(at.z).toBeGreaterThanOrEqual(edges.minZ);
      expect(at.z).toBeLessThanOrEqual(edges.maxZ);
    }
  });

  test("a room of its own fills up with every kind and keeps them there", () => {
    const field = newField("cloudtop", T0, 7);
    addFighter(field, newFighter("a", { level: 75, exp: 0 }, HERE.start, T0));
    while (field.now < T0 + 30_000) advance(field, field.now + STEP_MS);
    expect(new Set(field.monsters.map((m) => m.kind).filter((kind) => !isMiniKind(kind)))).toEqual(new Set(KINDS));
    expect(field.monsters.length).toBeGreaterThanOrEqual(monstersFor("cloudtop", 1));
  });
});
