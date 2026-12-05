import { expect, test } from "vitest";
import { STOMP_WINDUP_MS, type FieldEvent } from "../../../shared/plains";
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

test("a kill from a newer room carries its knockback, so the snail is knocked back before it fades", () => {
  const [corpse] = shown([{ kind: "kill", monster: 7, monsterKind: "green-snail", x: 1, z: 2, exp: {}, to: { x: 1.8, z: 2 }, wait: 70 }]);
  expect(corpse).toMatchObject({ kind: "corpse", x: 1, z: 2, to: { x: 1.8, z: 2 }, wait: 70 });
  const [old] = shown([{ kind: "kill", monster: 7, monsterKind: "green-snail", x: 1, z: 2, exp: {} }]);
  expect(old).not.toHaveProperty("to");
});

test("boss spawn and stomp events map to banner and stomp effects", () => {
  expect(shown([{ kind: "boss", monsterKind: "giant-snail", message: "Something big stirs in The Plains 3..." }])).toEqual([
    expect.objectContaining({ kind: "banner", text: "Something big stirs in The Plains 3..." }),
  ]);
  expect(shown([{ kind: "stomp", monster: 9, x: 2, z: -1, radius: 2.4 }])).toEqual([
    expect.objectContaining({ kind: "stomp", x: 2, z: -1, radius: 2.4 }),
  ]);
});

test("a stomp's wave lands on the telegraph's own timeline: the event's stamp plus the playout delay", () => {
  const stompAt = 50_000;
  const behind = 420;
  const stamp = stompAt + STOMP_WINDUP_MS;
  const arrival = stamp + 90;
  let next = 1;
  const [wave, hurt] = effectsOf([{ kind: "stomp", monster: 9, x: 2, z: -1, radius: 2.4 }, { kind: "hurt", fighter: "me", damage: 24 }], "me", () => ({ x: 0, z: 0 }), () => next++, arrival, { stamp, behind });
  const telegraphEnds = stompAt + behind + STOMP_WINDUP_MS;
  expect(wave).toMatchObject({ kind: "stomp", at: telegraphEnds });
  expect(hurt).toMatchObject({ kind: "damage", text: "24", at: telegraphEnds });
  const [hit] = effectsOf([{ kind: "hit", monster: 9, by: "me", damage: 3, x: 0, z: 0, at: stamp }], "me", () => null, () => next++, arrival, { stamp, behind });
  expect(hit.at).toBe(arrival);
});
