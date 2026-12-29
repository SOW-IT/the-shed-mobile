import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Image: "Image", StyleSheet: { create: (styles: unknown) => styles }, View: "View" }));
vi.mock("react-native-reanimated", () => ({ default: { View: "View" }, useAnimatedStyle: () => ({}) }));
vi.mock("./Mood", () => ({ useMood: () => null }));
vi.mock("./plainsArt", () => ({ TREE_ART: { round: { half: 1.6, aspect: 0.8, source: 1 } } }));

const { treeFade } = await import("./Tree");
const { originCamera } = await import("./plainsCamera");

const cam = originCamera(844, 390);
const tree = { x: 0, z: 0 };
const fade = (me: { x: number; z: number } | null) => treeFade(cam, tree, me, "round");

describe("a tree", () => {
  it("is solid with you in front of it, beside it, far behind it or away", () => {
    for (const me of [null, { x: 0, z: 0.6 }, { x: 0, z: 3 }, { x: 5, z: -1 }, { x: 0, z: -40 }]) expect(fade(me)).toBe(1);
  });

  it("lets you be seen behind it", () => {
    expect(fade({ x: 0, z: -1.5 })).toBeLessThan(0.5);
  });
});
