import { describe, expect, test } from "vitest";
import { isCloudtop, MONSTERS, PLAINS, PLAINS_MAPS, QUEST_IDS, QUESTS, questsOn, spoilPrice, type PlainsMap, type QuestId } from "./plains";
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
  metro2: 2,
  metro3: 2,
  metro4: 2,
  cloudtop: 2,
  cloudtop2: 2,
  cloudtop3: 2,
  temple: null,
  cellar: null,
  quarry: null,
  terraces1: 2,
  terraces2: 2,
  terraces3: 2,
  terraces4: 2,
};

/**
 * Daniel, 15 Dec 2026: "lower the amount of coins you get from quests by 30%". 70%, rounded down as on 10 Dec, but
 * never below 1 for a quest that pays: a quest paying 1 can't go lower and still pay. Taken once more on 23 Dec 2026,
 * from what each quest then paid (Daniel: "reduce all quests coins by 30% again").
 */
const questCoinCut = (coins: number) => (coins === 0 ? 0 : Math.max(1, Math.floor((7 * coins) / 10)));

/**
 * What a quest paid from 15 to 23 Dec, once an area has more than three (Fable on #974): the area's coins all told stay at or under
 * its first three's after the cuts, each quest scaled to that from its own cut coins, rounded down, at least 1.
 */
const questCoinSpread = (id: QuestId) => {
  const here = questsOn(QUESTS[id].map);
  const cut = (quest: QuestId) => questCoinCut(QUEST_COINS[quest][1]);
  if (here.length <= 3) return cut(id);
  const before = here.slice(0, 3).reduce((sum, quest) => sum + cut(quest), 0);
  const ladder = here.reduce((sum, quest) => sum + cut(quest), 0);
  return Math.max(1, Math.floor((cut(id) * before) / ladder));
};

const paidAfter23Dec = (id: QuestId) => questCoinCut(questCoinSpread(id));

/** Each quest's coins before 10 Dec, after that cut (Math.floor(before * 0.7)), and after 15 Dec's (questCoinCut). */
const QUEST_COINS: Record<string, readonly [before10Dec: number, before15Dec: number, after15Dec: number]> = {
  "snail-trouble": [1, 0, 0],
  "more-snail-trouble": [2, 1, 1],
  "feeling-blue": [1, 0, 0],
  "still-feeling-blue": [3, 2, 1],
  stumped: [1, 0, 0],
  "still-stumped": [4, 2, 1],
  "into-the-woods": [5, 3, 2],
  "deeper-into-the-woods": [6, 4, 2],
  "snail-season": [4, 2, 1],
  "deep-blue": [6, 4, 2],
  "stumped-for-good": [7, 4, 2],
  "lost-in-the-woods": [7, 4, 2],
  "horns-and-goo": [6, 4, 2],
  "more-horns-and-goo": [7, 4, 2],
  "the-dark-woods": [8, 5, 3],
  "monkey-business": [7, 4, 2],
  "snakes-in-the-grass": [8, 5, 3],
  "king-of-the-jungle": [9, 6, 4],
  "pinch-and-oink": [6, 4, 2],
  "snip-snap": [7, 4, 2],
  "hog-wash": [8, 5, 3],
  "pretty-in-pink": [7, 4, 2],
  "lobster-pot": [8, 5, 3],
  "shore-thing": [9, 6, 4],
  "oh-deer": [8, 5, 3],
  "tusks-and-antlers": [9, 6, 4],
  "the-hills-are-alive": [11, 7, 4],
  "boar-hunt": [9, 6, 4],
  hawkeye: [11, 7, 4],
  "eyes-on-the-skies": [12, 8, 5],
  "seeing-red": [11, 7, 4],
  "by-the-horns": [12, 8, 5],
  "top-of-the-world": [13, 9, 6],
  "bats-in-the-belfry": [12, 8, 5],
  "bone-dry": [13, 9, 6],
  "skeleton-crew": [15, 10, 7],
  "under-wraps": [13, 9, 6],
  "bare-bones": [15, 10, 7],
  "curse-of-the-tomb": [16, 11, 7],
  "set-in-stone": [15, 10, 7],
  "rock-bottom": [16, 11, 7],
  "heart-of-stone": [18, 12, 8],
  "old-goats": [16, 11, 7],
  "cry-wolf": [18, 12, 8],
  "leader-of-the-pack": [19, 13, 9],
  "howl-at-the-moon": [18, 12, 8],
  "eagle-eyed": [19, 13, 9],
  "birds-of-prey": [21, 14, 9],
  "snow-blind": [19, 13, 9],
  "big-foot": [21, 14, 9],
  "peak-season": [22, 15, 10],
  "sting-operation": [20, 14, 9],
  "shifting-sands": [21, 14, 9],
  "a-sting-in-the-tail": [23, 16, 11],
  "can-of-worms": [21, 14, 9],
  "circling-overhead": [23, 16, 11],
  "dust-to-dust": [24, 16, 11],
  "picked-clean": [23, 16, 11],
  "high-noon": [24, 16, 11],
  "lord-of-the-dunes": [26, 18, 12],
  // The Caverns 1 came after the cut: The Desert 1's ladder beside it, as cut.
  "a-light-in-the-dark": [20, 14, 9],
  "follow-the-glow": [21, 14, 9],
  "deeper-still": [23, 16, 11],
  molehills: [21, 14, 9],
  "under-your-feet": [23, 16, 11],
  "the-burrows": [24, 16, 11],
  "pale-and-blind": [23, 16, 11],
  "hard-shells": [24, 16, 11],
  "the-crystal-ring": [26, 18, 12],
  // The Caverns 4: 24 / 26 / 27, on The Desert's ladder (docs/plains/plans/caverns.md, "What you win").
  "rolling-stones": [24, 16, 11],
  "will-o-the-wisp": [26, 18, 12],
  "the-spiders-hollow": [27, 18, 12],
  // The Metro 1 came after both cuts: The Caverns 4's ladder beside it at each (docs/plains/plans/metro.md, "What you win").
  "mind-the-gap": [24, 16, 11],
  "rat-run": [26, 18, 12],
  "end-of-the-line": [27, 18, 12],
  // 15 Dec: a fourth quest where an area spans 4 levels and a fifth where it spans 5, after both cuts. Each goes on up
  // its map's ladder above (by 1, then 2, as the maps before them did) and takes both cuts.
  "things-that-go-bump": [16, 11, 7],
  "its-a-wrap": [18, 12, 8],
  "stone-cold": [19, 13, 9],
  "lone-wolf": [21, 14, 9],
  "talons-out": [22, 15, 10],
  abominable: [24, 16, 11],
  "sand-in-your-boots": [24, 16, 11],
  "desert-storm": [26, 18, 12],
  "the-worm-turns": [26, 18, 12],
  "bone-yard": [27, 18, 12],
  "heat-wave": [27, 18, 12],
  mirage: [29, 20, 14],
  "tunnel-vision": [26, 18, 12],
  "down-the-hole": [27, 18, 12],
  "crystal-clear": [27, 18, 12],
  "shell-shock": [29, 20, 14],
  "tangled-web": [29, 20, 14],
  "into-the-web": [30, 21, 14],
  // The Metro 2, the same way: one step up The Metro 1's ladder at each.
  "moths-to-the-lamp": [26, 18, 12],
  "change-here": [27, 18, 12],
  "all-change": [28, 19, 13],
  // The Metro 3, the same way: one step up The Metro 2's ladder at each.
  "leap-of-faith": [29, 20, 14],
  "off-the-rails": [30, 21, 14],
  "shunting-yard": [31, 21, 14],
  "lost-luggage": [32, 22, 15],
  "blown-fuse": [32, 22, 15],
  "end-of-the-road": [32, 22, 15],
  "counting-sheep": [33, 23, 16],
  "head-in-the-clouds": [33, 23, 16],
  "silver-lining": [34, 23, 16],
  "storm-in-a-teacup": [35, 24, 16],
  "steal-their-thunder": [36, 25, 17],
  "eye-of-the-storm": [37, 25, 17],
  "jelly-legs": [33, 23, 16],
  "walking-on-air": [33, 23, 16],
  "cloud-nine": [33, 23, 16],
  // The Blossom Terraces, the same way: The Ruins 3's ladder, then a step up it at each map.
  "spring-in-its-step": [15, 10, 7],
  "no-strings-attached": [16, 11, 7],
  "hare-today": [18, 12, 8],
  "light-the-way": [16, 11, 7],
  "three-of-a-kind": [18, 12, 8],
  "twin-falls": [19, 13, 9],
  "drum-roll": [18, 12, 8],
  "on-the-tiles": [19, 13, 9],
  "beat-the-drum": [21, 14, 9],
  "cut-flowers": [19, 13, 9],
  "praying-for-rain": [21, 14, 9],
  "festival-night": [22, 15, 10],
};

describe("Plains coins (Daniel, 10, 15, 23 and 27 Dec 2026)", () => {
  test("spoils sell for 1 coin on maps whose band starts under Lv. 30, and 2 from Lv. 30; the gargoyle's stone horn, on The Ruins 2 and 3, for 2, and the mummy's linen wrap for 1 since mummies left The Ruins 3 (31 Dec 2026)", () => {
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
        expect(spoilPrice(id), `${map} ${kind}`).toBe(id === "stone-horn" ? 2 : drop);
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

  test("15 Dec: an area with a fourth or fifth quest paid no more coins all told than its first three did, and none falls along a signpost, then or now", () => {
    for (const map of PLAINS_MAPS) {
      const here = questsOn(map);
      const paid = here.reduce((sum, id) => sum + questCoinSpread(id), 0);
      const before = here.slice(0, 3).reduce((sum, id) => sum + QUEST_COINS[id][2], 0);
      expect(paid, map).toBeLessThanOrEqual(before);
      if (here.length > 3) expect(paid, map).toBeGreaterThanOrEqual(before - here.length);
      for (let i = 1; i < here.length; i++) {
        expect(questCoinSpread(here[i]), here[i]).toBeGreaterThanOrEqual(questCoinSpread(here[i - 1]));
        expect(QUESTS[here[i]].coins, here[i]).toBeGreaterThanOrEqual(QUESTS[here[i - 1]].coins);
      }
    }
    expect(questsOn("ruins1").map(questCoinSpread)).toEqual([3, 4, 5, 5]);
    expect(questsOn("desert3").map(questCoinSpread)).toEqual([6, 6, 6, 6, 7]);
  });

  test("15 Dec: every quest paid 70% of its 10 Dec coins, rounded down, at least 1, and the class quest too", () => {
    expect(questCoinCut(5)).toBe(3);
    expect(questCoinCut(4)).toBe(2);
    expect(questCoinCut(2)).toBe(1);
    expect(questCoinCut(1)).toBe(1);
    for (const id of QUEST_IDS) {
      const [, before, now] = QUEST_COINS[id];
      expect(now, id).toBe(questCoinCut(before));
    }
    const total = (at: 1 | 2) => QUEST_IDS.reduce((sum, id) => sum + QUEST_COINS[id][at], 0);
    // 684 and 446 at the cut (#971), with The Metro 1's three since (52 and 35), 15 Dec's eighteen fourth and fifth
    // quests (304 and 205), The Metro 2's three (55 and 37), The Metro 3's (62 and 42), The Metro 4's (66 and 45), The Cloudtop's nine (212 and 146) and The Terraces' twelve (150 and 100).
    expect([total(1), total(2)]).toEqual([684 + 52 + 304 + 55 + 62 + 66 + 212 + 150, 446 + 35 + 205 + 37 + 42 + 45 + 146 + 100]);
    // Paid until 23 Dec: the 446 + 35 + 37 + 42 + 45 + 146 + 100 of the first three on every signpost, less the 25 the spread rounds away. More quests,
    // no more coins.
    expect(QUEST_IDS.reduce((sum, id) => sum + questCoinSpread(id), 0)).toBe(446 + 35 + 37 + 42 + 45 + 146 + 100 - 25);
    expect(questCoinCut(17)).toBe(11);
  });

  test("23 Dec: every quest paid 70% of what it paid after 15 Dec, rounded down, at least 1, and the class quest too", () => {
    expect(QUEST_IDS.reduce((sum, id) => sum + paidAfter23Dec(id), 0)).toBe(529);
    expect(questCoinCut(11)).toBe(7);
  });

  test("27 Dec: quests pay 40% of that, rounded down, and none on maps that start by The Mountains 3's first level", () => {
    const mountainsReach = PLAINS.mountains3.recommended[0];
    const freeMaps = PLAINS_MAPS.filter((map) => questsOn(map).length > 0 && PLAINS[map].recommended[0] <= mountainsReach);
    expect(freeMaps).toEqual([
      "plains1", "plains2", "plains3", "forest1", "forest2", "forest3", "beach1", "beach2", "highlands1", "highlands2", "highlands3",
      "ruins1", "ruins2", "ruins3", "mountains1", "mountains2", "mountains3", "terraces1", "terraces2", "terraces3", "terraces4",
    ]);
    for (const id of QUEST_IDS.filter((quest) => !isCloudtop(QUESTS[quest].map))) {
      const expected = freeMaps.includes(QUESTS[id].map) ? 0 : Math.floor((4 * paidAfter23Dec(id)) / 10);
      expect(QUESTS[id].coins, id).toBe(expected);
      if (!freeMaps.includes(QUESTS[id].map)) expect(QUESTS[id].coins, id).toBeGreaterThan(0);
    }
    expect(QUEST_IDS.reduce((sum, id) => sum + QUESTS[id].coins, 0)).toBe(83);
    expect(CLASS_QUEST_COINS).toBe(Math.floor(7 * 0.4));
    expect(CLASS_QUEST_COINS).toBe(2);
  });

  test("29 Dec: The Cloudtop's nine quests, over its three maps, pay no more all told than its five did on one map (10), and at least 1 each", () => {
    const area = QUEST_IDS.filter((id) => isCloudtop(QUESTS[id].map));
    expect(area).toHaveLength(9);
    const fiveOnOneMap = 5 * 2;
    const paid = area.reduce((sum, id) => sum + QUESTS[id].coins, 0);
    expect(paid).toBeLessThanOrEqual(fiveOnOneMap);
    expect(paid).toBeGreaterThanOrEqual(fiveOnOneMap - 1);
    for (const id of area) expect(QUESTS[id].coins, id).toBeGreaterThanOrEqual(1);
  });
});
