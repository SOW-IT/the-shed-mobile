import { describe, expect, onTestFinished, test, vi } from "vitest";
import { filterOrgChart } from "../shared/orgChart";
import { api, internal } from "./_generated/api";
import { type T, YEAR, ADMIN, newConvex, asUser, seeded } from "../test/convexFixture";

const RACHEL = "rachel@sow.org.au";
const HENRY = "henry@sow.org.au";
const BELLA = "bella@sow.org.au";
const FIONA = "fiona@sow.org.au";
const DAN = "dan@sow.org.au";

async function setup() {
  const t = await seeded();
  const admin = asUser(t, ADMIN);
  await admin.mutation(api.admin.upsertDepartment, {
    year: YEAR,
    name: "Marketing",
    division: "Engagement",
    headEmail: HENRY,
  });
  await admin.mutation(api.admin.upsertDepartment, {
    year: YEAR,
    name: "Finance",
    division: "Governance",
    headEmail: FIONA,
  });
  for (const a of [
    { email: RACHEL, roles: ["Staff"], department: "Marketing" },
    { email: BELLA, roles: ["Staff"], department: "Finance" },
    { email: DAN, roles: ["Director"], department: "Marketing" },
  ]) {
    await admin.mutation(api.admin.setStaffProfile, { year: YEAR, ...a });
  }
  await admin.mutation(api.admin.setBudgetManager, { year: YEAR, email: BELLA });
  return t;
}

describe("me", () => {
  test("null when unauthenticated", async () => {
    const t = await setup();
    expect(await t.query(api.directory.me, {})).toBeNull();
  });

  test("an unprovisioned but signed-in user gets a null profile and their photo", async () => {
    const t = await setup();
    await t.run((ctx) =>
      ctx.db.insert("users", {
        email: "walter@sow.org.au",
        name: "Walter W",
        image: "https://example.com/walter.png",
      })
    );
    const me = (await asUser(t, "walter@sow.org.au").query(api.directory.me, {}))!;
    expect(me.profile).toBeNull();
    expect(me.name).toBe("Walter W");
    expect(me.photo).toBe("https://example.com/walter.png");
  });

  test("an uploaded avatar wins over the Google image", async () => {
    const t = await setup();
    const avatarId = await t.run((ctx) =>
      ctx.storage.store(new Blob(["png"], { type: "image/png" }))
    );
    await t.run((ctx) =>
      ctx.db.insert("users", { email: RACHEL, name: "Rachel R", image: "g", avatarId })
    );
    const me = (await asUser(t, RACHEL).query(api.directory.me, {}))!;
    expect(me.photo).toBeTruthy();
    expect(me.photo).not.toBe("g");
  });

  test("the Workspace directory photo wins over the Google image", async () => {
    const t = await setup();
    const photoId = await t.run((ctx) =>
      ctx.storage.store(new Blob(["jpg"], { type: "image/jpeg" }))
    );
    await t.run((ctx) =>
      ctx.db.insert("users", { email: RACHEL, name: "Rachel R", image: "g" })
    );
    await t.mutation(internal.directorySync.store, {
      users: [{ email: RACHEL, name: "Rachel R", photoId, photoEtag: "e1" }],
    });
    const directoryUrl = await t.run((ctx) => ctx.storage.getUrl(photoId));
    const me = (await asUser(t, RACHEL).query(api.directory.me, {}))!;
    expect(me.photo).toBe(directoryUrl);
    const viewed = (await asUser(t, HENRY).query(api.profile.get, { email: RACHEL }))!;
    expect(viewed.photo).toBe(directoryUrl);
  });

  test("reports capabilities for the Finance Head", async () => {
    const t = await setup();
    const me = (await asUser(t, FIONA).query(api.directory.me, {}))!;
    expect(me.profile?.department).toBe("Finance");
    expect(me.isFinance).toBe(true);
    expect(me.isFinanceHead).toBe(true);
    expect(me.isApprover).toBe(true);
  });

  test("reports capabilities for the Director and the Budget Manager", async () => {
    const t = await setup();
    const dan = (await asUser(t, DAN).query(api.directory.me, {}))!;
    expect(dan.isDirector).toBe(true);
    expect(dan.isApprover).toBe(true);

    const bella = (await asUser(t, BELLA).query(api.directory.me, {}))!;
    expect(bella.isBudgetManager).toBe(true);
    expect(bella.isApprover).toBe(true);
  });

  test("a plain staff member is not an approver", async () => {
    const t = await setup();
    const me = (await asUser(t, RACHEL).query(api.directory.me, {}))!;
    expect(me.isApprover).toBe(false);
    expect(me.isAdmin).toBe(false);
    expect(me.isCampusLeader).toBe(false);
  });

  test("campus role assignments are flagged for attendance-first navigation", async () => {
    const t = await setup();
    const admin = asUser(t, ADMIN);
    await admin.mutation(api.admin.upsertUniversity, {
      year: YEAR,
      name: "University of Sydney",
    });
    await admin.mutation(api.admin.setStaffProfile, {
      email: "sl@sow.org.au",
      year: YEAR,
      roles: ["Student Leader"],
      university: "University of Sydney",
    });
    const sl = (await asUser(t, "sl@sow.org.au").query(api.directory.me, {}))!;
    expect(sl.isCampusLeader).toBe(true);
    expect((await asUser(t, RACHEL).query(api.directory.me, {}))!.isCampusLeader).toBe(
      false
    );
  });

  test("listsChurch is true only for an assigned profile in this staff year", async () => {
    // Before setup(): the test backend never runs a function earlier than its last commit, so a clock set back afterwards is ignored.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(YEAR - 1, 9, 15) });
    onTestFinished(() => void vi.useRealTimers());
    const t = await setup();
    expect((await asUser(t, RACHEL).query(api.directory.me, {}))!.listsChurch).toBe(true);
    await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", { email: "paused@sow.org.au", year: YEAR, assignments: [] });
      await ctx.db.insert("staffProfiles", {
        email: "last.year@sow.org.au",
        year: YEAR - 1,
        assignments: [{ role: "Staff", department: "Finance" }],
      });
    });
    const paused = await asUser(t, "paused@sow.org.au").query(api.directory.me, {});
    expect(paused!.profile).not.toBeNull();
    expect((paused as { listsChurch: boolean }).listsChurch).toBe(false);
    const lastYear = await asUser(t, "last.year@sow.org.au").query(api.directory.me, {});
    expect(lastYear!.profile).not.toBeNull();
    expect((lastYear as { listsChurch: boolean }).listsChurch).toBe(false);
  });
});

describe("me without an email", () => {
  test("an Apple account Apple gave no email still gets its own name, not a missing account", async () => {
    const t = newConvex();
    const userId = await t.run(async (ctx) => ctx.db.insert("users", { name: "Apple user" }));
    const me = await t.withIdentity({ subject: `${userId}|s`, issuer: "test" }).query(api.directory.me, {});
    expect(me).toEqual({ email: "", year: YEAR, name: "Apple user", photo: null, profile: null });

    const nameless = await t.run(async (ctx) => ctx.db.insert("users", {}));
    const blank = await t.withIdentity({ subject: `${nameless}|s`, issuer: "test" }).query(api.directory.me, {});
    expect(blank?.name).toBeNull();

    await t.run(async (ctx) => ctx.db.delete("users", userId));
    expect(await t.withIdentity({ subject: `${userId}|s`, issuer: "test" }).query(api.directory.me, {})).toBeNull();
    expect(await t.withIdentity({ subject: "not-an-id|s", issuer: "test" }).query(api.directory.me, {})).toBeNull();
  });
});

describe("nameForEmail", () => {
  test("prefers a profile name, falls back to the directory, else null", async () => {
    const t = await setup();
    await t.run((ctx) => ctx.db.insert("staffProfiles", { email: "finn@sow.org.au", year: YEAR - 2, assignments: [{ role: "Staff" }] }));
    // Staff get this name at the end, so each null is about who's asking.
    await t.run((ctx) => ctx.db.insert("directoryUsers", { email: FIONA, name: "Fiona F" }));
    for (const who of [t, asUser(t, "gus@gmail.com"), asUser(t, "finn@sow.org.au")]) {
      expect(await who.query(api.directory.nameForEmail, { email: FIONA })).toBeNull();
    }
    expect(await asUser(t, RACHEL).query(api.directory.nameForEmail, { email: FIONA })).toBe("Fiona F");

    expect(
      await asUser(t, RACHEL).query(api.directory.nameForEmail, { email: HENRY })
    ).toBeNull();

    await t.run((ctx) => ctx.db.insert("directoryUsers", { email: HENRY, name: "Henry H" }));
    expect(
      await asUser(t, RACHEL).query(api.directory.nameForEmail, { email: HENRY })
    ).toBe("Henry H");

    await t.run(async (ctx) => {
      const profile = await ctx.db
        .query("staffProfiles")
        .withIndex("by_email_and_year", (q) => q.eq("email", HENRY).eq("year", YEAR))
        .unique();
      if (profile) await ctx.db.patch("staffProfiles", profile._id, { name: "Profile Henry" });
    });
    expect(
      await asUser(t, RACHEL).query(api.directory.nameForEmail, { email: HENRY })
    ).toBe("Profile Henry");
  });

  test("resolves the name from the given staff year's profile", async () => {
    const t = await setup();
    await t.run((ctx) =>
      ctx.db.insert("staffProfiles", {
        email: RACHEL,
        year: YEAR - 2,
        assignments: [{ role: "Staff", department: "Marketing" }],
        name: "Rachel (maiden)",
      })
    );
    expect(
      await asUser(t, RACHEL).query(api.directory.nameForEmail, {
        email: RACHEL,
        year: YEAR - 2,
      })
    ).toBe("Rachel (maiden)");
  });
});

describe("availableYears", () => {
  test("includes structure years plus the current year, newest first, null when unauth", async () => {
    const t = await setup();
    expect(await t.query(api.directory.availableYears, {})).toBeNull();

    await t.run((ctx) => ctx.db.insert("divisions", { year: 2020, name: "Old" }));
    const years = (await asUser(t, RACHEL).query(api.directory.availableYears, {}))!;
    expect(years).toContain(2020);
    expect(years).toContain(YEAR);
    expect([...years].sort((a, b) => b - a)).toEqual(years);
  });

  test("exposes the next staff year only to admins", async () => {
    const t = await setup();
    await t.run((ctx) =>
      ctx.db.insert("divisions", { year: YEAR + 1, name: "Engagement" })
    );
    const nonAdmin = (await asUser(t, RACHEL).query(api.directory.availableYears, {}))!;
    expect(nonAdmin).not.toContain(YEAR + 1);
    const admin = (await asUser(t, ADMIN).query(api.directory.availableYears, {}))!;
    expect(admin).toContain(YEAR + 1);
  });
});

describe("orgChart", () => {
  test("signed out, whatever year is asked for, it's this staff year's chart and no email", async () => {
    const t = await setup();
    await t.run(async (ctx) => {
      await ctx.db.insert("users", { email: RACHEL, name: RACHEL });
      for (const year of [YEAR - 1, YEAR + 1]) {
        await ctx.db.insert("divisions", { year, name: `Division of ${year}` });
        await ctx.db.insert("staffProfiles", { email: "other@sow.org.au", year, name: `Only In ${year}`, assignments: [{ role: "Staff" }] });
      }
      for (const [email, name] of [["zed@sow.org.au", "Abby A"], ["amy@sow.org.au", "Zoe Z"], ["aaa@sow.org.au", undefined]] as const) {
        await ctx.db.insert("staffProfiles", { email, year: YEAR, name, assignments: [{ role: "Staff" }] });
      }
    });
    const chart = await t.query(api.directory.orgChart, {});
    expect(chart).toMatchObject({ year: YEAR, availableYears: [YEAR], nextYear: null, director: { role: "Director" } });
    expect(chart.divisions.map((d) => d.name)).toEqual(expect.arrayContaining(["Engagement", "Governance"]));
    // In the order of the names shown, so nobody's place gives away their email.
    expect(chart.staff.map((p) => p.name)).toEqual(["Abby A", "SOW staff", "Zoe Z"]);
    expect(JSON.stringify(chart)).not.toContain("@");
    expect(JSON.stringify(chart)).not.toContain("sow.org");
    for (const year of [YEAR - 1, YEAR + 1, YEAR + 5]) {
      expect(await t.query(api.directory.orgChart, { year })).toEqual(chart);
    }
    // The past year is there for someone signed in, so its absence above is about who's asking.
    const past = await asUser(t, "gus@gmail.com").query(api.directory.orgChart, { year: YEAR - 1 });
    expect(past.staff.map((p) => p.name)).toEqual([`Only In ${YEAR - 1}`]);
    expect(past.availableYears).toEqual([YEAR, YEAR - 1]);
  });

  test("without a staff profile, next staff year stays hidden", async () => {
    const t = await setup();
    const guest = asUser(t, "gus@gmail.com");
    const chart = (await guest.query(api.directory.orgChart, {}));
    expect(chart.year).toBe(YEAR);
    expect(chart.director?.role).toBe("Director");
    expect(chart.nextYear).toBeNull();
    expect(chart.availableYears.every((y) => y <= YEAR)).toBe(true);
    const clamped = (await guest.query(api.directory.orgChart, { year: YEAR + 1 }));
    expect(clamped.year).toBe(YEAR);
  });

  test.each([null, "relay@privaterelay.appleid.com", "newcomer@sow.org.au"])(
    "%s (null is signed out), with no staff profile, gets the same chart with ids that open each person",
    async (viewer) => {
      const t = await setup();
      const UNLISTED = "unlisted@sow.org.au";
      await t.run(async (ctx) => {
        for (const [email, name] of [[DAN, "Dan D"], [HENRY, "Henry H"], [RACHEL, "Rachel R"], [BELLA, BELLA]]) {
          await ctx.db.insert("users", { email, name, image: `https://example.com/${name[0]}.png` });
        }
        // Two departments whose heads have no staff profile in any year.
        for (const n of [1, 2]) {
          await ctx.db.insert("departments", { year: YEAR, name: `Dept ${n}`, division: "Engagement", headEmail: `${n}${UNLISTED}` });
        }
      });
      const who = viewer ? asUser(t, viewer) : t;
      const theirs = await who.query(api.directory.orgChart, {});
      const staffs = await asUser(t, RACHEL).query(api.directory.orgChart, {});
      expect(JSON.stringify(theirs)).not.toContain("@");

      type Chart = typeof theirs;
      const people = (chart: Chart) =>
        [
          chart.director,
          ...chart.staff,
          ...chart.divisions.flatMap((d) => [d.head, ...d.departments.flatMap((x) => [x.head, ...x.members])]),
          ...chart.universities.flatMap((u) => u.members),
        ].filter((p) => p !== null);
      const shape = (chart: Chart) => ({
        lines: people(chart).map((p) => [p.role, p.photo]),
        divisions: chart.divisions.map((d) => [d.name, d.departments.map((x) => [x.name, x.colour, x.members.length])]),
        counted: filterOrgChart(chart, null, []).people,
      });
      expect(shape(theirs)).toEqual(shape(staffs));

      const listed = people(theirs);
      const real = people(staffs);
      for (const [i, person] of listed.entries()) {
        const { email, name } = real[i];
        expect(person.name).toBe(name && !name.includes("@") ? name : "SOW staff");
        expect(await who.query(api.profile.get, { email: person.email })).toBeNull();
        const opened = await asUser(t, RACHEL).query(api.profile.get, { email: person.email });
        const byEmail = await asUser(t, RACHEL).query(api.profile.get, { email });
        if (email.endsWith(UNLISTED)) expect(opened).toMatchObject({ email: "", name: "SOW staff", serviceHistory: [] });
        else expect(opened).toEqual(byEmail);
        expect(filterOrgChart(theirs, person.email, []).people).toBe(1);
      }
    }
  );

  test("a head with an account but no staff profile opens with their name and photo", async () => {
    const t = await setup();
    await t.run(async (ctx) => {
      await ctx.db.insert("users", { email: "uma@sow.org.au", name: "Uma U", image: "https://example.com/U.png" });
      await ctx.db.insert("directoryUsers", { email: "dee@sow.org.au", name: "Dee D" });
      for (const [name, headEmail] of [["Uma's", "uma@sow.org.au"], ["Dee's", "dee@sow.org.au"]]) {
        await ctx.db.insert("departments", { year: YEAR, name, division: "Engagement", headEmail });
      }
    });
    const departments = (await asUser(t, "gus@gmail.com").query(api.directory.orgChart, {})).divisions.flatMap((d) => d.departments);
    const open = (name: string) =>
      asUser(t, RACHEL).query(api.profile.get, { email: departments.find((d) => d.name === name)?.head?.email });
    expect(await open("Uma's")).toMatchObject({ email: "uma@sow.org.au", name: "Uma U", photo: "https://example.com/U.png" });
    expect(await open("Dee's")).toMatchObject({ email: "dee@sow.org.au", name: "Dee D" });
  });

  test.each(["users", "directoryUsers"] as const)(
    "a link still opens the person after their earliest staff profile is removed (%s)",
    async (table) => {
      const t = await setup();
      const earliest = await t.run(async (ctx) => {
        await ctx.db.insert(table, { email: DAN, name: "Dan D" });
        return await ctx.db.insert("staffProfiles", { email: DAN, year: YEAR - 3, assignments: [{ role: "Staff" }] });
      });
      const link = (await asUser(t, "gus@gmail.com").query(api.directory.orgChart, {})).director?.email;
      await t.run((ctx) => ctx.db.delete("staffProfiles", earliest));
      const opened = await asUser(t, RACHEL).query(api.profile.get, { email: link });
      expect(opened).toMatchObject({ email: DAN, name: "Dan D" });
      expect(opened?.serviceHistory.map((h) => h.year)).toContain(YEAR);
      expect((await asUser(t, "gus@gmail.com").query(api.directory.orgChart, {})).director?.email).toBe(link);
    }
  );

  test("a link opens for staff, and for the person it is", async () => {
    const t = await setup();
    const link = (await asUser(t, "gus@gmail.com").query(api.directory.orgChart, {})).director?.email;
    expect(await t.query(api.profile.get, { email: link })).toBeNull();
    expect(await asUser(t, RACHEL).query(api.profile.get, { email: link })).toMatchObject({ email: DAN });
    expect(await asUser(t, DAN).query(api.profile.get, { email: link })).toMatchObject({ email: DAN, isMe: true });
  });

  test("a past year without divisions is still in the year list once it's open", async () => {
    const t = await setup();
    const chart = (await asUser(t, RACHEL).query(api.directory.orgChart, { year: YEAR - 9 }));
    expect(chart.year).toBe(YEAR - 9);
    expect(chart.availableYears).toContain(YEAR - 9);
  });

  test("uses directory name as fallback when profile and user have no name", async () => {
    const t = await setup();
    await t.run((ctx) =>
      ctx.db.insert("directoryUsers", { email: HENRY, name: "Henry from Directory" })
    );
    const chart = (await asUser(t, RACHEL).query(api.directory.orgChart, {}));
    const marketing = chart.divisions
      .flatMap((d) => d.departments)
      .find((d) => d.name === "Marketing");
    expect(marketing?.head?.name).toBe("Henry from Directory");
  });

  test("a real Director fills the slot and is excluded from staff/members", async () => {
    const t = await setup();
    await t.run((ctx) =>
      ctx.db.insert("staffProfiles", {
        email: "interim@sow.org.au",
        year: YEAR,
        assignments: [{ role: "Interim Director" }],
      })
    );
    const chart = (await asUser(t, RACHEL).query(api.directory.orgChart, {}));
    expect(chart.director?.email).toBe(DAN);
    expect(chart.director?.role).toBe("Director");
    expect(chart.staff.some((s) => s.email === DAN)).toBe(false);
    const marketing = chart.divisions
      .flatMap((d) => d.departments)
      .find((d) => d.name === "Marketing");
    expect(marketing?.members.some((m) => m.email === DAN)).toBe(false);
  });

  test("an Interim Director fills the Director slot when no Director exists", async () => {
    const t = await setup();
    await t.run(async (ctx) => {
      const dan = await ctx.db
        .query("staffProfiles")
        .withIndex("by_email_and_year", (q) => q.eq("email", DAN).eq("year", YEAR))
        .unique();
      if (dan) await ctx.db.delete("staffProfiles", dan._id);
      await ctx.db.insert("staffProfiles", {
        email: "interim@sow.org.au",
        year: YEAR,
        assignments: [{ role: "Interim Director" }],
      });
    });
    const chart = (await asUser(t, RACHEL).query(api.directory.orgChart, {}));
    expect(chart.director?.email).toBe("interim@sow.org.au");
    expect(chart.director?.role).toBe("Interim Director");
    expect(chart.staff.some((s) => s.email === "interim@sow.org.au")).toBe(false);
  });

  test("non-department, non-division, non-campus people surface as staff", async () => {
    const t = await setup();
    await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", {
        email: "zoe@sow.org.au",
        year: YEAR,
        name: "Zoe",
        assignments: [{ role: "Staff" }],
      });
      await ctx.db.insert("staffProfiles", {
        email: "floater@sow.org.au",
        year: YEAR,
        name: "Aaron",
        assignments: [{ role: "Staff" }],
      });
    });
    const chart = (await asUser(t, RACHEL).query(api.directory.orgChart, {}));
    expect(chart.staff.some((s) => s.email === "floater@sow.org.au")).toBe(true);
    expect(chart.staff.find((s) => s.email === "floater@sow.org.au")?.role).toBe("Staff");
    const emails = chart.staff.map((s) => s.email);
    expect(emails.indexOf("floater@sow.org.au")).toBeLessThan(emails.indexOf("zoe@sow.org.au"));
    expect(chart.staff.some((s) => s.email === RACHEL)).toBe(false);
  });

  test("someone whose only role is a campus role does not surface as staff", async () => {
    const t = await setup();
    await t.run((ctx) =>
      ctx.db.insert("staffProfiles", {
        email: "prez@sow.org.au",
        year: YEAR,
        assignments: [{ role: "President" }],
      })
    );
    const chart = (await asUser(t, RACHEL).query(api.directory.orgChart, {}));
    expect(chart.staff.some((s) => s.email === "prez@sow.org.au")).toBe(false);
  });

  test("campus people are listed under their university, President first", async () => {
    const t = await setup();
    const USYD = "University of Sydney";
    await t.run(async (ctx) => {
      await ctx.db.insert("universities", { year: YEAR, name: USYD });
      await ctx.db.insert("staffProfiles", {
        email: "leader@sow.org.au",
        year: YEAR,
        assignments: [{ role: "Student Leader", university: USYD }],
      });
      await ctx.db.insert("staffProfiles", {
        email: "prez@sow.org.au",
        year: YEAR,
        assignments: [
          { role: "President", university: USYD },
          { role: "Staff", department: "Marketing" },
        ],
      });
    });
    const chart = (await asUser(t, RACHEL).query(api.directory.orgChart, {}));
    const usyd = chart.universities.find((u) => u.name === USYD)!;
    expect(usyd.members.map((m) => [m.email, m.role])).toEqual([
      ["prez@sow.org.au", "President"],
      ["leader@sow.org.au", "Student Leader"],
    ]);
  });

  test('the "General" division is shown; in a year with real departments staff stay a top-level group', async () => {
    const t = await setup();
    await t.run(async (ctx) => {
      await ctx.db.insert("divisions", { year: YEAR, name: "General" });
      await ctx.db.insert("staffProfiles", {
        email: "general@sow.org.au",
        year: YEAR,
        assignments: [{ role: "Staff", division: "General" }],
      });
    });
    const chart = (await asUser(t, RACHEL).query(api.directory.orgChart, {}));
    expect(chart.divisions.some((d) => d.name === "General")).toBe(true);
    expect(chart.staff.some((s) => s.email === "general@sow.org.au")).toBe(true);
  });

  test("a legacy year with no departments gets a Staff department under General", async () => {
    const t = await setup();
    const OLD = 2015;
    await t.run(async (ctx) => {
      await ctx.db.insert("divisions", { year: OLD, name: "General" });
      await ctx.db.insert("staffProfiles", {
        email: "oldstaff@sow.org.au",
        year: OLD,
        assignments: [{ role: "Staff" }],
      });
      await ctx.db.insert("staffProfiles", {
        email: "oldprez@sow.org.au",
        year: OLD,
        assignments: [{ role: "President", university: "UNSW" }],
      });
    });
    const chart = (await asUser(t, RACHEL).query(api.directory.orgChart, { year: OLD }));
    const general = chart.divisions.find((d) => d.name === "General");
    expect(general).toBeDefined();
    const staffDept = general!.departments.find((d) => d.name === "Staff");
    expect(staffDept).toBeDefined();
    expect(staffDept!.members.some((m) => m.email === "oldstaff@sow.org.au")).toBe(true);
    expect(staffDept!.members.some((m) => m.email === "oldprez@sow.org.au")).toBe(false);
    expect(chart.staff).toHaveLength(0);
  });

  test("only admins see and can view the next staff year", async () => {
    const t = await setup();
    await t.run((ctx) =>
      ctx.db.insert("divisions", { year: YEAR + 1, name: "Engagement" })
    );

    const rachel = (await asUser(t, RACHEL).query(api.directory.orgChart, {}));
    expect(rachel.availableYears).not.toContain(YEAR + 1);
    expect(rachel.nextYear).toBeNull();
    const rachelNext = (await asUser(t, RACHEL).query(api.directory.orgChart, {
      year: YEAR + 1,
    }));
    expect(rachelNext.year).toBe(YEAR);

    const admin = (await asUser(t, ADMIN).query(api.directory.orgChart, {}));
    expect(admin.availableYears).toContain(YEAR + 1);
    expect(admin.nextYear).toBe(YEAR + 1);
    const adminNext = (await asUser(t, ADMIN).query(api.directory.orgChart, {
      year: YEAR + 1,
    }));
    expect(adminNext.year).toBe(YEAR + 1);
  });
});

describe("yearStructure", () => {
  const NEWCOMER = "newcomer@sow.org.au";
  const APPLE = "relay@privaterelay.appleid.com";

  async function structureFor(t: T, email: string) {
    const structure = await asUser(t, email).query(api.directory.yearStructure, { year: YEAR });
    if (!structure) throw new Error(`no structure for ${email}`);
    return structure;
  }

  async function withSettings() {
    const t = await setup();
    const admin = asUser(t, ADMIN);
    await admin.mutation(api.admin.addPraiseManager, { year: YEAR, email: RACHEL });
    await admin.mutation(api.admin.setDirectorThreshold, { year: YEAR, amount: 4000 });
    await admin.mutation(api.admin.setEventDirectorThreshold, { year: YEAR, amount: 6000 });
    await t.run(async (ctx) => {
      const division = await ctx.db
        .query("divisions")
        .withIndex("by_year_and_name", (q) => q.eq("year", YEAR).eq("name", "Engagement"))
        .unique();
      if (!division) throw new Error("no Engagement division");
      await ctx.db.patch("divisions", division._id, { headEmail: HENRY });
      await ctx.db.insert("users", { email: APPLE, name: "Apple Person" });
      await ctx.db.insert("users", { email: NEWCOMER, name: "New Comer" });
    });
    return t;
  }

  test("someone with a staff profile sees heads, managers and approval amounts", async () => {
    const t = await withSettings();
    const structure = await structureFor(t, RACHEL);
    expect(structure.divisions.find((d) => d.name === "Engagement")?.headEmail).toBe(HENRY);
    expect(structure.departments.find((d) => d.name === "Finance")?.headEmail).toBe(FIONA);
    expect(structure).toMatchObject({
      budgetManagerEmail: BELLA,
      praiseManagerEmails: [RACHEL],
      directorApprovalThreshold: 4000,
      eventDirectorApprovalThreshold: 6000,
    });
  });

  test.each([APPLE, NEWCOMER])("%s, with no staff profile, gets the same shape with no emails or amounts", async (email) => {
    const t = await withSettings();
    const mine = await structureFor(t, email);
    const staff = await structureFor(t, RACHEL);
    expect(mine).toEqual({
      ...staff,
      divisions: staff.divisions.map((d) => ({ ...d, headEmail: null })),
      departments: staff.departments.map((d) => ({ ...d, headEmail: null })),
      budgetManagerEmail: null,
      praiseManagerEmails: [],
      directorApprovalThreshold: null,
      eventDirectorApprovalThreshold: null,
    });
    expect(JSON.stringify(mine)).not.toContain("@");
  });

  test("a newcomer sees everything once an admin gives them a profile", async () => {
    const t = await withSettings();
    const newcomer = asUser(t, NEWCOMER);
    expect((await newcomer.query(api.directory.me, {}))?.profile).toBeNull();
    expect((await newcomer.query(api.admin.financeSettingsRole, { year: YEAR })).canView).toBe(false);
    await asUser(t, ADMIN).mutation(api.admin.setStaffProfile, {
      year: YEAR,
      email: NEWCOMER,
      roles: ["Staff"],
      department: "Marketing",
    });
    expect((await newcomer.query(api.directory.yearStructure, { year: YEAR }))?.budgetManagerEmail).toBe(BELLA);
  });
});
