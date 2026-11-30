import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { YEAR, ADMIN, LEADER, USYD, UNSW, asUser, seeded } from "../test/convexFixture";

const HANA = "hana.doe@sow.org.au";
const ALEX = "alexander.morgan@sow.org.au";

async function setup() {
  const t = await seeded();
  const { campusField, roleField } = await t.run(async (ctx) => {
    const staff = (
      email: string,
      name: string,
      year: number,
      assignments: { role: string; university?: string; department?: string }[]
    ) => ctx.db.insert("staffProfiles", { email, name, year, assignments });
    await staff(LEADER, "Lee Der", YEAR, [{ role: "Student Leader", university: USYD }]);
    await staff(HANA, "Hana Doe", YEAR, [{ role: "Student Leader", university: USYD }]);
    await staff(ALEX, "Alexander Morgan", YEAR, [
      { role: "Staff", department: "Marketing" },
    ]);
    await staff("hana.doe2@sowaustralia.com", "Hana Doe", YEAR - 1, [
      { role: "Student Leader", university: USYD },
    ]);
    await staff("mia.doe@sow.org.au", "Mia Doe", YEAR + 1, [
      { role: "Student Leader", university: USYD },
    ]);
    await staff(HANA, "Hana Doe", YEAR + 1, [{ role: "Student Leader", university: UNSW }]);
    return {
      campusField: await ctx.db.insert("attendanceMetadata", {
        key: "Campus",
        type: "select",
        order: 0,
        values: { usyd: USYD, unsw: UNSW },
      }),
      roleField: await ctx.db.insert("attendanceMetadata", {
        key: "Role",
        type: "select",
        order: 1,
        values: { member: "Member" },
      }),
    };
  });
  const member = (name: string, metadata: Record<string, string> = {}, email?: string) =>
    t.run((ctx) => ctx.db.insert("attendanceMembers", { name, metadata, email }));
  const link = (email: string, year: number, memberId: Id<"attendanceMembers">) =>
    t.run(async (ctx) => {
      const profile = await ctx.db
        .query("staffProfiles")
        .withIndex("by_email_and_year", (q) => q.eq("email", email).eq("year", year))
        .unique();
      await ctx.db.patch("staffProfiles", profile!._id, { memberId });
    });
  const signIn = async (memberId: Id<"attendanceMembers">, signInTime: number) => {
    const eventId = await t.run((ctx) =>
      ctx.db.insert("events", {
        name: `Weekly ${signInTime}`,
        dateStart: signInTime,
        dateEnd: signInTime + 1,
        subgroups: [],
      })
    );
    await t.run((ctx) =>
      ctx.db.insert("attendance", { eventId, memberId, signInTime })
    );
  };
  return {
    t,
    admin: asUser(t, ADMIN),
    leader: asUser(t, LEADER),
    campusField,
    roleField,
    member,
    link,
    signIn,
  };
}

describe("suggested merges", () => {
  test("lists staff who look like a member on a matching campus", async () => {
    const s = await setup();
    const hana = await s.member("Hana Doe", { [s.campusField]: "usyd" });
    await s.signIn(hana, 5_000);
    await s.signIn(hana, 9_000);
    const hanaNoCampus = await s.member("hana  doe");
    await s.member("Hana Doe", { [s.campusField]: "unsw" });
    await s.member("Hana Doerr", { [s.campusField]: "usyd" });
    await s.link(HANA, YEAR, await s.member("Hana Doe", { [s.campusField]: "usyd" }));
    await s.link(
      "hana.doe2@sowaustralia.com",
      YEAR - 1,
      await s.member("Hana Doe", { [s.campusField]: "usyd" })
    );
    const mia = await s.member("Mia Doe", { [s.campusField]: "usyd" });
    const alex = await s.member("Alex Morgan", {
      [s.campusField]: "usyd",
      [s.roleField]: "member",
    });
    const alexTyped = await s.member("Alexander Morgan", { [s.roleField]: "Leader" });

    const suggestions = await s.admin.query(api.mergeSuggestions.list, {});

    expect(suggestions).toEqual([
      {
        staffEmail: ALEX,
        staffName: "Alexander Morgan",
        roles: ["Staff"],
        universities: [],
        candidates: [
          expect.objectContaining({ memberId: alexTyped, match: "same", role: "Leader" }),
          expect.objectContaining({
            memberId: alex,
            match: "short",
            campus: USYD,
            role: "Member",
          }),
        ],
      },
      {
        staffEmail: HANA,
        staffName: "Hana Doe",
        roles: ["Student Leader"],
        universities: [USYD],
        candidates: [
          {
            memberId: hana,
            name: "Hana Doe",
            email: undefined,
            campus: USYD,
            role: undefined,
            match: "same",
            signIns: 2,
            lastSignIn: 9_000,
          },
          {
            memberId: hanaNoCampus,
            name: "hana  doe",
            email: undefined,
            campus: undefined,
            role: undefined,
            match: "same",
            signIns: 0,
            lastSignIn: null,
          },
        ],
      },
      {
        staffEmail: "mia.doe@sow.org.au",
        staffName: "Mia Doe",
        roles: ["Student Leader"],
        universities: [USYD],
        candidates: [expect.objectContaining({ memberId: mia, match: "same", campus: USYD })],
      },
    ]);
  });

  test("one member can be suggested for two staff with the same name", async () => {
    const s = await setup();
    await s.t.run((ctx) =>
      ctx.db.insert("staffProfiles", {
        email: "hana.doe3@sow.org.au",
        name: "Hana Doe3",
        year: YEAR,
        assignments: [{ role: "Student Leader", university: USYD }],
      })
    );
    const hana = await s.member("Hana Doe", { [s.campusField]: "usyd" });
    await s.signIn(hana, 5_000);

    const suggestions = await s.admin.query(api.mergeSuggestions.list, {});

    expect(suggestions?.map((x) => [x.staffEmail, x.candidates])).toEqual(
      [HANA, "hana.doe3@sow.org.au"].map((email) => [
        email,
        [expect.objectContaining({ memberId: hana, signIns: 1, lastSignIn: 5_000 })],
      ])
    );
  });

  test("a merged or dismissed pair stops being suggested", async () => {
    const s = await setup();
    const hana = await s.member("Hana Doe", { [s.campusField]: "usyd" });
    await s.signIn(hana, 5_000);
    const alex = await s.member("Alex Morgan");

    await s.admin.mutation(api.attendanceMembers.merge, {
      removeId: hana,
      keep: { staffEmail: HANA },
      resolutions: {},
      staffYear: YEAR,
    });
    await s.admin.mutation(api.mergeSuggestions.dismiss, {
      staffEmail: " Alexander.Morgan@sowaustralia.com ",
      memberId: alex,
    });
    await s.admin.mutation(api.mergeSuggestions.dismiss, { staffEmail: ALEX, memberId: alex });

    expect(await s.admin.query(api.mergeSuggestions.list, {})).toEqual([]);
    const { dismissals, audit } = await s.t.run(async (ctx) => ({
      dismissals: await ctx.db.query("mergeSuggestionDismissals").collect(),
      audit: await ctx.db
        .query("attendanceAuditLog")
        .filter((q) => q.eq(q.field("action"), "member.notSame"))
        .collect(),
    }));
    expect(dismissals).toEqual([
      expect.objectContaining({ staffEmail: ALEX, memberId: alex, dismissedBy: ADMIN }),
    ]);
    expect(audit).toEqual([
      expect.objectContaining({
        actorEmail: ADMIN,
        memberId: alex,
        summary: `Marked "Alex Morgan" as not the same person as staff "Alexander Morgan"`,
        subjectEmail: ALEX,
      }),
    ]);
  });

  test("anyone with a staff role, campus leaders included, sees and dismisses suggestions", async () => {
    const s = await setup();
    const alex = await s.member("Alex Morgan");
    expect(await s.t.query(api.mergeSuggestions.list, {})).toBeNull();
    const stranger = asUser(s.t, "nobody@sow.org.au");
    await expect(stranger.query(api.mergeSuggestions.list, {})).rejects.toThrow(/doesn't have a role/);
    await expect(
      stranger.mutation(api.mergeSuggestions.dismiss, { staffEmail: ALEX, memberId: alex })
    ).rejects.toThrow(/doesn't have a role/);
    expect(Array.isArray(await s.leader.query(api.mergeSuggestions.list, {}))).toBe(true);
    await s.leader.mutation(api.mergeSuggestions.dismiss, { staffEmail: ALEX, memberId: alex });
  });

  test("dismissing needs a staff person and a member that still exist", async () => {
    const s = await setup();
    const alex = await s.member("Alex Morgan");
    await expect(
      s.admin.mutation(api.mergeSuggestions.dismiss, { staffEmail: "nobody@sow.org.au", memberId: alex })
    ).rejects.toThrow(/couldn't find a staff profile/);
    await s.t.run((ctx) => ctx.db.delete("attendanceMembers", alex));
    await expect(
      s.admin.mutation(api.mergeSuggestions.dismiss, { staffEmail: ALEX, memberId: alex })
    ).rejects.toThrow(/no longer exists/);
  });

  test("without a Role field, members carry no role", async () => {
    const s = await setup();
    await s.t.run((ctx) => ctx.db.delete("attendanceMetadata", s.roleField));
    await s.member("Alex Morgan", { [s.roleField]: "member" });
    const suggestions = await s.admin.query(api.mergeSuggestions.list, {});
    expect(suggestions?.[0].candidates[0].role).toBeUndefined();
  });
});

describe("suggested merges read cost", () => {
  test("past years' staff profiles aren't read, and members linked in a past year stay out", async () => {
    const s = await setup();
    const PAST_YEARS = 5;
    const PER_YEAR = 40;
    const members: Id<"attendanceMembers">[] = [];
    for (let i = 0; i < PER_YEAR; i++) members.push(await s.member(`Past Person${i}`));
    await s.t.run(async (ctx) => {
      for (let y = 1; y <= PAST_YEARS; y++) {
        for (let i = 0; i < PER_YEAR; i++) {
          await ctx.db.insert("staffProfiles", {
            email: `past${i}@sow.org.au`,
            name: `Past Person${i}`,
            year: YEAR - y,
            assignments: [{ role: "Staff", department: "Marketing" }],
            ...(y === PAST_YEARS ? { memberId: members[i] } : {}),
          });
        }
      }
      // Back on staff this year under the same name: the member linked five years ago
      // is the same person, so it isn't suggested.
      await ctx.db.insert("staffProfiles", {
        email: "past0@sow.org.au",
        name: "Past Person0",
        year: YEAR,
        assignments: [{ role: "Staff", department: "Marketing" }],
      });
    });
    const alex = await s.member("Alex Morgan");
    const cost = await s.admin.run(async (ctx) => {
      const before = await ctx.meta.getTransactionMetrics();
      const value = await ctx.runQuery(api.mergeSuggestions.list, {});
      const after = await ctx.meta.getTransactionMetrics();
      return { value, documentsRead: after.documentsRead.used - before.documentsRead.used };
    });
    expect(cost.value?.map((x) => x.staffEmail)).toEqual([ALEX]);
    expect(cost.value?.[0].candidates.map((c) => c.memberId)).toEqual([alex]);
    if (process.env.READ_COST_REPORT) console.log("mergeSuggestions.list documentsRead", cost.documentsRead);
    // Before, every profile of every year was read: over 200 documents here.
    expect(cost.documentsRead).toBeLessThan(PAST_YEARS * PER_YEAR);
  });
});
