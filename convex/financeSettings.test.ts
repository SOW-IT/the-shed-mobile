import { describe, expect, test } from "vitest";
import type { Persona } from "../shared/actingAs";
import { api } from "./_generated/api";
import { actAsEmails } from "./model";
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
