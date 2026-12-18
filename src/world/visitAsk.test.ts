import { describe, expect, test } from "vitest";
import type { Id } from "../../convex/_generated/dataModel";
import { nextExpiry, notTakenUpNote, settleWatched, visitButton, visitStateOf, type Visits } from "./visitAsk";

const AGAIN = 10 * 60_000;
const INVITE = "invite1" as Id<"worldInvites">;
const ask = (over: Partial<Visits["asked"][number]> = {}) => ({ memberId: "m1", name: "Anna Lee", at: 1000, expiresAt: 1000 + 120_000, declined: false, ...over });

describe("the door button's state", () => {
  test("an invite you hold wins over anything asked", () => {
    const visits = { invited: [{ memberId: "m1", inviteId: INVITE }], asked: [ask()] };
    expect(visitStateOf(visits, "m1", 2000, AGAIN)).toEqual({ kind: "invited", inviteId: INVITE });
  });

  test("open, then waiting until KNOCK_AGAIN_MS after asking, then ask again", () => {
    const visits = { invited: [], asked: [ask()] };
    expect(visitStateOf(visits, "m1", 2000, AGAIN)).toEqual({ kind: "asked" });
    expect(visitStateOf(visits, "m1", 1000 + 120_000, AGAIN)).toEqual({ kind: "wait", againAt: 1000 + AGAIN });
    expect(visitStateOf(visits, "m1", 1000 + AGAIN, AGAIN)).toEqual({ kind: "ask" });
  });

  test("Not now goes straight to waiting", () => {
    expect(visitStateOf({ invited: [], asked: [ask({ declined: true, expiresAt: 1500 })] }, "m1", 2000, AGAIN)).toEqual({ kind: "wait", againAt: 1000 + AGAIN });
  });

  test("nobody asked, or nothing loaded yet, asks", () => {
    expect(visitStateOf(undefined, "m1", 0, AGAIN)).toEqual({ kind: "ask" });
    expect(visitStateOf({ invited: [], asked: [ask({ memberId: "m2" })] }, "m1", 2000, AGAIN)).toEqual({ kind: "ask" });
  });

  test("each state says what the button does", () => {
    expect(visitButton({ kind: "ask" }, "Anna L.")).toEqual({ label: "Visit", hint: "Ask Anna L. to invite you to their home" });
    expect(visitButton({ kind: "asked" }, "Anna L.").label).toBe("Asked");
    expect(visitButton({ kind: "wait", againAt: 5 }, "Anna L.").hint).toContain("a little while ago");
    expect(visitButton({ kind: "invited", inviteId: INVITE }, "Anna L.")).toEqual({ label: "Go", hint: "Anna L. invited you. Go to their home" });
  });
});

describe("watching a request this phone sent", () => {
  const watched = [{ memberId: "m1", at: 1000 }];

  test("still open: kept, nothing said", () => {
    expect(settleWatched(watched, { invited: [], asked: [ask()] }, 2000)).toEqual({ kept: watched, notTakenUp: [] });
  });

  test("invited, or the row went (accepted): dropped quietly", () => {
    expect(settleWatched(watched, { invited: [{ memberId: "m1", inviteId: INVITE }], asked: [] }, 2000)).toEqual({ kept: [], notTakenUp: [] });
    expect(settleWatched(watched, { invited: [], asked: [] }, 2000)).toEqual({ kept: [], notTakenUp: [] });
  });

  test("Not now, or running out unanswered: the asker is told", () => {
    expect(settleWatched(watched, { invited: [], asked: [ask({ declined: true })] }, 2000)).toEqual({ kept: [], notTakenUp: [{ name: "Anna Lee", declined: true }] });
    expect(settleWatched(watched, { invited: [], asked: [ask()] }, 1000 + 120_000)).toEqual({ kept: [], notTakenUp: [{ name: "Anna Lee", declined: false }] });
  });

  test("a newer request to the same person isn't the one being watched", () => {
    expect(settleWatched(watched, { invited: [], asked: [ask({ at: 9000, expiresAt: 9000 + 120_000 })] }, 9500)).toEqual({ kept: [], notTakenUp: [] });
  });

  test("checks again when the soonest open one runs out", () => {
    const visits = { invited: [], asked: [ask(), ask({ memberId: "m2", at: 500, expiresAt: 900 }), ask({ memberId: "m3", declined: true, expiresAt: 10 })] };
    expect(nextExpiry([...watched, { memberId: "m2", at: 500 }, { memberId: "m3", at: 1000 }], visits)).toBe(900);
    expect(nextExpiry(watched, undefined)).toBeNull();
    expect(nextExpiry([], visits)).toBeNull();
  });
});

test("the asker reads Not now and a run-out ask differently", () => {
  const short = (name: string) => name.split(" ")[0];
  expect(notTakenUpNote({ name: "Anna Lee", declined: true }, short)).toBe("Anna said not now.");
  expect(notTakenUpNote({ name: "Anna Lee", declined: false }, short)).toBe("Anna didn't answer in time.");
});
