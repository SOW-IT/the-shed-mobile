import { describe, expect, test } from "vitest";
import {
  AWAY_LONG_MS,
  gameHoldsRestart,
  holdRestart,
  onBeforeRestart,
  onRestartFree,
  restartFailed,
  restartHeld,
  restartStarted,
  saveBeforeRestart,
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

  test("an open draft holds it until every hold is let go, and says so once", () => {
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
    expect(freed).toBe(1);
    stop();
    holdRestart()();
    expect(freed).toBe(1);
  });

  test("an open game holds it, unless the app was away a long while; a form holds it regardless", () => {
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
    expect(freed).toBe(1);
    stop();
  });

  test("every open game saves before a restart, even when one of them fails", () => {
    const saves: string[] = [];
    const stopBroken = onBeforeRestart(() => {
      throw new Error("disk full");
    });
    const stopStack = onBeforeRestart(() => saves.push("stack"));
    saveBeforeRestart();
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
});
