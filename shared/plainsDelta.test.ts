import { describe, expect, test } from "vitest";
import { deltaOf, GONE, mergeDelta, NO_KEYS, PROFILE_KEYS, type KnownFields, type SentFields } from "./plainsDelta";

describe("sending each phone only what changed", () => {
  test("the first time an entity is whole, then only the fields that changed", () => {
    const sent: SentFields = new Map();
    expect(deltaOf(sent, [{ id: 1, x: 1, hp: 24, move: { at: 5 } }], NO_KEYS)).toEqual([{ id: 1, x: 1, hp: 24, move: { at: 5 } }]);
    expect(deltaOf(sent, [{ id: 1, x: 2, hp: 24, move: { at: 5 } }], NO_KEYS)).toEqual([{ id: 1, x: 2 }]);
    expect(deltaOf(sent, [{ id: 1, x: 2, hp: 24, move: { at: 6 } }], NO_KEYS)).toEqual([{ id: 1, move: { at: 6 } }]);
  });

  test("a field that goes away is named, and an entity that goes away is sent whole if it comes back", () => {
    const sent: SentFields = new Map();
    deltaOf(sent, [{ id: 1, x: 1, stompAt: 9 }], NO_KEYS);
    expect(deltaOf(sent, [{ id: 1, x: 1 }], NO_KEYS)).toEqual([{ id: 1, [GONE]: ["stompAt"] }]);
    deltaOf(sent, [], NO_KEYS);
    expect(deltaOf(sent, [{ id: 1, x: 1 }], NO_KEYS)).toEqual([{ id: 1, x: 1 }]);
  });

  test("profile fields go through as the room sent them and are never remembered", () => {
    const sent: SentFields = new Map();
    expect(deltaOf(sent, [{ id: "a", x: 1, name: "Ann" }], PROFILE_KEYS)).toEqual([{ id: "a", x: 1, name: "Ann" }]);
    expect(deltaOf(sent, [{ id: "a", x: 1 }], PROFILE_KEYS)).toEqual([{ id: "a" }]);
  });

  test("the phone puts each entity back together exactly", () => {
    const sent: SentFields = new Map();
    const known: KnownFields = new Map();
    const states = [
      [{ id: 1, x: 1, hp: 24, stompAt: 3 }, { id: 2, x: 5, hp: 10 }],
      [{ id: 1, x: 1.5, hp: 20 }, { id: 2, x: 5, hp: 10 }],
      [{ id: 2, x: 6, hp: 10 }],
      [{ id: 1, x: 0, hp: 24 }, { id: 2, x: 6, hp: 4, move: { kind: "lunge" } }],
    ];
    for (const state of states) expect(mergeDelta(known, deltaOf(sent, state, NO_KEYS), NO_KEYS)).toEqual(state);
    expect([...known.keys()].sort()).toEqual([1, 2]);
  });

  test("profile fields reach the phone only on the state that carried them", () => {
    const sent: SentFields = new Map();
    const known: KnownFields = new Map();
    expect(mergeDelta(known, deltaOf(sent, [{ id: "a", x: 1, name: "Ann" }], PROFILE_KEYS), PROFILE_KEYS)).toEqual([{ id: "a", x: 1, name: "Ann" }]);
    expect(mergeDelta(known, deltaOf(sent, [{ id: "a", x: 2 }], PROFILE_KEYS), PROFILE_KEYS)).toEqual([{ id: "a", x: 2 }]);
  });
});
