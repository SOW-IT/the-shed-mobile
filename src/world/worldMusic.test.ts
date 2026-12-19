import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { BACKYARD, HOME, PLACES } from "../../shared/world";
import { BOSS_RELEASE_MS, BOSS_TRACK, bossNearStore, PLACE_TRACK, trackFor } from "./worldMusic";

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

describe("boss fight music", () => {
  const store = () => {
    vi.useFakeTimers();
    return bossNearStore(BOSS_RELEASE_MS, { set: (run, ms) => setTimeout(run, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) });
  };

  it("comes on as soon as a boss is in sight and goes 4 s after it's gone", () => {
    const near = store();
    const told = vi.fn();
    near.subscribe(told);
    near.see(true);
    expect(near.get()).toBe(true);
    near.see(false);
    vi.advanceTimersByTime(BOSS_RELEASE_MS - 1);
    expect(near.get()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(near.get()).toBe(false);
    expect(told).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("keeps playing when the boss comes back into sight before then", () => {
    const near = store();
    near.see(true);
    near.see(false);
    vi.advanceTimersByTime(3000);
    near.see(true);
    vi.advanceTimersByTime(BOSS_RELEASE_MS * 2);
    expect(near.get()).toBe(true);
    vi.useRealTimers();
  });

  it("stops at once when you leave the map", () => {
    const near = store();
    near.see(true);
    near.reset();
    expect(near.get()).toBe(false);
    near.see(true);
    expect(near.get()).toBe(true);
    vi.useRealTimers();
  });
});
