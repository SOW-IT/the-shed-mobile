import { expect, test, vi } from "vitest";
import { LOOK_SIZES, lookFor, type Look } from "../../shared/world";

vi.hoisted(() => {
  require.extensions[".png"] = (module) => {
    module.exports = module.filename;
  };
});
vi.mock("react-native", () => ({ Animated: {}, Image: "Image", Easing: {}, Platform: { OS: "ios" }, Pressable: "Pressable", StyleSheet: { create: (s: object) => s }, Text: "Text", View: "View" }));

vi.mock("react-native-reanimated", () => ({ default: { View: "View" }, useAnimatedStyle: () => ({}), useFrameCallback: () => {}, useSharedValue: () => ({}) }));
vi.mock("@expo/vector-icons/Ionicons", () => ({ default: "Ionicons" }));
vi.mock("@/theme", () => ({ fonts: {} }));
vi.mock("@/lib/webOnly", () => import("../lib/webOnly"));
vi.mock("@shared/world", () => import("../../shared/world"));

const { avatarLayers, stepSwings } = await import("./Person");

const figure = { foot: { x: 120, y: 300, scale: 40, depth: 1 }, s: 40, up: 52, bob: 0 };
const upperBody = (look: Look, heading: number, strideAmp: number) => {
  const { behind, torso, head } = avatarLayers({
    figure, look, t: 0, seed: 1, pose: { x: 0, z: 0, heading, walking: strideAmp > 0, arrivesAt: 0 },
    stride: { stridePhase: 0.13, strideAmp }, doing: { kind: "hold", hand: 1, at: [0.3, 0.5], front: true, lean: 0 },
  });
  return JSON.stringify([behind, torso, head]);
};

// The Plains draws a fighter's body and head once and only moves them as they walk (`useHeldFigure`).
test("a step changes the body or head only of the looks stepSwings names", () => {
  const plain = { ...lookFor("step"), hair: 0, hat: 0, accessory: 0, outfit: 0 };
  for (const part of ["hair", "hat", "accessory", "outfit"] as const) {
    for (let choice = 0; choice < LOOK_SIZES[part]; choice++) {
      const look = { ...plain, [part]: choice };
      const swings = [0, 0.8, 2.4, 4].some((heading) => upperBody(look, heading, 0) !== upperBody(look, heading, 1));
      expect(swings, `${part} ${choice}`).toBe(stepSwings(look));
    }
  }
});
