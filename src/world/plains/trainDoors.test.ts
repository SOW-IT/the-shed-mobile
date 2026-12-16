import { describe, expect, test } from "vitest";
import { PLAINS, PORTAL_STAND_MS, type PlainsMap } from "../../../shared/plains";
import { DOORS_SHUT_AT, doorsShut, isTrainDoor } from "./trainDoors";

const gate = (map: PlainsMap, to: PlainsMap) => {
  const found = PLAINS[map].portals.find((p) => p.to === to);
  if (!found) throw new Error(`no gate from ${map} to ${to}`);
  return found;
};
const waiting = (at: { x: number; z: number }, since: number | null, dead = false, id = "me") => ({ id, x: at.x, z: at.z, portalSince: since, dead });

describe("the gates between Metro maps are a train's doors (docs/plains/plans/metro.md, \"The maps\")", () => {
  test("every gate from one Metro map to the next, both ways; the stairs up to The Desert 3 stay a gate", () => {
    const pairs = [["metro1", "metro2"], ["metro2", "metro3"], ["metro3", "metro4"]] as const;
    for (const [a, b] of pairs) {
      expect(isTrainDoor(a, gate(a, b)), `${a} to ${b}`).toBe(true);
      expect(isTrainDoor(b, gate(b, a)), `${b} to ${a}`).toBe(true);
    }
    expect(isTrainDoor("metro1", gate("metro1", "desert3"))).toBe(false);
    expect(isTrainDoor("desert3", gate("desert3", "metro1"))).toBe(false);
    const doors = (Object.keys(PLAINS) as PlainsMap[]).flatMap((map) => PLAINS[map].portals.filter((p) => isTrainDoor(map, p)).map((p) => `${map}>${p.to}`));
    expect(doors.sort()).toEqual(["metro1>metro2", "metro2>metro1", "metro2>metro3", "metro3>metro2", "metro3>metro4", "metro4>metro3"]);
  });

  test("they close as the gate's wait runs for whoever has waited longest, shut before it ends, and open when nobody waits", () => {
    const door = gate("metro2", "metro3");
    const now = 100_000;
    expect(doorsShut("metro2", door, [], now, new Map())).toBe(0);
    expect(doorsShut("metro2", door, [waiting(door, null)], now, new Map())).toBe(0);
    expect(doorsShut("metro2", door, [waiting(door, now)], now, new Map())).toBe(0);
    expect(doorsShut("metro2", door, [waiting(door, now - (PORTAL_STAND_MS * DOORS_SHUT_AT) / 2)], now, new Map())).toBeCloseTo(0.5);
    expect(doorsShut("metro2", door, [waiting(door, now - PORTAL_STAND_MS * DOORS_SHUT_AT)], now, new Map())).toBe(1);
    expect(doorsShut("metro2", door, [waiting(door, now - PORTAL_STAND_MS)], now, new Map())).toBe(1);
    expect(DOORS_SHUT_AT).toBeLessThan(1);
    // The longest wait sets them; the dead and anyone on the other gate don't.
    expect(doorsShut("metro2", door, [waiting(door, now - 100, false, "a"), waiting(door, now - (PORTAL_STAND_MS * DOORS_SHUT_AT) / 2, false, "b")], now, new Map())).toBeCloseTo(0.5);
    expect(doorsShut("metro2", door, [waiting(door, now - PORTAL_STAND_MS, true)], now, new Map())).toBe(0);
    expect(doorsShut("metro2", door, [waiting(gate("metro2", "metro1"), now - PORTAL_STAND_MS)], now, new Map())).toBe(0);
  });

  test("a wait that overruns (a stalled fighter) or starts again (someone staying on the gate) leaves them open (Fable on #989)", () => {
    const door = gate("metro2", "metro3");
    const start = 100_000;
    const waits = new Map<string, number>();
    // The first wait closes them, as it runs.
    expect(doorsShut("metro2", door, [waiting(door, start)], start + PORTAL_STAND_MS, waits)).toBe(1);
    // Stalled: the room keeps the old start; once it has overrun, they open.
    expect(doorsShut("metro2", door, [waiting(door, start)], start + PORTAL_STAND_MS + 1000, new Map([["me", start]]))).toBe(0);
    // Staying on: the room starts the wait again; that one doesn't close them.
    expect(doorsShut("metro2", door, [waiting(door, start + PORTAL_STAND_MS + 50)], start + PORTAL_STAND_MS + 1000, waits)).toBe(0);
    // Off the gate and back on: a first wait again.
    expect(doorsShut("metro2", door, [waiting({ x: door.x + 3, z: door.z }, null)], start + 5000, waits)).toBe(0);
    expect(waits.size).toBe(0);
    expect(doorsShut("metro2", door, [waiting(door, start + 6000)], start + 6000 + PORTAL_STAND_MS, waits)).toBe(1);
  });

  test("still on the gate between waits, the next isn't a first; a playout shift of the same wait is still it (CodeRabbit on #989)", () => {
    const door = gate("metro2", "metro3");
    const start = 100_000;
    const waits = new Map<string, number>();
    expect(doorsShut("metro2", door, [waiting(door, start)], start + PORTAL_STAND_MS * DOORS_SHUT_AT, waits)).toBe(1);
    // The frame the room ends the wait: on the gate, no wait.
    expect(doorsShut("metro2", door, [waiting(door, null)], start + PORTAL_STAND_MS, waits)).toBe(0);
    expect(waits.get("me")).toBe(start);
    // The next wait, still on the gate: open.
    expect(doorsShut("metro2", door, [waiting(door, start + PORTAL_STAND_MS + 50)], start + PORTAL_STAND_MS + 50 + PORTAL_STAND_MS * DOORS_SHUT_AT, waits)).toBe(0);
    // Someone else's wait, shifted 20 ms by the phone's playout from one frame to the next: the same wait, closing.
    const other = new Map<string, number>();
    expect(doorsShut("metro2", door, [waiting(door, start + 100)], start + 600, other)).toBeCloseTo(0.4);
    expect(doorsShut("metro2", door, [waiting(door, start + 120)], start + 1100, other)).toBeCloseTo(0.8);
  });

    test("drawn in steps of a twentieth, so a frame redraws them only when they have moved", () => {
    const door = gate("metro3", "metro4");
    const now = 100_000;
    for (let waited = 0; waited <= PORTAL_STAND_MS; waited += 7) {
      const shut = doorsShut("metro3", door, [waiting(door, now - waited)], now, new Map());
      expect(Math.abs(shut * 20 - Math.round(shut * 20))).toBeLessThan(1e-9);
    }
  });
});
