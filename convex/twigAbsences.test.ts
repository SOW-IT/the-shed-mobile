import { describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { WeeklyBlock } from "../shared/weeklyInsightsView";
import { ADMIN, UNSW, USYD, asUser, notificationsFor, pinClock, seeded, type T } from "../test/convexFixture";

// Wed 20 Jan 2027, 1pm in Sydney: staff year 2027.
const NOW = Date.UTC(2027, 0, 20, 2);
pinClock(NOW);

const LEE = "lee@sow.org.au"; // campus leader
const UMA = "uma@sow.org.au"; // campus leader
const HANA = "hana@sow.org.au"; // People and Culture, in Human Resources
const HUGO = "hugo@sow.org.au"; // Head of Division, Human Resources
const STEVE = "steve@sow.org.au"; // staff in Events, not HR

// 7pm in Sydney (AEDT) on a day.
const at7pm = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 8);

type Block = WeeklyBlock;

function got<V>(value: V | null | undefined): V {
  if (value === null || value === undefined) throw new Error("Expected a value");
  return value;
}
const pick = <K extends Block["type"]>(blocks: Block[], type: K) =>
  blocks.filter((b): b is Extract<Block, { type: K }> => b.type === type);

async function setup() {
  const t = await seeded();
  const ids = await t.run(async (ctx) => {
    const twig = await ctx.db.insert("attendanceTags", { name: "TWIG", list: "events" });
    const member = (name: string) => ctx.db.insert("attendanceMembers", { name, metadata: {} });
    const lee = await member("Lee Leader");
    const uma = await member("Uma Usyd");
    const profile = (email: string, name: string, assignments: { role: string; university?: string; department?: string; division?: string }[], memberId?: Id<"attendanceMembers">) =>
      ctx.db.insert("staffProfiles", { email, year: 2027, name, assignments, ...(memberId ? { memberId } : {}) });
    await profile(LEE, "Lee Leader", [{ role: "Student Leader", university: UNSW }], lee);
    await profile(UMA, "Uma Usyd", [{ role: "President", university: USYD }], uma);
    await profile(HANA, "Hana Hr", [{ role: "Staff", department: "People and Culture" }]);
    await profile(HUGO, "Hugo Head", [{ role: "Head of Division", division: "Human Resources" }]);
    await profile(STEVE, "Steve Staff", [{ role: "Staff", department: "Events" }]);
    return { twig, lee, uma };
  });
  return { t, ...ids };
}

const addTwig = (t: T, twig: Id<"attendanceTags">, name: string, start: number, who: Id<"attendanceMembers">[]) =>
  t.run(async (ctx) => {
    const eventId = await ctx.db.insert("events", {
      name,
      dateStart: start,
      dateEnd: start + 2 * 3600_000,
      subgroups: ["SOW"],
      tagIds: [twig],
    });
    for (const memberId of who) await ctx.db.insert("attendance", { eventId, memberId, signInTime: start });
    return eventId;
  });

describe("TWIG absence requests", () => {
  test("only campus leaders can ask, once per day unless declined", async () => {
    const { t } = await setup();
    await expect(
      asUser(t, STEVE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Away" })
    ).rejects.toThrow(/Only campus leaders/);
    await expect(
      asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "  " })
    ).rejects.toThrow(/Say why/);
    const id = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Exam" });
    await expect(
      asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Exam again" })
    ).rejects.toThrow(/already asked/);
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id, approve: false, note: "Please come" });
    await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Exam, truly" });

    const mine = got(await asUser(t, LEE).query(api.twigAbsences.mine, {}));
    expect(mine.map((r) => [r.status, r.reason])).toEqual(
      expect.arrayContaining([
        ["DECLINED", "Exam"],
        ["PENDING", "Exam, truly"],
      ])
    );
    expect(got(await asUser(t, LEE).query(api.twigAbsences.viewer, {}))).toMatchObject({ canRequest: true, hasRequests: true });
    expect(got(await asUser(t, STEVE).query(api.twigAbsences.viewer, {}))).toMatchObject({ canRequest: false, hasRequests: false });
  });

  test("a leader can ask after the TWIG, but not long after", async () => {
    const { t } = await setup();
    await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-01-18", reason: "Sick" });
    await expect(
      asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2026-10-05", reason: "Sick" })
    ).rejects.toThrow(/more than 60 days ago/);
  });

  test("the HR division decides; nobody else does or sees the reason", async () => {
    const { t } = await setup();
    const id = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Grandma's 80th" });
    // HR hears about it in the app; no email for each request.
    for (const who of [HANA, HUGO]) {
      const notes = await notificationsFor(t, who);
      expect(notes.map((n) => n.title)).toContain("TWIG absence request");
    }
    expect(await notificationsFor(t, STEVE)).toEqual([]);

    for (const who of [LEE, UMA, STEVE, ADMIN]) {
      await expect(asUser(t, who).mutation(api.twigAbsences.decide, { id, approve: true })).rejects.toThrow(
        /Only the Human Resources division/
      );
      expect(await asUser(t, who).query(api.twigAbsences.toReview, {})).toBeNull();
    }
    const review = got(await asUser(t, HUGO).query(api.twigAbsences.toReview, {}));
    expect(review.rows.map((r) => [r.requesterName, r.reason, r.status])).toEqual([
      ["Lee Leader", "Grandma's 80th", "PENDING"],
    ]);
    expect(got(await asUser(t, HANA).query(api.twigAbsences.viewer, {}))).toMatchObject({ isHr: true, waiting: 1 });

    await asUser(t, HUGO).mutation(api.twigAbsences.decide, { id, approve: true });
    const [row] = got(await asUser(t, LEE).query(api.twigAbsences.mine, {}));
    expect(row).toMatchObject({ status: "APPROVED", decidedByName: "Hugo Head" });
    expect((await notificationsFor(t, LEE)).map((n) => n.title)).toContain("TWIG absence approved: Mon 1 Feb 2027");
    await expect(asUser(t, LEE).mutation(api.twigAbsences.withdraw, { id })).rejects.toThrow(/already decided/);
  });

  test("HR's list: pending first, soonest first, then decided, latest first", async () => {
    const { t } = await setup();
    const ask = (who: string, day: string) => asUser(t, who).mutation(api.twigAbsences.submit, { day, reason: "Away" });
    await ask(LEE, "2027-02-08");
    await ask(UMA, "2027-02-01");
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id: await ask(LEE, "2027-02-15"), approve: true });
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id: await ask(UMA, "2027-02-22"), approve: false });
    const review = got(await asUser(t, HANA).query(api.twigAbsences.toReview, { staffYear: 2027 }));
    expect(review.rows.map((r) => [r.day, r.status])).toEqual([
      ["2027-02-01", "PENDING"],
      ["2027-02-08", "PENDING"],
      ["2027-02-22", "DECLINED"],
      ["2027-02-15", "APPROVED"],
    ]);
    expect(review.years).toEqual([2028, 2027, 2026]);
  });

  test("HR sees requests to decide from every staff year it can pick", async () => {
    const { t } = await setup();
    // Staff year 2028 starts on 1 Oct 2027.
    await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-10-11", reason: "Conference" });
    const decided = await asUser(t, UMA).mutation(api.twigAbsences.submit, { day: "2027-10-18", reason: "Trip" });
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id: decided, approve: true });
    const now = got(await asUser(t, HANA).query(api.twigAbsences.toReview, {}));
    expect(now.year).toBe(2027);
    expect(now.rows.map((r) => [r.day, r.status])).toEqual([["2027-10-11", "PENDING"]]);
    const next = got(await asUser(t, HANA).query(api.twigAbsences.toReview, { staffYear: 2028 }));
    expect(next.rows.map((r) => [r.day, r.status])).toEqual([
      ["2027-10-11", "PENDING"],
      ["2027-10-18", "APPROVED"],
    ]);
  });

  test("HR decides once: deciding again is refused, the same way or the other", async () => {
    const { t } = await setup();
    const id = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Exam" });
    const decide = (approve: boolean, note?: string) =>
      asUser(t, HANA).mutation(api.twigAbsences.decide, { id, approve, note });
    await decide(true, "Fine");
    for (const approve of [true, false]) {
      await expect(decide(approve, "Changed my mind")).rejects.toThrow(
        "HR has already decided this one. If it was declined, the leader can ask again."
      );
    }
    const [row] = got(await asUser(t, LEE).query(api.twigAbsences.mine, {}));
    expect(row).toMatchObject({ status: "APPROVED", note: "Fine", decidedByName: "Hana Hr" });
    expect((await notificationsFor(t, LEE)).map((n) => n.title)).toEqual(["TWIG absence approved: Mon 1 Feb 2027"]);
  });

  test("after a decline the leader asks again with a new reason; HR decides it with the earlier one in view", async () => {
    const { t } = await setup();
    const ask = (reason: string) => asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason });
    const first = await ask("Exam");
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id: first, approve: false, note: "Please come" });
    const second = await ask("Exam moved to that evening");
    // HUGO hears it's a repeat; a third ask while it waits is refused.
    expect((await notificationsFor(t, HUGO)).map((n) => n.title)).toEqual([
      "TWIG absence request",
      "TWIG absence request",
    ]);
    expect((await notificationsFor(t, HUGO)).map((n) => n.body)).toContain(
      "Lee Leader asked again, with a new reason, to miss the TWIG on Mon 1 Feb 2027. HR declined it before. Approve or decline it in The SHED."
    );
    await expect(ask("Third time")).rejects.toThrow(/already asked.*HR hasn't decided it yet/);
    const review = got(await asUser(t, HUGO).query(api.twigAbsences.toReview, {}));
    expect(review.rows.map((r) => [r._id, r.status, r.replaced, r.earlier])).toEqual([
      [second, "PENDING", false, { reason: "Exam", status: "DECLINED", note: "Please come", decidedByName: "Hana Hr" }],
      [first, "DECLINED", true, null],
    ]);
    expect(got(await asUser(t, HANA).query(api.twigAbsences.viewer, {}))).toMatchObject({ waiting: 1 });
    await asUser(t, HUGO).mutation(api.twigAbsences.decide, { id: second, approve: true });
    expect((await notificationsFor(t, LEE)).map((n) => n.title).sort()).toEqual([
      "TWIG absence approved: Mon 1 Feb 2027",
      "TWIG absence declined: Mon 1 Feb 2027",
    ]);
    // An approval stands: no asking again. The declined one stays as history.
    await expect(ask("Exam moved back")).rejects.toThrow(
      "HR has already approved your absence from the TWIG on Mon 1 Feb 2027."
    );
    const mine = got(await asUser(t, LEE).query(api.twigAbsences.mine, {}));
    expect(mine.map((r) => [r._id, r.status, r.replaced, r.earlier?.status ?? null])).toEqual([
      [second, "APPROVED", false, "DECLINED"],
      [first, "DECLINED", true, null],
    ]);
  });

  test("withdrawing a repeat puts the earlier decision back; it stays decided", async () => {
    const { t, twig, lee } = await setup();
    await addTwig(t, twig, "TWIG 18 Jan", at7pm(2027, 1, 18), [lee]);
    const first = await asUser(t, UMA).mutation(api.twigAbsences.submit, { day: "2027-01-18", reason: "Busy" });
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id: first, approve: false });
    const again = await asUser(t, UMA).mutation(api.twigAbsences.submit, { day: "2027-01-18", reason: "Sick" });
    await asUser(t, UMA).mutation(api.twigAbsences.withdraw, { id: again });
    const [row] = got(await asUser(t, UMA).query(api.twigAbsences.mine, {}));
    expect(row).toMatchObject({ _id: first, status: "DECLINED", replaced: false, earlier: null });
    const view = got(await asUser(t, ADMIN).query(api.sowInsights.view, { mode: "twig", staffYear: 2027 }));
    const groups = pick(view.blocks, "twigAbsences")[0].twigs[0].groups;
    expect(groups.flatMap((g) => g.people.map((p) => [g.title, p.name, p.reason]))).toEqual([
      ["Not approved", "Uma Usyd", "Declined"],
    ]);
    await expect(asUser(t, HANA).mutation(api.twigAbsences.decide, { id: first, approve: true })).rejects.toThrow(
      /already decided/
    );
    // And she can ask again, as after any decline.
    await asUser(t, UMA).mutation(api.twigAbsences.submit, { day: "2027-01-18", reason: "Sick, with a note" });
  });

  test("a request the leader replaced can't be decided", async () => {
    const { t } = await setup();
    const first = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Exam" });
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id: first, approve: false });
    const second = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Exam, truly" });
    await expect(asUser(t, HANA).mutation(api.twigAbsences.decide, { id: first, approve: true })).rejects.toThrow(
      /newer request/
    );
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id: second, approve: true });
  });

  test("a leader whose profile has no linked member can't ask; Insights couldn't show it", async () => {
    const { t } = await setup();
    await t.run((ctx) =>
      ctx.db.insert("staffProfiles", {
        email: "nomember@sow.org.au",
        year: 2027,
        name: "Nomi Member",
        assignments: [{ role: "Student Leader", university: UNSW }],
      })
    );
    await expect(
      asUser(t, "nomember@sow.org.au").mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Exam" })
    ).rejects.toThrow(/isn't linked to an attendance member/);
  });

  test("HR's badge counts what its list has to decide, last staff year's included", async () => {
    const { t } = await setup();
    await t.run((ctx) =>
      ctx.db.insert("twigAbsences", {
        requesterEmail: LEE,
        staffYear: 2026,
        day: "2026-09-28",
        reason: "Late ask",
        status: "PENDING",
      })
    );
    await asUser(t, UMA).mutation(api.twigAbsences.submit, { day: "2027-10-11", reason: "Conference" });
    expect(got(await asUser(t, HANA).query(api.twigAbsences.viewer, {})).waiting).toBe(2);
    expect(got(await asUser(t, HANA).query(api.twigAbsences.toReview, {})).rows.map((r) => r.day)).toEqual([
      "2026-09-28",
      "2027-10-11",
    ]);
  });

  test("a leader can withdraw a pending request; only their own", async () => {
    const { t } = await setup();
    const id = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Exam" });
    await expect(asUser(t, UMA).mutation(api.twigAbsences.withdraw, { id })).rejects.toThrow(/isn't yours/);
    await asUser(t, LEE).mutation(api.twigAbsences.withdraw, { id });
    expect(await asUser(t, LEE).query(api.twigAbsences.mine, {})).toEqual([]);
  });

  test("a request for a day attaches to the TWIG created on it later", async () => {
    const { t, twig, uma } = await setup();
    const options = got(await asUser(t, LEE).query(api.twigAbsences.options, {}));
    expect(options.mondays[0]).toBe("2027-01-25");
    // The app sends its Sydney day, so the choices move on at midnight.
    const monday = got(await asUser(t, LEE).query(api.twigAbsences.options, { today: "2027-01-25" }));
    expect([monday.today, monday.mondays[0]]).toEqual(["2027-01-25", "2027-01-25"]);
    const junk = got(await asUser(t, LEE).query(api.twigAbsences.options, { today: "soon" }));
    expect(junk.today).toBe("2027-01-20");
    const id = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-01-25", reason: "Camp" });
    expect(got(await asUser(t, LEE).query(api.twigAbsences.mine, {}))[0].twigName).toBeNull();

    await addTwig(t, twig, "TWIG 25 Jan", at7pm(2027, 1, 25), [uma]);
    expect(got(await asUser(t, LEE).query(api.twigAbsences.mine, {}))[0].twigName).toBe("TWIG 25 Jan");
    const after = got(await asUser(t, LEE).query(api.twigAbsences.options, {}));
    expect(after.mondays).not.toContain("2027-01-25");
    expect(after.upcoming.map((e) => e.name)).toEqual(["TWIG 25 Jan"]);

    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id, approve: true });
    vi.setSystemTime(Date.UTC(2027, 0, 27, 2));
    const view = got(await asUser(t, ADMIN).query(api.sowInsights.view, { mode: "twig", staffYear: 2027 }));
    const [jan25] = pick(view.blocks, "twigAbsences")[0].twigs;
    expect(got(jan25.groups.find((g) => g.key === "approved")).people.map((p) => p.name)).toEqual(["Lee Leader"]);
  });
});

describe("TWIG absence access", () => {
  test("a Head of HR named only on the division, with no HR role, is HR; once replaced, they aren't", async () => {
    const { t } = await setup();
    const HELEN = "helen@sow.org.au";
    const division = await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", {
        email: HELEN,
        year: 2027,
        name: "Helen Head",
        assignments: [{ role: "Staff", department: "Events" }],
      });
      const hr = await ctx.db
        .query("divisions")
        .withIndex("by_year_and_name", (q) => q.eq("year", 2027).eq("name", "Human Resources"))
        .unique();
      if (!hr) throw new Error("the seed has no Human Resources division");
      await ctx.db.patch("divisions", hr._id, { headEmail: HELEN });
      return hr._id;
    });
    const id = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Exam" });
    expect((await notificationsFor(t, HELEN)).map((n) => n.title)).toContain("TWIG absence request");
    expect(got(await asUser(t, HELEN).query(api.twigAbsences.viewer, {}))).toMatchObject({ isHr: true, waiting: 1 });
    await asUser(t, HELEN).mutation(api.twigAbsences.decide, { id, approve: true });

    await t.run((ctx) => ctx.db.patch("divisions", division, { headEmail: HUGO }));
    expect(got(await asUser(t, HELEN).query(api.twigAbsences.viewer, {}))).toMatchObject({ isHr: false, waiting: 0 });
    expect(await asUser(t, HELEN).query(api.twigAbsences.toReview, {})).toBeNull();
    await expect(asUser(t, HELEN).mutation(api.twigAbsences.decide, { id, approve: false })).rejects.toThrow(
      /Only the Human Resources division/
    );
  });

  test("a leader's list holds only their own requests, and signed out nothing is shown or changed", async () => {
    const { t } = await setup();
    const id = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-01", reason: "Private reason" });
    expect(await asUser(t, UMA).query(api.twigAbsences.mine, {})).toEqual([]);
    const refuses = async (signedOut: Pick<T, "query" | "mutation">, refused: RegExp) => {
      expect(await signedOut.query(api.twigAbsences.viewer, {})).toBeNull();
      expect(await signedOut.query(api.twigAbsences.options, {})).toBeNull();
      expect(await signedOut.query(api.twigAbsences.mine, {})).toBeNull();
      expect(await signedOut.query(api.twigAbsences.toReview, {})).toBeNull();
      await expect(signedOut.mutation(api.twigAbsences.decide, { id, approve: true })).rejects.toThrow(refused);
      await expect(signedOut.mutation(api.twigAbsences.withdraw, { id })).rejects.toThrow(refused);
      await expect(signedOut.mutation(api.twigAbsences.submit, { day: "2027-02-08", reason: "Away" })).rejects.toThrow(refused);
    };
    await refuses(t, /Please sign in/);
    await refuses(asUser(t, "stranger@example.com"), /doesn't have a role or department/);
    expect(got(await asUser(t, LEE).query(api.twigAbsences.mine, {})).map((r) => r.status)).toEqual(["PENDING"]);
    expect(await t.run((ctx) => ctx.db.query("twigAbsences").collect())).toHaveLength(1);
  });
});

describe("TWIG absence requests for an event", () => {
  test("the form lists TWIGs before and after today; a request can name one", async () => {
    const { t, twig, uma } = await setup();
    const past = await addTwig(t, twig, "TWIG 11 Jan", at7pm(2027, 1, 11), [uma]);
    await addTwig(t, twig, "TWIG 1 Feb", at7pm(2027, 2, 1), []);
    await addTwig(t, twig, "TWIG 25 Jan", at7pm(2027, 1, 25), []);
    const notTwig = await t.run((ctx) =>
      ctx.db.insert("events", { name: "Weekly", dateStart: at7pm(2027, 1, 26), dateEnd: at7pm(2027, 1, 26) + 3600_000, subgroups: [UNSW] })
    );
    const options = got(await asUser(t, LEE).query(api.twigAbsences.options, {}));
    expect(options.upcoming.map((e) => e.name)).toEqual(["TWIG 25 Jan", "TWIG 1 Feb"]);
    expect(options.recent.map((e) => e.name)).toEqual(["TWIG 11 Jan"]);
    expect(options.mondays).not.toContain("2027-02-01");

    await expect(
      asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-01-26", eventId: notTwig, reason: "Sick" })
    ).rejects.toThrow(/isn't on the calendar/);
    // The event's own day wins over the one sent.
    const id = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-02-08", eventId: past, reason: "Sick" });
    const [row] = got(await asUser(t, LEE).query(api.twigAbsences.mine, {}));
    expect(row).toMatchObject({ day: "2027-01-11", twigName: "TWIG 11 Jan", flagged: true });

    await expect(
      asUser(t, HANA).mutation(api.twigAbsences.decide, { id, approve: true, note: "x".repeat(501) })
    ).rejects.toThrow(/under 500/);
    await asUser(t, LEE).mutation(api.twigAbsences.withdraw, { id });
    await expect(asUser(t, HANA).mutation(api.twigAbsences.decide, { id, approve: true })).rejects.toThrow(/withdrew/);
  });
});

describe("TWIG absence form choices", () => {
  test("a TWIG behind hundreds of other events is still offered", async () => {
    const { t, twig } = await setup();
    await t.run(async (ctx) => {
      for (let i = 0; i < 520; i++) {
        const at = Date.UTC(2027, 0, 21, 0, i);
        await ctx.db.insert("events", { name: `Weekly ${i}`, dateStart: at, dateEnd: at + 60_000, subgroups: [UNSW] });
      }
    });
    await addTwig(t, twig, "TWIG 25 Jan", at7pm(2027, 1, 25), []);
    const options = got(await asUser(t, LEE).query(api.twigAbsences.options, {}));
    expect(options.upcoming.map((e) => e.name)).toEqual(["TWIG 25 Jan"]);
    expect(options.mondays).not.toContain("2027-01-25");
  });
});

describe("TWIG Insights absences", () => {
  test("flags absences without approved leave from 2027; 2026 TWIGs are only noted", async () => {
    const { t, twig, lee, uma } = await setup();
    await addTwig(t, twig, "TWIG 7 Dec", at7pm(2026, 12, 7), [uma]);
    const jan11 = await addTwig(t, twig, "TWIG 11 Jan", at7pm(2027, 1, 11), [lee, uma]);
    await addTwig(t, twig, "TWIG 18 Jan", at7pm(2027, 1, 18), []);
    await t.run(async (ctx) => {
      // Someone else signed in, so 18 Jan has a roll.
      const other = await ctx.db.insert("attendanceMembers", { name: "Olive Other", metadata: {} });
      const event = got((await ctx.db.query("events").collect()).find((e) => e.name === "TWIG 18 Jan"));
      await ctx.db.insert("attendance", { eventId: event._id, memberId: other, signInTime: event.dateStart });
    });
    // Lee: approved leave for 18 Jan (asked after, sick on the day). Uma: declined.
    const leeLeave = await asUser(t, LEE).mutation(api.twigAbsences.submit, { day: "2027-01-18", reason: "Sick" });
    const umaLeave = await asUser(t, UMA).mutation(api.twigAbsences.submit, { day: "2027-01-18", reason: "Busy" });
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id: leeLeave, approve: true });
    await asUser(t, HANA).mutation(api.twigAbsences.decide, { id: umaLeave, approve: false });

    const view = got(await asUser(t, STEVE).query(api.sowInsights.view, { mode: "twig", staffYear: 2027 }));
    // Each TWIG, newest first, opens to no request, not approved and approved leave.
    const [list] = pick(view.blocks, "twigAbsences");
    expect(
      list.twigs.map((twig) => [
        twig.title,
        twig.subtitle,
        twig.groups.map((g) => [g.title, g.people.map((p) => [p.name, p.reason])]),
      ])
    ).toEqual([
      [
        "TWIG 18 Jan (18 Jan 2027)",
        "0 of 2 came. No request 0, not approved 1, approved leave 1",
        [
          ["No request", []],
          ["Not approved", [["Uma Usyd", "Declined"]]],
          ["Approved leave", [["Lee Leader", "Approved leave"]]],
        ],
      ],
      ["TWIG 11 Jan (11 Jan 2027)", "Every campus leader came", [["No request", []], ["Not approved", []], ["Approved leave", []]]],
      [
        "TWIG 7 Dec (7 Dec 2026)",
        "1 of 2 came. No request 1, not approved 0, approved leave 0",
        [["No request", [["Lee Leader", "No request"]]], ["Not approved", []], ["Approved leave", []]],
      ],
    ]);
    // Approved leave isn't attendance: Lee is still 1 of 3.
    const everyone = pick(view.blocks, "people")[0];
    const leeRow = got(everyone.rows.find((r) => r.name === "Lee Leader"));
    expect(leeRow.primary).toBe("1 of 3");
    expect(leeRow.warning).toBeUndefined();
    const umaRow = got(everyone.rows.find((r) => r.name === "Uma Usyd"));
    expect(umaRow.tags).toContain("flagged");
    expect(umaRow.warning).toBe("Absent without leave at 1 TWIG");
    // Nobody but HR and the leader sees why.
    expect(JSON.stringify(view)).not.toMatch(/Sick|Busy/);
    expect(jan11).toBeDefined();
  });

  test("Insights goes by the leader's newest request for the TWIG", async () => {
    const { t, twig, lee } = await setup();
    // Lee came, so the TWIG has a roll; Uma asks to miss it.
    await addTwig(t, twig, "TWIG 18 Jan", at7pm(2027, 1, 18), [lee]);
    const ask = (reason: string) => asUser(t, UMA).mutation(api.twigAbsences.submit, { day: "2027-01-18", reason });
    const decide = (id: Id<"twigAbsences">, approve: boolean) =>
      asUser(t, HANA).mutation(api.twigAbsences.decide, { id, approve });
    const umaReason = async () => {
      const view = got(await asUser(t, ADMIN).query(api.sowInsights.view, { mode: "twig", staffYear: 2027 }));
      const groups = pick(view.blocks, "twigAbsences")[0].twigs[0].groups;
      return groups.flatMap((g) => g.people.filter((p) => p.name === "Uma Usyd").map((p) => [g.title, p.reason]));
    };
    await decide(await ask("Busy"), false);
    expect(await umaReason()).toEqual([["Not approved", "Declined"]]);
    const again = await ask("Sick, with a doctor's note");
    expect(await umaReason()).toEqual([["Not approved", "Not decided before the TWIG"]]);
    await decide(again, true);
    expect(await umaReason()).toEqual([["Approved leave", "Approved leave"]]);
  });

  test("a pending request isn't flagged until the TWIG ends without an approval", async () => {
    const { t, twig, lee } = await setup();
    // Today, noon to 2pm; Lee's there, Uma has asked.
    await addTwig(t, twig, "TWIG today", Date.UTC(2027, 0, 20, 1), [lee]);
    await asUser(t, UMA).mutation(api.twigAbsences.submit, { day: "2027-01-20", reason: "Late lab" });
    const during = got(await asUser(t, ADMIN).query(api.sowInsights.view, { mode: "twig", staffYear: 2027 }));
    const notApproved = (blocks: Block[]) =>
      got(pick(blocks, "twigAbsences")[0].twigs[0].groups.find((g) => g.key === "notApproved")).people.map((p) => [
        p.name,
        p.reason,
      ]);
    const kinds = (blocks: Block[]) => got(pick(blocks, "twigAbsences")[0].twigs[0].segments).map((s) => [s.key, s.value]);
    expect(notApproved(during.blocks)).toEqual([["Uma Usyd", "Waiting for HR"]]);

    vi.setSystemTime(Date.UTC(2027, 0, 20, 6));
    const later = got(await asUser(t, ADMIN).query(api.sowInsights.view, { mode: "twig", staffYear: 2027 }));
    expect(notApproved(later.blocks)).toEqual([["Uma Usyd", "Not decided before the TWIG"]]);
    expect(kinds(during.blocks)).toEqual([["came", 1], ["pending", 1]]);
    expect(kinds(later.blocks)).toEqual([["came", 1], ["flagged", 1]]);
  });
});
