import { expect, test } from "vitest";
import type { Profile } from "../../../shared/plainsRoom";
import { randomLook } from "../../../shared/world";
import { MAX_COPY } from "../../../shared/plainsRoom";
import { firstCopy, retryWait, ROOM_QUIET_MS, roomStalled, withProfiles } from "./roomWire";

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

test("the first room copy is the World room's instance, so a poke to someone's room lands in their field", () => {
  expect(firstCopy(undefined)).toBe(1);
  expect(firstCopy(1)).toBe(1);
  expect(firstCopy(2)).toBe(2);
  expect(firstCopy(MAX_COPY)).toBe(MAX_COPY);
  expect(firstCopy(MAX_COPY + 1)).toBe(1);
  expect(firstCopy(0)).toBe(1);
  expect(firstCopy(1.5)).toBe(1);
});

test("a welcomed connection stalls once the room or the drawing goes quiet for ROOM_QUIET_MS", () => {
  const welcomedAt = 10_000;
  expect(roomStalled({ welcomedAt: null, stateAt: null, drawnAt: null }, 1e9)).toBe(false);
  // Welcomed, then nothing at all: "Joining the field…" until it rejoins.
  expect(roomStalled({ welcomedAt, stateAt: null, drawnAt: null }, welcomedAt + ROOM_QUIET_MS)).toBe(false);
  expect(roomStalled({ welcomedAt, stateAt: null, drawnAt: null }, welcomedAt + ROOM_QUIET_MS + 1)).toBe(true);
  // States arrive but no field is ever drawn from them.
  expect(roomStalled({ welcomedAt, stateAt: welcomedAt + 9000, drawnAt: null }, welcomedAt + 9000)).toBe(true);
  // Drawn, then the room goes silent: the field would sit frozen.
  expect(roomStalled({ welcomedAt, stateAt: welcomedAt + 100, drawnAt: welcomedAt + 9000 }, welcomedAt + 9000)).toBe(true);
  // Playing normally.
  expect(roomStalled({ welcomedAt, stateAt: welcomedAt + 60_000, drawnAt: welcomedAt + 60_010 }, welcomedAt + 60_020)).toBe(false);
});
