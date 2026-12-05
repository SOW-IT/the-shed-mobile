import { expect, test } from "vitest";
import { ATTACK_BOTTOM, ATTACK_SIZE, LABEL_WIDTH, labelSpot, mapBoardScale, POTION_BOTTOM, POTION_RING_SIZE, POTIONS_LIFT, POTIONS_RIGHT, potionsLifted, portalInView, SKILL_BOX_SIZE, SKILL_EDGE, SKILL_RING_SIZE, SKILL_RINGS } from "./hudLayout";

test("the potion slot goes up above the bars only where it would cover them and the Bag", () => {
  expect(potionsLifted(667, 24)).toBe(true);
  expect(potionsLifted(667, 12)).toBe(true);
  expect(potionsLifted(852, 24)).toBe(false);
  expect(potionsLifted(1280, 24)).toBe(false);
  expect(potionsLifted(1180, 24)).toBe(false);
});

test("a portal label stays on screen and below the top-right buttons", () => {
  const screen = { width: 1280, height: 800 };
  const buttons = { left: 1280 - 210, bottom: 58 };
  expect(labelSpot({ left: 400, top: 300 }, screen, buttons)).toEqual({ left: 400, top: 300 });
  const corner = labelSpot({ left: 1220, top: 20 }, screen, buttons);
  expect(corner.left).toBe(1280 - LABEL_WIDTH - 8);
  expect(corner.top).toBe(66);
  expect(labelSpot({ left: 900, top: 20 }, screen, buttons)).toEqual({ left: 900, top: 20 });
  expect(labelSpot({ left: -50, top: -30 }, screen, buttons)).toEqual({ left: 8, top: 8 });
});

test("the World map's board shrinks to fit a narrow screen, and never grows", () => {
  expect(mapBoardScale(1280)).toBe(1);
  expect(mapBoardScale(396)).toBe(1);
  expect(mapBoardScale(360)).toBeCloseTo(304 / 340);
  expect(mapBoardScale(320) * 340 + 2 * 28).toBeCloseTo(320);
});

test("a portal's label shows only while some of the portal is on screen", () => {
  const screen = { width: 800, height: 400 };
  expect(portalInView({ x: 400, y: 200 }, 100, screen)).toBe(true);
  expect(portalInView({ x: -40, y: 200 }, 100, screen)).toBe(true);
  expect(portalInView({ x: -60, y: 200 }, 100, screen)).toBe(false);
  expect(portalInView({ x: 860, y: 200 }, 100, screen)).toBe(false);
  expect(portalInView({ x: 400, y: -20 }, 100, screen)).toBe(false);
  expect(portalInView({ x: 400, y: 450 }, 100, screen)).toBe(true);
  expect(portalInView({ x: 400, y: 460 }, 100, screen)).toBe(false);
});

test("the four 50 pt skill rings clear each other, the attack button, the potion slot and the screen edges on narrow and wide landscape phones", () => {
  expect(SKILL_RING_SIZE).toBe(50);
  expect(SKILL_BOX_SIZE).toBe(54);
  const phones = [
    { width: 667, height: 375, rightEdge: 12, bottomInset: 0 },
    { width: 667, height: 375, rightEdge: 24, bottomInset: 0 },
    { width: 932, height: 430, rightEdge: 41.5, bottomInset: 21 },
    { width: 932, height: 430, rightEdge: 24, bottomInset: 0 },
  ];
  const rRing = SKILL_RING_SIZE / 2;
  const rAtk = ATTACK_SIZE / 2;
  const rPot = POTION_RING_SIZE / 2;
  for (const phone of phones) {
    const lifted = potionsLifted(phone.width, phone.rightEdge);
    const atk = { x: phone.width - (phone.rightEdge + rAtk), y: phone.bottomInset + ATTACK_BOTTOM + rAtk };
    const pot = {
      x: phone.width - (POTIONS_RIGHT + phone.rightEdge + rPot),
      y: phone.bottomInset + (lifted ? POTIONS_LIFT : 0) + POTION_BOTTOM + rPot,
    };
    const placed = SKILL_RINGS.map((spot) => {
      const right = Math.max(SKILL_EDGE, spot.right + phone.rightEdge);
      const bottom = spot.bottom + phone.bottomInset;
      return { key: spot.key, x: phone.width - (right + rRing), y: bottom + rRing, right, top: bottom + SKILL_RING_SIZE };
    });
    for (let i = 0; i < placed.length; i++) {
      const a = placed[i];
      expect(a.right).toBeGreaterThanOrEqual(SKILL_EDGE);
      expect(a.top).toBeLessThan(phone.height - 58);
      expect(Math.hypot(a.x - atk.x, a.y - atk.y)).toBeGreaterThan(rRing + rAtk + 4);
      expect(Math.hypot(a.x - pot.x, a.y - pot.y)).toBeGreaterThan(rRing + rPot + 4);
      for (let j = i + 1; j < placed.length; j++) {
        const b = placed[j];
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(SKILL_BOX_SIZE);
      }
    }
  }
});
