import { mahjongSeatId } from "../../../shared/mahjong/table";
import { WALK_SPEED, type Walk } from "../../../shared/world";
import { describe, expect, test } from "vitest";
import { inLobbyAt, playingAtTable, satIn, sitsAt } from "./sat";
import type { MahjongMine } from "./useMahjong";

const SEAT_ID = mahjongSeatId("mahjong-a", 0);
const seat = { x: 4, z: 2 };
// Two metres from the seat: the walk takes 2 / WALK_SPEED seconds.
const walkOver: Walk = { fromX: 2, fromZ: 2, toX: seat.x, toZ: seat.z, startedAt: 10_000 };
const arrives = 10_000 + (2 / WALK_SPEED) * 1000;
const standingOn: Walk = { fromX: seat.x, fromZ: seat.z, toX: seat.x, toZ: seat.z, startedAt: 10_000 };
// eslint-disable-next-line no-restricted-syntax -- only the fields sat() reads
const lobby = { table: "mahjong-a", mySeat: 0, phase: "lobby", hand: null } as unknown as MahjongMine;
// eslint-disable-next-line no-restricted-syntax -- only the fields sat() reads
const playing = { table: "mahjong-a", mySeat: 0, phase: "playing", hand: {} } as unknown as MahjongMine;

describe("sitting down at a mahjong seat", () => {
  test("the sit happens when the walk to the seat ends", () => {
    expect(sitsAt({ seat: SEAT_ID, walk: walkOver }, seat)).toBeCloseTo(arrives);
  });

  test("on the way over you aren't sitting yet, so the lobby stays shut", () => {
    const sat = satIn({ seat: SEAT_ID, walk: walkOver }, seat, arrives - 50);
    expect(sat).toBeUndefined();
    expect(inLobbyAt(lobby, sat)).toBe(false);
  });

  test("the lobby opens as you sit", () => {
    const sat = satIn({ seat: SEAT_ID, walk: walkOver }, seat, arrives);
    expect(sat).toBe(SEAT_ID);
    expect(inLobbyAt(lobby, sat)).toBe(true);
  });

  test("already next to the seat: you sit, and the lobby opens, at once", () => {
    expect(satIn({ seat: SEAT_ID, walk: standingOn }, seat, 10_000)).toBe(SEAT_ID);
  });

  test("coming back to a seat you sat in long ago shows the table with no walk", () => {
    const sat = satIn({ seat: SEAT_ID, walk: standingOn }, seat, 10_000 + 3_600_000);
    expect(playingAtTable(playing, sat)).toBe(true);
  });

  test("walking away before you get there: no seat, no sit, no lobby", () => {
    const away: Walk = { ...walkOver, toX: 0, toZ: 0 };
    expect(sitsAt({ walk: away }, seat)).toBeNull();
    expect(satIn({ walk: away }, seat, arrives + 5_000)).toBeUndefined();
  });

  test("a walk that ends somewhere other than the seat is never a sit there", () => {
    const short: Walk = { ...walkOver, toX: 3, toZ: 2 };
    expect(satIn({ seat: SEAT_ID, walk: short }, seat, arrives + 5_000)).toBeUndefined();
  });

  test("the seat taken first, or the path blocked: you have no seat and no lobby opens", () => {
    // A refused sit clears your seat and walk; a blocked path never starts one.
    expect(satIn({ walk: null }, seat, arrives)).toBeUndefined();
    expect(satIn({ seat: SEAT_ID, walk: null }, seat, arrives)).toBeUndefined();
    expect(satIn(undefined, seat, arrives)).toBeUndefined();
  });

  test("a seat this place doesn't have is never sat in", () => {
    expect(satIn({ seat: SEAT_ID, walk: walkOver }, null, arrives)).toBeUndefined();
  });

  test("before the sit reaches the server there's no table yet, so the lobby waits for both", () => {
    expect(inLobbyAt(null, satIn({ seat: SEAT_ID, walk: walkOver }, seat, arrives))).toBe(false);
  });
});
