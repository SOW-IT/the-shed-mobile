import { beforeEach, describe, expect, test, vi } from "vitest";
import { drillDoubles, newDoubles, saveDoubles, type DoublesState } from "./doubles";

const stored = new Map<string, string>();

vi.mock("../deviceStorage", () => ({
  readStored: (key: string) => Promise.resolve(stored.get(key) ?? null),
  tryWriteStored: (key: string, value: string) => {
    stored.set(key, value);
    return Promise.resolve(true);
  },
  removeStored: (key: string) => {
    stored.delete(key);
    return Promise.resolve();
  },
}));

const { loadDoublesRun, saveDoublesRun, setDoublesPlayer } = await import("./doublesRun");

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const board = (seed: number, score: number): DoublesState => ({ ...newDoubles(seed), score });
/** Opens Doubles as `who`, and gives the score on the board they find. */
const opens = async (who: Parameters<typeof setDoublesPlayer>[0]) => {
  setDoublesPlayer(who);
  return (await loadDoublesRun())?.score ?? null;
};

describe("the saved Doubles board", () => {
  beforeEach(() => {
    stored.clear();
    setDoublesPlayer("waiting");
  });

  test("someone signed in finds their own board again, and nobody else on the phone does", async () => {
    expect(await opens(ANNA)).toBeNull();
    await saveDoublesRun(board(1, 400));
    expect(await opens(null)).toBeNull();
    expect(await opens(BEN)).toBeNull();
    expect(await opens(ANNA)).toBe(400);
  });

  test("a guest playing in between leaves an account's board alone", async () => {
    await opens(ANNA);
    await saveDoublesRun(board(1, 400));
    await opens(null);
    await saveDoublesRun(board(2, 60));
    await saveDoublesRun(null);
    expect(await opens(ANNA)).toBe(400);
  });

  test("a board played signed out carries on for the first person to sign in, and nobody after", async () => {
    await opens(null);
    await saveDoublesRun(board(1, 120));
    expect(await opens(null)).toBe(120);
    expect(await opens(ANNA)).toBe(120);
    expect(await opens(BEN)).toBeNull();
    expect(await opens(null)).toBeNull();
    expect(await opens(ANNA)).toBe(120);
  });

  test("a board saved before boards had owners is still there", async () => {
    stored.set("games.doubles.run", saveDoubles(board(1, 900)));
    expect(await opens(ANNA)).toBe(900);
  });

  test("signed in with no connection, the last account's board opens and is saved as theirs", async () => {
    await opens(ANNA);
    await saveDoublesRun(board(1, 400));
    expect(await opens("unknown")).toBe(400);
    await saveDoublesRun(board(1, 800));
    expect(await opens(null)).toBeNull();
    expect(await opens(ANNA)).toBe(800);
  });

  test("opening waits until the app knows who's playing", async () => {
    stored.set("games.doubles.run", saveDoubles(board(1, 50)));
    let opened = false;
    const opening = loadDoublesRun().then((state) => {
      opened = true;
      return state;
    });
    await Promise.resolve();
    expect(opened).toBe(false);
    setDoublesPlayer(null);
    expect((await opening)?.score).toBe(50);
  });

  test("a finished run leaves nothing behind, and a damaged save opens a fresh board", async () => {
    await opens(ANNA);
    await saveDoublesRun(drillDoubles("tiles"));
    await saveDoublesRun(null);
    expect(stored.size).toBe(0);
    stored.set("games.doubles.account", "{");
    expect(await opens(ANNA)).toBeNull();
  });
});
