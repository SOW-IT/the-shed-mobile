import { describe, expect, it, vi } from "vitest";

vi.mock("expo-secure-store", () => ({ getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined }));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));

const { framePlaceOf, newFrameLog } = await import("./frameRate");

const at = (fps: number) => Array.from({ length: fps }, () => 1000 / fps);
const second = (screen: number, code: number, work: number[] = []) => ({ screen: at(screen), code: at(code), work });
const play = (log: ReturnType<typeof newFrameLog>, place: string, seconds: ReturnType<typeof second>[]) => seconds.map((one) => log.second(place, one));

describe("the frame log", () => {
  it("reads nothing for the first three seconds in a place, then both threads", () => {
    const read = play(newFrameLog(), "The Plains 1", Array.from({ length: 5 }, () => second(120, 60, [4, 6])));
    expect(read.slice(0, 3)).toEqual([null, null, null]);
    expect(read[4]?.screen?.fps).toBeCloseTo(120);
    expect(read[4]?.code?.fps).toBeCloseTo(60);
    expect(read[4]?.workMs).toBe(5);
  });

  it("gives the slowest 5% as the frame time only one frame in twenty is slower than", () => {
    const log = newFrameLog();
    play(log, "A", Array.from({ length: 3 }, () => second(60, 60)));
    const screen = [...Array.from({ length: 94 }, () => 10), ...Array.from({ length: 6 }, () => 40)];
    expect(log.second("A", { screen, code: [], work: [] })?.screen?.slowMs).toBe(40);
    const rarer = newFrameLog();
    play(rarer, "A", Array.from({ length: 3 }, () => second(60, 60)));
    expect(rarer.second("A", { screen: [...Array.from({ length: 95 }, () => 10), ...Array.from({ length: 5 }, () => 40)], code: [], work: [] })?.screen?.slowMs).toBe(10);
  });

  it("keeps the worst five seconds of a place whole, by whichever thread was slower", () => {
    const log = newFrameLog();
    const seconds = [...Array.from({ length: 13 }, () => second(60, 60)), ...Array.from({ length: 5 }, () => second(60, 20)), ...Array.from({ length: 10 }, () => second(60, 60))];
    play(log, "The Mountains 3", seconds);
    expect(log.report()).toEqual(["The Mountains 3 (25 s): screen 60 fps, slowest 5% 16.5 ms; game 52 fps, slowest 5% 50 ms. Worst 5 s: screen 60 fps, slowest 5% 16.5 ms; game 20 fps, slowest 5% 50 ms."]);
  });

  it("remembers the fastest rate the screen reached, from the first second and in any place", () => {
    const log = newFrameLog();
    expect(log.topRate()).toBeNull();
    play(log, "Menu", [second(120, 60)]);
    expect(log.topRate()).toBe(120);
    expect(play(log, "Busy", Array.from({ length: 4 }, () => second(35, 35)))[3]?.topRate).toBe(120);
    const capped = newFrameLog();
    expect(play(capped, "A", Array.from({ length: 4 }, () => second(60, 60)))[3]?.topRate).toBe(60);
    const slow = newFrameLog();
    expect(play(slow, "A", Array.from({ length: 4 }, () => second(30, 30)))[3]?.topRate).toBeNull();
  });

  it("settles again after a new place or a rest, and adds a place's visits together", () => {
    const log = newFrameLog();
    const four = Array.from({ length: 4 }, () => second(60, 60));
    play(log, "A", four);
    expect(play(log, "B", four).slice(0, 3)).toEqual([null, null, null]);
    play(log, "A", four);
    log.rest();
    play(log, "A", four);
    expect(log.report().map((line) => line.split(":")[0])).toEqual(["A (3 s)", "B (1 s)"]);
  });
});

it("names the place in the World, a game by its own route, and any other screen by its path", () => {
  expect(framePlaceOf("/world", "The Plains 2")).toBe("The Plains 2");
  expect(framePlaceOf("/world", null)).toBe("The World");
  expect(framePlaceOf("/games/chase", "The Garden")).toBe("Game: chase");
  expect(framePlaceOf("/games", "The Garden")).toBe("/games");
  expect(framePlaceOf("/calendar", "The Garden")).toBe("/calendar");
});
