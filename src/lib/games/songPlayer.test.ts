import { describe, expect, test, vi } from "vitest";
import type { TrackVoice } from "../audioOut";
import { createSongPlayer, type SongPlayer } from "./songPlayer";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const fakeVoice = ({ startsAfter = 0, runs = true } = {}) => {
  const world = { now: 0, playedAt: null as number | null, from: 0, drift: 0, stuckAt: null as number | null };
  const voice = {
    play: vi.fn((from: number) => {
      world.from = from;
      world.playedAt = world.now;
    }),
    pause: vi.fn(() => {
      world.playedAt = null;
    }),
    stop: vi.fn(),
    position: () => {
      if (world.stuckAt !== null) return world.stuckAt;
      if (world.playedAt === null || !runs) return world.from;
      return world.from + Math.max(0, world.now - world.playedAt - startsAfter) / 1000 + world.drift;
    },
  } satisfies TrackVoice;
  return { voice, world };
};

const frames = (player: SongPlayer, world: { now: number }, to: number) => {
  let at = 0;
  while (world.now < to) {
    world.now += 16;
    at = player.tick(world.now);
  }
  return at;
};

describe("a song's clock", () => {
  test("counts in, waits for the sound to start, then keeps to it", async () => {
    const { voice, world } = fakeVoice({ startsAfter: 150 });
    const player = createSongPlayer(async () => voice);
    await settle();
    player.begin(-1, 0);
    expect(frames(player, world, 500)).toBeCloseTo(-0.5, 1);
    expect(voice.play).not.toHaveBeenCalled();
    frames(player, world, 1100);
    expect(voice.play).toHaveBeenCalledWith(0);
    expect(player.at(world.now)).toBe(0);
    frames(player, world, 5000);
    expect(player.at(world.now)).toBeCloseTo(voice.position(), 2);
    expect(player.silent()).toBe(false);
  });

  test("eases to a small drift in the sound and jumps to a big one", async () => {
    const { voice, world } = fakeVoice();
    const player = createSongPlayer(async () => voice);
    await settle();
    player.begin(0, 0);
    frames(player, world, 1000);
    world.drift = 0.03;
    const before = player.at(world.now);
    frames(player, world, world.now + 100);
    expect(player.at(world.now) - before).toBeLessThan(0.125);
    frames(player, world, 2500);
    expect(player.at(world.now)).toBeCloseTo(voice.position(), 2);
    world.drift = 0.5;
    frames(player, world, world.now + 100);
    expect(player.at(world.now)).toBeCloseTo(voice.position(), 5);
  });

  test("asks the sound where it is a few times a second, not every frame", async () => {
    const { voice, world } = fakeVoice();
    const player = createSongPlayer(async () => voice);
    await settle();
    player.begin(0, 0);
    frames(player, world, 500);
    const asked = vi.spyOn(voice, "position");
    frames(player, world, 1500);
    expect(asked.mock.calls.length).toBeLessThanOrEqual(10);
    expect(asked.mock.calls.length).toBeGreaterThan(5);
  });

  test("with no sound at all it runs on the wall clock", async () => {
    const world = { now: 0 };
    const player = createSongPlayer(async () => null);
    await settle();
    player.begin(-1, 0);
    expect(frames(player, world, 4000)).toBeCloseTo(3, 1);
    expect(player.silent()).toBe(true);
  });

  test("a track that fails, never loads or never moves doesn't hold the song up", async () => {
    const failing = createSongPlayer(() => Promise.reject(new Error("offline")));
    await settle();
    failing.begin(0, 0);
    expect(frames(failing, { now: 0 }, 1000)).toBeGreaterThan(0.9);
    const loading = createSongPlayer(() => new Promise(() => undefined));
    loading.begin(0, 0);
    expect(frames(loading, { now: 0 }, 3000)).toBe(0);
    loading.begin(0, 0);
    expect(frames(loading, { now: 0 }, 6000)).toBeGreaterThan(1.5);
    const { voice, world } = fakeVoice({ runs: false });
    const stuck = createSongPlayer(async () => voice);
    await settle();
    stuck.begin(0, 0);
    expect(frames(stuck, world, 4000)).toBeGreaterThan(2);
    expect(voice.pause).toHaveBeenCalled();
  });

  test("sound that stops part-way through leaves the song going", async () => {
    const { voice, world } = fakeVoice();
    const player = createSongPlayer(async () => voice);
    await settle();
    player.begin(0, 0);
    frames(player, world, 2000);
    world.stuckAt = voice.position();
    expect(frames(player, world, 5000)).toBeCloseTo(5, 1);
    expect(player.silent()).toBe(true);
  });

  test("pausing stops the clock and the sound, and carrying on starts both from where it's told", async () => {
    const { voice, world } = fakeVoice();
    const player = createSongPlayer(async () => voice);
    await settle();
    player.begin(0, 0);
    frames(player, world, 3000);
    const before = player.at(world.now + 8);
    player.pause(world.now + 8);
    const held = player.at(world.now);
    expect(held).toBe(before);
    expect(player.at(world.now + 5000)).toBe(held);
    world.now += 5000;
    player.begin(1, world.now);
    frames(player, world, world.now + 1000);
    expect(voice.play).toHaveBeenLastCalledWith(1);
    expect(player.at(world.now)).toBeCloseTo(2, 1);
  });

  test("a track that loads after the game is left is let go", async () => {
    const { voice } = fakeVoice();
    const player = createSongPlayer(async () => voice);
    player.stop();
    await settle();
    expect(voice.stop).toHaveBeenCalled();
  });
});
