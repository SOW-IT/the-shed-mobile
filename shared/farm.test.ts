import { describe, expect, test } from "vitest";
import type { CropId } from "./farm";
import { shiftDay } from "./calendar";
import { sydneyDateTime } from "./devotionalGroups";
import {
  bagStacks,
  CROP_IDS,
  CROPS,
  cropLabel,
  DAY_MS,
  farmNudge,
  farmPushDay,
  farmWindow,
  farmWindowIndex,
  growth,
  growthLook,
  isCrop,
  nudgeText,
  pushSentence,
  parseStack,
  plantCard,
  plotAt,
  plotPrice,
  plotStand,
  PLOTS,
  seedList,
  sellAllTotal,
  sellPrice,
  stackKey,
  stackLabel,
  wiltLine,
  sydneyMidnight,
  timeLeft,
} from "./farm";

// 2026-11-25 13:00 AEDT (UTC+11)
const AT = Date.UTC(2026, 10, 25, 2, 0);
const MINUTE = 60_000;
const HOUR = 60 * 60_000;
const day = (n: number) => farmWindow(AT, n).start;

const tomato = (waterings: number[]) => ({ crop: "tomato", plantedAt: AT, waterings: waterings.map((at) => ({ at })) });

describe("watering windows", () => {
  test("planting covers the first window", () => {
    const g = growth(tomato([]), AT + 3 * HOUR);
    expect(g).toMatchObject({ window: 0, thirsty: false, wilted: false, stage: "seed", wilts: 0, readyAt: day(4) });
  });

  test("the second window is thirsty until it's watered, at any time inside it", () => {
    expect(growth(tomato([]), day(1) + HOUR)).toMatchObject({ window: 1, thirsty: true, wilted: false });
    const watered = growth(tomato([day(1) + 23 * HOUR]), day(1) + 23.5 * HOUR);
    expect(watered).toMatchObject({ window: 1, thirsty: false, wateredAt: day(1) + 23 * HOUR });
  });

  test("watering early counts for the window it falls in and doesn't move the windows", () => {
    const plant = tomato([day(1) + 1, day(2) + 2, day(3) + 3]);
    expect(growth(plant, day(4) - 1)).toMatchObject({ window: 3, stage: "half", wilts: 0 });
    expect(growth(plant, day(4))).toMatchObject({ stage: "ripe", ripeAt: day(4), wilts: 0 });
  });

  test("a watering in the first window doesn't count for the second", () => {
    expect(growth(tomato([AT + HOUR]), day(1) + HOUR)).toMatchObject({ thirsty: true });
  });

  test("a dry window becomes a wilt when it ends, and the plant droops", () => {
    const g = growth(tomato([]), day(2) + HOUR);
    expect(g).toMatchObject({ wilts: 1, wilted: true, thirsty: true, window: 2 });
  });

  test("watering revives a wilted plant, and the wilt stays counted", () => {
    const g = growth(tomato([day(2) + 2 * HOUR]), day(2) + 3 * HOUR);
    expect(g).toMatchObject({ wilts: 1, wilted: false, thirsty: false });
  });

  test("wilts count in total, not in a row", () => {
    const plant = tomato([day(2) + 1, day(4) + 1]);
    expect(growth(plant, day(4) + HOUR)).toMatchObject({ wilts: 2, wilted: false });
    expect(growth(plant, day(5) + HOUR)).toMatchObject({ wilts: 2, thirsty: true, wilted: false });
  });

  test("a wilted window pauses growth, so ripening moves back a day", () => {
    const plant = tomato([day(2) + 1, day(3) + 1, day(4) + 1]);
    expect(growth(plant, day(3) + HOUR).readyAt).toBe(day(5));
    expect(growth(plant, day(5) - 1).stage).not.toBe("ripe");
    expect(growth(plant, day(5))).toMatchObject({ stage: "ripe", ripeAt: day(5), wilts: 1 });
  });

  test("progress stands still while the window is dry", () => {
    const dry = growth(tomato([]), day(1) + 20 * HOUR);
    expect(dry.progress).toBe(0.25);
    const wet = growth(tomato([day(1) + HOUR]), day(1) + 12 * HOUR);
    expect(wet.progress).toBeCloseTo(1.5 / 4);
  });

  test("the third wilt kills the plant", () => {
    const g = growth(tomato([]), day(4));
    expect(g).toMatchObject({ stage: "dead", wilts: 3, diedAt: day(4), readyAt: null, thirsty: false });
    expect(growth(tomato([day(2) + 1]), day(4) + 1)).toMatchObject({ stage: "sprout", wilts: 2 });
  });

  test("a ripe crop waits forever and needs no water", () => {
    const lettuce = { crop: "lettuce", plantedAt: AT, waterings: [] };
    expect(growth(lettuce, day(1))).toMatchObject({ stage: "ripe", thirsty: false, wilted: false });
    expect(growth(lettuce, day(30))).toMatchObject({ stage: "ripe", wilts: 0, ripeAt: day(1) });
  });

  test("stages go seed, sprout, half grown", () => {
    const plant = tomato([day(1) + 1, day(2) + 1, day(3) + 1]);
    expect(growth(plant, AT).stage).toBe("seed");
    expect(growth(plant, day(1) + HOUR).stage).toBe("sprout");
    expect(growth(plant, day(3)).stage).toBe("half");
  });

  test("a clock behind the planting reads as the first window", () => {
    expect(growth(tomato([]), AT - HOUR)).toMatchObject({ window: 0, progress: 0 });
  });

  test("an unknown crop grows like lettuce", () => {
    expect(growth({ crop: "kale", plantedAt: AT, waterings: [] }, day(1)).stage).toBe("ripe");
  });

  test("resets at midnight Sydney time: planting at 11:58pm waits 2 min + 24h, 10pm waits 2h + 24h", () => {
    const mid26 = sydneyMidnight("2026-11-26");
    const mid27 = sydneyMidnight("2026-11-27");
    const mid28 = sydneyMidnight("2026-11-28");
    const mid29 = sydneyMidnight("2026-11-29");
    // Plant lettuce at 11:58pm on Nov 25 Sydney
    const lateLettuce = { crop: "lettuce", plantedAt: mid26 - 2 * MINUTE, waterings: [] };
    expect(growth(lateLettuce, mid26)).toMatchObject({ window: 0, thirsty: false, readyAt: mid27 });
    expect(growth(lateLettuce, mid27 - 1).stage).not.toBe("ripe");
    expect(growth(lateLettuce, mid27)).toMatchObject({ stage: "ripe", ripeAt: mid27 });
    // Plant lettuce at 10:00pm on Nov 25 Sydney
    const eveningLettuce = { crop: "lettuce", plantedAt: mid26 - 2 * HOUR, waterings: [] };
    expect(growth(eveningLettuce, mid26 + 23 * HOUR).stage).not.toBe("ripe");
    expect(growth(eveningLettuce, mid27)).toMatchObject({ stage: "ripe", ripeAt: mid27 });
    // Water a thirsty plant at 11:59pm, needs water again at 12:00am next Sydney day, water at 12:01am, wait 23h59m
    const plant = { crop: "tomato", plantedAt: mid26 - 2 * HOUR, waterings: [{ at: mid28 - MINUTE }] };
    expect(growth(plant, mid28 - 30_000)).toMatchObject({ window: 1, thirsty: false });
    expect(growth(plant, mid28)).toMatchObject({ window: 2, thirsty: true, windowEndsAt: mid29 });
    const wateredAgain = { ...plant, waterings: [...plant.waterings, { at: mid28 + MINUTE }] };
    expect(growth(wateredAgain, mid28 + 2 * MINUTE)).toMatchObject({ window: 2, thirsty: false, windowEndsAt: mid29 });
    expect(growth(wateredAgain, mid29 - 1)).toMatchObject({ window: 2, thirsty: false });
    expect(growth(wateredAgain, mid29)).toMatchObject({ window: 3, thirsty: true });
    // DST transitions: spring forward (23h day) and fall back (25h day)
    expect(sydneyMidnight("2026-10-05") - sydneyMidnight("2026-10-04")).toBe(23 * HOUR);
    expect(sydneyMidnight("2026-04-06") - sydneyMidnight("2026-04-05")).toBe(25 * HOUR);
    expect(farmWindowIndex(mid26 - 2 * MINUTE, mid27)).toBe(1);
  });
});

describe("Sydney midnights across daylight saving", () => {
  test("every midnight from 2025 to 2029 is 00:00 on its own date, so days run 23, 24 or 25 hours", () => {
    const wrong: string[] = [];
    const lengths = new Set<number>();
    for (let date = "2025-01-01"; date < "2030-01-01"; date = shiftDay(date, 1)) {
      const at = sydneyMidnight(date);
      const there = sydneyDateTime(at);
      if (there.date !== date || there.hour !== 0 || there.minute !== 0 || sydneyDateTime(at - 1).date === date) wrong.push(date);
      lengths.add((sydneyMidnight(shiftDay(date, 1)) - at) / HOUR);
    }
    expect(wrong).toEqual([]);
    expect([...lengths].sort()).toEqual([23, 24, 25]);
  });

  test("windows touch end to end and index back to themselves when planted around a clock change", () => {
    const gaps: string[] = [];
    for (const date of ["2026-10-03", "2026-10-04", "2026-10-05", "2027-04-03", "2027-04-04", "2027-04-05"]) {
      for (const offset of [-HOUR, -MINUTE, 0, MINUTE, 2 * HOUR, 2.5 * HOUR, 3 * HOUR, 22 * HOUR + 59 * MINUTE]) {
        const origin = sydneyMidnight(date) + offset;
        for (let k = 0; k < 6; k++) {
          const { start, end } = farmWindow(origin, k);
          if (end !== farmWindow(origin, k + 1).start) gaps.push(`${date} ${offset} window ${k} gap`);
          if (farmWindowIndex(origin, start) !== k || farmWindowIndex(origin, end - 1) !== k) gaps.push(`${date} ${offset} window ${k} index`);
        }
      }
    }
    expect(gaps).toEqual([]);
  });
});

describe("the plant card", () => {
  test("says the crop, the time left and the wilts", () => {
    expect(plantCard(tomato([day(2) + 1]), day(2) + 2 * HOUR)).toBe("Tomato, 3 days left, wilted 1×");
    expect(plantCard(tomato([]), AT)).toBe("Tomato, 5 days left");
    expect(plantCard(tomato([]), AT - 30_000)).toBe("Tomato, 5 days left");
    expect(plantCard({ crop: "lettuce", plantedAt: AT, waterings: [] }, day(1) - 4 * HOUR)).toBe("Lettuce, 4h left");
    expect(plantCard({ crop: "lettuce", plantedAt: AT, waterings: [] }, day(1))).toBe("Lettuce, ready");
    expect(plantCard(tomato([]), day(5))).toBe("Tomato, died, wilted 3×");
  });

  test("time left in days, then hours", () => {
    expect(timeLeft(DAY_MS)).toBe("1 day left");
    expect(timeLeft(DAY_MS + 1)).toBe("2 days left");
    expect(timeLeft(10)).toBe("1h left");
    expect(cropLabel("kale")).toBe("Plant");
  });
});

const PRICE_TABLE = [
  { crop: "lettuce", days: 1, seed: 3, sell: [4, 3, 2] },
  { crop: "carrot", days: 2, seed: 8, sell: [12, 9, 6] },
  { crop: "strawberry", days: 3, seed: 14, sell: [20, 15, 10] },
  { crop: "tomato", days: 4, seed: 25, sell: [34, 25, 17] },
  { crop: "pumpkin", days: 5, seed: 40, sell: [55, 41, 27] },
  { crop: "watermelon", days: 7, seed: 60, sell: [85, 63, 42] },
] as const;

/**
 * Sell prices before farming paid about 1.25 times more (30 Nov 2026). Each
 * crop's profit (sell minus seed) is held between 1.2 and 1.35 times what it
 * was. Lettuce is the one exception: its profit was 1 coin, and whole coins
 * can only keep it at 1 or double it, so it stays.
 */
const SELL_BEFORE: Record<CropId, number> = { lettuce: 4, carrot: 11, strawberry: 19, tomato: 32, pumpkin: 52, watermelon: 80 };
const UNCHANGED: readonly CropId[] = ["lettuce"];

const priceOf = (crop: string, wilts: number) => PRICE_TABLE.find((row) => row.crop === crop)!.sell[wilts];

describe("prices", () => {
  test("every crop's days, seed price and sell price with 0, 1 and 2 wilts", () => {
    expect(
      CROP_IDS.map((crop) => ({ crop, days: CROPS[crop].days, seed: CROPS[crop].seed, sell: [0, 1, 2].map((wilts) => sellPrice(crop, wilts)) }))
    ).toEqual(PRICE_TABLE);
  });

  test.each(CROP_IDS.map((crop) => [crop]))("each wilt takes 25%% of %s's base price off, rounded down", (crop) => {
    const base = CROPS[crop].sell;
    expect([0, 1, 2].map((wilts) => sellPrice(crop, wilts))).toEqual([base, Math.floor(base * 0.75), Math.floor(base * 0.5)]);
  });

  test.each(CROP_IDS.map((crop) => [crop]))("%s's profit is 1.2 to 1.35 times what it was", (crop) => {
    const { seed, sell } = CROPS[crop];
    const ratio = (sell - seed) / (SELL_BEFORE[crop] - seed);
    if (UNCHANGED.includes(crop)) expect(ratio).toBe(1);
    else {
      expect(ratio).toBeGreaterThanOrEqual(1.2);
      expect(ratio).toBeLessThanOrEqual(1.35);
    }
  });

  test("the better earner per hour before is still the better earner after", () => {
    const hourly = (crop: CropId, sell: number) => (sell - CROPS[crop].seed) / (CROPS[crop].days + 0.5);
    const rank = (sell: (crop: CropId) => number) => [...CROP_IDS].sort((a, b) => hourly(a, sell(a)) - hourly(b, sell(b)));
    expect(rank((crop) => CROPS[crop].sell)).toEqual(rank((crop) => SELL_BEFORE[crop]));
    for (const [a, b] of CROP_IDS.slice(1).map((crop, i) => [CROP_IDS[i], crop] as const)) expect(hourly(b, CROPS[b].sell)).toBeGreaterThan(hourly(a, CROPS[a].sell));
  });

  test("4 plots are free, then the ladder doubles from 10", () => {
    expect(Array.from({ length: 12 }, (_, i) => plotPrice(i))).toEqual([0, 0, 0, 0, 10, 20, 40, 80, 160, 320, 640, 1280]);
    expect(plotPrice(12)).toBeNull();
    expect(plotPrice(-1)).toBeNull();
    expect(plotPrice(1.5)).toBeNull();
  });

  test("sell all sells every stack at its own price", () => {
    const crops = { [stackKey("tomato", 0)]: 3, [stackKey("tomato", 1)]: 1, [stackKey("watermelon", 2)]: 2, "carrot:0": 0, junk: 4 };
    expect(sellAllTotal(crops)).toBe(3 * priceOf("tomato", 0) + priceOf("tomato", 1) + 2 * priceOf("watermelon", 2));
    expect(bagStacks(crops).map((s) => s.key)).toEqual(["tomato:0", "tomato:1", "watermelon:2"]);
    expect(sellAllTotal({})).toBe(0);
  });

  test("stacks are read back only when well formed", () => {
    expect(parseStack("tomato:1")).toEqual({ crop: "tomato", wilts: 1 });
    for (const bad of ["tomato", "tomato:", "tomato:3", "tomato:-1", "tomato:1.5", "kale:0", "tomato:1:2"]) expect(parseStack(bad)).toBeNull();
  });

  test("stacks are named by condition", () => {
    expect(stackLabel("tomato", 0)).toBe("Tomato");
    expect(stackLabel("tomato", 1)).toBe("Tomato, wilted once");
    expect(stackLabel("tomato", 2)).toBe("Tomato, wilted twice");
    expect(wiltLine(0)).toBeNull();
    expect(wiltLine(1)).toBe("Wilted once");
  });

  test("seeds list in crop order, without empty ones", () => {
    expect(seedList({ tomato: 2, lettuce: 4, carrot: 0 })).toEqual([
      { crop: "lettuce", count: 4 },
      { crop: "tomato", count: 2 },
    ]);
    expect(isCrop("pumpkin")).toBe(true);
    expect(isCrop(3)).toBe(false);
  });
});

describe("the plots", () => {
  test("12 plots, front row first", () => {
    expect(PLOTS).toHaveLength(12);
    expect(PLOTS.slice(0, 4).every((plot) => plot.z === PLOTS[0].z)).toBe(true);
    expect(PLOTS[4].z).toBeLessThan(PLOTS[0].z);
  });

  test("a spot is in a plot or not, and you stand in front of one", () => {
    expect(plotAt(PLOTS[5])).toBe(5);
    expect(plotAt({ x: 0, z: 6 })).toBeNull();
    expect(plotStand(0).z).toBeGreaterThan(PLOTS[0].z);
    expect(plotAt(plotStand(4))).toBeNull();
  });
});

describe("reminders", () => {
  const lettuce = (plantedAt: number) => ({ crop: "lettuce", plantedAt, waterings: [] });

  test("counts dry windows and ripe crops, and is due for either", () => {
    const plants = [tomato([]), lettuce(AT), lettuce(AT - 3 * DAY_MS)];
    expect(farmNudge(plants, 0, day(1) + HOUR)).toEqual({ thirsty: 1, ready: 2, due: true });
  });

  test("ripe crops already pushed about don't make it due on their own", () => {
    expect(farmNudge([lettuce(AT)], day(1) + 1, day(2))).toEqual({ thirsty: 0, ready: 1, due: false });
    expect(farmNudge([], 0, day(2))).toEqual({ thirsty: 0, ready: 0, due: false });
  });

  test("its plant clauses, singular and plural, one or both", () => {
    expect(nudgeText({ thirsty: 2, ready: 3 })).toEqual(["2 plants need water", "3 are ready to harvest"]);
    expect(nudgeText({ thirsty: 2, ready: 1 })).toEqual(["2 plants need water", "1 is ready to harvest"]);
    expect(nudgeText({ thirsty: 1, ready: 0 })).toEqual(["1 plant needs water"]);
    expect(nudgeText({ thirsty: 0, ready: 1 })).toEqual(["1 ready to harvest"]);
    expect(nudgeText({ thirsty: 0, ready: 0 })).toEqual([]);
  });

  test("a push's clauses read as one sentence, with no separators", () => {
    expect(pushSentence([])).toBe("");
    expect(pushSentence(["1 plant needs water"])).toBe("1 plant needs water");
    expect(pushSentence(["2 plants need water", "3 are ready to harvest"])).toBe("2 plants need water and 3 are ready to harvest");
    expect(pushSentence(["2 plants need water", "3 are ready to harvest", "1 animal is hungry"])).toBe(
      "2 plants need water, 3 are ready to harvest and 1 animal is hungry"
    );
  });

  test("18:00 in Sydney in summer (AEDT) and winter (AEST)", () => {
    expect(farmPushDay(Date.UTC(2026, 11, 1, 7, 13))).toBe("2026-12-01");
    expect(farmPushDay(Date.UTC(2026, 11, 1, 8, 13))).toBeNull();
    expect(farmPushDay(Date.UTC(2026, 5, 1, 8, 13))).toBe("2026-06-01");
    expect(farmPushDay(Date.UTC(2026, 5, 1, 7, 13))).toBeNull();
  });
});

describe("how a plant looks each day", () => {
  const dayByDay = (crop: CropId) =>
    Array.from({ length: CROPS[crop].days }, (_, day) => growthLook(crop, (day + 0.5) / CROPS[crop].days).step);

  test("every crop has its own step for each day", () => {
    expect(dayByDay("carrot")).toEqual(["tops", "shoulder"]);
    expect(dayByDay("strawberry")).toEqual(["leaves", "flowers", "berries"]);
    expect(dayByDay("tomato")).toEqual(["sprout", "stem", "flower", "green"]);
    expect(dayByDay("pumpkin")).toEqual(["sprout", "vine", "flower", "small", "big"]);
    expect(dayByDay("watermelon")).toEqual(["sprout", "vine", "leaves", "flower", "small", "bigger", "big"]);
  });

  test("lettuce grows through its one day: seed, leaves, then a head", () => {
    expect([0, 0.25, 0.5, 0.75].map((p) => growthLook("lettuce", p).step)).toEqual(["seed", "leaves", "head", "head"]);
  });

  test("the first hours of the first day are a seed in the soil", () => {
    for (const crop of CROP_IDS) expect(growthLook(crop, 0).step).toBe("seed");
    expect(growthLook("watermelon", 0.02)).toMatchObject({ step: "seed" });
    expect(growthLook("watermelon", 0.04).step).toBe("sprout");
  });

  test("size and the step's progress grow through each day", () => {
    const early = growthLook("tomato", 0.27);
    const late = growthLook("tomato", 0.48);
    expect(early.step).toBe(late.step);
    expect(late.k).toBeGreaterThan(early.k);
    expect(late.size).toBeGreaterThan(early.size);
    expect(growthLook("tomato", 0.5).k).toBe(0);
  });

  test("ripe looks ripe, and an unknown crop grows like lettuce", () => {
    expect(growthLook("tomato", 1, true)).toEqual({ step: "ripe", k: 1, size: 1 });
    expect(growthLook("kale", 0.75).step).toBe("head");
    expect(growthLook("tomato", 1.5).step).toBe("green");
  });

  test("a wilted window holds the look where it was", () => {
    const dry = tomato([]);
    const beforeDry = growthLook("tomato", growth(dry, day(1) + 1).progress);
    const stillDry = growthLook("tomato", growth(dry, day(2) - 1).progress);
    expect(stillDry.step).toBe(beforeDry.step);
    expect(stillDry.size).toBeCloseTo(beforeDry.size, 3);
    const watered = growthLook("tomato", growth(tomato([day(1) + 1]), day(2) - 1).progress);
    expect(watered.step).toBe("stem");
    expect(watered.size).toBeGreaterThan(stillDry.size);
  });
});
