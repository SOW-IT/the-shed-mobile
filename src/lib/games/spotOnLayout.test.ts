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
    // The dial's box is as wide as A's dial and its bezel, centred in the 520 column.
    expect(turnLayout({ width: 1440, height: 900 }, { top: 0, bottom: 0 }).dial.width).toBe(2 * (DIAL_MAX_RADIUS + 8));
    expect(dialHeight(520)).toBe(14 + 6 + DIAL_MAX_RADIUS + 2);
  });

  for (const [name, screen] of Object.entries({ "a phone's browser sideways": { width: 844, height: 390 }, "a small phone's browser sideways": { width: 568, height: 320 }, "a shorter window still": { width: 568, height: 280 } }))
    it(`keeps a usable band above and below the dial on ${name}, drawing the dial smaller if it must`, () => {
      const { bar, top, dial, bottom } = turnLayout(screen, { top: 0, bottom: 0 });
      // A line of heading above, a button below: never a band of nothing (CodeRabbit on #982: 568x320 left the top band 0 high).
      expect(top.top).toBeGreaterThanOrEqual(bar.top + bar.height);
      expect(top.height).toBeGreaterThanOrEqual(60);
      expect(bottom.height).toBeGreaterThanOrEqual(80);
      expect(top.top + top.height).toBeLessThanOrEqual(dial.top);
      expect(bottom.top).toBeGreaterThanOrEqual(dial.top + dial.height);
      expect(bottom.top + bottom.height).toBeLessThanOrEqual(screen.height);
      // The dial drawn in its box: the box's height is the drawing's, and it stays centred across.
      expect(dial.height).toBe(dialHeight(dial.width));
      expect(Math.abs(dial.left + dial.width / 2 - screen.width / 2)).toBeLessThanOrEqual(0.5);
      expect(dialRadius(dial.width)).toBeLessThan(DIAL_MAX_RADIUS);
    });

  it("draws A's size wherever the screen holds it", () => {
    for (const { screen, insets } of Object.values(SCREENS)) expect(dialRadius(turnLayout(screen, insets).dial.width)).toBe(dialRadius(Math.min(screen.width, 560) - 40));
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
