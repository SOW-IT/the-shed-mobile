import { describe, expect, test } from "vitest";
import type { FunctionArgs, FunctionReference } from "convex/server";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { ADMIN, HOUR, MACQ, USYD, UNSW, YEAR, asUser, campusSetup, pinClock, type T } from "../test/convexFixture";

// A campus-sized data set: 400 attendance members, 40 staff over four staff years, last night's
// Insights for four campuses (each a few hundred people), and a 40-person roll call.
const MEMBERS = 400;
const STAFF = 40;
const CAMPUSES = [USYD, MACQ, UNSW, "Western Sydney University"];
const PEOPLE_PER_CAMPUS = 300;
const ATTENDEES = 40;
const CATEGORIES = ["regular", "newcomer", "irregular", "visitor"] as const;

pinClock();

const staffEmail = (i: number) => `staff${String(i).padStart(2, "0")}@sow.org.au`;

const readCost = <Q extends FunctionReference<"query">>(t: T, email: string, query: Q, args: FunctionArgs<Q>) =>
  asUser(t, email).run(async (ctx) => {
    const before = await ctx.meta.getTransactionMetrics();
    const value = (await ctx.runQuery(query, args)) as Q["_returnType"];
    const after = await ctx.meta.getTransactionMetrics();
    return {
      value,
      documentsRead: after.documentsRead.used - before.documentsRead.used,
      bytesRead: after.bytesRead.used - before.bytesRead.used,
    };
  });

async function campusSized() {
  const t = await campusSetup();
  const admin = asUser(t, ADMIN);
  await admin.mutation(api.attendanceMetadata.ensureDefaults, {});
  const ids = await t.run(async (ctx) => {
    const fields = await ctx.db.query("attendanceMetadata").collect();
    const campusField = fields.find((f) => f.key === "Campus")!;
    const campusOption = (label: string) =>
      Object.entries(campusField.values ?? {}).find(([, value]) => value === label)?.[0] ?? label;
    const course = await ctx.db.insert("attendanceMetadata", { key: "Course", type: "input", order: 99 });
    const memberIds: Id<"attendanceMembers">[] = [];
    for (let i = 0; i < MEMBERS; i++) {
      memberIds.push(
        await ctx.db.insert("attendanceMembers", {
          name: `${i % 10 === 0 ? "Ann" : "Person"} ${String(i).padStart(3, "0")}`,
          email: `member${i}@gmail.com`,
          metadata: { [campusField._id]: campusOption(CAMPUSES[i % CAMPUSES.length]), [course]: "Arts" },
        })
      );
    }
    for (const [c, subgroup] of CAMPUSES.entries()) {
      const people = Array.from({ length: PEOPLE_PER_CAMPUS }, (_, i) => ({
        key: i < MEMBERS / 2 ? `member:${memberIds[(i * 2 + c) % MEMBERS]}` : `guest:${subgroup}:${i}`,
        category: CATEGORIES[(i + c) % CATEGORIES.length],
      }));
      await ctx.db.insert("weeklyCategories", { subgroup, termKey: "2026-S2", people });
    }
    for (let year = YEAR - 3; year <= YEAR; year++) {
      for (const name of ["Director", "Staff", "Student Leader", "Head of Department", "Intern", "Volunteer"]) {
        await ctx.db.insert("roles", { year, name });
      }
      await ctx.db.insert("roles", { year, name: "Team Lead", standsFor: "Student Leader" });
      for (let i = 0; i < STAFF; i++) {
        await ctx.db.insert("staffProfiles", {
          email: staffEmail(i),
          year,
          name: `Staff ${i}`,
          assignments: [{ role: i % 4 === 0 ? "Student Leader" : "Staff", university: USYD }],
          ...(year === YEAR && i < STAFF / 2 ? { memberId: memberIds[i * 10 + 1] } : {}),
        });
      }
    }
    for (let i = 0; i < STAFF + 40; i++) {
      await ctx.db.insert("directoryUsers", { email: i < STAFF ? staffEmail(i) : `other${i}@sow.org.au`, name: `Dir ${i}` });
    }
    const event = (subgroups: string[]) =>
      ctx.db.insert("events", { name: "Weekly", dateStart: Date.now() - HOUR, dateEnd: Date.now() + HOUR, subgroups });
    const campusEvent = await event([USYD]);
    const orgEvent = await event([]);
    for (const eventId of [campusEvent, orgEvent]) {
      for (let i = 0; i < ATTENDEES; i++) {
        await ctx.db.insert("attendance", { eventId, memberId: memberIds[i * 3], signInTime: Date.now() - i * 1000 });
      }
    }
    return { memberIds, campusEvent, orgEvent };
  });
  return { t, ...ids };
}

async function seededCampus() {
  const { t, ...rest } = await campusSized();
  await t.mutation(internal.categoryPeople.backfill, {});
  return { t, ...rest };
}

const firstPage = (search?: string, extra: Partial<FunctionArgs<typeof api.attendanceMembers.list>> = {}) => ({
  year: YEAR,
  search,
  paginationOpts: { numItems: 25, cursor: null },
  ...extra,
});

describe("attendanceMembers.list searches without reading every campus's Insights", () => {
  test("a name search reads the members, not last night's Insights", async () => {
    const { t } = await seededCampus();
    const { value, documentsRead, bytesRead } = await readCost(t, ADMIN, api.attendanceMembers.list, firstPage("ann"));
    expect(value.total).toBe(MEMBERS / 10);
    // Before: 477 documents, 169 KB, 74 KB of it the four campuses' Insights. After: 524, 100 KB
    // (the page's 25 members each read their own few Insights rows instead).
    expect(documentsRead).toBeLessThan(560);
    expect(bytesRead).toBeLessThan(110_000);
  });

  // What the page showed before this change, when every search read every campus's Insights.
  const ANN_0_PAGE = [
    ["Ann 000", "Regular"],
    ["Ann 010", "Irregular"],
    ["Ann 020", "Irregular"],
    ["Ann 030", "Regular"],
    ["Ann 040", "Regular"],
    ["Ann 050", "Irregular"],
    ["Ann 060", "Irregular"],
    ["Ann 070", "Regular"],
    ["Ann 080", "Regular"],
    ["Ann 090", "Irregular"],
  ].map(([name, role]) => [name, role, `${role}, Arts`]);
  const rowsOf = (page: { name: string; role?: string; subtitle?: string }[]) =>
    page.map((row) => [row.name, row.role, row.subtitle]);

  test("the page still shows each member's Insights role", async () => {
    const { t } = await seededCampus();
    const { value } = await readCost(t, ADMIN, api.attendanceMembers.list, firstPage("ann 0"));
    expect(rowsOf(value.page)).toEqual(ANN_0_PAGE);
  });

  test("before the per-person Insights rows exist it falls back to the campus rows", async () => {
    const { t } = await campusSized();
    const { value } = await readCost(t, ADMIN, api.attendanceMembers.list, firstPage("ann 0"));
    expect(rowsOf(value.page)).toEqual(ANN_0_PAGE);
  });

  test("a search for a role, or across a role and the next detail, still finds members by role", async () => {
    const { t } = await seededCampus();
    const byRole = await readCost(t, ADMIN, api.attendanceMembers.list, firstPage("irregular"));
    expect(byRole.value.total).toBeGreaterThan(0);
    expect(byRole.value.page.every((row) => row.role === "Irregular")).toBe(true);
    const across = await readCost(t, ADMIN, api.attendanceMembers.list, firstPage("regular, arts"));
    expect(across.value.total).toBe(byRole.value.total * 2);
    const roleWord = await readCost(t, ADMIN, api.attendanceMembers.list, firstPage("ular"));
    expect(roleWord.value.total).toBe(across.value.total);
  });

  test("a role filter still filters by each member's Insights role", async () => {
    const { t } = await seededCampus();
    const roleField = await t.run(async (ctx) =>
      (await ctx.db.query("attendanceMetadata").collect()).find((f) => f.key === "Role")
    );
    expect(roleField).toBeDefined();
    const irregular = Object.entries(roleField!.values ?? {}).find(([, label]) => label === "Irregular")?.[0];
    const { value } = await readCost(
      t,
      ADMIN,
      api.attendanceMembers.list,
      firstPage(undefined, { filters: { [roleField!._id]: [irregular ?? "Irregular"] } })
    );
    expect(value.total).toBeGreaterThan(0);
    expect(value.page.every((row) => row.role === "Irregular")).toBe(true);
  });
});

describe("attendance.listByEvent reads only the attendees' Insights", () => {
  test("a campus roll call", async () => {
    const { t, campusEvent } = await seededCampus();
    const { value, documentsRead, bytesRead } = await readCost(t, ADMIN, api.attendance.listByEvent, {
      eventId: campusEvent,
    });
    expect(value).toHaveLength(ATTENDEES);
    // Before: 96 documents, 36 KB, 19 KB of it the campus's Insights. After: 168 small ones, 29 KB.
    expect(documentsRead).toBeLessThan(ATTENDEES * 5);
    expect(bytesRead).toBeLessThan(32_000);
  });

  test("an organisation-wide roll call no longer reads every campus", async () => {
    const { t, orgEvent } = await seededCampus();
    const { value, documentsRead, bytesRead } = await readCost(t, ADMIN, api.attendance.listByEvent, {
      eventId: orgEvent,
    });
    expect(value).toHaveLength(ATTENDEES);
    // Before: 99 documents, 95 KB, 74 KB of it the four campuses' Insights. After: 168, 29 KB.
    expect(documentsRead).toBeLessThan(ATTENDEES * 5);
    expect(bytesRead).toBeLessThan(32_000);
    const member = value.find((row) => row.kind === "member" && row.memberId !== undefined)!;
    expect(member.subtitle).toMatch(/^(Regular|Newcomer|Irregular|Visitor|Member)\b/);
  });
});

describe("the org chart and profiles read only what they show", () => {
  test("orgChart reads this year's directory entries and one division per year", async () => {
    const { t } = await seededCampus();
    const { value, documentsRead, bytesRead } = await readCost(t, ADMIN, api.directory.orgChart, {});
    expect(value.availableYears).toEqual([YEAR]);
    // Before: 156 documents, 21 KB (every division of every year and the whole Google
    // directory). After: 106, 16 KB.
    expect(documentsRead).toBeLessThan(120);
    expect(bytesRead).toBeLessThan(17_000);
  });

  test("profile.get reads only the custom role titles, not every role", async () => {
    const { t } = await seededCampus();
    const { value, documentsRead } = await readCost(t, ADMIN, api.profile.get, { email: staffEmail(0) });
    expect(value?.serviceHistory.map((h) => h.year)).toEqual([YEAR, YEAR - 1, YEAR - 2, YEAR - 3]);
    expect(value?.serviceHistory[0].roleTitles).toEqual({ "Student Leader": "Team Lead" });
    // Before: 34 documents, all seven roles of each of the four years. After: 10.
    expect(documentsRead).toBeLessThan(15);
  });
});
