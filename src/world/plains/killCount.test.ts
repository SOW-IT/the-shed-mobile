import { describe, expect, test } from "vitest";
import type { FieldEvent } from "@shared/plains";
import { killsAfterEvents, killsAfterSave, NO_KILLS } from "./killCount";

const kill = (monsterKind: "blue-snail" | "red-snail", exp: Record<string, number>): FieldEvent => ({ kind: "kill", monster: 1, monsterKind, x: 0, z: 0, exp });

describe("the phone's count of kills not saved yet", () => {
  test("counts your kills by kind, not other people's", () => {
    const after = killsAfterEvents(NO_KILLS, [kill("blue-snail", { me: 4 }), kill("red-snail", { you: 7 }), kill("blue-snail", { me: 2, you: 2 }), { kind: "hurt", fighter: "me", damage: 3 }], "me", 50);
    expect(after).toEqual({ unsaved: 2, unsavedBy: { "blue-snail": 2 }, lastAt: 50 });
    expect(killsAfterEvents(after, [kill("red-snail", { you: 7 })], "me", 60)).toBe(after);
  });

  test("a save takes off what it covered, by kind when the room says, otherwise all once nothing is left", () => {
    const was = { unsaved: 3, unsavedBy: { "blue-snail": 2, "red-snail": 1 }, lastAt: 9 };
    expect(killsAfterSave(was, 2, { "blue-snail": 2 })).toEqual({ unsaved: 1, unsavedBy: { "red-snail": 1 }, lastAt: 9 });
    expect(killsAfterSave(was, 1, undefined)).toEqual({ ...was, unsaved: 2 });
    expect(killsAfterSave(was, 5, undefined)).toEqual({ unsaved: 0, unsavedBy: {}, lastAt: 9 });
  });

  test("an old visit's save, which the room reports as no kills, leaves this visit's count alone", () => {
    const was = { unsaved: 3, unsavedBy: { "blue-snail": 2, "red-snail": 1 }, lastAt: 9 };
    expect(killsAfterSave(was, 0, {})).toEqual(was);
  });
});
