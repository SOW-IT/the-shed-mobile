import { describe, expect, test } from "vitest";
import type { Profile } from "../../../shared/plainsRoom";
import { randomLook } from "../../../shared/world";
import { MAX_COPY } from "../../../shared/plainsRoom";
import { afterStall, CATCH_UP_MS, firstCopy, LINK_QUIET_MS, linkStalled, newKnownState, retryWait, ROOM_QUIET_MS, roomStalled, STALL_MS, wholeState, withProfiles } from "./roomWire";

const LOOK = randomLook(() => 0.5);
const moving = (id: string) => ({ id, x: 1, z: 2, heading: 0, walking: true, level: 1, exp: 0, hp: 50, swingAt: null, guardUntil: 0, lockedOn: null, portalSince: null, dead: false });

test("reconnecting backs off from 1 s to 15 s, with a random share taken off so phones spread out", () => {
  expect(retryWait(0, () => 1)).toBe(1000);
  expect(retryWait(0, () => 0)).toBe(500);
  expect(retryWait(2, () => 1)).toBe(4000);
  expect(retryWait(10, () => 1)).toBe(15_000);
  expect(retryWait(10, () => 0)).toBe(7500);
});

test("a fighter's name and look are remembered from the first message and filled in after", () => {
  const profiles = new Map<string, Profile>();
  expect(withProfiles([{ ...moving("a"), name: "Sweep A.", look: LOOK }], profiles)).toEqual([{ ...moving("a"), name: "Sweep A.", look: LOOK }]);
  expect(withProfiles([moving("a")], profiles)).toEqual([{ ...moving("a"), name: "Sweep A.", look: LOOK }]);
  expect(withProfiles([moving("b")], profiles)).toEqual([]);
});

test("a fighter's job is remembered on their profile and cleared when a refreshed profile omits it", () => {
  const profiles = new Map<string, Profile>();
  expect(withProfiles([{ ...moving("a"), name: "Sweep A.", look: LOOK, job: "rogue" }], profiles)[0].job).toBe("rogue");
  expect(withProfiles([moving("a")], profiles)[0].job).toBe("rogue");
  const reset = withProfiles([{ ...moving("a"), name: "Sweep A.", look: LOOK }], profiles)[0];
  expect(reset.job).toBeUndefined();
  expect("job" in reset).toBe(false);
});

test("a fighter's World member is remembered on their profile, so their chat and reactions find them", () => {
  const profiles = new Map<string, Profile>();
  expect(withProfiles([{ ...moving("a"), name: "Sweep A.", look: LOOK, member: "m1" }], profiles)[0].member).toBe("m1");
  expect(withProfiles([moving("a")], profiles)[0].member).toBe("m1");
  expect("member" in withProfiles([{ ...moving("a"), name: "Sweep A.", look: LOOK }], profiles)[0]).toBe(false);
});

test("the first room copy is the World room's instance, so a poke to someone's room lands in their field", () => {
  expect(firstCopy(undefined)).toBe(1);
  expect(firstCopy(1)).toBe(1);
  expect(firstCopy(2)).toBe(2);
  expect(firstCopy(MAX_COPY)).toBe(MAX_COPY);
  expect(firstCopy(MAX_COPY + 1)).toBe(1);
  expect(firstCopy(0)).toBe(1);
  expect(firstCopy(1.5)).toBe(1);
});

test("a welcomed connection is given up on once the room is quiet for LINK_QUIET_MS, or nothing draws for ROOM_QUIET_MS", () => {
  const welcomedAt = 10_000;
  expect(roomStalled({ welcomedAt: null, stateAt: null, drawnAt: null }, 1e9)).toBe(false);
  // Welcomed, then nothing at all: "Joining the field…" until it rejoins.
  expect(roomStalled({ welcomedAt, stateAt: null, drawnAt: null }, welcomedAt + LINK_QUIET_MS)).toBe(false);
  expect(roomStalled({ welcomedAt, stateAt: null, drawnAt: null }, welcomedAt + LINK_QUIET_MS + 1)).toBe(true);
  // States arrive but no field is ever drawn from them.
  expect(roomStalled({ welcomedAt, stateAt: welcomedAt + ROOM_QUIET_MS, drawnAt: null }, welcomedAt + ROOM_QUIET_MS)).toBe(false);
  expect(roomStalled({ welcomedAt, stateAt: welcomedAt + ROOM_QUIET_MS + 1, drawnAt: null }, welcomedAt + ROOM_QUIET_MS + 1)).toBe(true);
  // Drawn, then the room goes silent: the field would sit frozen.
  expect(roomStalled({ welcomedAt, stateAt: welcomedAt + 100, drawnAt: welcomedAt + 6000 }, welcomedAt + 6000)).toBe(true);
  // Playing normally.
  expect(roomStalled({ welcomedAt, stateAt: welcomedAt + 60_000, drawnAt: welcomedAt + 60_010 }, welcomedAt + 60_020)).toBe(false);
});

test("the field says the room is quiet after six missed states, not after a late one or two", () => {
  expect(linkStalled(null, 5000)).toBe(false);
  expect(linkStalled(1000, 1000 + STALL_MS)).toBe(false);
  expect(linkStalled(1000, 1000 + STALL_MS + 1)).toBe(true);
  expect(STALL_MS).toBeGreaterThan(400);
  expect(STALL_MS).toBeLessThan(LINK_QUIET_MS);
});

test("after a stall the backlog isn't drawn: the field waits for a state in step, then starts again from it", () => {
  // Playing normally, however late a state is, it is shown.
  expect(afterStall(false, 0, null)).toBe("show");
  expect(afterStall(false, 3000, null)).toBe("show");
  // The backlog, oldest first: three seconds late, then two, then one.
  expect(afterStall(true, 3000, null)).toBe("wait");
  expect(afterStall(true, 2000, 4)).toBe("wait");
  expect(afterStall(true, STALL_MS + 1, 8)).toBe("wait");
  // In step again.
  expect(afterStall(true, 40, 12)).toBe("restart");
  expect(afterStall(true, 0, null)).toBe("restart");
  // A link that stays slow: the field starts again from what it gets.
  expect(afterStall(true, 3000, CATCH_UP_MS - 1)).toBe("wait");
  expect(afterStall(true, 3000, CATCH_UP_MS)).toBe("restart");
});

describe("putting the room's states back together", () => {
  const monster = { id: 1, kind: "green-snail" as const, x: 1, z: 2, heading: 0, moving: true, hp: 24, hitAt: 0, bornAt: 0 };
  test("a state of changes is merged with what came before, and a whole state replaces it", () => {
    const known = newKnownState();
    expect(wholeState({ t: "state", d: 1, now: 1, fighters: [], monsters: [monster], events: [] }, known).monsters).toEqual([monster]);
    expect(wholeState({ t: "state", d: 1, now: 2, fighters: [], monsters: [{ id: 1, x: 3 }], events: [] }, known).monsters).toEqual([{ ...monster, x: 3 }]);
    expect(wholeState({ t: "state", now: 3, fighters: [], monsters: [monster], events: [] }, known).monsters).toEqual([monster]);
    expect(known.monsters.size).toBe(0);
  });
});
