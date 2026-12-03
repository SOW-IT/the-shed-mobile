import { describe, expect, it } from "vitest";
import { acrossFit, acrossHeightOf, acrossRows, BIG_TILE, DRAWN_GAP, HAND_GAP, isSideways, meldHalves, meldLength, meldOrder, meldRun, meldSize, meldSizeSideways, MIDDLE_MIN, PAD, pileCap, pileSizes, RIVER_GAP, ROW_GAP, ROW_PLATE, ROW_TILE_MIN, rowFit, SIDE_COLUMN, SIDE_COLUMN_WIDE, sideFit, sideSpot, TABLE_GAP, TABLE_MAX_WIDTH, tableLayout, TILE_TALL } from "./layout";

const PHONE = { width: 402, height: 874 };
// The table's height below the across seat on that phone with the two-row hand, as the mockup measured it.
const PHONE_TABLE = 284;
const counts = (n: number) => ({ mine: n, across: n, left: n, right: n });

describe("the table's width", () => {
  it.each([360, 375, 402, 430])("fits a two-row hand of 7 and 7 with the drawn tile apart, bigger than one row, across a %ipx phone", (width) => {
    const { handTwo, hand, oneRow } = tableLayout(width, 874);
    expect(PAD * 2 + 7 * handTwo + 6 * HAND_GAP + DRAWN_GAP).toBeLessThanOrEqual(width);
    expect(handTwo).toBeGreaterThan(hand * 1.5);
    expect(handTwo).toBeGreaterThanOrEqual(width >= 402 ? 52 : 46);
    expect(oneRow).toBe(false);
  });

  it.each([
    ["a tablet", 820, 1180, 56],
    ["a tablet on its side", 1180, 820, 78],
    ["a laptop window", 1280, 800, 76],
    ["a wide desktop window", 1920, 1080, 96],
  ])("lays the hand in one row on %s, the tiles much bigger than a phone's", (_, width, height, least) => {
    const l = tableLayout(width, height);
    expect(l.oneRow).toBe(true);
    expect(l.hand).toBeGreaterThanOrEqual(least);
    expect(PAD * 2 + 14 * l.hand + 13 * HAND_GAP + DRAWN_GAP).toBeLessThanOrEqual(l.width);
    // Never taller than a tenth of the window (or the two-row size on a phone), so the board keeps its room.
    expect(l.hand).toBeLessThanOrEqual(Math.max(BIG_TILE, Math.round(height * 0.1)));
  });

  it.each([360, 375, 402, 430])("fits a full hand of 14, the drawn tile apart, across a %ipx phone", (width) => {
    const { hand } = tableLayout(width, 874);
    expect(PAD * 2 + 14 * hand + 13 * HAND_GAP + DRAWN_GAP).toBeLessThanOrEqual(width);
  });

  it("grows past 560 points on a wide screen, with the window's height, up to a limit", () => {
    expect(tableLayout(1280, 800).width).toBe(1120);
    expect(tableLayout(1920, 1200).width).toBe(TABLE_MAX_WIDTH);
    expect(tableLayout(1280, 400).width).toBe(560);
    expect(tableLayout(PHONE.width, PHONE.height).width).toBe(PHONE.width);
  });

  it("fits A's and C's seat columns, both side piles and the compass across the table", () => {
    const l = tableLayout(PHONE.width, PHONE.height);
    expect(2 * SIDE_COLUMN + 2 * TABLE_GAP + l.centre).toBe(l.inner);
    expect(2 * l.sideWidth + 44 + 2 * TABLE_GAP).toBeLessThanOrEqual(l.centre);
  });
});

describe("the discard piles", () => {
  const layout = tableLayout(PHONE.width, PHONE.height);
  const cap = pileCap(layout, layout.handTwo);

  it("start big and get smaller as they grow, and are never bigger than your hand's tiles", () => {
    const sizes = [1, 6, 12, 18, 24, 30].map((n) => pileSizes({ layout, height: PHONE_TABLE, counts: counts(n), cap }));
    for (const s of sizes) {
      expect(s.across).toBeLessThanOrEqual(layout.handTwo);
      expect(s.side).toBeLessThanOrEqual(layout.handTwo);
    }
    // The table keeps the smallest size so far in a hand, so the piles never grow back even where a bigger pile happens to fit a little better.
    expect(sizes.at(-1)!.across).toBeLessThan(sizes[1].across);
    expect(sizes.at(-1)!.side).toBeLessThan(sizes[1].side);
    expect(sizes[1].across).toBeGreaterThanOrEqual(30);
    expect(sizes[2].across).toBeGreaterThanOrEqual(22);
    expect(sizes[4].across).toBeGreaterThanOrEqual(16);
  });

  it.each([1, 6, 12, 18, 24, 34])("fits %i discards each in their boxes without overlapping the middle", (n) => {
    const s = pileSizes({ layout, height: PHONE_TABLE, counts: counts(n), cap });
    const { perRow, rows } = acrossRows(n);
    expect(perRow * (s.across + RIVER_GAP) - RIVER_GAP).toBeLessThanOrEqual(layout.centre);
    expect(rows * (Math.round(s.across * TILE_TALL) + RIVER_GAP) - RIVER_GAP).toBeLessThanOrEqual(s.acrossHeight);
    expect(2 * s.acrossHeight + s.middle + 2 * TABLE_GAP).toBeLessThanOrEqual(PHONE_TABLE);
    expect(s.middle).toBeGreaterThanOrEqual(MIDDLE_MIN);
    for (let i = 0; i < n; i++) {
      for (const side of ["left", "right"] as const) {
        const at = sideSpot(i, s.side, { width: layout.sideWidth, height: s.middle }, side);
        expect(at.x).toBeGreaterThanOrEqual(0);
        expect(at.y).toBeGreaterThanOrEqual(0);
        expect(at.x + Math.round(s.side * TILE_TALL)).toBeLessThanOrEqual(layout.sideWidth);
        expect(at.y + s.side).toBeLessThanOrEqual(s.middle);
      }
    }
  });

  it("lays B's and your discards in two rows, the first on top", () => {
    expect(acrossRows(1)).toEqual({ perRow: 1, rows: 1 });
    expect(acrossRows(6)).toEqual({ perRow: 3, rows: 2 });
    expect(acrossRows(13)).toEqual({ perRow: 7, rows: 2 });
  });

  it("lays B's and your discards in one row sideways, and the middle gets the height they gave up", () => {
    expect(acrossRows(13, 1)).toEqual({ perRow: 13, rows: 1 });
    expect(acrossRows(0, 1)).toEqual({ perRow: 1, rows: 1 });
    // An iPhone 15 Pro on its side (inside the Dynamic Island's insets) and an iPhone SE, the table below the top bar and above your row.
    for (const [width, height, region] of [[734, 393, 200], [667, 375, 190]]) {
      const sideways = tableLayout(width, height, true);
      const cap = pileCap(sideways, sideways.hand);
      const twoRows = { ...sideways, sideways: false };
      // A full end-of-hand: the wall ran out, about 24 let go by everyone.
      const s = pileSizes({ layout: sideways, height: region, counts: counts(24), cap });
      const before = pileSizes({ layout: twoRows, height: region, counts: counts(24), cap });
      expect(s.acrossHeight).toBe(acrossHeightOf(s.across, 1));
      expect(24 * s.across + 23 * RIVER_GAP).toBeLessThanOrEqual(sideways.centre);
      expect(s.across).toBeGreaterThanOrEqual(18);
      expect(s.across).toBeGreaterThanOrEqual(before.across);
      expect(s.side).toBeGreaterThan(before.side);
      expect(s.middle).toBeGreaterThan(before.middle);
    }
  });

  it("stands A's and C's discards upright when they face you, in the same columns from their own seat", () => {
    const box = { width: 105, height: 100 };
    const tall = Math.round(20 * TILE_TALL);
    // Upright, each tile is 20 wide and 27 tall: three to a column in 100.
    expect([0, 1, 2, 3].map((i) => sideSpot(i, 20, box, "left", "me"))).toEqual([{ x: 0, y: 0 }, { x: 0, y: tall + RIVER_GAP }, { x: 0, y: 2 * (tall + RIVER_GAP) }, { x: 20 + RIVER_GAP, y: 0 }]);
    expect(sideSpot(0, 20, box, "right", "me")).toEqual({ x: box.width - 20, y: box.height - tall });
    // A column of upright tiles holds fewer than one of turned tiles, a row more: the fit is checked both ways.
    expect(sideFit(12, 235, 104, "me")).toBeGreaterThan(0);
    for (const facing of ["me", "owner"] as const) {
      const size = sideFit(24, 235, 134, facing);
      const spots = Array.from({ length: 24 }, (_, i) => sideSpot(i, size, { width: 235, height: 134 }, "left", facing));
      const foot = facing === "me" ? { w: size, h: Math.round(size * TILE_TALL) } : { w: Math.round(size * TILE_TALL), h: size };
      for (const at of spots) {
        expect(at.x + foot.w).toBeLessThanOrEqual(235);
        expect(at.y + foot.h).toBeLessThanOrEqual(134);
      }
    }
  });

  it("makes the wall bigger sideways, where B's and your piles are one row", () => {
    expect(tableLayout(734, 393, true).wall).toBeGreaterThan(tableLayout(734, 393, false).wall);
    expect(tableLayout(734, 393, true).wall).toBeGreaterThanOrEqual(110);
    expect(tableLayout(667, 375, true).wall).toBeGreaterThanOrEqual(100);
  });

  it("runs A's discards down from the top and C's up from the bottom, each starting at their own seat", () => {
    const box = { width: 105, height: 100 };
    const a = [0, 1, 2, 3].map((i) => sideSpot(i, 20, box, "left"));
    expect(a.map((p) => p.y)).toEqual([0, 22, 44, 66]);
    expect(a.every((p) => p.x === 0)).toBe(true);
    expect(sideSpot(4, 20, box, "left")).toEqual({ x: 29, y: 0 });
    const c = [0, 1, 2, 3].map((i) => sideSpot(i, 20, box, "right"));
    expect(c.map((p) => p.y)).toEqual([80, 58, 36, 14]);
    expect(c.every((p) => p.x === 105 - 27)).toBe(true);
    expect(sideSpot(4, 20, box, "right")).toEqual({ x: 105 - 27 - 29, y: 80 });
  });

  it("is roomier on web, and smaller but whole on a short phone", () => {
    const web = tableLayout(1280, 800);
    expect(pileSizes({ layout: web, height: 276, counts: counts(12), cap: pileCap(web, web.handTwo) }).across).toBeGreaterThan(pileSizes({ layout, height: PHONE_TABLE, counts: counts(12), cap }).across);
    const se = tableLayout(375, 667);
    const small = pileSizes({ layout: se, height: 270, counts: counts(18), cap: pileCap(se, se.hand) });
    expect(small.across).toBeGreaterThanOrEqual(14);
  });

  it("keeps A's and C's piles in columns of at least three on a wide screen, so they still run down and up", () => {
    const web = tableLayout(1100, 800);
    for (const n of [5, 8, 12]) {
      const s = pileSizes({ layout: web, height: 276, counts: counts(n), cap: pileCap(web, web.handTwo) });
      const perColumn = Math.floor((s.middle + RIVER_GAP) / (s.side + RIVER_GAP));
      expect(perColumn).toBeGreaterThanOrEqual(Math.min(n, 3));
    }
  });

  it.each([
    ["only A has discarded", { mine: 0, across: 0, left: 1, right: 0 }],
    ["B and you haven't discarded", { mine: 0, across: 0, left: 9, right: 9 }],
    ["nobody has discarded", { mine: 0, across: 0, left: 0, right: 0 }],
  ])("leaves the middle its share when %s", (_, c) => {
    const s = pileSizes({ layout, height: PHONE_TABLE, counts: c, cap });
    expect(s.acrossHeight).toBe(acrossHeightOf(s.across));
    expect(2 * s.acrossHeight + s.middle + 2 * TABLE_GAP).toBeLessThanOrEqual(PHONE_TABLE);
    expect(s.middle).toBeGreaterThan(MIDDLE_MIN);
    // A side pile is as big as when B's pile and yours hold a tile each.
    expect(s.side).toBeGreaterThanOrEqual(pileSizes({ layout, height: PHONE_TABLE, counts: { ...c, mine: 1, across: 1 }, cap }).side);
  });

  it("sizes the side piles against the middle the table renders, going compact on a very short table", () => {
    const se = tableLayout(375, 667);
    const s = pileSizes({ layout: se, height: 130, counts: { mine: 0, across: 0, left: 24, right: 0 }, cap: pileCap(se, se.hand) });
    const rendered = 130 - 2 * TABLE_GAP - 2 * acrossHeightOf(s.across);
    expect(s.middle).toBe(rendered);
    expect(s.acrossHeight).toBe(acrossHeightOf(s.across));
    const last = sideSpot(23, s.side, { width: se.sideWidth, height: s.middle }, "left");
    expect(last.y + s.side).toBeLessThanOrEqual(s.middle);
    expect(last.x + Math.round(s.side * TILE_TALL)).toBeLessThanOrEqual(se.sideWidth);
  });

  it("fits nothing to an empty pile", () => {
    expect(acrossFit(0, 100, 100)).toBe(Infinity);
    expect(sideFit(0, 100, 100)).toBe(Infinity);
  });
});

describe("the melds of A, B and C", () => {
  const layout = tableLayout(PHONE.width, PHONE.height);
  const none = { tiles: 0, melds: 0, sideways: 0 };

  it("share one size, bigger than the old concealed stack's, and fit B's row and A's and C's columns", () => {
    const size = meldSize({ layout, height: PHONE_TABLE, across: { tiles: 6, melds: 2, sideways: 2 }, left: { tiles: 3, melds: 1, sideways: 1 }, right: { tiles: 7, melds: 2, sideways: 2 } });
    expect(size).toBeGreaterThanOrEqual(22);
    expect(Math.round(size * TILE_TALL)).toBeLessThanOrEqual(SIDE_COLUMN);
    expect(7 * (size + 1) + 2 * Math.ceil(size * (TILE_TALL - 1)) + 4).toBeLessThanOrEqual(PHONE_TABLE - 74);
  });

  it("shrinks for four kongs, but never below a readable size", () => {
    const kongs = { tiles: 16, melds: 4, sideways: 4 };
    const size = meldSize({ layout, height: PHONE_TABLE, across: kongs, left: kongs, right: kongs });
    expect(size).toBeGreaterThanOrEqual(8);
    expect(size).toBeLessThan(meldSize({ layout, height: PHONE_TABLE, across: none, left: none, right: none }));
  });
});

describe("a claimed tile, laid sideways", () => {
  // You're seat 0: C (on your right) is 1, B (across) 2, A (on your left) 3.
  const pong = (from: number | null, concealed = false) => ({ tiles: [40, 41, 42], from, claimed: 42, concealed });
  const kong = (from: number) => ({ tiles: [80, 81, 82, 83], from, claimed: 80, concealed: false });

  it("goes on the side of the seat it came from, for your melds", () => {
    expect(meldOrder(pong(3), 0, 0)).toEqual({ tiles: [42, 40, 41], sideways: 0 });
    expect(meldOrder(pong(2), 0, 0)).toEqual({ tiles: [40, 42, 41], sideways: 1 });
    expect(meldOrder(pong(1), 0, 0)).toEqual({ tiles: [40, 41, 42], sideways: 2 });
  });

  it("goes on the side of the giver for B's row, which runs against B's own left to right", () => {
    // B's left is C, on your right; B's right is A, on your left.
    expect(meldOrder(pong(1), 2, 0).sideways).toBe(2);
    expect(meldOrder(pong(3), 2, 0).sideways).toBe(0);
    expect(meldOrder(pong(0), 2, 0).sideways).toBe(1);
  });

  it("goes toward the giver down A's and C's columns", () => {
    // A's left is B, at the top; A's right is you, at the bottom.
    expect(meldOrder(pong(2), 3, 0).sideways).toBe(0);
    expect(meldOrder(pong(0), 3, 0).sideways).toBe(2);
    // C's left is you, at the bottom; C's right is B, at the top.
    expect(meldOrder(pong(0), 1, 0).sideways).toBe(2);
    expect(meldOrder(pong(2), 1, 0).sideways).toBe(0);
    expect(meldOrder(kong(3), 1, 0)).toEqual({ tiles: [81, 82, 80, 83], sideways: 2 });
  });

  it("is the same seen from any seat, and from a watcher's", () => {
    expect(meldOrder(pong(3), 0, 2).sideways).toBe(2);
    expect(meldOrder(pong(3), 0, 1).sideways).toBe(meldOrder(pong(2), 3, 0).sideways);
  });

  it("isn't there for a concealed kong, or a meld nobody gave", () => {
    expect(meldOrder(pong(null), 0, 0)).toEqual({ tiles: [40, 41, 42], sideways: null });
    expect(meldOrder(pong(3, true), 0, 0).sideways).toBeNull();
    expect(meldOrder({ tiles: [40, 41, 42], from: 3, claimed: 99, concealed: false }, 0, 0).sideways).toBeNull();
  });

  it("makes a seat's melds a little longer, so they fit smaller", () => {
    const layout = tableLayout(PHONE.width, PHONE.height);
    const run = meldRun([pong(3), pong(null)], 0, 0);
    expect(run).toEqual({ tiles: 6, melds: 2, sideways: 1 });
    const flat = { ...run, sideways: 0 };
    expect(meldSize({ layout, height: 150, across: run, left: run, right: run })).toBeLessThanOrEqual(meldSize({ layout, height: 150, across: flat, left: flat, right: flat }));
  });
});

describe("sideways on a phone", () => {
  const se = tableLayout(667, 375, true);
  const pro15 = tableLayout(852 - 118, 393, true);
  const proMax = tableLayout(932 - 118, 430, true);
  const phones = [
    ["iPhone SE", se],
    ["iPhone 15 Pro", pro15],
    ["Pro Max", proMax],
  ] as const;
  const pungs = (k: number) => ({ tiles: 3 * k, melds: k, sideways: k });
  const kongs = (k: number) => ({ tiles: 4 * k, melds: k, sideways: k });

  it("detects sideways phones and keeps upright phones, tablets and desktops out", () => {
    expect(isSideways(667, 375)).toBe(true);
    expect(isSideways(852, 393)).toBe(true);
    expect(isSideways(932, 430)).toBe(true);
    expect(isSideways(375, 667)).toBe(false);
    expect(isSideways(1024, 768)).toBe(false);
    expect(isSideways(1280, 720)).toBe(false);
    expect(isSideways(1440, 900)).toBe(false);
  });

  it.each(phones)("fits 0 to 4 pungs in one row on %s without shrinking the hand", (_, layout) => {
    for (let k = 0; k <= 4; k++) {
      const r = rowFit(layout, pungs(k));
      expect(r.above).toBe(false);
      expect(r.size).toBeGreaterThanOrEqual(ROW_TILE_MIN);
      expect(r.length).toBeLessThanOrEqual(layout.inner);
      expect(r.size).toBe(layout.hand);
    }
  });

  it("locks in the sideways hand sizes and SE four-kong fit", () => {
    expect(se.hand).toBe(41);
    expect(pro15.hand).toBe(46);
    expect(proMax.hand).toBe(52);
    const r = rowFit(se, kongs(4));
    expect(r.size).toBe(36);
    expect(r.above).toBe(false);
  });

  it("fits the hand-computed row length on SE for 0 to 4 pungs", () => {
    for (let k = 0; k <= 4; k++) {
      const run = pungs(k);
      const r = rowFit(se, run);
      const length = ROW_PLATE + ROW_GAP + (14 - 3 * k) * r.size + (13 - 3 * k) * HAND_GAP + DRAWN_GAP + (k ? meldLength(run, r.meld) + ROW_GAP : 0);
      expect(length).toBeLessThanOrEqual(se.inner);
    }
  });

  it("moves melds above on a narrow width without shrinking the hand below its layout size", () => {
    const layout = tableLayout(540, 300, true);
    const r = rowFit(layout, kongs(4));
    expect(r.above).toBe(true);
    expect(r.size).toBe(layout.hand);
  });

  it("lays out sideways tables with wide side columns while leaving upright tables unchanged", () => {
    for (const [, layout] of phones) {
      expect(layout.oneRow).toBe(true);
      expect(layout.handTwo).toBe(layout.hand);
      expect(layout.side).toBe(SIDE_COLUMN_WIDE);
      expect(layout.centre).toBe(layout.inner - 2 * (SIDE_COLUMN_WIDE + TABLE_GAP));
    }
    expect(tableLayout(375, 667).side).toBe(SIDE_COLUMN);
  });

  it("splits three melds into halves of two and one", () => {
    const meld = { tiles: [0, 1, 2], from: null, claimed: null, concealed: false };
    const [first, second] = meldHalves([meld, meld, meld], 1, 0);
    expect(first.melds).toBe(2);
    expect(second.melds).toBe(1);
    expect(first.tiles + second.tiles).toBe(9);
  });

  it("sizes sideways melds and lets four pungs use two columns", () => {
    const empty = { tiles: 0, melds: 0, sideways: 0 };
    const noneSize = meldSizeSideways({ layout: se, height: 240, acrossLength: 200, across: empty, left: [empty, empty], right: [empty, empty] });
    expect(noneSize).toBeGreaterThanOrEqual(8);
    expect(noneSize).toBeLessThanOrEqual(40);
    const twoPungs = pungs(2);
    const leftSize = meldSizeSideways({ layout: se, height: 240, acrossLength: 200, across: empty, left: [twoPungs, twoPungs], right: [empty, empty] });
    expect(leftSize).toBeGreaterThanOrEqual(12);
    expect(leftSize).toBeLessThanOrEqual(noneSize);
  });
});

describe("side piles fit their box as placed", () => {
  // A review's case: a 15 Pro on its side with 24 discards each; the fit once used the exact tile height and
  // sideSpot the rounded one, so C's pile ran outside its box.
  it.each(["me", "owner"] as const)("every spot sideSpot gives is inside the box (%s)", (facing) => {
    for (const [width, height] of [[217, 156], [200, 150], [120, 300], [160, 90]]) {
      for (const count of [6, 12, 18, 24, 30]) {
        const tile = sideFit(count, width, height, facing);
        const { wide, tall } = facing === "me" ? { wide: tile, tall: Math.round(tile * TILE_TALL) } : { wide: Math.round(tile * TILE_TALL), tall: tile };
        for (let i = 0; i < count; i++) {
          const spot = sideSpot(i, tile, { width, height }, "left", facing);
          expect(spot.x + wide).toBeLessThanOrEqual(width);
          expect(spot.y + tall).toBeLessThanOrEqual(height);
        }
      }
    }
  });
});
