import { describe, expect, test } from "vitest";
import { MONSTERS, PLAINS, PLAINS_MAPS, QUEST_IDS, QUESTS, spoilPrice, type PlainsMap } from "./plains";
import { CLASS_QUEST_COINS } from "./plainsJobs";

/**
 * Daniel, 10 Dec 2026: "everything up to lvl 30 area should be 1 coin drops and from lvl 30 to 60 it should be 2
 * coins, also all the quests should have 30% less coins than current and round down". A map counts by the first
 * level of its band, as its label reads: The Ruins 2 (Lv. 27-31) pays 1, The Ruins 3 (Lv. 31-35) pays 2.
 */
const AREA_DROP: Record<PlainsMap, 1 | 2 | null> = {
  plains1: 1,
  plains2: 1,
  plains3: 1,
  forest1: 1,
  forest2: 1,
  forest3: 1,
  beach1: 1,
  beach2: 1,
  highlands1: 1,
  highlands2: 1,
  highlands3: 1,
  ruins1: 1,
  ruins2: 1,
  ruins3: 2,
  mountains1: 2,
  mountains2: 2,
  mountains3: 2,
  desert1: 2,
  desert2: 2,
  desert3: 2,
  outpost: null,
  cavecamp: null,
  caverns1: 2,
  caverns2: 2,
  caverns3: 2,
  caverns4: 2,
};

/**
 * Daniel, 15 Dec 2026: "lower the amount of coins you get from quests by 30%". 70% to the nearest coin, a half
 * rounding down so no cut is less than 30% by rounding up, and never below 1 for a quest that pays.
 */
const questCoinCut = (coins: number) => (coins === 0 ? 0 : Math.max(1, Math.ceil((7 * coins - 5) / 10)));

/** Each quest's coins before 10 Dec, after that cut (Math.floor(before * 0.7)), and after 15 Dec's (questCoinCut). */
const QUEST_COINS: Record<string, readonly [before10Dec: number, before15Dec: number, now: number]> = {
  "snail-trouble": [1, 0, 0],
  "more-snail-trouble": [2, 1, 1],
  "feeling-blue": [1, 0, 0],
  "still-feeling-blue": [3, 2, 1],
  stumped: [1, 0, 0],
  "still-stumped": [4, 2, 1],
  "into-the-woods": [5, 3, 2],
  "deeper-into-the-woods": [6, 4, 3],
  "snail-season": [4, 2, 1],
  "deep-blue": [6, 4, 3],
  "stumped-for-good": [7, 4, 3],
  "lost-in-the-woods": [7, 4, 3],
  "horns-and-goo": [6, 4, 3],
  "more-horns-and-goo": [7, 4, 3],
  "the-dark-woods": [8, 5, 3],
  "monkey-business": [7, 4, 3],
  "snakes-in-the-grass": [8, 5, 3],
  "king-of-the-jungle": [9, 6, 4],
  "pinch-and-oink": [6, 4, 3],
  "snip-snap": [7, 4, 3],
  "hog-wash": [8, 5, 3],
  "pretty-in-pink": [7, 4, 3],
  "lobster-pot": [8, 5, 3],
  "shore-thing": [9, 6, 4],
  "oh-deer": [8, 5, 3],
  "tusks-and-antlers": [9, 6, 4],
  "the-hills-are-alive": [11, 7, 5],
  "boar-hunt": [9, 6, 4],
  hawkeye: [11, 7, 5],
  "eyes-on-the-skies": [12, 8, 6],
  "seeing-red": [11, 7, 5],
  "by-the-horns": [12, 8, 6],
  "top-of-the-world": [13, 9, 6],
  "bats-in-the-belfry": [12, 8, 6],
  "bone-dry": [13, 9, 6],
  "skeleton-crew": [15, 10, 7],
  "under-wraps": [13, 9, 6],
  "bare-bones": [15, 10, 7],
  "curse-of-the-tomb": [16, 11, 8],
  "set-in-stone": [15, 10, 7],
  "rock-bottom": [16, 11, 8],
  "heart-of-stone": [18, 12, 8],
  "old-goats": [16, 11, 8],
  "cry-wolf": [18, 12, 8],
  "leader-of-the-pack": [19, 13, 9],
  "howl-at-the-moon": [18, 12, 8],
  "eagle-eyed": [19, 13, 9],
  "birds-of-prey": [21, 14, 10],
  "snow-blind": [19, 13, 9],
  "big-foot": [21, 14, 10],
  "peak-season": [22, 15, 10],
  "sting-operation": [20, 14, 10],
  "shifting-sands": [21, 14, 10],
  "a-sting-in-the-tail": [23, 16, 11],
  "can-of-worms": [21, 14, 10],
  "circling-overhead": [23, 16, 11],
  "dust-to-dust": [24, 16, 11],
  "picked-clean": [23, 16, 11],
  "high-noon": [24, 16, 11],
  "lord-of-the-dunes": [26, 18, 13],
  // The Caverns 1 came after the cut: The Desert 1's ladder beside it, as cut.
  "a-light-in-the-dark": [20, 14, 10],
  "follow-the-glow": [21, 14, 10],
  "deeper-still": [23, 16, 11],
  molehills: [21, 14, 10],
  "under-your-feet": [23, 16, 11],
  "the-burrows": [24, 16, 11],
  "pale-and-blind": [23, 16, 11],
  "hard-shells": [24, 16, 11],
  "the-crystal-ring": [26, 18, 13],
  // The Caverns 4: 24 / 26 / 27, on The Desert's ladder (docs/plains/plans/caverns.md, "What you win").
  "rolling-stones": [24, 16, 11],
  "will-o-the-wisp": [26, 18, 13],
  "the-spiders-hollow": [27, 18, 13],
};

describe("Plains coins (Daniel, 10 and 15 Dec 2026)", () => {
  test("spoils sell for 1 coin on maps whose band starts under Lv. 30, and 2 from Lv. 30", () => {
    for (const map of PLAINS_MAPS) {
      const drop = AREA_DROP[map];
      if (drop === null) {
        expect(PLAINS[map].monsters, map).toEqual([]);
        continue;
      }
      expect(PLAINS[map].recommended[0] < 30 ? 1 : 2, `${map} is Lv. ${PLAINS[map].recommended.join("-")}`).toBe(drop);
      for (const kind of PLAINS[map].monsters) {
        const id = MONSTERS[kind].spoil.id;
        // A mummy lives in The Ruins 2 and 3, so its linen wrap takes The Ruins 3's price: the one spoil on two bands.
        expect(spoilPrice(id), `${map} ${kind}`).toBe(id === "linen-wrap" ? 2 : drop);
      }
    }
  });

  test("10 Dec: every quest paid 70% of its old coins, rounded down, and the class quest too", () => {
    expect(Object.keys(QUEST_COINS).sort()).toEqual([...QUEST_IDS].sort());
    for (const id of QUEST_IDS) {
      const [before, after] = QUEST_COINS[id];
      expect(after, id).toBe(Math.floor(before * 0.7));
    }
    expect(Math.floor(25 * 0.7)).toBe(17);
  });

  test("15 Dec: every quest pays about 70% of its 10 Dec coins, and the class quest too", () => {
    expect(questCoinCut(5)).toBe(3);
    expect(questCoinCut(4)).toBe(3);
    expect(questCoinCut(2)).toBe(1);
    expect(questCoinCut(1)).toBe(1);
    for (const id of QUEST_IDS) {
      const [, before, now] = QUEST_COINS[id];
      expect(now, id).toBe(questCoinCut(before));
      expect(QUESTS[id].coins, id).toBe(now);
      // Within half a coin of 70% (a 1 stays 1), and never more than before.
      expect(Math.abs(now - before * 0.7), id).toBeLessThanOrEqual(0.5);
      expect(now, id).toBeLessThanOrEqual(before);
    }
    expect(QUEST_IDS.filter((id) => QUESTS[id].coins === 0)).toEqual(["snail-trouble", "feeling-blue", "stumped"]);
    expect(CLASS_QUEST_COINS).toBe(questCoinCut(17));
    expect(CLASS_QUEST_COINS).toBe(12);
  });
});
