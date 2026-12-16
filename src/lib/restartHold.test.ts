import { describe, expect, test } from "vitest";
import {
  AWAY_LONG_MS,
  BACK_FROM_AWAY_MS,
  closedByFailure,
  gameHoldsRestart,
  holdRestart,
  justBackFromAway,
  onBeforeRestart,
  onRestartFree,
  restartFailed,
  restartHeld,
  restartStarted,
  saveBeforeRestart,
  screenFailed,
  wasAwayLong,
  withRestartHeld,
} from "./restartHold";

describe("restartHold", () => {
  test("held while a picker, share sheet or sign-in runs, even after an error", async () => {
    let resolvePicker: () => void = () => undefined;
    const picking = withRestartHeld(() => new Promise<void>((resolve) => (resolvePicker = resolve)));
    expect(restartHeld()).toBe(true);
    resolvePicker();
    await picking;
    expect(restartHeld()).toBe(false);

    await expect(withRestartHeld(() => Promise.reject(new Error("cancelled")))).rejects.toThrow("cancelled");
    expect(restartHeld()).toBe(false);
  });

  test("an open draft holds it until every hold is let go, and says so once", async () => {
    let freed = 0;
    const stop = onRestartFree(() => (freed += 1));
    const releaseDraft = holdRestart();
    const releaseSheet = holdRestart();
    expect(restartHeld()).toBe(true);
    releaseDraft();
    releaseDraft();
    expect(restartHeld()).toBe(true);
    expect(freed).toBe(0);
    releaseSheet();
    expect(restartHeld()).toBe(false);
    await Promise.resolve();
    expect(freed).toBe(1);
    stop();
    holdRestart()();
    await Promise.resolve();
    expect(freed).toBe(1);
  });

  test("an open game holds it, unless the app was away a long while; a form holds it regardless", async () => {
    let freed = 0;
    const stop = onRestartFree(() => (freed += 1));
    const leaveGame = holdRestart({ game: true });
    expect(gameHoldsRestart()).toBe(true);
    expect(restartHeld()).toBe(true);
    expect(restartHeld({ awayLong: true })).toBe(false);
    const closeForm = holdRestart();
    expect(restartHeld({ awayLong: true })).toBe(true);
    closeForm();
    expect(freed).toBe(0);
    leaveGame();
    leaveGame();
    expect(gameHoldsRestart()).toBe(false);
    expect(restartHeld()).toBe(false);
    await Promise.resolve();
    expect(freed).toBe(1);
    stop();
  });

  test("says it's free only once the code letting go has finished, and only if nothing took a hold meanwhile", async () => {
    let freed = 0;
    const stop = onRestartFree(() => (freed += 1));
    // A game screen closing: its hold's cleanup runs, then its save's.
    let saveLetGo = false;
    const sawSave: boolean[] = [];
    const stopWatching = onRestartFree(() => sawSave.push(saveLetGo));
    holdRestart({ game: true })();
    expect(freed).toBe(0);
    saveLetGo = true;
    await Promise.resolve();
    expect(freed).toBe(1);
    expect(sawSave).toEqual([true]);
    stopWatching();
    // Straight from one game to another: never free in between.
    holdRestart({ game: true })();
    const next = holdRestart({ game: true });
    await Promise.resolve();
    expect(freed).toBe(1);
    next();
    stop();
    await Promise.resolve();
  });

  test("every open game saves before a restart, even when one of them fails", () => {
    const saves: string[] = [];
    const stopBroken = onBeforeRestart(() => {
      throw new Error("disk full");
    });
    const stopStack = onBeforeRestart(() => saves.push("stack") > 0);
    // One that throws doesn't stop the other saving, and the restart hears it failed.
    expect(saveBeforeRestart()).toBe(false);
    expect(saves).toEqual(["stack"]);
    stopStack();
    stopBroken();
    saveBeforeRestart();
    expect(saves).toEqual(["stack"]);
  });

  test("once a restart starts, games closing on the way out haven't been left; a failed restart undoes that", () => {
    restartFailed();
    expect(restartStarted()).toBe(false);
    saveBeforeRestart();
    expect(restartStarted()).toBe(true);
    restartFailed();
    expect(restartStarted()).toBe(false);
  });

  test("away long means half an hour or more in the background", () => {
    expect(wasAwayLong(null, 10 * AWAY_LONG_MS)).toBe(false);
    expect(wasAwayLong(1000, 1000 + AWAY_LONG_MS - 1)).toBe(false);
    expect(wasAwayLong(1000, 1000 + AWAY_LONG_MS)).toBe(true);
  });

  test("an update ready in the first couple of minutes back from a long time away counts as waiting through it", () => {
    expect(justBackFromAway(null, 5000)).toBe(false);
    expect(justBackFromAway(5000, 5000)).toBe(true);
    expect(justBackFromAway(5000, 5000 + BACK_FROM_AWAY_MS)).toBe(true);
    expect(justBackFromAway(5000, 5000 + BACK_FROM_AWAY_MS + 1)).toBe(false);
    // A clock that went back says nothing.
    expect(justBackFromAway(5000, 4000)).toBe(false);
  });

  test("a screen closed just after one threw was closed by the error screen, not left", () => {
    expect(closedByFailure(1_000_000)).toBe(false);
    screenFailed(1_000_000);
    expect(closedByFailure(1_000_000)).toBe(true);
    expect(closedByFailure(1_000_999)).toBe(true);
    expect(closedByFailure(1_001_000)).toBe(false);
    expect(closedByFailure(999_999)).toBe(false);
  });
});
