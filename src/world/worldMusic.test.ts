import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BACKYARD, HOME, PLACES } from "../../shared/world";
import { BOSS_AWAY_MS, BOSS_GONE_MS, BOSS_TRACK, bossNearStore, bossSightOf, PLACE_TRACK, trackFor } from "./worldMusic";

const fileOf = (track: string) => join(__dirname, "../../assets/sounds/music", `${track}.m4a`);

describe("each place's music", () => {
  it("has a rendered file for every track a place or boss can play", () => {
    const tracks = new Set([...Object.values(PLACE_TRACK), ...Object.values(BOSS_TRACK)]);
    expect(tracks.size).toBe(26);
    for (const track of tracks) {
      expect(existsSync(fileOf(track)), track).toBe(true);
    }
  });

  it("gives the maps of one area one track, so it plays on from map to map", () => {
    expect(new Set(["plains1", "plains2", "plains3"].map((p) => trackFor(p as "plains1", false)))).toEqual(new Set(["plains"]));
    expect(new Set(["caverns1", "caverns2", "caverns3", "caverns4"].map((p) => trackFor(p as "caverns1", false)))).toEqual(new Set(["caverns"]));
    expect(trackFor("outpost", false)).toBe("outpost");
    expect(trackFor("cavecamp", false)).toBe("cavecamp");
  });

  it("keeps the World's Beach apart from The Beach 1 and 2, and Home with the Backyard", () => {
    expect(trackFor("beach", false)).toBe("world-beach");
    expect(trackFor("beach1", false)).toBe("beach");
    expect(trackFor(HOME, false)).toBe("home");
    expect(trackFor(BACKYARD, false)).toBe("home");
  });

  it("plays each boss's area its own fight track, and the area's theme where there's no boss", () => {
    expect(trackFor("plains3", true)).toBe("boss-plains");
    expect(trackFor("caverns4", true)).toBe("boss-caverns");
    expect(trackFor("metro4", true)).toBe("boss-metro");
    expect(trackFor("beach2", true)).toBe("beach");
    expect(trackFor("garden", true)).toBe("garden");
    for (const place of PLACES) expect(trackFor(place, true).startsWith("boss-") || trackFor(place, true) === trackFor(place, false), place).toBe(true);
  });
});

describe("where the boss is", () => {
  const snail = (hp: number, x = 0) => ({ kind: "giant-snail" as const, hp, x });
  const slime = { kind: "slime" as const, hp: 10, x: 0 };
  const onScreen = (m: { x: number }) => m.x < 10;

  it("is near while a living boss is in sight", () => {
    expect(bossSightOf([slime, snail(500)], onScreen)).toBe("near");
  });

  it("is away while it's alive but out of sight, as the Runaway Engine is for part of each lap", () => {
    expect(bossSightOf([slime, snail(500, 30)], onScreen)).toBe("away");
  });

  it("is none once it's beaten, even with its body in sight, or in a map without one", () => {
    expect(bossSightOf([snail(0)], onScreen)).toBe("none");
    expect(bossSightOf([slime], onScreen)).toBe("none");
  });

  it("counts any living boss in sight when there are two, one of them beaten", () => {
    expect(bossSightOf([snail(0), snail(200, 5)], onScreen)).toBe("near");
    expect(bossSightOf([snail(0), snail(200, 30)], onScreen)).toBe("away");
  });

  it("knows every boss by its kind", () => {
    for (const kind of ["giant-snail", "giant-monkey", "giant-bull", "golem-king", "great-yeti", "sand-wyrm", "crystal-spider", "runaway-engine", "paper-dragon"] as const) expect(bossSightOf([{ kind, hp: 1 }], () => true), kind).toBe("near");
  });
});

describe("boss fight music", () => {
  const store = () => {
    vi.useFakeTimers();
    return bossNearStore({ timers: { set: (run, ms) => setTimeout(run, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) } });
  };
  afterEach(() => {
    vi.useRealTimers();
  });

  it("comes on as soon as a boss is in sight, and goes 4 s after it's beaten", () => {
    const near = store();
    const told = vi.fn();
    near.subscribe(told);
    near.see("near");
    expect(near.get()).toBe(true);
    near.see("none");
    vi.advanceTimersByTime(BOSS_GONE_MS - 1);
    expect(near.get()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(near.get()).toBe(false);
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("plays on through a lap of the Runaway Engine out of sight, and goes 20 s after you lose it", () => {
    const near = store();
    for (let lap = 0; lap < 5; lap++) {
      near.see("near");
      vi.advanceTimersByTime(17_000);
      near.see("away");
      vi.advanceTimersByTime(12_000);
      expect(near.get(), `lap ${lap}`).toBe(true);
    }
    near.see("away");
    vi.advanceTimersByTime(BOSS_AWAY_MS - 12_000);
    expect(near.get()).toBe(false);
  });

  it("goes 4 s after a boss is beaten out of sight", () => {
    const near = store();
    near.see("near");
    near.see("away");
    vi.advanceTimersByTime(5000);
    near.see("none");
    vi.advanceTimersByTime(BOSS_GONE_MS);
    expect(near.get()).toBe(false);
  });

  it("doesn't come on for a boss that's alive but never seen", () => {
    const near = store();
    near.see("away");
    expect(near.get()).toBe(false);
  });

  it("stops at once when you leave the field, and starts afresh in the next map", () => {
    const near = store();
    near.follow("plains3", "near");
    near.reset();
    expect(near.get()).toBe(false);
    near.follow("plains3", "near");
    expect(near.get()).toBe(true);
    near.follow("plains2", "none");
    expect(near.get()).toBe(false);
  });

  it("comes back on in a new map with a boss already in sight, the same as in the last", () => {
    const near = store();
    near.follow("caverns4", "near");
    near.follow("metro4", "near");
    expect(near.get()).toBe(true);
    vi.advanceTimersByTime(BOSS_AWAY_MS);
    expect(near.get()).toBe(true);
  });
});
