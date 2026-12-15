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
  metro1: 2,
};

/** Each quest's coins before 10 Dec, and after: Math.floor(before * 0.7). */
const QUEST_COINS: Record<string, readonly [before: number, after: number]> = {
  "snail-trouble": [1, 0],
  "more-snail-trouble": [2, 1],
  "feeling-blue": [1, 0],
  "still-feeling-blue": [3, 2],
  stumped: [1, 0],
  "still-stumped": [4, 2],
  "into-the-woods": [5, 3],
  "deeper-into-the-woods": [6, 4],
  "snail-season": [4, 2],
  "deep-blue": [6, 4],
  "stumped-for-good": [7, 4],
  "lost-in-the-woods": [7, 4],
  "horns-and-goo": [6, 4],
  "more-horns-and-goo": [7, 4],
  "the-dark-woods": [8, 5],
  "monkey-business": [7, 4],
  "snakes-in-the-grass": [8, 5],
  "king-of-the-jungle": [9, 6],
  "pinch-and-oink": [6, 4],
  "snip-snap": [7, 4],
  "hog-wash": [8, 5],
  "pretty-in-pink": [7, 4],
  "lobster-pot": [8, 5],
  "shore-thing": [9, 6],
  "oh-deer": [8, 5],
  "tusks-and-antlers": [9, 6],
  "the-hills-are-alive": [11, 7],
  "boar-hunt": [9, 6],
  hawkeye: [11, 7],
  "eyes-on-the-skies": [12, 8],
  "seeing-red": [11, 7],
  "by-the-horns": [12, 8],
  "top-of-the-world": [13, 9],
  "bats-in-the-belfry": [12, 8],
  "bone-dry": [13, 9],
  "skeleton-crew": [15, 10],
  "under-wraps": [13, 9],
  "bare-bones": [15, 10],
  "curse-of-the-tomb": [16, 11],
  "set-in-stone": [15, 10],
  "rock-bottom": [16, 11],
  "heart-of-stone": [18, 12],
  "old-goats": [16, 11],
  "cry-wolf": [18, 12],
  "leader-of-the-pack": [19, 13],
  "howl-at-the-moon": [18, 12],
  "eagle-eyed": [19, 13],
  "birds-of-prey": [21, 14],
  "snow-blind": [19, 13],
  "big-foot": [21, 14],
  "peak-season": [22, 15],
  "sting-operation": [20, 14],
  "shifting-sands": [21, 14],
  "a-sting-in-the-tail": [23, 16],
  "can-of-worms": [21, 14],
  "circling-overhead": [23, 16],
  "dust-to-dust": [24, 16],
  "picked-clean": [23, 16],
  "high-noon": [24, 16],
  "lord-of-the-dunes": [26, 18],
  // The Caverns 1 came after the cut: The Desert 1's ladder beside it, as cut.
  "a-light-in-the-dark": [20, 14],
  "follow-the-glow": [21, 14],
  "deeper-still": [23, 16],
  molehills: [21, 14],
  "under-your-feet": [23, 16],
  "the-burrows": [24, 16],
  "pale-and-blind": [23, 16],
  "hard-shells": [24, 16],
  "the-crystal-ring": [26, 18],
  // The Caverns 4: 24 / 26 / 27, on The Desert's ladder (docs/plains/plans/caverns.md, "What you win").
  "rolling-stones": [24, 16],
  "will-o-the-wisp": [26, 18],
  "the-spiders-hollow": [27, 18],
  // The Metro 1 came after the cut: The Caverns 4's ladder beside it (docs/plains/plans/metro.md, "What you win").
  "mind-the-gap": [24, 16],
  "rat-run": [26, 18],
  "end-of-the-line": [27, 18],
};

describe("Plains coins (Daniel, 10 Dec 2026)", () => {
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

  test("every quest pays 70% of its old coins, rounded down, and the class quest too", () => {
    expect(Object.keys(QUEST_COINS).sort()).toEqual([...QUEST_IDS].sort());
    for (const id of QUEST_IDS) {
      const [before, after] = QUEST_COINS[id];
      expect(after, id).toBe(Math.floor(before * 0.7));
      expect(QUESTS[id].coins, id).toBe(after);
    }
    expect(QUEST_IDS.filter((id) => QUESTS[id].coins === 0)).toEqual(["snail-trouble", "feeling-blue", "stumped"]);
    expect(CLASS_QUEST_COINS).toBe(Math.floor(25 * 0.7));
    expect(CLASS_QUEST_COINS).toBe(17);
  });
});
