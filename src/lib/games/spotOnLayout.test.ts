import { describe, expect, it } from "vitest";
import { bandOverflows, dialHeight, dialRadius, DIAL_MAX_RADIUS, turnLayout, wheelMiddle } from "./spotOnLayout";

/** Screens the turn is laid out on: phones' points with their safe areas, and web windows (no insets). */
const SCREENS = {
  "iPhone SE": { screen: { width: 375, height: 667 }, insets: { top: 20, bottom: 0 } },
  "iPhone 17 Pro": { screen: { width: 402, height: 874 }, insets: { top: 62, bottom: 34 } },
  "iPhone 17 Pro Max": { screen: { width: 440, height: 956 }, insets: { top: 62, bottom: 34 } },
  "web, narrow": { screen: { width: 360, height: 640 }, insets: { top: 0, bottom: 0 } },
  "web, wide": { screen: { width: 1440, height: 900 }, insets: { top: 0, bottom: 0 } },
};

describe("Spot On's turn layout", () => {
  for (const [name, { screen, insets }] of Object.entries(SCREENS)) {
    it(`centres the wheel on the screen's middle on ${name}, with the bands above and below it`, () => {
      const { bar, top, dial, bottom } = turnLayout(screen, insets);
      expect(Math.abs(dial.top + wheelMiddle(dial.width) - screen.height / 2)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(dial.left + dial.width / 2 - screen.width / 2)).toBeLessThanOrEqual(0.5);
      expect(Number.isInteger(dial.top)).toBe(true);
      // In order down the screen, none overlapping the next, all inside the safe area.
      expect(bar.top).toBeGreaterThanOrEqual(insets.top);
      expect(top.top).toBeGreaterThanOrEqual(bar.top + bar.height);
      expect(top.top + top.height).toBeLessThanOrEqual(dial.top);
      expect(bottom.top).toBeGreaterThanOrEqual(dial.top + dial.height);
      expect(bottom.top + bottom.height).toBeLessThanOrEqual(screen.height - insets.bottom);
      // Room for a heading over it and a button under it, even on the smallest phone.
      expect(top.height).toBeGreaterThanOrEqual(130);
      expect(bottom.height).toBeGreaterThanOrEqual(190);
    });
  }

  it("keeps A's size: never past the 170 radius, however wide the window", () => {
    expect(dialRadius(1400)).toBe(DIAL_MAX_RADIUS);
    expect(turnLayout({ width: 1440, height: 900 }, { top: 0, bottom: 0 }).dial.width).toBe(520);
    expect(dialHeight(520)).toBe(14 + 6 + DIAL_MAX_RADIUS + 2);
  });

  it("keeps the dial clear of the bar and the home bar on a screen too short to centre it", () => {
    // A phone's browser turned sideways: the dial goes just under the bar, and the bands (scrolling) take what's left.
    const { bar, top, dial, bottom } = turnLayout({ width: 844, height: 390 }, { top: 0, bottom: 0 });
    expect(dial.top).toBeGreaterThanOrEqual(bar.top + bar.height);
    expect(top.height).toBeGreaterThanOrEqual(0);
    expect(bottom.top).toBeGreaterThanOrEqual(dial.top + dial.height);
    expect(bottom.top + bottom.height).toBeLessThanOrEqual(390);
    // Tall enough to centre: centred, whatever the insets.
    const pro = turnLayout({ width: 402, height: 874 }, { top: 62, bottom: 34 });
    expect(pro.dial.top + wheelMiddle(pro.dial.width)).toBe(437);
  });

  it("scrolls a band only when its content is taller than the band", () => {
    expect(bandOverflows(100, 200)).toBe(false);
    expect(bandOverflows(200.5, 200)).toBe(false);
    expect(bandOverflows(240, 200)).toBe(true);
  });
});
