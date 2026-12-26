import { describe, expect, test } from "vitest";
import type { Persona } from "../shared/actingAs";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { actAsEmails, delegatesForYear } from "./model";
import { linkUserProfiles } from "./userLink";
import { type T, YEAR, ADMIN, asUser, seeded } from "../test/convexFixture";

const FIONA = "fiona@sow.org.au";
const BELLA = "bella@sow.org.au";
const COVER = "cover@sow.org.au";
const SAM = "sam@sow.org.au";

async function setup() {
  const t = await seeded();
  const admin = asUser(t, ADMIN);
  await admin.mutation(api.admin.upsertDepartment, {
    year: YEAR,
    name: "Finance",
    division: "Governance",
    headEmail: FIONA,
  });
  for (const [email, department] of [
    [BELLA, "Finance"],
    [COVER, "Compliance"],
    [SAM, "Marketing"],
  ]) {
    await admin.mutation(api.admin.setStaffProfile, { year: YEAR, email, roles: ["Staff"], department });
  }
  await admin.mutation(api.admin.addDelegation, { year: YEAR, fromEmail: FIONA, toEmail: COVER });
  return { t, admin };
}

const DAN = "dan@sow.org.au";
const DIRECTOR_ONLY = "Only admins set the Director's stand-in.";

const fullRole = (t: T, email: string | null, year = YEAR) =>
  (email ? asUser(t, email) : t).query(api.admin.financeSettingsRole, { year });
const role = async (t: T, email: string | null) => {
  const { canView, canEdit, canSetDelegations } = await fullRole(t, email);
  return { canView, canEdit, canSetDelegations };
};

describe("finance settings access", () => {
  test("the finance team and the Finance Head's delegate see the settings; the Finance Head and admins change them", async () => {
    const { t } = await setup();
    expect(await role(t, null)).toEqual({ canView: false, canEdit: false, canSetDelegations: false });
    expect(await role(t, SAM)).toEqual({ canView: false, canEdit: false, canSetDelegations: false });
    expect(await role(t, BELLA)).toEqual({ canView: true, canEdit: false, canSetDelegations: false });
    expect(await role(t, FIONA)).toEqual({ canView: true, canEdit: true, canSetDelegations: true });
    expect(await role(t, COVER)).toEqual({ canView: true, canEdit: false, canSetDelegations: false });
    expect(await role(t, ADMIN)).toEqual({ canView: true, canEdit: true, canSetDelegations: true });
  });

  test("only admins and the Finance Head set the Budget Manager and the Director approval amounts", async () => {
    const { t, admin } = await setup();
    const setters = (who: typeof admin, budgetManager: string, amount: number) => [
      () => who.mutation(api.admin.setBudgetManager, { year: YEAR, email: budgetManager }),
      () => who.mutation(api.admin.setDirectorThreshold, { year: YEAR, amount }),
      () => who.mutation(api.admin.setEventDirectorThreshold, { year: YEAR, amount }),
    ];
    const saved = async () => {
      const structure = await admin.query(api.directory.yearStructure, { year: YEAR });
      return [
        structure?.budgetManagerEmail ?? null,
        structure?.directorApprovalThreshold ?? null,
        structure?.eventDirectorApprovalThreshold ?? null,
      ];
    };
    const before = await saved();
    for (const email of [COVER, BELLA, SAM]) {
      for (const set of setters(asUser(t, email), BELLA, 4000)) {
        await expect(set()).rejects.toThrow(/Only admins or the Finance Head/);
      }
    }
    expect(await saved()).toEqual(before);
    for (const set of setters(asUser(t, FIONA), BELLA, 5000)) await set();
    expect(await saved()).toEqual([BELLA, 5000, 5000]);
    for (const set of setters(admin, FIONA, 6000)) await set();
    expect(await saved()).toEqual([FIONA, 6000, 6000]);
  });

  test("only the Finance Head themselves and admins choose who stands in", async () => {
    const { t, admin } = await setup();
    const [fiona, cover] = [asUser(t, FIONA), asUser(t, COVER)];
    const add = (who: typeof admin, fromEmail: string, toEmail: string) =>
      who.mutation(api.admin.addDelegation, { year: YEAR, fromEmail, toEmail });
    await expect(add(cover, BELLA, COVER)).rejects.toThrow(/Only admins or the Finance Head/);
    await expect(add(cover, FIONA, SAM)).rejects.toThrow(/Only admins or the Finance Head/);
    const id = await add(fiona, FIONA, SAM);
    await expect(cover.mutation(api.admin.removeDelegation, { id })).rejects.toThrow(/Only admins or the Finance Head/);
    await fiona.mutation(api.admin.removeDelegation, { id });
    await add(admin, FIONA, SAM);
  });

  test("finance staff can read who's who, delegations and step timing; other staff can't", async () => {
    const { t } = await setup();
    const bella = asUser(t, BELLA);
    expect((await bella.query(api.admin.people, { year: YEAR }))!.map((p) => p.email)).toContain(SAM);
    expect((await bella.query(api.admin.listDelegations, { year: YEAR }))!.map((d) => d.toEmail)).toEqual([
      COVER,
    ]);
    expect(
      (await bella.query(api.admin.financeMembers, { year: YEAR }))!.map((m) => m.email).sort()
    ).toEqual([BELLA, FIONA]);
    expect(await bella.query(api.stepTiming.summary, { year: YEAR })).not.toBeNull();

    const sam = asUser(t, SAM);
    await expect(sam.query(api.admin.people, { year: YEAR })).rejects.toThrow(
      "Only admins and the finance team can view people."
    );
    await expect(sam.query(api.admin.listDelegations, { year: YEAR })).rejects.toThrow(
      "Only admins and the finance team can view delegations."
    );
    expect(await sam.query(api.admin.financeMembers, { year: YEAR })).toBeNull();
    expect(await sam.query(api.stepTiming.summary, { year: YEAR })).toBeNull();
  });

  test("an admin acting as a role sees them only if that role would", async () => {
    const { t, admin } = await setup();
    const actAs = (persona: Persona | null) => admin.mutation(api.actingAs.set, { persona });
    await actAs({ role: "staff", department: "Marketing" });
    expect(await role(t, ADMIN)).toEqual({ canView: false, canEdit: false, canSetDelegations: false });
    await actAs({ role: "head", department: "Compliance" });
    expect(await role(t, ADMIN)).toEqual({ canView: false, canEdit: false, canSetDelegations: false });
    await actAs({ role: "staff", department: "Finance" });
    expect(await role(t, ADMIN)).toEqual({ canView: true, canEdit: true, canSetDelegations: true });
    await actAs({ role: "budgetManager" });
    expect(await role(t, ADMIN)).toEqual({ canView: true, canEdit: true, canSetDelegations: true });
    await actAs({ role: "director" });
    expect(await role(t, ADMIN)).toEqual({ canView: true, canEdit: true, canSetDelegations: true });
    await actAs(null);
    expect(await role(t, ADMIN)).toEqual({ canView: true, canEdit: true, canSetDelegations: true });
    await admin.mutation(api.actingAs.set, { persona: { role: "staff", department: "Finance" } });
    expect(await role(t, BELLA)).toEqual({ canView: true, canEdit: false, canSetDelegations: false });
  });
});


describe("the Director's stand-in", () => {
  const profile = (admin: Awaited<ReturnType<typeof setup>>["admin"], email: string, roles: string[], year = YEAR) =>
    admin.mutation(api.admin.setStaffProfile, { year, email, roles, department: "Marketing" });
  const add = (who: Awaited<ReturnType<typeof setup>>["admin"], fromEmail: string, toEmail: string, year = YEAR) =>
    who.mutation(api.admin.addDelegation, { year, fromEmail, toEmail });

  async function withDirector() {
    const { t, admin } = await setup();
    await profile(admin, DAN, ["Director"]);
    return { t, admin, fiona: asUser(t, FIONA) };
  }

  test("only admins add or remove one; the Finance Head still sets everyone else's", async () => {
    const { t, admin, fiona } = await withDirector();
    await expect(add(fiona, DAN, SAM)).rejects.toThrow(DIRECTOR_ONLY);
    await expect(add(fiona, ` ${DAN.toUpperCase()} `, FIONA)).rejects.toThrow(DIRECTOR_ONLY);
    const id = await add(admin, DAN, SAM);
    await expect(add(fiona, DAN, SAM)).rejects.toThrow(DIRECTOR_ONLY);
    await expect(fiona.mutation(api.admin.removeDelegation, { id })).rejects.toThrow(DIRECTOR_ONLY);
    expect(await t.run((ctx) => ctx.db.get("approverDelegations", id))).not.toBeNull();
    await admin.mutation(api.admin.removeDelegation, { id });

    const other = await add(fiona, BELLA, SAM);
    await fiona.mutation(api.admin.removeDelegation, { id: other });
    // The Director can stand in for someone else.
    await add(fiona, BELLA, DAN);
  });

  test("the Director sets their own, as an admin", async () => {
    const { t } = await withDirector();
    await add(asUser(t, DAN), DAN, SAM);
  });

  test("holds for a Director who has another role too", async () => {
    const { admin, fiona } = await withDirector();
    await admin.mutation(api.admin.upsertDepartment, {
      year: YEAR,
      name: "Marketing",
      division: "Engagement",
      headEmail: DAN,
    });
    await expect(add(fiona, DAN, SAM)).rejects.toThrow(DIRECTOR_ONLY);
  });

  test("a stand-in's own stand-in doesn't cover the Director", async () => {
    const { t, admin, fiona } = await withDirector();
    await add(admin, DAN, SAM);
    await add(fiona, SAM, BELLA);
    const covers = (email: string) => t.run(async (ctx) => (await actAsEmails(ctx, YEAR, email)).has(DAN));
    expect(await covers(SAM)).toBe(true);
    expect(await covers(BELLA)).toBe(false);
  });

  test("next year follows its own Director, or this year's until it has one", async () => {
    const { admin, fiona } = await withDirector();
    const next = YEAR + 1;
    await admin.mutation(api.admin.upsertDivision, { year: next, name: "Governance" });
    await admin.mutation(api.admin.upsertDivision, { year: next, name: "Engagement" });
    await admin.mutation(api.admin.upsertDepartment, { year: next, name: "Marketing", division: "Engagement" });
    await admin.mutation(api.admin.upsertDepartment, {
      year: next,
      name: "Finance",
      division: "Governance",
      headEmail: FIONA,
    });
    for (const email of [DAN, SAM]) await profile(admin, email, ["Staff"], next);
    await expect(add(fiona, DAN, FIONA, next)).rejects.toThrow(DIRECTOR_ONLY);
    await profile(admin, SAM, ["Staff", "Director"], next);
    await expect(add(fiona, SAM, FIONA, next)).rejects.toThrow(DIRECTOR_ONLY);
    await add(fiona, DAN, FIONA, next);
  });

  test("the screen is told who only when the caller changes settings and isn't an admin", async () => {
    const { t } = await withDirector();
    expect((await fullRole(t, FIONA)).adminsSetStandInFor).toBe(DAN);
    for (const email of [null, SAM, BELLA, COVER, ADMIN, DAN]) {
      expect(await fullRole(t, email)).not.toHaveProperty("adminsSetStandInFor");
    }
  });
});

describe("a new Director's existing stand-ins", () => {
  const NEW_DAN = "dan.new@sow.org.au";
  const setProfile = (
    who: Awaited<ReturnType<typeof setup>>["admin"],
    email: string,
    roles: string[],
    standIns?: { keep: boolean; shown: { id: Id<"approverDelegations">; toEmail: string }[] }
  ) => who.mutation(api.admin.setStaffProfile, { year: YEAR, email, roles, department: "Marketing", standIns });
  const add = (who: Awaited<ReturnType<typeof setup>>["admin"], fromEmail: string, toEmail: string) =>
    who.mutation(api.admin.addDelegation, { year: YEAR, fromEmail, toEmail });
  const covers = (t: T, email: string, who: string) =>
    t.run(async (ctx) => {
      const acts = (await actAsEmails(ctx, YEAR, email)).has(who);
      expect((await delegatesForYear(ctx, YEAR, who)).includes(email)).toBe(acts);
      return acts;
    });
  const listed = async (who: Awaited<ReturnType<typeof setup>>["admin"], fromEmail: string) =>
    ((await who.query(api.admin.listDelegations, { year: YEAR })) ?? [])
      .filter((d) => d.fromEmail === fromEmail)
      .map((d) => [d.toEmail, d.awaitingAdmin]);

  async function withStandIn() {
    const { t, admin } = await setup();
    const fiona = asUser(t, FIONA);
    await setProfile(admin, DAN, ["Staff"]);
    const id = await add(fiona, DAN, SAM);
    expect(await covers(t, SAM, DAN)).toBe(true);
    return { t, admin, fiona, id };
  }

  test("not decided yet: they're on hold until an admin confirms them in Finance settings", async () => {
    const { t, admin, fiona, id } = await withStandIn();
    await setProfile(admin, DAN, ["Director"]);
    expect(await covers(t, SAM, DAN)).toBe(false);
    expect((await asUser(t, SAM).query(api.directory.me))?.isDelegate).toBe(false);
    expect(await listed(admin, DAN)).toEqual([[SAM, true]]);

    await expect(add(fiona, DAN, SAM)).rejects.toThrow(DIRECTOR_ONLY);
    await expect(fiona.mutation(api.admin.removeDelegation, { id })).rejects.toThrow(DIRECTOR_ONLY);
    expect(await covers(t, SAM, DAN)).toBe(false);

    await add(admin, DAN, SAM);
    expect(await covers(t, SAM, DAN)).toBe(true);
    expect(await listed(admin, DAN)).toEqual([[SAM, false]]);
  });

  test("confirming one that was removed meanwhile adds nothing, even if another took its place", async () => {
    const { t, admin, id } = await withStandIn();
    await setProfile(admin, DAN, ["Director"]);
    const confirm = (confirming: Id<"approverDelegations">) =>
      admin.mutation(api.admin.addDelegation, { year: YEAR, fromEmail: DAN, toEmail: SAM, confirming });
    await admin.mutation(api.admin.removeDelegation, { id });
    await expect(confirm(id)).rejects.toThrow("nothing to confirm");
    expect(await listed(admin, DAN)).toEqual([]);

    const other = await t.run((ctx) =>
      ctx.db.insert("approverDelegations", { year: YEAR, fromEmail: DAN, toEmail: SAM, awaitingAdmin: true })
    );
    await expect(confirm(id)).rejects.toThrow("on hold again");
    expect(await listed(admin, DAN)).toEqual([[SAM, true]]);
    const confirmed = await confirm(other);
    // A second admin confirming the same hold.
    expect(await confirm(other)).toBe(confirmed);
    expect(await covers(t, SAM, DAN)).toBe(true);
  });

  test("confirmed while setting the Director: they carry on", async () => {
    const { t, admin, id } = await withStandIn();
    await setProfile(admin, DAN, ["Director"], { keep: true, shown: [{ id, toEmail: SAM }] });
    expect(await covers(t, SAM, DAN)).toBe(true);
    expect(await listed(admin, DAN)).toEqual([[SAM, false]]);
  });

  test("cleared while setting the Director: they're gone", async () => {
    const { t, admin, id } = await withStandIn();
    await setProfile(admin, DAN, ["Director"], { keep: false, shown: [{ id, toEmail: SAM }] });
    expect(await covers(t, SAM, DAN)).toBe(false);
    expect(await listed(admin, DAN)).toEqual([]);
  });

  test("the choice only reaches the stand-ins the admin was shown, and only the Director's", async () => {
    const { t, admin, fiona, id } = await withStandIn();
    const other = await add(fiona, BELLA, COVER);
    await add(fiona, DAN, COVER);
    await setProfile(admin, DAN, ["Director"], { keep: true, shown: [{ id, toEmail: SAM }] });
    expect((await listed(admin, DAN)).sort()).toEqual([[COVER, true], [SAM, false]]);
    await setProfile(admin, DAN, ["Director"], {
      keep: false,
      shown: [{ id, toEmail: SAM }, { id: other, toEmail: COVER }],
    });
    expect(await covers(t, SAM, DAN)).toBe(true);
    expect(await covers(t, COVER, BELLA)).toBe(true);
  });

  test("one that is for someone else by the time the admin saves stays on hold", async () => {
    const { t, admin, id } = await withStandIn();
    await t.run((ctx) => ctx.db.patch("approverDelegations", id, { toEmail: COVER }));
    await setProfile(admin, DAN, ["Director"], { keep: true, shown: [{ id, toEmail: SAM }] });
    expect(await listed(admin, DAN)).toEqual([[COVER, true]]);
  });

  test("a stand-in with no profile that year stays on hold", async () => {
    const { admin, id } = await withStandIn();
    await admin.mutation(api.admin.removeStaffProfile, { year: YEAR, email: SAM });
    const saved = await setProfile(admin, DAN, ["Director"], { keep: true, shown: [{ id, toEmail: SAM }] });
    expect(saved.standInsStillOnHold).toEqual([SAM]);
    expect(await listed(admin, DAN)).toEqual([[SAM, true]]);
  });

  test("one that was kept isn't reported as still on hold", async () => {
    const { admin, id } = await withStandIn();
    const saved = await setProfile(admin, DAN, ["Director"], { keep: true, shown: [{ id, toEmail: SAM }] });
    expect(saved.standInsStillOnHold).toEqual([]);
  });

  test.each(["confirmed", "kept"])("a late answer to a hold that was %s doesn't settle the next one", async (how) => {
    const { t, admin, id } = await withStandIn();
    const shown = [{ id, toEmail: SAM }];
    if (how === "kept") await setProfile(admin, DAN, ["Director"], { keep: true, shown });
    else {
      await setProfile(admin, DAN, ["Director"]);
      await admin.mutation(api.admin.addDelegation, { year: YEAR, fromEmail: DAN, toEmail: SAM, confirming: id });
    }
    expect(await covers(t, SAM, DAN)).toBe(true);
    await setProfile(admin, DAN, ["Staff"]);
    await setProfile(admin, DAN, ["Director"]);

    await expect(
      admin.mutation(api.admin.addDelegation, { year: YEAR, fromEmail: DAN, toEmail: SAM, confirming: id })
    ).rejects.toThrow("on hold again");
    for (const keep of [true, false]) {
      await setProfile(admin, DAN, ["Director"], { keep, shown });
      expect(await listed(admin, DAN)).toEqual([[SAM, true]]);
    }
  });

  test("a removal asked about one hold leaves the next one alone", async () => {
    const { admin, id } = await withStandIn();
    await setProfile(admin, DAN, ["Director"]);
    await admin.mutation(api.admin.addDelegation, { year: YEAR, fromEmail: DAN, toEmail: SAM, confirming: id });
    await setProfile(admin, DAN, ["Staff"]);
    await setProfile(admin, DAN, ["Director"]);
    await expect(admin.mutation(api.admin.removeDelegation, { id })).rejects.toThrow("nothing was removed");
    expect(await listed(admin, DAN)).toEqual([[SAM, true]]);
  });

  test("a removal asked about one that was removed and added again leaves the new one alone", async () => {
    const { t, admin, fiona, id } = await withStandIn();
    await admin.mutation(api.admin.removeDelegation, { id });
    await add(fiona, DAN, SAM);
    await expect(admin.mutation(api.admin.removeDelegation, { id })).rejects.toThrow("nothing was removed");
    expect(await covers(t, SAM, DAN)).toBe(true);
  });

  test("removing one that came off hold meanwhile says nothing was removed", async () => {
    const { t, admin, id } = await withStandIn();
    await setProfile(admin, DAN, ["Director"]);
    await setProfile(admin, DAN, ["Staff"]);
    await expect(admin.mutation(api.admin.removeDelegation, { id })).rejects.toThrow("nothing was removed");
    expect(await covers(t, SAM, DAN)).toBe(true);
  });

  test("a late answer from an earlier time as Director doesn't settle the next one", async () => {
    const { t, admin, id } = await withStandIn();
    await setProfile(admin, DAN, ["Director"]);
    await setProfile(admin, DAN, ["Staff"]);
    await setProfile(admin, DAN, ["Director"]);
    await expect(
      admin.mutation(api.admin.addDelegation, { year: YEAR, fromEmail: DAN, toEmail: SAM, confirming: id })
    ).rejects.toThrow("on hold again");
    expect(await covers(t, SAM, DAN)).toBe(false);
  });

  test("no stand-ins: nothing to decide, and other people's carry on", async () => {
    const { t, admin } = await setup();
    await setProfile(admin, DAN, ["Director"]);
    expect(await listed(admin, DAN)).toEqual([]);
    expect(await covers(t, COVER, FIONA)).toBe(true);
    await add(admin, DAN, SAM);
    expect(await covers(t, SAM, DAN)).toBe(true);
  });

  test("the Director unchanged: saving them again leaves their stand-ins alone", async () => {
    const { t, admin } = await setup();
    await setProfile(admin, DAN, ["Director"]);
    await add(admin, DAN, SAM);
    await setProfile(admin, DAN, ["Director", "Staff"]);
    expect(await covers(t, SAM, DAN)).toBe(true);
    // A year from before the Director was kept in its settings.
    await t.run(async (ctx) => {
      const settings = await ctx.db.query("yearSettings").withIndex("by_year", (q) => q.eq("year", YEAR)).first();
      if (!settings) throw new Error("No year settings");
      await ctx.db.patch("yearSettings", settings._id, { directorEmail: undefined });
    });
    await setProfile(admin, DAN, ["Director", "Staff"]);
    expect(await covers(t, SAM, DAN)).toBe(true);
  });

  test("someone who stops being Director has their stand-ins back; being set again asks again", async () => {
    const { t, admin } = await withStandIn();
    await setProfile(admin, DAN, ["Director"]);
    await setProfile(admin, DAN, ["Staff"]);
    expect(await covers(t, SAM, DAN)).toBe(true);
    await setProfile(admin, DAN, ["Director"]);
    expect(await covers(t, SAM, DAN)).toBe(false);
    await admin.mutation(api.admin.removeStaffProfile, { year: YEAR, email: DAN });
    expect(await listed(admin, DAN)).toEqual([[SAM, false]]);
  });

  test("copying a year onto one asks about the Director it brings, once", async () => {
    const { t, admin } = await withStandIn();
    const next = YEAR + 1;
    await setProfile(admin, DAN, ["Director"]);
    await t.run((ctx) => ctx.db.insert("approverDelegations", { year: next, fromEmail: DAN, toEmail: SAM }));
    const copy = () => t.mutation(internal.admin.copyYear, { from: YEAR, to: next, force: true });
    const acts = () => t.run(async (ctx) => (await actAsEmails(ctx, next, SAM)).has(DAN));
    await copy();
    expect(await acts()).toBe(false);
    await admin.mutation(api.admin.addDelegation, { year: next, fromEmail: DAN, toEmail: SAM });
    await copy();
    expect(await acts()).toBe(true);
  });

  // linkUserProfiles moves an old address's rows to the one they sign in with.
  const linkNewAddress = (t: T) =>
    t.run(async (ctx) => {
      for (const email of [DAN, NEW_DAN]) {
        const rows = await ctx.db
          .query("staffProfiles")
          .withIndex("by_email_and_year", (q) => q.eq("email", email))
          .take(10);
        for (const row of rows) await ctx.db.patch("staffProfiles", row._id, { importId: "uid-dan" });
      }
      const userId = await ctx.db.insert("users", { email: NEW_DAN });
      await linkUserProfiles(ctx, userId);
    });

  test("a Director's new address keeps the confirmed ones and holds what the new address had", async () => {
    const { t, admin } = await setup();
    const fiona = asUser(t, FIONA);
    await setProfile(admin, DAN, ["Director"]);
    await setProfile(admin, NEW_DAN, ["Staff"]);
    await add(admin, DAN, SAM);
    await add(fiona, NEW_DAN, SAM);
    await add(fiona, NEW_DAN, COVER);
    await linkNewAddress(t);
    expect((await listed(admin, NEW_DAN)).sort()).toEqual([[COVER, true], [SAM, false]]);
  });

  test("an old address's stand-ins wait when the person is Director under the new one", async () => {
    const { t, admin, fiona } = await withStandIn();
    await setProfile(admin, NEW_DAN, ["Director"]);
    await add(admin, NEW_DAN, COVER);
    await add(fiona, DAN, COVER);
    await linkNewAddress(t);
    expect((await listed(admin, NEW_DAN)).sort()).toEqual([[COVER, false], [SAM, true]]);
  });

  test.each([undefined, "no settings"])(
    "the old address's stand-ins wait when only the new one's profile says Director (%s)",
    async (noSettings) => {
      const { t, admin } = await withStandIn();
      await setProfile(admin, NEW_DAN, ["Director"]);
      await add(admin, NEW_DAN, COVER);
      await t.run(async (ctx) => {
        for (const row of await ctx.db.query("yearSettings").take(10)) {
          if (noSettings) await ctx.db.delete("yearSettings", row._id);
          else await ctx.db.patch("yearSettings", row._id, { directorEmail: undefined });
        }
      });
      await linkNewAddress(t);
      expect((await listed(admin, NEW_DAN)).sort()).toEqual([[COVER, false], [SAM, true]]);
      expect(await covers(t, SAM, NEW_DAN)).toBe(false);
    }
  );
});

test("next year's Finance Head changes that year's settings before they're on staff this year", async () => {
  const { t, admin } = await setup();
  const next = YEAR + 1;
  const NINA = "nina@sow.org.au";
  await admin.mutation(api.admin.upsertDivision, { year: next, name: "Governance" });
  await admin.mutation(api.admin.upsertDepartment, {
    year: next,
    name: "Finance",
    division: "Governance",
    headEmail: NINA,
  });
  expect(await fullRole(t, NINA, next)).toMatchObject({ canView: true, canEdit: true });
  expect(await fullRole(t, NINA)).toMatchObject({ canView: false, canEdit: false });
  const nina = asUser(t, NINA);
  await nina.mutation(api.admin.setDirectorThreshold, { year: next, amount: 7000 });
  await t.run(async (ctx) => {
    for (const settings of await ctx.db.query("yearSettings").take(10)) {
      await ctx.db.patch("yearSettings", settings._id, { praiseManagerEmails: [NINA] });
    }
  });
  const structure = await nina.query(api.directory.yearStructure, { year: next });
  expect(structure?.directorApprovalThreshold).toBe(7000);
  expect(structure?.praiseManagerEmails).toEqual([]);
  expect(structure?.departments.map((d) => d.headEmail)).toEqual([null]);
  await t.run((ctx) => ctx.db.insert("directoryUsers", { email: "elsewhere@sow.org.au", name: "Not that year" }));
  const profiles = await t.run((ctx) =>
    ctx.db
      .query("staffProfiles")
      .withIndex("by_year", (q) => q.eq("year", next))
      .take(100)
  );
  expect((await nina.query(api.admin.people, { year: next }))?.map((p) => p.email).sort()).toEqual(
    profiles.map((p) => p.email).sort()
  );
  expect(await nina.query(api.stepTiming.summary, { year: next })).not.toBeNull();
  expect(await nina.query(api.stepTiming.summary, { year: YEAR })).toBeNull();
  await expect(nina.mutation(api.admin.setDirectorThreshold, { year: YEAR, amount: 7000 })).rejects.toThrow(
    /Only admins or the Finance Head/
  );
});

test("finance settings need a staff profile", async () => {
  const { t } = await setup();
  const past = YEAR - 3;
  const NO_PROFILE = "noprofile@sow.org.au";
  await t.run((ctx) =>
    ctx.db.insert("departments", { year: past, name: "Finance", division: "Governance", headEmail: NO_PROFILE })
  );
  const caller = asUser(t, NO_PROFILE);
  expect(await fullRole(t, NO_PROFILE, past)).toEqual({ canView: false, canEdit: false, canSetDelegations: false });
  await expect(caller.query(api.admin.people, { year: past })).rejects.toThrow(/Only admins and the finance team/);
  await expect(caller.query(api.admin.listDelegations, { year: past })).rejects.toThrow(/Only admins and the finance team/);
  expect(await caller.query(api.admin.financeMembers, { year: past })).toBeNull();
});
