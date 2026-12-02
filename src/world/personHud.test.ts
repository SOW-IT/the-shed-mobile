import { describe, expect, test, vi } from "vitest";

vi.mock("react-native", () => ({ Animated: {}, Easing: {}, Platform: { OS: "ios" }, Pressable: {}, StyleSheet: { create: (s: object) => s }, Text: {}, View: {} }));
vi.mock("@expo/vector-icons/Ionicons", () => ({ default: { glyphMap: {} } }));
vi.mock("./settings", () => ({ useBatterySaver: () => false }));
vi.mock("./popShadow", () => ({ popShadow: () => ({}) }));
vi.mock("./palette", () => ({ hud: {} }));

describe("the person menu's width", () => {
  test("six actions (with the door) still fit a 375pt phone", async () => {
    const { hudWidth } = await import("./PersonHud");
    expect(hudWidth(5)).toBeLessThanOrEqual(375 - 12);
    expect(hudWidth(6)).toBeLessThanOrEqual(375 - 12);
    expect(hudWidth(6)).toBeGreaterThan(hudWidth(5));
  });
});
