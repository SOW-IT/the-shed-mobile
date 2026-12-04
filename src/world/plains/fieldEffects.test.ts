import { expect, test } from "vitest";
import type { FieldEvent } from "../../../shared/plains";
import { effectsOf } from "./fieldEffects";

const shown = (events: FieldEvent[]) => {
  let next = 1;
  return effectsOf(events, "me", () => ({ x: 0, z: 0 }), () => next++, 1000);
};

// Daniel, 4 Dec: "only show the number and health reduction when the server calculates the dmg, but show the knockback on the client first".
test("every damage number shown is the room's own, and a snail is shown dead only on the room's kill", () => {
  const hit = (damage: number, monster = 7): FieldEvent => ({ kind: "hit", monster, by: "me", damage, x: 1, z: 2, at: 900 });
  for (const damage of [1, 4, 13, 27]) expect(shown([hit(damage)])).toEqual([expect.objectContaining({ kind: "damage", text: `${damage}` })]);
  expect(shown([hit(5)]).some((e) => e.kind === "corpse")).toBe(false);
  expect(shown([hit(5), { kind: "kill", monster: 7, monsterKind: "green-snail", x: 1, z: 2, exp: { me: 2 } }]).map((e) => e.kind)).toEqual(["damage", "corpse", "exp"]);
  expect(shown([])).toEqual([]);
});

test("the damage you take is the room's number too", () => {
  expect(shown([{ kind: "hurt", fighter: "me", damage: 6 }])).toEqual([expect.objectContaining({ kind: "damage", text: "6", mine: true })]);
});
