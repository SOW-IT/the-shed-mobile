import { beforeEach, describe, expect, test, vi } from "vitest";
import { drillDoubles, newDoubles, saveDoubles, type DoublesState } from "./doubles";

const stored = new Map<string, string>();
let full = false;

vi.mock("../deviceStorage", () => ({
  readStored: (key: string) => Promise.resolve(stored.get(key) ?? null),
  tryWriteStored: (key: string, value: string) => {
    if (full) return Promise.resolve(false);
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
    full = false;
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

  test("signed in with no connection, nobody gets the board of whoever was signed in before them", async () => {
    await opens(ANNA);
    await saveDoublesRun(board(1, 400));
    setDoublesPlayer(null);
    setDoublesPlayer(BEN);
    expect(await opens("unknown")).toBeNull();
    // Signed in since the phone last had a connection: it can't say who, so nobody's board opens.
    setDoublesPlayer(null);
    expect(await opens("unknown")).toBeNull();
    expect(await opens(ANNA)).toBe(400);
  });

  test("someone with a board of their own gets the one played signed out after it, and nobody else does", async () => {
    await opens(ANNA);
    await saveDoublesRun(board(1, 400));
    await opens(null);
    await saveDoublesRun(board(2, 60));
    expect(await opens(ANNA)).toBe(400);
    expect(await opens(BEN)).toBeNull();
    expect(await opens(null)).toBeNull();
    expect(await opens(ANNA)).toBe(400);
    await saveDoublesRun(null);
    expect(await opens(BEN)).toBeNull();
    expect(await opens(ANNA)).toBe(60);
    await saveDoublesRun(null);
    expect(await opens(ANNA)).toBeNull();
  });

  test("of two boards played signed out and set aside, the better is kept", async () => {
    await opens(ANNA);
    await saveDoublesRun(board(1, 400));
    for (const score of [60, 90, 30]) {
      await opens(null);
      await saveDoublesRun(board(2, score));
      expect(await opens(ANNA)).toBe(400);
    }
    await saveDoublesRun(null);
    expect(await opens(ANNA)).toBe(90);
  });

  test("a better board played signed out that can't be set aside isn't lost", async () => {
    const owned = (score: number) => JSON.stringify({ owner: ANNA, board: saveDoubles(board(1, score)) });
    stored.set("games.doubles.next", owned(60));
    stored.set("games.doubles.run", saveDoubles(board(2, 90)));
    full = true;
    expect(await opens(ANNA)).toBe(60);
    full = false;
    await saveDoublesRun(board(1, 70));
    expect(await opens(ANNA)).toBe(70);
    await saveDoublesRun(null);
    expect(await opens(BEN)).toBeNull();
    expect(await opens(ANNA)).toBe(90);
  });

  test("a board the phone couldn't move is theirs from the next save, finished or not", async () => {
    for (const end of [board(1, 150), null]) {
      stored.clear();
      stored.set("games.doubles.run", saveDoubles(board(1, 120)));
      full = true;
      expect(await opens(ANNA)).toBe(120);
      await saveDoublesRun(board(1, 130));
      full = false;
      await saveDoublesRun(end);
      expect(await opens(BEN)).toBeNull();
      expect(await opens(ANNA)).toBe(end?.score ?? null);
    }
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
    expect([...stored.keys()]).toEqual(["games.doubles.player"]);
    stored.set("games.doubles.account", "{");
    expect(await opens(ANNA)).toBeNull();
  });
});
