import { describe, expect, test, vi } from "vitest";
import { ADMIN, asUser, createEvent, MINUTE, pinClock, seeded, type T } from "../test/convexFixture";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

// Before #1073 merged, when merges still left check-ins behind.
pinClock(Date.parse("2026-12-01T00:00:00Z"));

type MemberId = Id<"attendanceMembers">;
type EventId = Id<"events">;

const NONE = { moved: 0, takenBack: 0, keptFixed: 0, noKeptMember: 0, unsure: [] };

const admin = (t: T) => asUser(t, ADMIN);
const run = (t: T, apply?: boolean) => t.mutation(internal.checkInBackfill.run, apply === undefined ? {} : { apply });
const requests = (t: T) => t.run((ctx) => ctx.db.query("checkInRequests").collect());
const member = (t: T, name: string) => admin(t).mutation(api.attendanceMembers.create, { name });
const signIn = (t: T, eventId: EventId, memberId: MemberId) =>
  admin(t).mutation(api.attendance.signIn, { eventId, memberId });
const signOut = (t: T, eventId: EventId, memberId: MemberId) =>
  admin(t).mutation(api.attendance.signOut, { eventId, memberId });

const enabled = async (t: T) => {
  const eventId = await createEvent(admin(t));
  return { eventId, token: await admin(t).mutation(api.checkIn.enable, { eventId }) };
};

/** A member with `visits` sign-ins: in a merge, the one with more keeps their row. */
const regular = async (t: T, name: string, visits: number) => {
  const memberId = await member(t, name);
  for (let i = 0; i < visits; i++) await signIn(t, await createEvent(admin(t)), memberId);
  return memberId;
};

const phone = (name: string, clientKey = "phone") => ({ name, clientKey });
const submit = (t: T, token: string, who = phone("Sam Park")) => t.mutation(api.checkIn.submit, { token, ...who });
const mine = (t: T, token: string, who = phone("Sam Park")) => t.query(api.checkIn.mine, { token, ...who });
const undo = (t: T, token: string, who = phone("Sam Park")) => t.mutation(api.checkIn.undoMine, { token, ...who });

const waiting = async (t: T, eventId: EventId, name: string) => {
  const row = (await admin(t).query(api.checkIn.pending, { eventId }))?.find((r) => r.name === name);
  if (!row) throw new Error(`No check-in waiting for ${name}`);
  return row.id;
};

/** Checks a phone in and has a leader confirm it as `memberId`. */
const checkedIn = async (t: T, at: { eventId: EventId; token: string }, memberId: MemberId, who = phone("Sam Park")) => {
  await submit(t, at.token, who);
  await admin(t).mutation(api.checkIn.confirm, { requestId: await waiting(t, at.eventId, who.name), memberId });
};

const merge = (t: T, removeId: MemberId, keepId: MemberId) =>
  admin(t).mutation(api.attendanceMembers.merge, { removeId, keep: { memberId: keepId }, resolutions: {} });

/** Row times in convex-test can run a little ahead of the pinned clock, so a merge gets a minute either side. */
const aMinuteLater = () => vi.setSystemTime(Date.now() + MINUTE);

/** A merge as it was before #1073: everything moves but the check-ins. */
const oldMerge = async (t: T, removeId: MemberId, keepId: MemberId) => {
  aMinuteLater();
  const before = await requests(t);
  await merge(t, removeId, keepId);
  await t.run(async (ctx) => {
    for (const { _id, _creationTime, ...row } of before) await ctx.db.replace("checkInRequests", _id, row);
  });
  expect(await t.run((ctx) => ctx.db.get("attendanceMembers", removeId))).toBeNull();
  aMinuteLater();
};

const manyWaiting = (t: T, eventId: EventId, memberId: MemberId, count: number) =>
  t.run(async (ctx) => {
    for (let i = 0; i < count; i++) {
      await ctx.db.insert("checkInRequests", {
        eventId,
        clientKey: `phone${i}`,
        name: "Someone Else",
        memberId,
        status: "pending",
        requestedAt: Date.now(),
      });
    }
  });

const attendees = (t: T, eventId: EventId) =>
  t.run(async (ctx) =>
    (await ctx.db.query("attendance").withIndex("by_event", (q) => q.eq("eventId", eventId)).collect()).map(
      (r) => r.memberId
    )
  );

describe("repairing check-ins left behind by past merges", () => {
  test("counts by default, moves them when told to, and changes nothing the second time", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const first = await enabled(t);
    await checkedIn(t, first, sam);
    await oldMerge(t, sam, samuel);
    expect(await mine(t, first.token)).toBe("dismissed");

    const before = await requests(t);
    expect(await run(t)).toEqual({ ...NONE, checked: 1, moved: 1, applied: false });
    expect(await requests(t)).toEqual(before);

    expect(await run(t, true)).toEqual({ ...NONE, checked: 1, moved: 1, applied: true });
    expect(await mine(t, first.token)).toBe("confirmed");
    const second = await enabled(t);
    expect(await submit(t, second.token)).toEqual({ status: "confirmed", automatic: true });
    expect(await attendees(t, second.eventId)).toEqual([samuel]);

    const after = await requests(t);
    expect(await run(t, true)).toEqual({ ...NONE, checked: 2, applied: true });
    expect(await requests(t)).toEqual(after);
    expect(await undo(t, second.token)).toBe(true);
  });

  test("a check-in still waiting is confirmed as the kept member", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const { eventId, token } = await enabled(t);
    await submit(t, token);
    await oldMerge(t, sam, samuel);
    await run(t, true);

    const requestId = await waiting(t, eventId, "Sam Park");
    expect((await admin(t).mutation(api.checkIn.confirm, { requestId })).memberId).toBe(samuel);
  });

  test("follows a chain of merges to the member still here", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 4);
    const sammy = await regular(t, "Sammy Park", 2);
    const sam = await member(t, "Sam Park");
    const first = await enabled(t);
    await checkedIn(t, first, sam);
    await oldMerge(t, sam, sammy);
    await oldMerge(t, sammy, samuel);

    expect(await run(t, true)).toMatchObject({ moved: 1, takenBack: 0 });
    expect((await requests(t))[0].memberId).toBe(samuel);
    expect(await mine(t, first.token)).toBe("confirmed");
  });

  test("leaves a check-in alone when no merge says who was kept", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const ben = await member(t, "Ben Ng");
    const first = await enabled(t);
    await checkedIn(t, first, sam);
    await checkedIn(t, first, ben, phone("Ben Ng", "other"));
    await oldMerge(t, sam, samuel);
    await t.run(async (ctx) => {
      await ctx.db.delete("attendanceMembers", samuel);
      await ctx.db.delete("attendanceMembers", ben);
    });

    const before = await requests(t);
    expect(await run(t, true)).toEqual({ ...NONE, checked: 2, noKeptMember: 2, applied: true });
    expect(await requests(t)).toEqual(before);
  });

  test("repairs hundreds in one go", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const { eventId } = await enabled(t);
    await manyWaiting(t, eventId, sam, 230);
    await oldMerge(t, sam, samuel);
    expect(await run(t)).toMatchObject({ checked: 230, moved: 230 });
    expect(await run(t, true)).toMatchObject({ checked: 230, moved: 230 });
    expect((await requests(t)).every((r) => r.memberId === samuel)).toBe(true);
  });
});

describe("a check-in a leader took back before the merge", () => {
  const takenBack = async (t: T, keptIsThere: boolean) => {
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const first = await enabled(t);
    await checkedIn(t, first, sam);
    await signOut(t, first.eventId, sam);
    if (keptIsThere) await signIn(t, first.eventId, samuel);
    return { samuel, sam, first };
  };

  test("stays taken back though the kept member is at that event", async () => {
    const t = await seeded();
    const { samuel, sam, first } = await takenBack(t, true);
    await oldMerge(t, sam, samuel);
    expect(await run(t)).toMatchObject({ moved: 1, takenBack: 1 });
    expect(await run(t, true)).toMatchObject({ moved: 1, takenBack: 1 });

    expect(await mine(t, first.token)).toBe("dismissed");
    expect((await requests(t))[0]).toMatchObject({ status: "dismissed", memberId: samuel });
    expect(await submit(t, (await enabled(t)).token)).toEqual({ status: "pending", automatic: false });
  });

  test("stays taken back when the kept member was signed out and in again since", async () => {
    const t = await seeded();
    const { samuel, sam, first } = await takenBack(t, true);
    await oldMerge(t, sam, samuel);
    await signOut(t, first.eventId, samuel);
    await signIn(t, first.eventId, samuel);
    expect(await run(t, true)).toMatchObject({ takenBack: 1 });
    expect(await mine(t, first.token)).toBe("dismissed");
  });

  test("stays taken back when the kept member's sign-in came from an earlier merge", async () => {
    const t = await seeded();
    const { samuel, sam, first } = await takenBack(t, false);
    const sammy = await member(t, "Sammy Park");
    await signIn(t, first.eventId, sammy);
    await oldMerge(t, sammy, samuel);
    await oldMerge(t, sam, samuel);
    expect(await run(t, true)).toMatchObject({ takenBack: 1 });
    expect(await mine(t, first.token)).toBe("dismissed");
  });

  test("stays taken back when that sign-in was then taken off and put back", async () => {
    const t = await seeded();
    const { samuel, sam, first } = await takenBack(t, false);
    const sammy = await member(t, "Sammy Park");
    await signIn(t, first.eventId, sammy);
    await oldMerge(t, sammy, samuel);
    await oldMerge(t, sam, samuel);
    await signOut(t, first.eventId, samuel);
    await signIn(t, first.eventId, samuel);
    expect(await run(t, true)).toMatchObject({ takenBack: 1 });
    expect(await mine(t, first.token)).toBe("dismissed");
  });

  test("stays taken back when a later merge brings a sign-in", async () => {
    const t = await seeded();
    const { samuel, sam, first } = await takenBack(t, false);
    const sammy = await member(t, "Sammy Park");
    await signIn(t, first.eventId, sammy);
    await oldMerge(t, sam, samuel);
    await oldMerge(t, sammy, samuel);
    expect(await run(t, true)).toMatchObject({ takenBack: 1 });
    expect(await mine(t, first.token)).toBe("dismissed");
  });

  test("stays taken back through a chain of merges", async () => {
    const t = await seeded();
    const { samuel, sam, first } = await takenBack(t, true);
    const sammy = await regular(t, "Sammy Park", 2);
    await oldMerge(t, sam, sammy);
    await oldMerge(t, sammy, samuel);
    expect(await run(t, true)).toMatchObject({ takenBack: 1 });
    expect(await mine(t, first.token)).toBe("dismissed");
  });

  test("counts once a leader signs the kept member in after the merge, as with a merge today", async () => {
    const t = await seeded();
    const { samuel, sam, first } = await takenBack(t, false);
    await oldMerge(t, sam, samuel);
    await signIn(t, first.eventId, samuel);
    expect(await run(t, true)).toMatchObject({ moved: 1, takenBack: 0 });
    expect(await mine(t, first.token)).toBe("confirmed");
  });

  test("counts if the leader signed them back in before the merge", async () => {
    const t = await seeded();
    const { samuel, sam, first } = await takenBack(t, true);
    await signIn(t, first.eventId, sam);
    await oldMerge(t, sam, samuel);
    expect(await run(t, true)).toMatchObject({ moved: 1, takenBack: 0 });
    expect(await mine(t, first.token)).toBe("confirmed");
  });
});

describe("two members merged into the same one, with many check-ins between theirs", () => {
  const sammysPhone = phone("Sammy Park", "sammy");
  const samuelsPhone = phone("Samuel Park", "samuel");

  test("a check-in just moved isn't taken for the kept member's own and dismissed", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const sammy = await member(t, "Sammy Park");
    const event = await enabled(t);
    await signIn(t, event.eventId, samuel);
    await checkedIn(t, event, sam);
    await signOut(t, event.eventId, samuel);
    await manyWaiting(t, event.eventId, samuel, 120);
    await checkedIn(t, event, sammy, sammysPhone);
    await oldMerge(t, sam, samuel);
    await oldMerge(t, sammy, samuel);

    expect(await run(t, true)).toMatchObject({ moved: 2, takenBack: 0, keptFixed: 0 });
    expect(await mine(t, event.token)).toBe("confirmed");
    expect(await mine(t, event.token, sammysPhone)).toBe("confirmed");
  });

  test("the kept member's own is counted once, the same in the dry run as in the real one", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const sammy = await member(t, "Sammy Park");
    await checkedIn(t, await enabled(t), samuel, samuelsPhone);
    const event = await enabled(t);
    await submit(t, event.token, samuelsPhone);
    await checkedIn(t, event, sam);
    await manyWaiting(t, event.eventId, samuel, 120);
    await checkedIn(t, event, sammy, sammysPhone);
    await oldMerge(t, sam, samuel);
    await oldMerge(t, sammy, samuel);

    const dry = await run(t);
    expect(dry).toMatchObject({ moved: 2, takenBack: 0, keptFixed: 1 });
    expect(await run(t, true)).toEqual({ ...dry, applied: true });
    expect(await undo(t, event.token, samuelsPhone)).toBe(false);
  });
});

describe("the kept member's own check-in to the same event", () => {
  const samuelsPhone = phone("Samuel Park", "samuel");

  /** Samuel's phone signs him in by itself, and Sam is checked in to the same event. */
  const both = async (t: T) => {
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    await checkedIn(t, await enabled(t), samuel, samuelsPhone);
    const event = await enabled(t);
    expect(await submit(t, event.token, samuelsPhone)).toEqual({ status: "confirmed", automatic: true });
    return { samuel, sam, event };
  };

  test("Undo on either phone can't remove the one sign-in left for both", async () => {
    const t = await seeded();
    const { samuel, sam, event } = await both(t);
    await checkedIn(t, event, sam);
    await oldMerge(t, sam, samuel);
    expect(await run(t)).toMatchObject({ moved: 1, keptFixed: 1 });
    expect(await run(t, true)).toMatchObject({ moved: 1, keptFixed: 1 });

    expect(await undo(t, event.token)).toBe(false);
    expect(await undo(t, event.token, samuelsPhone)).toBe(false);
    expect(await attendees(t, event.eventId)).toEqual([samuel]);
    expect(await mine(t, event.token)).toBe("confirmed");
    expect(await mine(t, event.token, samuelsPhone)).toBe("confirmed");
    expect(await run(t, true)).toMatchObject(NONE);
  });

  test("Undo on a moved check-in can't remove a sign-in that a later merge made stand for someone else", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    await checkedIn(t, await enabled(t), sam);
    const event = await enabled(t);
    expect(await submit(t, event.token)).toEqual({ status: "confirmed", automatic: true });
    const sammy = await member(t, "Sammy Park");
    await signIn(t, event.eventId, sammy);
    await oldMerge(t, sam, samuel);
    await oldMerge(t, sammy, samuel);
    await run(t, true);

    expect(await undo(t, event.token)).toBe(false);
    expect(await attendees(t, event.eventId)).toEqual([samuel]);
  });

  test("isn't brought back by the other's sign-in after a leader took it back", async () => {
    const t = await seeded();
    const { samuel, sam, event } = await both(t);
    await signOut(t, event.eventId, samuel);
    await checkedIn(t, event, sam);
    await oldMerge(t, sam, samuel);
    expect(await mine(t, event.token, samuelsPhone)).toBe("confirmed");
    expect(await run(t, true)).toMatchObject({ moved: 1, takenBack: 0, keptFixed: 1 });

    expect(await mine(t, event.token, samuelsPhone)).toBe("dismissed");
    expect(await mine(t, event.token)).toBe("confirmed");
  });

  test("is left alone when made after the merge", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    await checkedIn(t, await enabled(t), samuel, samuelsPhone);
    const event = await enabled(t);
    await checkedIn(t, event, sam);
    await oldMerge(t, sam, samuel);
    await signOut(t, event.eventId, samuel);
    expect(await submit(t, event.token, samuelsPhone)).toEqual({ status: "confirmed", automatic: true });

    expect(await run(t, true)).toMatchObject({ moved: 1, keptFixed: 0 });
    expect(await undo(t, event.token, samuelsPhone)).toBe(true);
  });
});

describe("the kept member's own check-in when the other had none", () => {
  const samuelsPhone = phone("Samuel Park", "samuel");

  /** Samuel's phone signs him in by itself, and a leader signs Sam in by hand. */
  const byHand = async (t: T) => {
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    await checkedIn(t, await enabled(t), samuel, samuelsPhone);
    const event = await enabled(t);
    expect(await submit(t, event.token, samuelsPhone)).toEqual({ status: "confirmed", automatic: true });
    await signIn(t, event.eventId, sam);
    return { samuel, sam, event };
  };

  test("Undo can't remove the one sign-in left for both", async () => {
    const t = await seeded();
    const { samuel, sam, event } = await byHand(t);
    await oldMerge(t, sam, samuel);
    expect(await run(t)).toEqual({ ...NONE, checked: 2, keptFixed: 1, applied: false });
    expect(await run(t, true)).toMatchObject({ moved: 0, keptFixed: 1 });

    expect(await undo(t, event.token, samuelsPhone)).toBe(false);
    expect(await attendees(t, event.eventId)).toEqual([samuel]);
    expect(await mine(t, event.token, samuelsPhone)).toBe("confirmed");
    expect(await run(t, true)).toEqual({ ...NONE, checked: 2, applied: true });
  });

  test("isn't brought back by the other's sign-in after a leader took it back", async () => {
    const t = await seeded();
    const { samuel, sam, event } = await byHand(t);
    await signOut(t, event.eventId, samuel);
    await oldMerge(t, sam, samuel);
    expect(await run(t, true)).toMatchObject({ keptFixed: 1 });
    expect(await mine(t, event.token, samuelsPhone)).toBe("dismissed");
  });

  test("keeps its Undo when the other wasn't there", async () => {
    const t = await seeded();
    const { samuel, sam, event } = await byHand(t);
    await signOut(t, event.eventId, sam);
    await oldMerge(t, sam, samuel);
    expect(await run(t, true)).toMatchObject(NONE);
    expect(await undo(t, event.token, samuelsPhone)).toBe(true);
  });

  test("keeps its Undo when made after the merge", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    await checkedIn(t, await enabled(t), samuel, samuelsPhone);
    const event = await enabled(t);
    await signIn(t, event.eventId, sam);
    await oldMerge(t, sam, samuel);
    await signOut(t, event.eventId, samuel);
    await submit(t, event.token, samuelsPhone);
    expect(await run(t, true)).toMatchObject(NONE);
    expect(await undo(t, event.token, samuelsPhone)).toBe(true);
  });

  test("is left alone and listed if a merge since #1073 may have brought it", async () => {
    const t = await seeded();
    const { samuel, sam, event } = await byHand(t);
    await signOut(t, event.eventId, samuel);
    const sammy = await member(t, "Sammy Park");
    await checkedIn(t, event, sammy, phone("Sammy Park", "sammy"));
    await oldMerge(t, sam, samuel);
    vi.setSystemTime(Date.parse("2026-12-25T00:00:00Z"));
    await merge(t, sammy, samuel);

    const before = await requests(t);
    const { unsure, ...counts } = await run(t, true);
    expect(counts).toMatchObject({ moved: 0, keptFixed: 0 });
    expect(unsure).toContain(before.find((r) => r.name === "Sammy Park")?._id);
    expect(await requests(t)).toEqual(before);
  });
});

describe("merges since #1073 on top of an earlier one", () => {
  const samuelsPhone = phone("Samuel Park", "samuel");
  const mergesMoveCheckIns = () => vi.setSystemTime(Date.parse("2026-12-25T00:00:00Z"));

  test("the kept member's Undo still can't remove a sign-in left for both", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const sammy = await member(t, "Sammy Park");
    await checkedIn(t, await enabled(t), samuel, samuelsPhone);
    const event = await enabled(t);
    await submit(t, event.token, samuelsPhone);
    await signIn(t, event.eventId, sam);
    await oldMerge(t, sam, samuel);
    mergesMoveCheckIns();
    await merge(t, sammy, samuel);

    expect(await run(t, true)).toMatchObject({ keptFixed: 1, unsure: [] });
    expect(await undo(t, event.token, samuelsPhone)).toBe(false);
    expect(await attendees(t, event.eventId)).toEqual([samuel]);
  });

  test("an approval withdrawn by Undo isn't carried over when the undone check-in has moved on", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 6);
    const sammy = await regular(t, "Sammy Park", 2);
    const sam = await member(t, "Sam Park");
    await checkedIn(t, await enabled(t), sam);
    await oldMerge(t, sam, sammy);
    await checkedIn(t, await enabled(t), sammy);
    const undone = await enabled(t);
    expect(await submit(t, undone.token)).toEqual({ status: "confirmed", automatic: true });
    expect(await undo(t, undone.token)).toBe(true);
    mergesMoveCheckIns();
    await merge(t, sammy, samuel);

    const stranded = (await requests(t)).find((r) => r.memberId === sam);
    expect(await run(t, true)).toMatchObject({ moved: 0, unsure: [stranded?._id] });
    expect(await submit(t, (await enabled(t)).token)).toEqual({ status: "pending", automatic: false });
  });
});

describe("what the audit log and the phone's later check-ins say", () => {
  test("a removed member's name can hold a line break", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const first = await enabled(t);
    await checkedIn(t, first, sam);
    await signOut(t, first.eventId, sam);
    const sammy = await member(t, "Sammy\nPark");
    await signIn(t, first.eventId, sammy);
    await oldMerge(t, sammy, samuel);
    await oldMerge(t, sam, samuel);
    expect(await run(t, true)).toMatchObject({ moved: 1, takenBack: 1 });
    expect(await mine(t, first.token)).toBe("dismissed");
  });

  test("an approval that a later Undo would have withdrawn isn't carried over", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    await checkedIn(t, await enabled(t), sam);
    await oldMerge(t, sam, samuel);
    await checkedIn(t, await enabled(t), samuel);
    const undone = await enabled(t);
    expect(await submit(t, undone.token)).toEqual({ status: "confirmed", automatic: true });
    expect(await undo(t, undone.token)).toBe(true);

    const before = await requests(t);
    const stranded = before.find((r) => r.memberId === sam);
    expect(await run(t)).toMatchObject({ moved: 0, unsure: [stranded?._id] });
    expect(await run(t, true)).toMatchObject({ moved: 0, unsure: [stranded?._id] });
    expect(await requests(t)).toEqual(before);
    expect(await submit(t, (await enabled(t)).token)).toEqual({ status: "pending", automatic: false });
  });

  test("a sign-in and sign-out at the same instant leave the check-in alone, and listed", async () => {
    const t = await seeded();
    const samuel = await regular(t, "Samuel Park", 3);
    const sam = await member(t, "Sam Park");
    const first = await enabled(t);
    await checkedIn(t, first, sam);
    // So far ahead that convex-test's 0.001 ms step between rows is lost to rounding.
    vi.useFakeTimers({ toFake: ["Date"], now: 2e14 });
    const times = await t.run(async (ctx) => {
      const ids = [];
      for (const action of ["attendance.signOut", "attendance.signIn"]) {
        ids.push(
          await ctx.db.insert("attendanceAuditLog", {
            actorEmail: ADMIN,
            entityType: "attendance",
            action,
            summary: action,
            eventId: first.eventId,
            memberId: sam,
          })
        );
      }
      return await Promise.all(ids.map(async (id) => (await ctx.db.get("attendanceAuditLog", id))?._creationTime));
    });
    expect(times[0]).toBe(times[1]);
    await seeded(t); // The admin needs a role in that year too.
    await oldMerge(t, sam, samuel);

    const before = await requests(t);
    expect(await run(t, true)).toMatchObject({ moved: 0, unsure: [before[0]._id] });
    expect(await requests(t)).toEqual(before);
  });
});
