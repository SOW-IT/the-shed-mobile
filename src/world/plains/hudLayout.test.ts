import { describe, expect, test } from "vitest";
import { OPENING_HEIGHT } from "./worldMapLayout";
import { TILT } from "./plainsCamera";
import { artOf, PLAINS, PLAINS_MAPS } from "../../../shared/plains";
import { ULTIMATE_SIZE, ATTACK_BOTTOM, ATTACK_NUDGE, ATTACK_SIZE, barsHalfWidth, barsSpan, clashes, dotInBoard, MINIMAP_CORNER, MINIMAP_DOT_EDGE, MINIMAP_RIM, MINIMAP_WIDTH, minimapArea, minimapLayout, sightInBoard, NOTICE_HEIGHT, NOTICE_MIN_WIDTH, noticeSpan, noticeSpot, defaultSpots, fitSpots, HUD_GRID, HUD_PIECES, LABEL_WIDTH, labelSpot, POTION_BOTTOM, POTION_RING_SIZE, POTIONS_LIFT, placeSpot, POTIONS_RIGHT, shownSpots, potionsLifted, portalInView, SKILL_BOX_SIZE, snapSpot, spotBounds, spotOf, type HudLayout, type HudScreen, SKILL_EDGE, SKILL_RING_SIZE, SKILL_RINGS, worldMapZoom } from "./hudLayout";

test("the potion slot goes up above the bars only where it would cover them and the Bag", () => {
  expect(potionsLifted(667, 24)).toBe(true);
  expect(potionsLifted(667, 12)).toBe(true);
  expect(potionsLifted(852, 24)).toBe(false);
  expect(potionsLifted(1280, 24)).toBe(false);
  expect(potionsLifted(1180, 24)).toBe(false);
});

test("the HP and EXP bars grow with the screen, from 280 to 360 wide, and stop short of the potion slot", () => {
  expect(barsHalfWidth(667, 24)).toBe(140);
  expect(barsHalfWidth(760, 24)).toBe(164);
  expect(barsHalfWidth(852, 24)).toBe(180);
  expect(barsHalfWidth(1280, 24)).toBe(180);
  for (const width of [760, 852, 932]) {
    const potionLeft = width - (POTIONS_RIGHT + 24) - POTION_RING_SIZE;
    expect(width / 2 + barsHalfWidth(width, 24)).toBeLessThanOrEqual(potionLeft - 8);
  }
});

test("on a phone held upright the bars end short of the Q ring, so it no longer covers the HP numbers", () => {
  for (const [width, rightEdge] of [[320, 24], [375, 12], [390, 24], [393, 12], [430, 12]]) {
    const bars = barsSpan(width, rightEdge);
    const ringLeft = width - (SKILL_RINGS[0].right + rightEdge) - SKILL_RING_SIZE;
    expect(bars.left + bars.width).toBeLessThanOrEqual(ringLeft - 8);
    expect(bars.left).toBeGreaterThanOrEqual(8);
  }
  expect(barsSpan(390, 24)).toEqual({ left: 8, width: 200 });
});

test("turned sideways or on a desktop the bars stay centred, as before", () => {
  for (const width of [667, 760, 852, 932, 1280]) {
    const bars = barsSpan(width, 24);
    expect(bars.left).toBe(width / 2 - barsHalfWidth(width, 24));
    expect(bars.width).toBe(2 * barsHalfWidth(width, 24));
  }
});

test("the default HUD keeps clear of the bars wherever they sit", () => {
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
    const screen: HudScreen = { width, height, rightEdge: 12, insets: { top: 0, bottom: 0 } };
    const spots = defaultSpots(screen);
    for (const piece of HUD_PIECES) expect(clashes(piece, spotOf(spots, piece), [], screen)).toBe(false);
  }
});

describe("the minimap and chat", () => {
  const art = { minX: -12, maxX: 12, minZ: -10.8, maxZ: 10.8 };
  const buttons = (width: number, right = 0) => ({ left: width - right - (14 + 4 * 44 + 3 * 8), bottom: 58 });

  test("both settings meet the safe corner and leave chat beside the map", () => {
    for (const [width, left, right] of [[667, 0, 0], [874, 62, 62], [1280, 0, 0], [2560, 0, 0]]) {
      const row = buttons(width, right);
      for (const setting of ["big", "small"] as const) {
        const { mapBox, chat } = minimapLayout(width, { left, top: 0 }, row, setting, art);
        expect(mapBox.left).toBe(left);
        expect(mapBox.top).toBe(0);
        expect(mapBox.width).toBe(setting === "big" ? Math.min(MINIMAP_WIDTH.big, row.left - left - 24 - 200) : MINIMAP_WIDTH.small);
        const area = minimapArea(art);
        expect(mapBox.height / mapBox.width).toBeCloseTo(((area.maxZ - area.minZ) / 21.6) * (768 / 1376));
        expect(chat.left).toBeGreaterThan(mapBox.left + mapBox.width);
        expect(chat.left + chat.width).toBeLessThan(row.left);
        expect(chat.width).toBeGreaterThanOrEqual(200);
        expect(chat.width).toBeLessThanOrEqual(520);
      }
    }
  });

  test("chat stays beside a flexible large board on phone browsers", () => {
    for (const [width, expected] of [[622, 184], [650, 212], [657, 219], [658, 220]]) {
      const row = buttons(width);
      const { mapBox, chat } = minimapLayout(width, { left: 0, top: 0 }, row, "big", art);
      expect(mapBox.width).toBe(expected);
      expect(chat.width).toBe(200);
      expect(chat.left).toBeGreaterThan(mapBox.width);
      expect(chat.left + chat.width).toBeLessThan(row.left);
    }
  });

  test("on narrow screens the map clears the buttons and chat starts below the name", () => {
    const insets = { left: 0, top: 48 };
    for (const width of [320, 375, 390, 430, 568]) {
      const row = buttons(width);
      const { mapBox, chat } = minimapLayout(width, insets, row, "big", art);
      expect(mapBox.top).toBe(insets.top);
      expect(mapBox.width).toBe(Math.min(MINIMAP_WIDTH.big, row.left - 8 - MINIMAP_RIM));
      expect(chat.top).toBeGreaterThan(mapBox.top + mapBox.height + 8 + 20);
      expect(chat.left + chat.width).toBeLessThanOrEqual(width / 2);
    }
    expect(minimapLayout(375, insets, buttons(375), "small", art).mapBox.width).toBe(Math.min(MINIMAP_WIDTH.small, buttons(375).left - 8 - MINIMAP_RIM));
  });

  // Daniel, 16 Dec, on 2.17.159: "the latest release for minimap still looks quite broken". The status bar sat over
  // the panel, the picture's sky left a pale band along its top with the path cut off at the bottom, and dots and the
  // camera's rectangle ran off its edges. Every map, on each screen the field is drawn on.
  const screens = [
    // An iPhone 17 Pro upright with the field drawn turned: the island and status bar run down the game's left.
    { name: "iPhone turned", width: 874, insets: { left: 62, top: 0, right: 34 } },
    // Turned to landscape by the app, the island on either side: the safe area is the same both ways.
    { name: "iPhone landscape", width: 874, insets: { left: 62, top: 0, right: 62 } },
    { name: "phone browser", width: 844, insets: { left: 0, top: 0, right: 0 } },
    { name: "desktop", width: 1280, insets: { left: 0, top: 0, right: 0 } },
    // A status bar kept over the top of a landscape screen.
    { name: "status bar", width: 874, insets: { left: 62, top: 24, right: 62 } },
    { name: "upright", width: 390, insets: { left: 0, top: 47, right: 0 } },
  ];

  test.each(screens)("the drawing fills the board and the board sits inside the safe area ($name)", ({ width, insets }) => {
    for (const map of PLAINS_MAPS) {
      for (const setting of ["big", "small"] as const) {
        const { panel, mapBox: board, picture, name } = minimapLayout(width, insets, buttons(width, insets.right), setting, artOf(map));
        const where = `${map}, ${setting}`;
        // The backing meets the screen's own corner, and its rim lies outside the board.
        const rims = { left: insets.left > 0 ? MINIMAP_RIM : 0, top: insets.top > 0 ? MINIMAP_RIM : 0 };
        expect({ left: panel.rimLeft, top: panel.rimTop }, where).toEqual(rims);
        expect({ left: panel.left, top: panel.top }, where).toEqual({ left: insets.left - rims.left, top: insets.top - rims.top });
        expect(board.left + board.width + MINIMAP_RIM, where).toBeCloseTo(panel.left + panel.width, 6);
        expect(board.top + board.height + MINIMAP_RIM, where).toBeCloseTo(panel.top + panel.height, 6);
        // Everything drawn is inside the safe area: clear of the island and the status bar.
        expect(board.left, where).toBeGreaterThanOrEqual(insets.left);
        expect(board.top, where).toBeGreaterThanOrEqual(insets.top);
        expect(name.left, where).toBeGreaterThanOrEqual(insets.left);
        expect(name.top, where).toBeGreaterThanOrEqual(panel.top + panel.height);
        // The picture covers the whole board, with nothing above the fence strip showing and nothing cut at the bottom.
        const area = minimapArea(artOf(map));
        const k = board.width / (area.maxX - area.minX);
        expect(picture.left, where).toBe(0);
        expect(picture.width, where).toBe(board.width);
        expect(picture.top, where).toBeLessThanOrEqual(0);
        expect(picture.top + picture.height, where).toBeCloseTo(board.height, 6);
        expect(-picture.top, where).toBeCloseTo((area.minZ - artOf(map).minZ) * k * TILT, 6);
        // Every gate, closed gate and crystal shows whole on the board.
        const spots = [...PLAINS[map].portals, ...(PLAINS[map].shut ? [PLAINS[map].shut] : []), ...(PLAINS[map].cave?.crystals ?? [])];
        for (const spot of spots) {
          const dot = dotInBoard({ left: (spot.x - area.minX) * k, top: (spot.z - area.minZ) * k * TILT }, board.width, board.height);
          expect(dot.left - MINIMAP_DOT_EDGE, where).toBeGreaterThanOrEqual(0);
          expect(dot.top - MINIMAP_DOT_EDGE, where).toBeGreaterThanOrEqual(0);
          expect(dot.left + MINIMAP_DOT_EDGE, where).toBeLessThanOrEqual(board.width);
          expect(dot.top + MINIMAP_DOT_EDGE, where).toBeLessThanOrEqual(board.height);
        }
      }
    }
  });

  test("the minimap draws from the fence strip down, without the sky over it", () => {
    for (const map of PLAINS_MAPS) {
      const art = artOf(map);
      const area = minimapArea(art);
      expect(area.minZ, map).toBeGreaterThan(art.minZ);
      // The fence and a gate in it stay on the board.
      expect(area.minZ, map).toBeLessThan(-8.5 - 0.5);
      expect({ ...area, minZ: 0 }).toEqual({ ...art, minZ: 0 });
    }
  });

  test("with the sky left out, the board is still at least as big as #977's (Daniel: \"a bit bigger overall\")", () => {
    // #977 on The Plains 1: 220 by 123 and 150 by 84, the picture's own shape.
    const old = { big: 220, small: 150 };
    for (const setting of ["big", "small"] as const) {
      const { mapBox } = minimapLayout(874, { left: 62, top: 0 }, buttons(874, 62), setting, artOf("plains1"));
      expect(mapBox.width).toBeGreaterThanOrEqual(old[setting]);
      expect(mapBox.height).toBeGreaterThanOrEqual((old[setting] * 768) / 1376 - 0.5);
    }
  });

  test("a dot on the board's edge moves in to show whole, and one inside stays put", () => {
    expect(dotInBoard({ left: 50, top: 40 }, 220, 110)).toEqual({ left: 50, top: 40 });
    expect(dotInBoard({ left: -3, top: 40 }, 220, 110)).toEqual({ left: MINIMAP_DOT_EDGE, top: 40 });
    expect(dotInBoard({ left: 50, top: 112 }, 220, 110)).toEqual({ left: 50, top: 110 - MINIMAP_DOT_EDGE });
    // In the rounded bottom-right corner, it goes back inside the curve: all of the dot within the corner's circle.
    const corner = dotInBoard({ left: 230, top: 120 }, 220, 110);
    expect(Math.hypot(corner.left - (220 - MINIMAP_CORNER), corner.top - (110 - MINIMAP_CORNER)) + MINIMAP_DOT_EDGE).toBeLessThanOrEqual(MINIMAP_CORNER + 1e-9);
    // Along the bottom edge, short of the corner, it is not moved further in.
    expect(dotInBoard({ left: 200, top: 120 }, 220, 110)).toEqual({ left: 200, top: 110 - MINIMAP_DOT_EDGE });
  });

  test("the camera's rectangle is cut to the board so all four sides show", () => {
    expect(sightInBoard({ left: 20, top: 10, width: 100, height: 50 }, 220, 110)).toEqual({ left: 20, top: 10, width: 100, height: 50 });
    expect(sightInBoard({ left: -10, top: 80, width: 100, height: 50 }, 220, 110)).toEqual({ left: 0, top: 80, width: 90, height: 30 });
    expect(sightInBoard({ left: 200, top: -20, width: 100, height: 50 }, 220, 110)).toEqual({ left: 200, top: 0, width: 20, height: 30 });
  });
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

test("the World map opens larger on a tall screen, up to 1.4 times, never below its own size (Daniel, 7 Dec)", () => {
  expect(worldMapZoom(812, 208)).toBe(1.4);
  expect(worldMapZoom(430, 208)).toBeCloseTo(250 / 208, 5);
  expect(worldMapZoom(375, 208)).toBe(1);
  // The island is taller than the board was; the map still opens at the size it did, upright and sideways.
  expect(worldMapZoom(844, OPENING_HEIGHT)).toBe(1.4);
  expect(worldMapZoom(390, OPENING_HEIGHT)).toBe(1);
  expect(worldMapZoom(375, OPENING_HEIGHT)).toBe(1);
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
    const atk = { x: phone.width - (phone.rightEdge + ATTACK_NUDGE + rAtk), y: phone.bottomInset + ATTACK_BOTTOM + rAtk };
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

describe("the HUD editor's layout", () => {
  const narrow: HudScreen = { width: 667, height: 375, rightEdge: 24, insets: { top: 0, bottom: 0 } };
  const wide: HudScreen = { width: 932, height: 430, rightEdge: 41.5, insets: { top: 0, bottom: 21 } };
  const placedOf = (spots: HudLayout) => HUD_PIECES.map((piece) => ({ piece, spot: spotOf(spots, piece) }));
  const valid = (spots: HudLayout, screen: HudScreen) => {
    for (const piece of HUD_PIECES) {
      const spot = spotOf(spots, piece);
      const bounds = spotBounds(piece, screen);
      expect(spot.right).toBeGreaterThanOrEqual(bounds.right.from);
      expect(spot.right).toBeLessThanOrEqual(bounds.right.to);
      expect(spot.bottom).toBeGreaterThanOrEqual(bounds.bottom.from);
      expect(spot.bottom).toBeLessThanOrEqual(bounds.bottom.to);
      expect(clashes(piece, spot, placedOf(spots), screen)).toBe(false);
    }
  };

  test("the default layout has the attack button 12 pt in from the edge (Daniel, 8 Dec), on narrow and wide phones, and nothing in it overlaps", () => {
    expect(defaultSpots(narrow)).toEqual({
      skills: [{ right: 124, bottom: 40 }, { right: 112, bottom: 94 }, { right: 104, bottom: 160 }, { right: 44, bottom: 182 }],
      potion: { right: 172, bottom: 86 },
      attack: { right: 36, bottom: 26 },
      ultimate: { right: 47, bottom: 114 },
    });
    expect(defaultSpots(wide)).toEqual({
      skills: [{ right: 141.5, bottom: 61 }, { right: 129.5, bottom: 115 }, { right: 121.5, bottom: 181 }, { right: 61.5, bottom: 203 }],
      potion: { right: 189.5, bottom: 43 },
      attack: { right: 53.5, bottom: 47 },
      ultimate: { right: 64.5, bottom: 135 },
    });
    for (const screen of [narrow, wide]) {
      const spots = defaultSpots(screen);
      for (const piece of HUD_PIECES) expect(clashes(piece, spotOf(spots, piece), placedOf(spots), screen)).toBe(false);
      expect(fitSpots(undefined, screen)).toEqual(spots);
    }
  });

  test("the Ultimate button sits just above the attack button, centred on it, and a layout saved before it existed keeps every other piece where it was saved and puts the button above the attack button", () => {
    for (const screen of [narrow, wide]) {
      const spots = defaultSpots(screen);
      expect(spots.ultimate.right + ULTIMATE_SIZE / 2).toBe(spots.attack.right + ATTACK_SIZE / 2);
      const gap = spots.ultimate.bottom - (spots.attack.bottom + ATTACK_SIZE);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(12);
      const { ultimate, ...older } = spots;
      const fitted = fitSpots(older, screen);
      expect(fitted.skills).toEqual(fitSpots({ ...older, ultimate: { right: 400, bottom: 240 } }, screen).skills);
      expect(fitted.attack).toEqual(snapSpot("attack", older.attack, screen));
      expect(fitted.ultimate.bottom).toBeGreaterThanOrEqual(fitted.attack.bottom + ATTACK_SIZE);
      valid(fitted, screen);
      const crowded = { ...older, skills: [older.skills[0], older.skills[1], ultimate, older.skills[3]] };
      const pushed = fitSpots(crowded, screen);
      expect(clashes("ultimate", pushed.ultimate, [{ piece: 2, spot: pushed.skills[2] }], screen)).toBe(false);
      valid(pushed, screen);
      const kept = fitSpots({ ...older, ultimate: { right: 200, bottom: 200 } }, screen);
      expect(kept.ultimate).toEqual(snapSpot("ultimate", { right: 200, bottom: 200 }, screen));
    }
  });

  test("a dropped slot snaps to the 16 pt grid", () => {
    expect(snapSpot("potion", { right: 203, bottom: 150 }, wide)).toEqual({ right: 208, bottom: 144 });
    const moved = placeSpot(defaultSpots(wide), "potion", { right: 203, bottom: 150 }, wide);
    expect(moved.potion).toEqual({ right: 208, bottom: 144 });
    expect(moved.skills).toEqual(defaultSpots(wide).skills);
  });

  test("a hidden Ultimate button takes no room in the editor and isn't saved", () => {
    const shown = HUD_PIECES.filter((piece) => piece !== "ultimate");
    for (const screen of [narrow, wide]) {
      const at = defaultSpots(screen).skills[0];
      const landed = placeSpot(defaultSpots(screen), 0, at, screen, shown).skills[0];
      const hiddenThere = { ...defaultSpots(screen), ultimate: landed };
      expect(placeSpot(hiddenThere, 0, at, screen, shown).skills[0]).toEqual(landed);
      expect(placeSpot(hiddenThere, 0, at, screen).skills[0]).not.toEqual(landed);
    }
    expect(shownSpots(defaultSpots(wide), false)).not.toHaveProperty("ultimate");
    expect(shownSpots(defaultSpots(wide), true).ultimate).toEqual(defaultSpots(wide).ultimate);
  });

  test("slots stay in the right half, below the top buttons and inside the safe area", () => {
    expect(snapSpot("potion", { right: 600, bottom: 1000 }, narrow)).toEqual({ right: 288, bottom: 256 });
    expect(snapSpot(0, { right: 600, bottom: 1000 }, narrow)).toEqual({ right: 272, bottom: 240 });
    expect(snapSpot(0, { right: -50, bottom: -50 }, wide)).toEqual({ right: 32, bottom: 32 });
    expect(snapSpot(0, { right: -50, bottom: -50 }, narrow)).toEqual({ right: 16, bottom: 16 });
    for (const screen of [narrow, wide]) {
      const far = placeSpot(defaultSpots(screen), 2, { right: screen.width, bottom: screen.height }, screen);
      expect(far.skills[2].right + 50).toBeLessThanOrEqual(screen.width / 2);
      valid(far, screen);
    }
  });

  test("a slot dropped on another slot or the attack button moves to the nearest free grid cell", () => {
    for (const screen of [narrow, wide]) {
      const spots = defaultSpots(screen);
      const onSlot = placeSpot(spots, 3, spots.skills[0], screen);
      valid(onSlot, screen);
      expect(onSlot.skills[3]).not.toEqual(spots.skills[3]);
      expect(Math.abs(onSlot.skills[3].right - spots.skills[0].right) + Math.abs(onSlot.skills[3].bottom - spots.skills[0].bottom)).toBeLessThanOrEqual(10 * HUD_GRID);
      const onAttack = placeSpot(spots, "potion", { right: spots.attack.right + 20, bottom: spots.attack.bottom + 20 }, screen);
      valid(onAttack, screen);
      expect(onAttack.potion).not.toEqual({ right: spots.attack.right + 20, bottom: spots.attack.bottom + 20 });
    }
  });

  test("the attack button moves like a ring: it snaps to the grid, stays in the right half and off the other rings", () => {
    for (const screen of [narrow, wide]) {
      const spots = defaultSpots(screen);
      const up = placeSpot(spots, "attack", { right: 200, bottom: 180 }, screen);
      valid(up, screen);
      expect(up.attack).toEqual(snapSpot("attack", { right: 200, bottom: 180 }, screen));
      expect(up.skills).toEqual(spots.skills);
      const far = placeSpot(spots, "attack", { right: screen.width, bottom: 0 }, screen);
      expect(far.attack.right + ATTACK_SIZE).toBeLessThanOrEqual(screen.width / 2);
      valid(far, screen);
      const onRing = placeSpot(spots, "attack", spots.skills[1], screen);
      valid(onRing, screen);
    }
  });

  test("a layout saved before the attack button moved keeps the button at its default, on the grid, and rings saved where it now sits step aside", () => {
    for (const screen of [narrow, wide]) {
      const { attack, ...older } = defaultSpots(screen);
      const oldQ = { right: 92 + screen.rightEdge, bottom: 34 + screen.insets.bottom };
      const fitted = fitSpots({ ...older, skills: [oldQ, ...older.skills.slice(1)] }, screen);
      expect(fitted.attack).toEqual(snapSpot("attack", attack, screen));
      valid(fitted, screen);
      const moved = { ...defaultSpots(screen), attack: { right: 160, bottom: 160 } };
      expect(fitSpots(moved, screen).attack).toEqual(snapSpot("attack", moved.attack, screen));
    }
  });

  test("slots stay off the HP bars", () => {
    const moved = placeSpot(defaultSpots(wide), 0, { right: 256, bottom: 32 }, wide);
    expect(moved.skills[0]).not.toEqual({ right: 256, bottom: 32 });
    valid(moved, wide);
    expect(clashes(0, { right: 256, bottom: 32 }, [], wide)).toBe(true);
    expect(clashes(0, { right: 400, bottom: 32 }, [], wide)).toBe(true);
    expect(clashes(0, { right: 256, bottom: 112 }, [], wide)).toBe(false);
  });

  test("with no free cell left, the drop is refused and the slot stays put", () => {
    const tiny: HudScreen = { width: 240, height: 200, rightEdge: 24, insets: { top: 0, bottom: 0 } };
    const spots = defaultSpots(tiny);
    expect(placeSpot(spots, 1, { right: 30, bottom: 30 }, tiny)).toBe(spots);
    expect(fitSpots(spots, tiny)).toEqual(defaultSpots(tiny));
  });

  test("a layout saved on a big screen comes back valid on a smaller one, and unchanged on the same one", () => {
    let spots = defaultSpots(wide);
    spots = placeSpot(spots, "potion", { right: 400, bottom: 240 }, wide);
    spots = placeSpot(spots, 0, { right: 368, bottom: 32 }, wide);
    spots = placeSpot(spots, 1, { right: 400, bottom: 160 }, wide);
    spots = placeSpot(spots, 2, { right: 240, bottom: 96 }, wide);
    spots = placeSpot(spots, 3, { right: 160, bottom: 192 }, wide);
    spots = placeSpot(spots, "attack", { right: 64, bottom: 48 }, wide);
    spots = placeSpot(spots, "ultimate", { right: 64, bottom: 144 }, wide);
    valid(spots, wide);
    expect(fitSpots(spots, wide)).toEqual(spots);
    const onNarrow = fitSpots(spots, narrow);
    valid(onNarrow, narrow);
    expect(onNarrow.potion.right).toBeLessThan(spots.potion.right);
  });
});

describe("the class advancement notice's span above the bars", () => {
  const screens = [
    { width: 900, height: 700 },
    { width: 667, height: 375 },
  ];
  const rightEdge = 24;
  const boxesOf = (screen: { width: number; height: number }) => {
    const spots = defaultSpots({ ...screen, rightEdge, insets: { top: 0, bottom: 0 } });
    return [
      ...spots.skills.map((spot) => ({ right: spot.right - 2, bottom: spot.bottom - 2, size: SKILL_BOX_SIZE })),
      { right: spots.potion.right, bottom: spots.potion.bottom, size: POTION_RING_SIZE },
      { right: spots.attack.right, bottom: spots.attack.bottom, size: ATTACK_SIZE },
    ];
  };

  test("sits over the bars' width when nothing is beside it", () => {
    expect(noticeSpan(900, 64, [])).toEqual({ left: 310, width: 280 });
  });

  test("keeps clear of every default ring at 900x700 and 667x375, with or without a party", () => {
    for (const screen of screens) {
      for (const bottom of [64, 64 + 34]) {
        const span = noticeSpan(screen.width, bottom, boxesOf(screen));
        expect(span.width).toBeGreaterThan(240);
        for (const box of boxesOf(screen)) {
          const boxLeft = screen.width - box.right - box.size;
          const overlapsAcross = boxLeft < span.left + span.width && screen.width - box.right > span.left;
          const overlapsUp = box.bottom < bottom + NOTICE_HEIGHT && box.bottom + box.size > bottom;
          expect(overlapsAcross && overlapsUp).toBe(false);
        }
      }
    }
  });

  test("a ring moved into the band on the left pushes the notice's left edge past it", () => {
    expect(noticeSpan(900, 64, [{ right: 560, bottom: 70, size: 50 }])).toEqual({ left: 346, width: 244 });
  });

  test("a ring near the middle that would leave it narrower than it reads moves the notice up above the ring, at full width", () => {
    const ring = { right: 400, bottom: 96, size: 54 };
    expect(noticeSpan(900, 64, [ring]).width).toBeLessThan(NOTICE_MIN_WIDTH);
    expect(noticeSpot({ width: 900, height: 700, top: 0 }, 64, [ring])).toEqual({ left: 310, width: 280, bottom: 156 });
  });

  test("with room beside the rings it stays just above the bars", () => {
    const screen = { width: 667, height: 375 };
    expect(noticeSpot({ ...screen, top: 0 }, 64, boxesOf(screen))).toEqual({ ...noticeSpan(667, 64, boxesOf(screen)), bottom: 64 });
  });

  test("never lifts it past the top of the screen's HUD room; it keeps the widest spot it found", () => {
    const ring = { right: 400, bottom: 220, size: 54 };
    const low = { right: 400, bottom: 70, size: 54 };
    const spot = noticeSpot({ width: 900, height: 375, top: 0 }, 64, [low, ring]);
    expect(spot.bottom + NOTICE_HEIGHT).toBeLessThanOrEqual(375);
  });
});
