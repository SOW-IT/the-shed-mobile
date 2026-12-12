import { describe, expect, it } from "vitest";
import { NOT_PAUSED, pauseWhenAway } from "./pause";

describe("pauseWhenAway", () => {
  it("pauses a run when the app stops being in front", () => {
    expect(pauseWhenAway(NOT_PAUSED, { inFront: false, playing: true })).toEqual({ on: true, away: true });
  });

  it("stays paused on coming back", () => {
    const away = pauseWhenAway(NOT_PAUSED, { inFront: false, playing: true });
    expect(pauseWhenAway(away, { inFront: true, playing: true })).toBe(away);
  });

  it("leaves a run in front, and the start and game-over cards, alone", () => {
    expect(pauseWhenAway(NOT_PAUSED, { inFront: true, playing: true })).toBe(NOT_PAUSED);
    expect(pauseWhenAway(NOT_PAUSED, { inFront: false, playing: false })).toBe(NOT_PAUSED);
  });

  it("keeps asking whether to leave when that was already up", () => {
    const leaving = { on: true, away: false };
    expect(pauseWhenAway(leaving, { inFront: false, playing: true })).toBe(leaving);
  });
});
