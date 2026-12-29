import { describe, expect, test, vi } from "vitest";
import { staffYearStartMs } from "../shared/flow";
import { DEFAULT_GRIEVANCE_CATEGORIES, type GrievanceInput } from "../shared/grievances";
import { api, internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { forgetGrievancesOf } from "./grievances";
import { linkUserProfiles } from "./userLink";
import {
  type T,
  DAY,
  PINNED_NOW,
  YEAR,
  ADMIN,
  asUser,
  pinClock,
  seeded,
  notificationsFor,
} from "../test/convexFixture";

pinClock();

const CONDUCT = DEFAULT_GRIEVANCE_CATEGORIES[0];

const HANA = "hana@sow.org.au"; // People and Culture
const CARL = "carl@sow.org.au"; // Compliance
const PIA = "pia@sow.org.au"; // Head of People and Culture
const TESS = "tess@sow.org.au"; // Training and Development
const LEO = "leo@sow.org.au"; // campus leader
const MEMBER = "member@gmail.com"; // signed in, no profile

const input = (over: Partial<GrievanceInput> = {}): GrievanceInput => ({
  name: "Alex Morgan",
  email: "alex.morgan@example.com",
  category: CONDUCT,
  details: "A leader spoke to me unkindly at camp.",
  ...over,
});

async function setup() {
  const t = await seeded();
  const admin = asUser(t, ADMIN);
  await admin.mutation(api.admin.upsertDepartment, {
    year: YEAR,
    name: "People and Culture",
    division: "Human Resources",
    headEmail: PIA,
  });
  const profiles = [
    { email: HANA, roles: ["Staff"], department: "People and Culture" },
    { email: CARL, roles: ["Staff"], department: "Compliance" },
    { email: PIA, roles: ["Staff"], department: "Events" },
    { email: TESS, roles: ["Staff"], department: "Training and Development" },
    { email: LEO, roles: ["Staff"], department: "Marketing" },
  ];
  for (const p of profiles) {
    await admin.mutation(api.admin.setStaffProfile, { year: YEAR, ...p });
  }
  return t;
}

const get = (t: T, id: Id<"grievances">) =>
  t.run(async (ctx) => (await ctx.db.get("grievances", id))!);

const emails = (t: T) =>
  t.run(async (ctx) =>
    (await ctx.db.system.query("_scheduled_functions").collect())
      .filter((f) => f.state.kind === "pending")
      .map((f) => f.args[0] as { to: string; subject?: string; body?: string; replyTo?: string })
      .filter((a) => a.subject !== undefined && a.body !== undefined)
  );

const pushesTo = (t: T, email: string) =>
  t.run(async (ctx) =>
    (await ctx.db.system.query("_scheduled_functions").collect()).filter(
      (f) => f.name === "push:send" && (f.args[0] as { to: string }).to === email
    )
  );

const clearOutbox = (t: T) =>
  t.run(async (ctx) => {
    for (const n of await ctx.db.query("notifications").collect()) {
      await ctx.db.delete("notifications", n._id);
    }
    // Only pending jobs: cancelling one convex-test has already started fails it.
    for (const f of await ctx.db.system.query("_scheduled_functions").collect()) {
      if (f.state.kind === "pending") await ctx.scheduler.cancel(f._id);
    }
  });

describe("submitting", () => {
  test("anyone signed out can raise one; they're emailed and the team gets a push", async () => {
    const t = await setup();
    const id = await t.mutation(api.grievances.submit, input({ phone: " 0400 000 000 " }));
    const g = await get(t, id);
    expect(g).toMatchObject({ status: "SUBMITTED", year: YEAR, phone: "0400 000 000" });
    expect(g.ref).toMatch(/^[0-9a-f-]{36}$/);
    expect(g.accountEmail).toBeUndefined();

    const sent = await emails(t);
    expect(sent.map((e) => e.to)).toEqual(["alex.morgan@example.com"]);
    expect(sent[0].subject).toBe("We've received your grievance");
    expect(sent[0].body).not.toContain("Follow it in The SHED");
    expect(sent[0].body).not.toContain(g.ref.slice(0, 8));
    expect(sent[0].body).toContain("you can reply to those emails to talk with them");
    expect(sent[0].replyTo).toBeUndefined();

    for (const handler of [HANA, CARL, PIA]) {
      const [n] = await notificationsFor(t, handler);
      expect(n.title).toBe("New grievance");
      expect(n.body).toBe(`Grievance ${g.ref.slice(0, 8).toUpperCase()} is waiting for someone to take it on.`);
      expect(await pushesTo(t, handler)).toHaveLength(1);
    }
    for (const outsider of [LEO, ADMIN, TESS]) {
      expect(await notificationsFor(t, outsider)).toHaveLength(0);
    }
  });

  test("signed in, it's filed under their account, linked in emails, and the ref stays hidden", async () => {
    const t = await setup();
    const id = await asUser(t, LEO).mutation(
      api.grievances.submit,
      input({ name: "Leo Park", email: "ignored@example.com" })
    );
    expect(await get(t, id)).toMatchObject({ accountEmail: LEO, email: LEO });
    const toLeo = (await emails(t)).find((e) => e.to === LEO)!;
    expect(toLeo.body).toContain(`Follow it in The SHED: https://theshed.sow.org.au/grievances/${id}`);
    const mine = await asUser(t, LEO).query(api.grievances.mine, {});
    expect(mine).toHaveLength(1);
    expect(mine![0]).not.toHaveProperty("ref");
    expect(await asUser(t, LEO).query(api.grievances.get, { id })).toMatchObject({ ref: null });
    expect(await asUser(t, HANA).query(api.grievances.mine, {})).toHaveLength(0);
    expect(await t.query(api.grievances.mine, {})).toBeNull();
  });

  test("rejects bad answers and options that aren't on the form", async () => {
    const t = await setup();
    await expect(t.mutation(api.grievances.submit, input({ details: "short" }))).rejects.toThrow(
      "Please tell us what happened."
    );
    await expect(
      t.mutation(api.grievances.submit, input({ category: "Something new" }))
    ).rejects.toThrow("Please choose what it's about.");
  });

  test("limits each email to three an hour, and signed-out sending to thirty", async () => {
    const t = await setup();
    for (let i = 0; i < 3; i++) await t.mutation(api.grievances.submit, input());
    await expect(t.mutation(api.grievances.submit, input())).rejects.toThrow("Please wait an hour");

    for (let i = 0; i < 27; i++) {
      await t.mutation(api.grievances.submit, input({ email: `p${i}@example.com` }));
    }
    await expect(
      t.mutation(api.grievances.submit, input({ email: "late@example.com" }))
    ).rejects.toThrow("The grievance form is busy");
    // Signing in gets past the shared cap.
    await asUser(t, LEO).mutation(api.grievances.submit, input());

    vi.setSystemTime(PINNED_NOW + 2 * 60 * 60 * 1000);
    await t.mutation(api.grievances.submit, input());
    const left = await t.run((ctx) => ctx.db.query("grievanceRateLimit").collect());
    expect(left).toHaveLength(1);
  });
});

const DEFAULT_DEPARTMENTS = ["People and Culture", "Compliance"];

describe("settings", () => {
  test("the grievance team chooses its departments; admins outside it can't", async () => {
    const t = await setup();
    expect((await t.query(api.grievances.settings, {})).departments).toEqual(DEFAULT_DEPARTMENTS);
    const setDepartments = (email: string, departments: string[], expected = DEFAULT_DEPARTMENTS) =>
      asUser(t, email).mutation(api.grievances.setDepartments, { departments, expected });
    await expect(setDepartments(TESS, ["Marketing"])).rejects.toThrow("Only the grievance team");
    await expect(setDepartments(ADMIN, ["Marketing"])).rejects.toThrow("Only the grievance team");
    await expect(setDepartments(HANA, [" ", ""])).rejects.toThrow("Add at least one department.");
    await expect(setDepartments(HANA, ["Alumni"])).rejects.toThrow(
      `Nobody in Alumni has a role in ${YEAR}`
    );
    // A department with nobody in it is fine while another has people.
    await setDepartments(HANA, [
      "People and Culture",
      " Training and Development ",
      "people and culture",
      "Alumni",
    ]);
    expect((await t.query(api.grievances.settings, {})).departments).toEqual([
      "People and Culture",
      "Training and Development",
      "Alumni",
    ]);
    await expect(setDepartments(HANA, ["Compliance"])).rejects.toThrow(
      "Someone else changed this while you were editing."
    );
    expect(await asUser(t, TESS).query(api.grievances.viewer, {})).toMatchObject({ isHandler: true });
    expect(await asUser(t, CARL).query(api.grievances.viewer, {})).toMatchObject({ isHandler: false });
    expect((await asUser(t, TESS).query(api.grievances.team, {}))!.map((p) => p.email)).toEqual([
      HANA,
      PIA,
      TESS,
    ]);
  });

  test("renaming a department keeps the team: this year swaps the name, next year adds it", async () => {
    const t = await setup();
    const admin = asUser(t, ADMIN);
    const departments = async () => (await t.query(api.grievances.settings, {})).departments;
    await admin.mutation(api.admin.upsertDivision, { year: YEAR + 1, name: "Human Resources" });
    await admin.mutation(api.admin.upsertDepartment, {
      year: YEAR + 1,
      name: "People and Culture",
      division: "Human Resources",
    });
    await admin.mutation(api.admin.updateDepartment, {
      year: YEAR + 1,
      oldName: "People and Culture",
      newName: "People",
      division: "Human Resources",
    });
    expect(await departments()).toEqual([...DEFAULT_DEPARTMENTS, "People"]);
    await admin.mutation(api.admin.updateDepartment, {
      year: YEAR,
      oldName: "People and Culture",
      newName: "People and Care",
      division: "Human Resources",
      headEmail: PIA,
    });
    expect(await departments()).toEqual(["People and Care", "Compliance", "People"]);
    expect(await asUser(t, HANA).query(api.grievances.viewer, {})).toMatchObject({ isHandler: true });
    await admin.mutation(api.admin.updateDepartment, {
      year: YEAR,
      oldName: "Alumni",
      newName: "Alumni Network",
      division: "Engagement",
    });
    expect(await departments()).toEqual(["People and Care", "Compliance", "People"]);
  });

  test("the team edits the form's options; old grievances keep their wording", async () => {
    const t = await setup();
    const id = await t.mutation(api.grievances.submit, input());
    const setCategories = (email: string, categories: string[], expected = DEFAULT_GRIEVANCE_CATEGORIES) =>
      asUser(t, email).mutation(api.grievances.setCategories, { categories, expected });
    await expect(setCategories(LEO, ["X"])).rejects.toThrow("Only the grievance team");
    await expect(
      setCategories(HANA, Array.from({ length: 21 }, (_, i) => `Option ${i}`))
    ).rejects.toThrow("at most 20 options");
    await expect(setCategories(HANA, ["x".repeat(81)])).rejects.toThrow("at most 80 characters");
    await setCategories(HANA, ["A leader", "Safety"]);
    expect((await t.query(api.grievances.settings, {})).categories).toEqual(["A leader", "Safety"]);
    expect((await t.query(api.grievances.settings, {})).departments).toHaveLength(2);
    // Carl started editing before Hana saved, so his save is refused.
    await expect(setCategories(CARL, ["Other"])).rejects.toThrow("Someone else changed this");
    expect((await get(t, id)).category).toBe(CONDUCT);
    await t.mutation(api.grievances.submit, input({ category: "Safety", email: "s@example.com" }));
  });
});

describe("handling", () => {
  test("taking it on puts it in progress; resolving emails the outcome", async () => {
    const t = await setup();
    const id = await asUser(t, MEMBER).mutation(api.grievances.submit, input({ name: "Sam Lee" }));
    await clearOutbox(t);

    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    expect(await get(t, id)).toMatchObject({ status: "IN_PROGRESS", assigneeEmail: HANA });
    let sent = await emails(t);
    expect(sent.map((e) => [e.to, e.subject, e.replyTo])).toEqual([
      [MEMBER, "Your grievance is in progress", HANA],
    ]);
    expect(sent[0].body).toContain("you can reply to this email to reach them");
    expect((await notificationsFor(t, MEMBER))[0].title).toBe("Grievance update");
    expect(await notificationsFor(t, HANA)).toHaveLength(0);
    expect((await notificationsFor(t, CARL))[0].title).toMatch(/^hana@sow\.org\.au took on grievance /);

    await clearOutbox(t);
    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    expect(await notificationsFor(t, CARL)).toHaveLength(0);

    await asUser(t, CARL).mutation(api.grievances.assign, { id, assigneeEmail: PIA });
    sent = await emails(t);
    expect(sent.map((e) => [e.to, e.subject, e.replyTo])).toEqual([
      [MEMBER, "Someone new is looking after your grievance", PIA],
    ]);
    expect(sent[0].body).toContain("pia@sow.org.au from SOW's grievance team is now looking after your grievance.");
    expect((await notificationsFor(t, MEMBER))[0].body).toBe("Someone new is looking after your grievance");
    const [toPia] = await notificationsFor(t, PIA);
    expect(toPia.title).toMatch(/^You're looking after grievance [0-9A-F-]{8}$/);
    expect(toPia.body).toBe("carl@sow.org.au gave it to you.");
    expect((await notificationsFor(t, HANA))[0].title).toMatch(/given to pia@sow\.org\.au$/);
    expect((await asUser(t, CARL).query(api.grievances.get, { id }))!.assigneeName).toBe(PIA);

    await clearOutbox(t);
    await asUser(t, PIA).mutation(api.grievances.close, {
      id,
      outcome: "RESOLVED",
      note: " We spoke with the leader and apologised. ",
    });
    expect(await get(t, id)).toMatchObject({
      status: "RESOLVED",
      closedBy: PIA,
      closingNote: "We spoke with the leader and apologised.",
    });
    sent = await emails(t);
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe("Your grievance has been resolved");
    expect(sent[0].body).toContain("Outcome: We spoke with the leader and apologised.");
    expect(sent[0].body).toContain("If you'd like to talk about it, reply to this email.");
    expect(sent[0].replyTo).toBe(PIA);

    await expect(
      asUser(t, PIA).mutation(api.grievances.close, { id, outcome: "RESOLVED", note: "x" })
    ).rejects.toThrow("already closed");

    const history = await asUser(t, CARL).query(api.grievances.timeline, { id });
    expect(history!.map((e) => e.action)).toEqual(["submitted", "taken", "assigned", "resolved"]);
    expect(history![0].actorName).toBe("Sam Lee");
    expect(await asUser(t, LEO).query(api.grievances.timeline, { id })).toBeNull();
  });

  test("can close as not proceeding straight away, with a reason", async () => {
    const t = await setup();
    const id = await t.mutation(api.grievances.submit, input());
    await expect(
      asUser(t, HANA).mutation(api.grievances.close, { id, outcome: "RESOLVED", note: "Done" })
    ).rejects.toThrow("Take the grievance on");
    await expect(
      asUser(t, HANA).mutation(api.grievances.close, { id, outcome: "NOT_PROCEEDING", note: "  " })
    ).rejects.toThrow("Add a note for the person who raised it. We'll email it to them.");
    await expect(
      asUser(t, HANA).mutation(api.grievances.close, {
        id,
        outcome: "NOT_PROCEEDING",
        note: "x".repeat(5001),
      })
    ).rejects.toThrow("at most 5000");
    await clearOutbox(t);
    await asUser(t, HANA).mutation(api.grievances.close, {
      id,
      outcome: "NOT_PROCEEDING",
      note: "This is a matter for the church.",
    });
    const [sent] = await emails(t);
    expect(sent.subject).toBe("An update on your grievance");
    expect(sent.body).toContain("Reason: This is a matter for the church.");
    expect(sent.replyTo).toBe(HANA);
    expect((await notificationsFor(t, CARL))[0].title).toMatch(/closed, not proceeding$/);
  });

  test("only the team can act, and only on people in the team", async () => {
    const t = await setup();
    const id = await t.mutation(api.grievances.submit, input());
    for (const email of [LEO, ADMIN, MEMBER]) {
      await expect(
        asUser(t, email).mutation(api.grievances.assign, { id, assigneeEmail: HANA })
      ).rejects.toThrow("Only the grievance team");
    }
    await expect(
      asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: LEO })
    ).rejects.toThrow("can only be given to someone on the grievance team");
    await t.run((ctx) => ctx.db.delete("grievances", id));
    await expect(
      asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA })
    ).rejects.toThrow("We couldn't find that grievance.");
    expect(await asUser(t, HANA).query(api.grievances.timeline, { id })).toBeNull();
  });
});

describe("staff years", () => {
  test("open grievances move to the new staff year on 1 October; closed ones stay", async () => {
    const t = await setup();
    const open = await t.mutation(api.grievances.submit, input({ email: "a@example.com" }));
    const taken = await t.mutation(api.grievances.submit, input({ email: "b@example.com" }));
    const done = await t.mutation(api.grievances.submit, input({ email: "c@example.com" }));
    await asUser(t, HANA).mutation(api.grievances.assign, { id: taken, assigneeEmail: HANA });
    await asUser(t, HANA).mutation(api.grievances.close, {
      id: done,
      outcome: "NOT_PROCEEDING",
      note: "Duplicate",
    });
    expect(await asUser(t, HANA).query(api.grievances.years, {})).toEqual([YEAR]);
    expect(await t.mutation(internal.grievances.carryForward, {})).toEqual({ moved: 0 });

    vi.setSystemTime(staffYearStartMs(YEAR + 1) + DAY);
    await t.run(async (ctx) => {
      for (const p of await ctx.db.query("staffProfiles").collect()) {
        const { _id, _creationTime, ...profile } = p;
        await ctx.db.insert("staffProfiles", { ...profile, year: YEAR + 1 });
      }
    });
    expect(await t.mutation(internal.grievances.carryForward, {})).toEqual({ moved: 2 });
    expect((await get(t, open)).year).toBe(YEAR + 1);
    expect((await get(t, taken)).year).toBe(YEAR + 1);
    expect((await get(t, done)).year).toBe(YEAR);

    expect(await asUser(t, HANA).query(api.grievances.years, {})).toEqual([YEAR + 1, YEAR]);
    expect(
      (await asUser(t, HANA).query(api.grievances.submitted, { year: YEAR + 1 }))!.map((g) => g._id)
    ).toEqual([open, taken]);
    expect(
      (await asUser(t, HANA).query(api.grievances.submitted, { year: YEAR }))!.map((g) => g._id)
    ).toEqual([done]);
    const history = await asUser(t, HANA).query(api.grievances.timeline, { id: open });
    expect(history!.at(-1)).toMatchObject({
      action: "carried-over",
      actorName: "The SHED",
      detail: `${YEAR} → ${YEAR + 1}`,
    });
  });
});

describe("regression fixes", () => {
  test("signing in isn't blocked by grievances sent signed out with your address", async () => {
    const t = await setup();
    for (let i = 0; i < 3; i++) await t.mutation(api.grievances.submit, input({ email: LEO }));
    await expect(t.mutation(api.grievances.submit, input({ email: LEO }))).rejects.toThrow(
      "Please wait an hour"
    );
    for (let i = 0; i < 3; i++) await asUser(t, LEO).mutation(api.grievances.submit, input());
    await expect(asUser(t, LEO).mutation(api.grievances.submit, input())).rejects.toThrow(
      "Please wait an hour"
    );
  });

  test("from 1 October last year's team keeps access, is told to hand over, and is reminded on 1 December", async () => {
    const t = await setup();
    const id = await t.mutation(api.grievances.submit, input());
    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    const other = await t.mutation(api.grievances.submit, input({ email: "b@example.com" }));
    await asUser(t, CARL).mutation(api.grievances.assign, { id: other, assigneeEmail: CARL });
    expect(await asUser(t, HANA).query(api.grievances.viewer, {})).toEqual({
      email: HANA,
      isHandler: true,
      handover: null,
    });

    vi.setSystemTime(staffYearStartMs(YEAR + 1) + DAY);
    await t.run(async (ctx) => {
      const carl = (await ctx.db
        .query("staffProfiles")
        .withIndex("by_email_and_year", (q) => q.eq("email", CARL).eq("year", YEAR))
        .unique())!;
      const { _id, _creationTime, ...profile } = carl;
      await ctx.db.insert("staffProfiles", { ...profile, year: YEAR + 1 });
    });
    expect(await asUser(t, HANA).query(api.grievances.viewer, {})).toEqual({
      email: HANA,
      isHandler: true,
      handover: { open: 1, until: Date.UTC(YEAR, 11, 31, 13) },
    });
    expect(await asUser(t, CARL).query(api.grievances.viewer, {})).toMatchObject({ handover: null });
    expect(await asUser(t, HANA).query(api.grievances.get, { id })).toMatchObject({ isHandler: true });
    expect((await asUser(t, CARL).query(api.grievances.team, {}))!.map((m) => m.email)).toEqual([CARL]);
    await expect(
      asUser(t, CARL).mutation(api.grievances.assign, { id: other, assigneeEmail: HANA })
    ).rejects.toThrow("only be given to someone on the grievance team");

    const gone = await t.mutation(api.grievances.submit, input({ email: "c@example.com" }));
    await t.run((ctx) => ctx.db.patch("grievances", gone, { status: "IN_PROGRESS", assigneeEmail: TESS }));
    await clearOutbox(t);
    expect(await t.mutation(internal.grievances.remindOutgoingHandlers, {})).toEqual({ reminded: 1 });
    expect(await emails(t)).toEqual([
      expect.objectContaining({
        to: HANA,
        subject: "Hand over your grievances by 31 December",
        body: expect.stringContaining("1 open grievance but aren't on " + (YEAR + 1) + "'s grievance team"),
      }),
    ]);
    expect(await notificationsFor(t, CARL)).toHaveLength(0);
    expect((await pushesTo(t, HANA)).filter((f) => f.state.kind === "pending")).toHaveLength(1);

    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: CARL });
    expect(await asUser(t, HANA).query(api.grievances.viewer, {})).toMatchObject({ handover: { open: 0 } });

    vi.setSystemTime(Date.UTC(YEAR, 11, 31, 14));
    expect(await asUser(t, HANA).query(api.grievances.viewer, {})).toMatchObject({ isHandler: false });
    expect(await t.mutation(internal.grievances.remindOutgoingHandlers, {})).toEqual({ reminded: 0 });
  });

  test("the team's notice says resolved or closed to match", async () => {
    const t = await setup();
    const id = await t.mutation(api.grievances.submit, input());
    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    await asUser(t, HANA).mutation(api.grievances.close, { id, outcome: "RESOLVED", note: "Sorted" });
    const notices = await notificationsFor(t, CARL);
    expect(notices.at(-1)!.body).toMatch(/ resolved it\.$/);
    const other = await t.mutation(api.grievances.submit, input({ email: "b@example.com" }));
    await asUser(t, HANA).mutation(api.grievances.assign, { id: other, assigneeEmail: HANA });
    await asUser(t, HANA).mutation(api.grievances.close, { id: other, outcome: "NOT_PROCEEDING", note: "Duplicate" });
    expect((await notificationsFor(t, CARL)).at(-1)!.body).toMatch(/ closed it\.$/);
  });
});

describe("review follow-ups", () => {
  const oldGrievance = (over: Record<string, unknown> = {}) => ({
    ref: crypto.randomUUID(),
    year: YEAR - 1,
    submittedAt: PINNED_NOW - 200 * DAY,
    ...input(),
    status: "SUBMITTED" as const,
    ...over,
  });

  test("this year's list shows open grievances from earlier years before the move, and the move runs in batches", async () => {
    const t = await setup();
    await t.run(async (ctx) => {
      for (let i = 0; i < 105; i++) await ctx.db.insert("grievances", oldGrievance());
      await ctx.db.insert("grievances", oldGrievance({ status: "RESOLVED" }));
    });
    expect(await asUser(t, HANA).query(api.grievances.submitted, { year: YEAR })).toHaveLength(105);
    expect(await t.mutation(internal.grievances.carryForward, {})).toEqual({ moved: 105 });
    expect(await asUser(t, HANA).query(api.grievances.submitted, { year: YEAR })).toHaveLength(105);
    expect(await asUser(t, HANA).query(api.grievances.submitted, { year: YEAR - 1 })).toHaveLength(1);
  });

  test("history names a team member by their staff name on their own grievance", async () => {
    const t = await setup();
    const id = await asUser(t, HANA).mutation(api.grievances.submit, input({ name: "H. D." }));
    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    const history = await asUser(t, CARL).query(api.grievances.timeline, { id });
    expect(history!.map((e) => e.actorName)).toEqual(["H. D.", HANA]);
  });

  test("an earlier year's grievance names people as they were that year", async () => {
    const t = await setup();
    const id = await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", { email: "old@sow.org.au", year: YEAR - 1, name: "Ola Lee" });
      return await ctx.db.insert(
        "grievances",
        oldGrievance({
          status: "RESOLVED",
          assigneeEmail: "old@sow.org.au",
          inProgressAt: PINNED_NOW - 199 * DAY,
          closedAt: PINNED_NOW - 198 * DAY,
          closedBy: "old@sow.org.au",
          closingNote: "Sorted",
        })
      );
    });
    expect(await asUser(t, HANA).query(api.grievances.get, { id })).toMatchObject({
      assigneeName: "Ola Lee",
      closedByName: "Ola Lee",
    });
  });
});

describe("seeing grievances", () => {
  test("only the submitter and the team can open one", async () => {
    const t = await setup();
    const id = await asUser(t, LEO).mutation(api.grievances.submit, input());
    expect(await asUser(t, LEO).query(api.grievances.get, { id })).toMatchObject({
      isHandler: false,
      can: { take: false, close: false },
    });
    expect(await asUser(t, ADMIN).query(api.grievances.get, { id })).toBeNull();
    expect(await asUser(t, MEMBER).query(api.grievances.get, { id })).toBeNull();
    expect(await t.query(api.grievances.get, { id })).toBeNull();
    expect(await asUser(t, HANA).query(api.grievances.get, { id: "nope" })).toBeNull();

    const handlerView = await asUser(t, HANA).query(api.grievances.get, { id });
    expect(handlerView).toMatchObject({
      isHandler: true,
      assigneeName: null,
      can: { take: true, assign: true, resolve: false, close: true },
    });
    expect(handlerView!.ref).toMatch(/^[0-9a-f-]{36}$/);
    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    expect((await asUser(t, HANA).query(api.grievances.get, { id }))!.can).toMatchObject({
      take: false,
      resolve: true,
    });
  });

  test("staff emails on your own grievance are for people with a staff profile", async () => {
    const t = await setup();
    for (const [email, assigneeEmail, assigneeName] of [
      [MEMBER, undefined, "SOW staff"],
      [LEO, HANA, HANA],
    ] as const) {
      const id = await asUser(t, email).mutation(api.grievances.submit, input());
      await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
      const opened = await asUser(t, email).query(api.grievances.get, { id });
      expect(opened?.grievance.assigneeEmail).toBe(assigneeEmail);
      expect(opened?.assigneeName).toBe(assigneeName);
      const listed = (await asUser(t, email).query(api.grievances.mine, {}))?.find((g) => g._id === id);
      expect(listed).toBeDefined();
      expect(listed?.assigneeEmail).toBe(assigneeEmail);
    }
  });

  test("the team's lists and what's waiting on them", async () => {
    const t = await setup();
    const a = await t.mutation(api.grievances.submit, input({ email: "a@example.com" }));
    await t.mutation(api.grievances.submit, input({ email: "b@example.com" }));
    await asUser(t, HANA).mutation(api.grievances.assign, { id: a, assigneeEmail: HANA });
    expect(await asUser(t, HANA).query(api.grievances.waitingOnMe, {})).toBe(2);
    expect(await asUser(t, CARL).query(api.grievances.waitingOnMe, {})).toBe(1);

    for (const query of [api.grievances.years, api.grievances.team] as const) {
      expect(await asUser(t, LEO).query(query, {})).toBeNull();
    }
    expect(await asUser(t, LEO).query(api.grievances.submitted, { year: YEAR })).toBeNull();
    expect(await asUser(t, LEO).query(api.grievances.waitingOnMe, {})).toBe(0);
  });

  test("viewer says who handles grievances", async () => {
    const t = await setup();
    expect(await t.query(api.grievances.viewer, {})).toBeNull();
    expect(await asUser(t, MEMBER).query(api.grievances.viewer, {})).toEqual({
      email: MEMBER,
      isHandler: false,
      handover: null,
    });
    expect(await asUser(t, PIA).query(api.grievances.viewer, {})).toMatchObject({ isHandler: true });
  });

  test("opening one marks its notifications read", async () => {
    const t = await setup();
    const id = await t.mutation(api.grievances.submit, input());
    expect((await notificationsFor(t, HANA))[0].read).toBe(false);
    await asUser(t, HANA).mutation(api.notifications.markReadForGrievance, { grievanceId: id });
    expect((await notificationsFor(t, HANA))[0].read).toBe(true);
    await t.mutation(api.notifications.markReadForGrievance, { grievanceId: id });
  });
});

describe("deleting an account", () => {
  const userOf = (t: T, email: string) => t.run((ctx) => ctx.db.insert("users", { email, name: "Sam Lee" }));
  const rows = (t: T, id: Id<"grievances">) =>
    t.run(async (ctx) => ({
      grievance: await ctx.db.get("grievances", id),
      events: (await ctx.db.query("grievanceEvents").collect()).filter((e) => e.grievanceId === id).length,
      notified: (await ctx.db.query("notifications").collect())
        .filter((n) => n.grievanceId === id)
        .map((n) => n.userEmail)
        .sort(),
    }));

  test("deletes the grievances they raised, open or closed, with the history and everyone's notifications", async () => {
    const t = await setup();
    const userId = await userOf(t, MEMBER);
    const open = await asUser(t, MEMBER).mutation(api.grievances.submit, input());
    const closed = await asUser(t, MEMBER).mutation(api.grievances.submit, input());
    await asUser(t, HANA).mutation(api.grievances.close, { id: closed, outcome: "NOT_PROCEEDING", note: "Sorted" });
    const theirs = await asUser(t, LEO).mutation(api.grievances.submit, input());
    const signedOut = await t.mutation(api.grievances.submit, input({ email: MEMBER }));
    const kept = { theirs: await rows(t, theirs), signedOut: await rows(t, signedOut) };
    expect((await rows(t, open)).notified).toEqual([CARL, HANA, PIA]);
    expect((await rows(t, closed)).notified).toContain(MEMBER);

    await t.mutation(internal.account.wipe, { userId });

    const gone = { grievance: null, events: 0, notified: [] };
    expect(await rows(t, open)).toEqual(gone);
    expect(await rows(t, closed)).toEqual(gone);
    expect(await rows(t, theirs)).toEqual(kept.theirs);
    // Nothing proves who typed the email on one sent signed out, so it stays; only their own notifications go.
    expect((await rows(t, signedOut)).grievance).toEqual(kept.signedOut.grievance);
  });

  test("a staff account's own grievances go too, while its other notifications stay", async () => {
    const t = await setup();
    const userId = await userOf(t, LEO);
    const id = await asUser(t, LEO).mutation(api.grievances.submit, input());
    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    await t.run((ctx) => ctx.db.insert("notifications", { userEmail: LEO, title: "Hi", body: "Hello", read: false }));
    expect((await rows(t, id)).notified).toContain(LEO);

    await t.mutation(internal.account.wipe, { userId });

    expect(await rows(t, id)).toEqual({ grievance: null, events: 0, notified: [] });
    expect((await notificationsFor(t, LEO)).map((n) => n.title)).toEqual(["Hi"]);
  });

  test("one they look after stays as it was, and the team can still pass it on", async () => {
    const t = await setup();
    const id = await asUser(t, MEMBER).mutation(api.grievances.submit, input());
    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    const before = await rows(t, id);

    await t.mutation(internal.account.wipe, { userId: await userOf(t, HANA) });

    expect(await rows(t, id)).toEqual(before);
    expect(before.grievance).toMatchObject({ status: "IN_PROGRESS", assigneeEmail: HANA });
    await asUser(t, CARL).mutation(api.grievances.assign, { id, assigneeEmail: CARL });
    expect(await get(t, id)).toMatchObject({ status: "IN_PROGRESS", assigneeEmail: CARL });
  });

  test("one raised from an older email stays with that email when a staff profile is linked", async () => {
    const t = await setup();
    const LEGACY = "sam@sowaustralia.com";
    const id = await asUser(t, LEGACY).mutation(api.grievances.submit, input());
    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    await t.run((ctx) => ctx.db.insert("notifications", { userEmail: LEGACY, title: "Hi", body: "Hello", read: false }));
    const before = await rows(t, id);
    expect(before.notified).toContain(LEGACY);
    const userId = await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", { email: LEGACY, name: "Sam Lee", year: YEAR });
      return await ctx.db.insert("users", { email: "sam@sow.org.au", name: "Sam Lee" });
    });

    await t.run((ctx) => linkUserProfiles(ctx, userId));

    const [profile] = await t.run((ctx) =>
      ctx.db.query("staffProfiles").withIndex("by_userId", (q) => q.eq("userId", userId)).collect()
    );
    expect(profile.email).toBe("sam@sow.org.au");
    expect((await notificationsFor(t, "sam@sow.org.au")).map((n) => n.title)).toEqual(["Hi"]);
    expect(await rows(t, id)).toEqual(before);
    await t.mutation(internal.account.wipe, { userId });
    expect(await rows(t, id)).toEqual(before);
  });

  test("the notices about one come with it when their email changes", async () => {
    const t = await setup();
    const userId = await userOf(t, LEO);
    const id = await asUser(t, LEO).mutation(api.grievances.submit, input());
    await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    const titles = (await notificationsFor(t, LEO)).map((n) => n.title);
    expect(titles).not.toEqual([]);
    const NEW = "leo.new@sow.org.au";
    await t.run(async (ctx) => {
      await linkUserProfiles(ctx, userId);
      await ctx.db.patch("users", userId, { email: NEW });
      await linkUserProfiles(ctx, userId);
    });
    expect((await notificationsFor(t, NEW)).map((n) => n.title)).toEqual(titles);
    expect(await get(t, id)).toMatchObject({ accountEmail: NEW });
  });

  describe("whose a grievance is", () => {
    const OLD = "sam.old@sow.org.au";
    const NEW = "sam@sow.org.au";
    const as = (t: T, userId: Id<"users">) => t.withIdentity({ subject: userId, issuer: "test" });
    const sees = async (t: T, userId: Id<"users">, id: Id<"grievances">) => ({
      listed: (await as(t, userId).query(api.grievances.mine, {}))?.some((g) => g._id === id),
      opened: (await as(t, userId).query(api.grievances.get, { id })) !== null,
    });
    const THEIRS = { listed: true, opened: true };
    const HIDDEN = { listed: false, opened: false };
    const signIn = (t: T, userId: Id<"users">, email: string) =>
      t.run(async (ctx) => {
        await ctx.db.patch("users", userId, { email });
        await linkUserProfiles(ctx, userId);
      });
    const account = async (t: T, email: string) => {
      const userId = await userOf(t, email);
      await t.run((ctx) => ctx.db.insert("staffProfiles", { email, name: "Sam Lee", year: YEAR, userId }));
      return userId;
    };
    const updates = async (t: T, email: string) => (await notificationsFor(t, email)).map((n) => n.body);
    const TAKEN = "Your grievance is in progress";
    const DONE = "Your grievance has been resolved";
    const taken = async (t: T, id: Id<"grievances">) => {
      await asUser(t, HANA).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
    };

    test("it stays with the account that raised it when emails change, and goes when that account is deleted", async () => {
      const t = await setup();
      const other = await account(t, NEW);
      const userId = await account(t, OLD);
      const id = await as(t, userId).mutation(api.grievances.submit, input());
      await signIn(t, userId, NEW);
      for (const step of [
        () => signIn(t, other, NEW),
        () => signIn(t, userId, "sam.lee@sow.org.au"),
        () => signIn(t, other, "sam.lim@sow.org.au"),
      ]) {
        expect(await sees(t, userId, id)).toEqual(THEIRS);
        expect(await sees(t, other, id)).toEqual(HIDDEN);
        await step();
      }
      expect(await sees(t, userId, id)).toEqual(THEIRS);
      expect(await sees(t, other, id)).toEqual(HIDDEN);
      expect(await get(t, id)).toMatchObject({ raisedBy: userId, accountEmail: "sam.lee@sow.org.au" });

      const before = (await rows(t, id)).grievance;
      await t.mutation(internal.account.wipe, { userId: other });
      expect((await rows(t, id)).grievance).toEqual(before);
      await t.mutation(internal.account.wipe, { userId });
      expect(await rows(t, id)).toEqual({ grievance: null, events: 0, notified: [] });
    });

    test("updates wait until it is certain whose they are, and arrive once", async () => {
      const t = await setup();
      const other = await account(t, NEW);
      const userId = await account(t, OLD);
      const id = await as(t, userId).mutation(api.grievances.submit, input());
      await taken(t, id);
      expect(await updates(t, OLD)).toEqual([TAKEN]);

      await signIn(t, userId, NEW);
      await asUser(t, HANA).mutation(api.grievances.close, { id, outcome: "RESOLVED", note: "Sorted" });
      expect(await updates(t, OLD)).toEqual([]);
      expect(await updates(t, NEW)).toEqual([]);

      await signIn(t, other, "sam.lim@sow.org.au");
      await signIn(t, userId, NEW);
      expect(await updates(t, NEW)).toEqual([TAKEN, DONE]);
      expect(await updates(t, "sam.lim@sow.org.au")).toEqual([]);
      await signIn(t, userId, NEW);
      expect(await updates(t, NEW)).toEqual([TAKEN, DONE]);
    });

    test("your list has those with and without an account recorded, newest first", async () => {
      const t = await setup();
      const userId = await userOf(t, NEW);
      const first = await asUser(t, NEW).mutation(api.grievances.submit, input());
      const second = await as(t, userId).mutation(api.grievances.submit, input());
      const third = await asUser(t, NEW).mutation(api.grievances.submit, input());
      const listed = await as(t, userId).query(api.grievances.mine, {});
      expect(listed?.map((g) => g._id)).toEqual([third, second, first]);
    });

    test("updates are only for the account that raised it", async () => {
      const t = await setup();
      const userId = await account(t, NEW);
      const id = await as(t, userId).mutation(api.grievances.submit, input());
      await taken(t, id);
      expect(await updates(t, NEW)).toEqual([TAKEN]);
      const other = await account(t, OLD);
      await signIn(t, other, NEW);
      expect(await updates(t, NEW)).toEqual([]);
    });

    test("one with no account recorded is given its account where that is certain, and is otherwise only the team's", async () => {
      for (const shared of [false, true]) {
        const t = await setup();
        const userId = await account(t, OLD);
        const id = await asUser(t, OLD).mutation(api.grievances.submit, input());
        await taken(t, id);
        const other = await userOf(t, shared ? OLD : NEW);
        await signIn(t, userId, NEW);
        expect(await sees(t, userId, id)).toEqual(shared ? HIDDEN : THEIRS);
        expect(await sees(t, other, id)).toEqual(HIDDEN);
        expect(await updates(t, OLD)).toEqual([]);
        await signIn(t, other, "sam.lim@sow.org.au");
        expect(await sees(t, other, id)).toEqual(HIDDEN);
        expect(await asUser(t, HANA).query(api.grievances.get, { id })).not.toBeNull();
      }
    });

    test("an account with no email has its own deleted with it", async () => {
      const t = await setup();
      const userId = await t.run((ctx) => ctx.db.insert("users", { name: "Sam Lee" }));
      const id = await as(t, userId).mutation(api.grievances.submit, input());
      expect(await get(t, id)).toMatchObject({ raisedBy: userId });
      await t.mutation(internal.account.wipe, { userId });
      expect(await rows(t, id)).toEqual({ grievance: null, events: 0, notified: [] });
    });

    test("one with no account recorded isn't shown where the email doesn't say whose it is", async () => {
      const t = await setup();
      const userId = await userOf(t, NEW);
      const id = await asUser(t, NEW).mutation(api.grievances.submit, input());
      expect(await sees(t, userId, id)).toEqual(THEIRS);
      const other = await userOf(t, NEW);
      expect(await sees(t, userId, id)).toEqual(HIDDEN);
      expect(await sees(t, other, id)).toEqual(HIDDEN);
    });

    test("one with no account recorded stays with the team when its account can't be told, also after a deletion", async () => {
      for (const newer of [true, false]) {
        const t = await setup();
        const first = newer ? undefined : await userOf(t, NEW);
        const id = await asUser(t, NEW).mutation(api.grievances.submit, input());
        const userId = await userOf(t, NEW);
        expect(await sees(t, userId, id)).toEqual(HIDDEN);
        if (first) await t.mutation(internal.account.wipe, { userId: first });
        await t.run((ctx) => linkUserProfiles(ctx, userId));
        expect(await sees(t, userId, id)).toEqual(HIDDEN);
        await t.mutation(internal.account.wipe, { userId });
        const left = await get(t, id);
        expect(left.accountEmail).toBeUndefined();
        expect(left.raisedBy).toBeUndefined();
        expect(await asUser(t, HANA).query(api.grievances.get, { id })).not.toBeNull();
      }
    });

    test("one older than the account being deleted stays with the team, with no sign-in in between", async () => {
      const t = await setup();
      const id = await asUser(t, NEW).mutation(api.grievances.submit, input());
      await taken(t, id);
      const userId = await userOf(t, NEW);
      await t.mutation(internal.account.wipe, { userId });
      const left = await get(t, id);
      expect(left).toMatchObject({ status: "IN_PROGRESS", assigneeEmail: HANA });
      expect(left.accountEmail).toBeUndefined();
      expect(await asUser(t, HANA).query(api.grievances.get, { id })).not.toBeNull();
    });

    test("one left with the team loses its raiser's notices a batch at a time, and its email only after the last", async () => {
      const t = await setup();
      const id = await asUser(t, NEW).mutation(api.grievances.submit, input());
      const TEAM = "Grievance given to you";
      await t.run(async (ctx) => {
        const notice = { userEmail: NEW, body: "Hello", grievanceId: id, read: false };
        await ctx.db.insert("notifications", { ...notice, title: TEAM });
        for (let i = 0; i < 5; i++) await ctx.db.insert("notifications", { ...notice, title: "Grievance update" });
      });
      const userId = await userOf(t, NEW);
      const pass = async () => ({
        more: await t.run((ctx) => forgetGrievancesOf(ctx, userId, NEW, 2)),
        notices: (await notificationsFor(t, NEW)).length,
        email: (await get(t, id)).accountEmail,
      });
      expect(await pass()).toEqual({ more: true, notices: 4, email: NEW });
      expect(await pass()).toEqual({ more: true, notices: 2, email: NEW });
      expect((await pass()).email).toBeUndefined();
      expect(await pass()).toEqual({ more: false, notices: 1, email: undefined });
      expect((await notificationsFor(t, NEW)).map((n) => n.title)).toEqual([TEAM]);
    });

    test("one left with the team waits for a pass of its own, so its raiser's notices all go in one", async () => {
      const t = await setup();
      const older = await asUser(t, NEW).mutation(api.grievances.submit, input());
      await t.run(async (ctx) => {
        const notice = { userEmail: NEW, title: "Grievance update", body: "Hello", grievanceId: older, read: false };
        for (let i = 0; i < 3; i++) await ctx.db.insert("notifications", notice);
      });
      const userId = await userOf(t, NEW);
      const own = await as(t, userId).mutation(api.grievances.submit, input());
      const ownRows = await t.run(async (ctx) => {
        const events = await ctx.db.query("grievanceEvents").withIndex("by_grievance", (q) => q.eq("grievanceId", own)).collect();
        const notices = await ctx.db.query("notifications").withIndex("by_grievance", (q) => q.eq("grievanceId", own)).collect();
        return events.length + notices.length + 1;
      });
      const pass = async () => ({
        more: await t.run((ctx) => forgetGrievancesOf(ctx, userId, NEW, ownRows + 2)),
        own: await t.run((ctx) => ctx.db.get("grievances", own)),
        notices: (await notificationsFor(t, NEW)).filter((n) => n.grievanceId === older).length,
        email: (await get(t, older)).accountEmail,
      });
      expect(await pass()).toEqual({ more: true, own: null, notices: 3, email: NEW });
      expect(await pass()).toEqual({ more: false, own: null, notices: 0, email: undefined });
    });

    test("updates that waited arrive in the feed without a push", async () => {
      const t = await setup();
      const userId = await account(t, NEW);
      const id = await as(t, userId).mutation(api.grievances.submit, input());
      const other = await userOf(t, NEW);
      await taken(t, id);
      expect(await updates(t, NEW)).toEqual([]);
      await signIn(t, other, OLD);
      await signIn(t, userId, NEW);
      expect(await updates(t, NEW)).toEqual([TAKEN]);
      expect(await pushesTo(t, NEW)).toHaveLength(0);
    });

    test("a handler keeps the team's notices when those to whoever raised it are held back", async () => {
      const t = await setup();
      const handler = await userOf(t, HANA);
      const userId = await account(t, OLD);
      const id = await as(t, userId).mutation(api.grievances.submit, input());
      const before = (await notificationsFor(t, HANA)).map((n) => n.title);
      expect(before).toEqual(["New grievance"]);
      await signIn(t, userId, HANA);
      await t.run((ctx) => linkUserProfiles(ctx, handler));
      expect((await notificationsFor(t, HANA)).map((n) => n.title)).toEqual(before);
      expect((await get(t, id)).keptUpdates ?? []).toEqual([]);
    });

    test("a handler's notices go with them when their email changes", async () => {
      const t = await setup();
      const id = await asUser(t, MEMBER).mutation(api.grievances.submit, input());
      await asUser(t, CARL).mutation(api.grievances.assign, { id, assigneeEmail: HANA });
      const titles = (await notificationsFor(t, HANA)).map((n) => n.title);
      expect(titles.length).toBeGreaterThan(1);
      const userId = await userOf(t, HANA);
      await t.run((ctx) => linkUserProfiles(ctx, userId));
      await userOf(t, NEW);
      await signIn(t, userId, NEW);
      expect((await notificationsFor(t, NEW)).map((n) => n.title)).toEqual(titles);
      expect(await notificationsFor(t, HANA)).toEqual([]);
    });
  });

  test("their music requests and Plains chat stay", async () => {
    const t = await setup();
    const kept = await t.run(async (ctx) => {
      const roomId = await ctx.db.insert("worldRooms", { place: "plains1", instance: 1, memberCount: 0 });
      const memberId = await ctx.db.insert("worldMembers", { roomId, email: LEO, name: "Leo", look: { skin: 0, hair: 0, hairColour: 0, shirt: 0 }, joinedAt: 0 });
      return {
        song: await ctx.db.insert("musicRequests", {
          requesterEmail: MEMBER,
          title: "A song",
          artist: "Someone",
          link: "https://example.com",
          status: "PENDING",
        }),
        line: await ctx.db.insert("worldChat", { roomId, memberId, place: "plains1", email: MEMBER, name: "Sam", text: "hi", at: PINNED_NOW }),
      };
    });

    await t.mutation(internal.account.wipe, { userId: await userOf(t, MEMBER) });

    await t.run(async (ctx) => {
      expect(await ctx.db.get("musicRequests", kept.song)).toMatchObject({ requesterEmail: MEMBER });
      expect(await ctx.db.get("worldChat", kept.line)).toMatchObject({ email: MEMBER });
    });
  });

  test("more than one pass can hold goes over several, a grievance after the rows that hang off it", async () => {
    const t = await setup();
    const userId = await userOf(t, MEMBER);
    const first = await asUser(t, MEMBER).mutation(api.grievances.submit, input());
    const second = await asUser(t, MEMBER).mutation(api.grievances.submit, input());
    // 1 event and 3 notifications each, then the grievance itself: 5 rows, and 10 in all.
    const pass = (batch: number) => t.run((ctx) => forgetGrievancesOf(ctx, userId, MEMBER, batch));
    expect(await pass(1)).toBe(true);
    expect(await rows(t, first)).toMatchObject({ grievance: { _id: first }, events: 0, notified: [CARL, HANA, PIA] });
    expect(await pass(3)).toBe(true);
    expect(await rows(t, first)).toMatchObject({ grievance: { _id: first }, notified: [] });
    expect(await pass(6)).toBe(true);
    expect((await rows(t, first)).grievance).toBeNull();
    expect(await rows(t, second)).toMatchObject({ grievance: null, events: 0, notified: [] });
    expect(await pass(1)).toBe(false);
  });
});
