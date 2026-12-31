import { ConvexError } from "convex/values";
import type { Teams } from "../shared/teams";
import { teamsFor } from "./teamJobs";
import {
  assignmentsOf,
  departmentsOf,
  DIRECTOR,
  roleNeedsUniversity,
  rolesOfLike,
  type RoleTitles,
  incomingStaffYear as incomingStaffYearForDate,
  staffYearForDate,
} from "../shared/flow";
import { accountName } from "../shared/names";
import { staffEmailCandidates } from "../shared/rollcallImport";
import { Doc, Id } from "./_generated/dataModel";
import { MutationCtx, QueryCtx } from "./_generated/server";
import { env } from "./environment";
import { yearsNow } from "./staffYear";

export type Ctx = QueryCtx | MutationCtx;

export const DELEGATION_QUERY_LIMIT = 500;

export const currentStaffYear = () => staffYearForDate(new Date());
export const nextStaffYear = () => currentStaffYear() + 1;
export const incomingStaffYear = () => incomingStaffYearForDate(new Date());

export const assertManagedYear = (year: number) => {
  if (year !== currentStaffYear() && year !== nextStaffYear()) {
    throw new ConvexError(
      `You can only manage ${currentStaffYear()} and ${nextStaffYear()}.`
    );
  }
};

export const nightlyJobsPaused = (): boolean => env("NIGHTLY_JOBS_PAUSED") === "true";

export const allowedDomain = () =>
  env("AUTH_ALLOWED_DOMAIN") ?? "sow.org.au";

export const isOrgEmail = (email: string | null | undefined): boolean =>
  !!email && email.toLowerCase().endsWith(`@${allowedDomain()}`);

/** How many accounts have an email, counted up to 2. */
export const accountsWith = async (ctx: Ctx, email: string): Promise<number> =>
  (
    await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .take(2)
  ).length;

export const userByEmail = (ctx: Ctx, email: string) =>
  ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", email))
    .first();

export const directoryUserByEmail = (ctx: Ctx, email: string) =>
  ctx.db
    .query("directoryUsers")
    .withIndex("by_email", (q) => q.eq("email", email))
    .first();

/** Whether anyone is signed in, with or without an email on their account. */
export const isSignedIn = async (ctx: Ctx): Promise<boolean> => (await ctx.auth.getUserIdentity()) !== null;

export async function optionalUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const userId = ctx.db.normalizeId("users", identity.subject.split("|")[0]);
  return userId ? await ctx.db.get("users", userId) : null;
}

export async function optionalEmail(ctx: Ctx): Promise<string | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const [rawUserId] = identity.subject.split("|");
  const userId = ctx.db.normalizeId("users", rawUserId);
  if (userId) {
    const user = await ctx.db.get("users", userId);
    if (user?.email) return user.email.toLowerCase();
  }
  return identity.email?.toLowerCase() ?? null;
}

export async function requireEmail(ctx: Ctx): Promise<string> {
  const email = await optionalEmail(ctx);
  if (!email) {
    throw new ConvexError("Please sign in to do this.");
  }
  return email;
}

export async function profileForCurrentYear(
  ctx: Ctx,
  email: string
): Promise<CallerContext | null> {
  const { staffYear: year, calendarYear } = await yearsNow(ctx);
  const profile = await getProfile(ctx, email, year);
  if (profile) return { email, year, profile };
  // Last year's profile counts until 31 December: only from October to then is the staff year ahead of the calendar's.
  if (calendarYear >= year) return null;
  const previous = await getProfile(ctx, email, year - 1);
  if (!previous) return null;
  return { email, year, profile: previous };
}

export async function optionalProfile(ctx: Ctx): Promise<CallerContext | null> {
  const email = await optionalEmail(ctx);
  if (!email) return null;
  return await profileForCurrentYear(ctx, email);
}

export async function getProfile(
  ctx: Ctx,
  email: string,
  year: number
): Promise<Doc<"staffProfiles"> | null> {
  return await ctx.db
    .query("staffProfiles")
    .withIndex("by_email_and_year", (q) => q.eq("email", email).eq("year", year))
    .first();
}

const UNNAMED_STAFF = "SOW staff";

/** A staff member's name for someone without a staff profile, who isn't shown emails. */
export const nameWithoutEmail = (name: string | null | undefined): string =>
  name && !name.includes("@") ? name : UNNAMED_STAFF;

/**
 * What stands in for a staff member's email for someone without a staff profile: the id of their account,
 * else of their directory record, else of their first staff profile. It is the same in every year, and
 * the first two outlast any one year's profile. `profile.get` opens it like an email (emailOfLinkId).
 */
export async function staffLinkId(
  ctx: Ctx,
  email: string
): Promise<Id<"users"> | Id<"directoryUsers"> | Id<"staffProfiles"> | null> {
  const user = await userByEmail(ctx, email);
  if (user) return user._id;
  const dirUser = await directoryUserByEmail(ctx, email);
  if (dirUser) return dirUser._id;
  const profile = await ctx.db
    .query("staffProfiles")
    .withIndex("by_email_and_year", (q) => q.eq("email", email))
    .first();
  return profile?._id ?? null;
}

/** The email behind a staffLinkId. */
export async function emailOfLinkId(ctx: Ctx, link: string): Promise<string | null> {
  for (const table of ["users", "directoryUsers", "staffProfiles"] as const) {
    const id = ctx.db.normalizeId(table, link);
    const email = id && (await ctx.db.get(table, id))?.email;
    if (email) return email;
  }
  return null;
}

export async function findMemberByEmail(
  ctx: Ctx,
  email: string | undefined
): Promise<Doc<"attendanceMembers"> | null> {
  for (const candidate of staffEmailCandidates(email)) {
    const profiles = await ctx.db
      .query("staffProfiles")
      .withIndex("by_email_and_year", (q) => q.eq("email", candidate))
      .order("desc")
      .take(50);
    for (const profile of profiles) {
      const member = profile.memberId ? await ctx.db.get("attendanceMembers", profile.memberId) : null;
      if (member) return member;
    }
  }
  for (const candidate of staffEmailCandidates(email)) {
    const byEmail = await ctx.db
      .query("attendanceMembers")
      .withIndex("by_email", (q) => q.eq("email", candidate))
      .first();
    if (byEmail) return byEmail;
  }
  return null;
}

export async function resolveName(
  ctx: Ctx,
  email: string,
  year: number
): Promise<string | null> {
  const candidates = staffEmailCandidates(email);
  for (const candidate of candidates) {
    const profile = await getProfile(ctx, candidate, year);
    if (profile?.name) return profile.name;
  }
  for (const candidate of candidates.length > 0 ? candidates : [email]) {
    const dirUser = await directoryUserByEmail(ctx, candidate);
    if (dirUser?.name) return dirUser.name;
  }
  return null;
}

export async function displayName(
  ctx: Ctx,
  email: string,
  year: number
): Promise<string> {
  return (await resolveName(ctx, email, year)) ?? email;
}

export const nameFor = async (ctx: Ctx, email: string): Promise<string> => {
  const resolved = await resolveName(ctx, email, currentStaffYear());
  if (resolved) return resolved;
  const user = await userByEmail(ctx, email);
  return accountName(user?.name, email);
};

export const nameOf = (ctx: Ctx, email: string | undefined, year = currentStaffYear()) =>
  email ? displayName(ctx, email, year) : Promise.resolve(null);

const COMMENT_MAX = 2000;

export const commentBody = (raw: string): string => {
  const body = raw.trim();
  if (!body) throw new ConvexError("Write a comment first.");
  // body.length counts UTF-16 units (an emoji can be two), so the error names no number.
  if (body.length > COMMENT_MAX) throw new ConvexError("That comment is too long. Shorten it and send it again.");
  return body;
};

export const memoAsync = <A extends unknown[], V>(load: (...args: A) => Promise<V>) => {
  const cache = new Map<string, Promise<V>>();
  return (...args: A): Promise<V> => {
    const key = JSON.stringify(args);
    let cached = cache.get(key);
    if (!cached) {
      cached = load(...args);
      cache.set(key, cached);
    }
    return cached;
  };
};

export async function commentRows<
  T extends { _id: string; authorEmail: string; body: string; postedAt: number },
>(ctx: Ctx, comments: T[], year: number, callerEmail: string) {
  const cachedName = memoAsync((email: string) => displayName(ctx, email, year));
  return await Promise.all(
    comments.map(async (comment) => {
      const name = cachedName(comment.authorEmail);
      return {
        id: comment._id,
        authorEmail: comment.authorEmail,
        authorName: await name,
        body: comment.body,
        at: comment.postedAt,
        isMine: comment.authorEmail === callerEmail,
      };
    })
  );
}

export interface CallerContext {
  email: string;
  year: number;
  profile: Doc<"staffProfiles">;
}

export async function requireProfile(ctx: Ctx): Promise<CallerContext> {
  const email = await requireEmail(ctx);
  const caller = await profileForCurrentYear(ctx, email);
  if (!caller) {
    const year = currentStaffYear();
    throw new ConvexError(
      `${email} doesn't have a role or department for ${year} yet. Ask an admin to set you up.`
    );
  }
  return caller;
}

export const rolesOf = (profile: Doc<"staffProfiles">): string[] =>
  rolesOfLike(profile);

export async function isAdminProfile(
  ctx: Ctx,
  profile: Doc<"staffProfiles">
): Promise<boolean> {
  if (isFixedAdminIn(await teamsFor(ctx, profile.year), profile)) return true;
  if (profile.year !== (await yearsNow(ctx)).staffYear) return false;
  return (await chosenAdmin(ctx, profile.email)) !== null;
}

export const isFixedAdminIn = (teams: Teams, profile: Doc<"staffProfiles">): boolean =>
  rolesOf(profile).includes(DIRECTOR) || departmentsOf(profile).includes(teams.admin);

export const chosenAdmin = (ctx: Ctx, email: string) =>
  ctx.db
    .query("admins")
    .withIndex("by_email", (q) => q.eq("email", email.trim().toLowerCase()))
    .unique();

export async function requireAdmin(ctx: Ctx): Promise<CallerContext> {
  const caller = await requireProfile(ctx);
  if (!(await isAdminProfile(ctx, caller.profile))) {
    const { admin } = await teamsFor(ctx, caller.profile.year);
    throw new ConvexError(
      `Only admins can do this: the Director, ${admin}, and the people they've made admins.`
    );
  }
  return caller;
}

export const leadsACampus = (profile: Doc<"staffProfiles">): boolean =>
  assignmentsOf(profile).some(
    (assignment) =>
      assignment.university !== undefined && roleNeedsUniversity(assignment.role)
  );

export async function isAttendanceManagerProfile(
  ctx: Ctx,
  profile: Doc<"staffProfiles">
): Promise<boolean> {
  return (await isAdminProfile(ctx, profile)) || leadsACampus(profile);
}

export async function requireAttendanceManager(ctx: Ctx): Promise<CallerContext> {
  const caller = await requireProfile(ctx);
  if (!(await isAttendanceManagerProfile(ctx, caller.profile))) {
    throw new ConvexError("Only admins or campus leaders can manage attendance settings.");
  }
  return caller;
}

export async function staffProfilesForEmail(
  ctx: Ctx,
  email: string
): Promise<Doc<"staffProfiles">[]> {
  const byId = new Map<string, Doc<"staffProfiles">>();
  for (const candidate of staffEmailCandidates(email)) {
    const rows = await ctx.db
      .query("staffProfiles")
      .withIndex("by_email_and_year", (q) => q.eq("email", candidate))
      .take(50);
    for (const row of rows) byId.set(row._id, row);
  }
  return [...byId.values()].sort((a, b) => b.year - a.year);
}

export async function findProfileForYear(
  ctx: Ctx,
  email: string,
  year: number
): Promise<Doc<"staffProfiles"> | null> {
  for (const candidate of staffEmailCandidates(email)) {
    const profile = await getProfile(ctx, candidate, year);
    if (profile) return profile;
  }
  return null;
}

export async function resolveStaffIdentity(
  ctx: MutationCtx,
  email: string
): Promise<{
  importId?: string;
  name?: string;
  userId?: Id<"users">;
}> {
  const profiles = await staffProfilesForEmail(ctx, email);
  const candidates = staffEmailCandidates(email);

  let user: Doc<"users"> | null = null;
  for (const candidate of candidates) {
    user = await userByEmail(ctx, candidate);
    if (user) break;
  }

  const importId =
    profiles.find((p) => p.importId !== undefined)?.importId ??
    user?._id ??
    profiles[0]?._id;
  if (importId) {
    for (const profile of profiles) {
      if (profile.importId === undefined) {
        await ctx.db.patch("staffProfiles", profile._id, { importId });
      }
    }
  }

  let name = profiles.find((p) => p.name)?.name;
  if (!name) {
    for (const candidate of candidates) {
      const dirUser = await directoryUserByEmail(ctx, candidate);
      if (dirUser?.name) {
        name = dirUser.name;
        break;
      }
    }
  }
  if (!name && user?.name?.trim() && !user.name.includes("@")) name = user.name.trim();

  const userId = profiles.find((p) => p.userId !== undefined)?.userId ?? user?._id;

  return { importId, name, userId };
}

export const roleTitlesFrom = (rows: readonly Doc<"roles">[]): RoleTitles =>
  Object.fromEntries(rows.flatMap((r) => (r.standsFor ? [[r.standsFor, r.name]] : [])));

export const assignableRoleRows = (rows: readonly Doc<"roles">[]): Doc<"roles">[] =>
  rows.filter((r) => r.standsFor === undefined);

// Only rows with a standsFor are titles, so read just those: any string sorts after a missing field.
export async function roleTitlesForYear(ctx: Ctx, year: number): Promise<RoleTitles> {
  const rows = await ctx.db
    .query("roles")
    .withIndex("by_year_and_standsFor", (q) => q.eq("year", year).gte("standsFor", ""))
    .take(500);
  return roleTitlesFrom(rows);
}

export async function getDepartment(
  ctx: Ctx,
  year: number,
  name: string
): Promise<Doc<"departments"> | null> {
  return await ctx.db
    .query("departments")
    .withIndex("by_year_and_name", (q) => q.eq("year", year).eq("name", name))
    .first();
}

export async function getDivision(
  ctx: Ctx,
  year: number,
  name: string
): Promise<Doc<"divisions"> | null> {
  return await ctx.db
    .query("divisions")
    .withIndex("by_year_and_name", (q) => q.eq("year", year).eq("name", name))
    .unique();
}

export async function divisionsHeadedBy(
  ctx: Ctx,
  year: number,
  email: string
): Promise<Doc<"divisions">[]> {
  const divisions = await ctx.db
    .query("divisions")
    .withIndex("by_year_and_name", (q) => q.eq("year", year))
    .take(200);
  return divisions.filter((d) => d.headEmail === email);
}

export async function getYearSettings(
  ctx: Ctx,
  year: number
): Promise<Doc<"yearSettings"> | null> {
  return await ctx.db
    .query("yearSettings")
    .withIndex("by_year", (q) => q.eq("year", year))
    .first();
}

export async function delegatorsForYear(
  ctx: Ctx,
  year: number,
  email: string
): Promise<string[]> {
  const rows = await ctx.db
    .query("approverDelegations")
    .withIndex("by_year_and_to", (q) => q.eq("year", year).eq("toEmail", email))
    .take(DELEGATION_QUERY_LIMIT);
  return rows.filter((r) => !r.awaitingAdmin).map((r) => r.fromEmail);
}

export async function delegatesForYear(
  ctx: Ctx,
  year: number,
  fromEmail: string
): Promise<string[]> {
  const rows = await ctx.db
    .query("approverDelegations")
    .withIndex("by_year_and_from", (q) =>
      q.eq("year", year).eq("fromEmail", fromEmail)
    )
    .take(DELEGATION_QUERY_LIMIT);
  return rows.filter((r) => !r.awaitingAdmin).map((r) => r.toEmail);
}

export async function withDelegatesForYear(
  ctx: Ctx,
  year: number,
  email: string | undefined
): Promise<string[]> {
  if (!email) return [];
  return [...new Set([email, ...(await delegatesForYear(ctx, year, email))])];
}

export async function actAsEmails(
  ctx: Ctx,
  year: number,
  email: string
): Promise<Set<string>> {
  return new Set([email, ...(await delegatorsForYear(ctx, year, email))]);
}

export interface Approvers {
  financeDepartment: string;
  hodEmail?: string;
  budgetManagerEmail?: string;
  financeHeadEmail?: string;
  directorEmail?: string;
}

/**
 * Every way off hold goes through here. The row is replaced, so its id was on hold at most once and a late answer
 * to that hold can't settle the next one.
 */
export async function takeStandInOffHold(
  ctx: MutationCtx,
  { _id, year, fromEmail, toEmail }: Doc<"approverDelegations">
): Promise<Id<"approverDelegations">> {
  await ctx.db.delete("approverDelegations", _id);
  return await ctx.db.insert("approverDelegations", { year, fromEmail, toEmail });
}

/** Puts someone's stand-ins for a year on hold until an admin confirms them, or takes them off hold. */
export async function setStandInsOnHold(
  ctx: MutationCtx,
  year: number,
  email: string,
  onHold: boolean
): Promise<void> {
  for await (const row of ctx.db
    .query("approverDelegations")
    .withIndex("by_year_and_from", (q) => q.eq("year", year).eq("fromEmail", email))) {
    if (!!row.awaitingAdmin === onHold) continue;
    if (onHold) await ctx.db.patch("approverDelegations", row._id, { awaitingAdmin: true });
    else await takeStandInOffHold(ctx, row);
  }
}

/** Every change of a year's Director goes through here: the new one's existing stand-ins wait for an admin. */
export async function changeDirector(
  ctx: MutationCtx,
  year: number,
  before: string | undefined,
  after: string | undefined
): Promise<Id<"yearSettings">> {
  if ((before ?? "") !== (after ?? "")) {
    if (before) await setStandInsOnHold(ctx, year, before, false);
    if (after) await setStandInsOnHold(ctx, year, after, true);
  }
  return await setCachedDirectorEmail(ctx, year, after ?? "");
}

async function setCachedDirectorEmail(ctx: MutationCtx, year: number, value: string): Promise<Id<"yearSettings">> {
  const settings = await getYearSettings(ctx, year);
  if (settings) {
    if (settings.directorEmail !== value) {
      await ctx.db.patch("yearSettings", settings._id, { directorEmail: value });
    }
    return settings._id;
  }
  return await ctx.db.insert("yearSettings", { year, directorEmail: value });
}

export async function financeApprovers(ctx: Ctx, year: number): Promise<Approvers> {
  return await getApprovers(ctx, year, (await teamsFor(ctx, year)).finance);
}

export type ApproverYear = {
  financeDepartment: string;
  financeHeadEmail?: string;
  budgetManagerEmail?: string;
  directorEmail?: string;
};

export async function approverYear(ctx: Ctx, year: number): Promise<ApproverYear> {
  const financeDepartment = (await teamsFor(ctx, year)).finance;
  const finance = await getDepartment(ctx, year, financeDepartment);
  const settings = await getYearSettings(ctx, year);
  let directorEmail: string | undefined;
  if (settings?.directorEmail !== undefined) {
    directorEmail =
      settings.directorEmail === "" ? undefined : settings.directorEmail;
  } else {
    for await (const profile of ctx.db
      .query("staffProfiles")
      .withIndex("by_year", (q) => q.eq("year", year))) {
      if (rolesOf(profile).includes(DIRECTOR)) {
        directorEmail = profile.email;
        break;
      }
    }
  }
  return {
    financeDepartment,
    financeHeadEmail: finance?.headEmail,
    budgetManagerEmail: settings?.budgetManagerEmail,
    directorEmail,
  };
}

export async function approversIn(
  ctx: Ctx,
  year: number,
  departmentName: string,
  yearApprovers: ApproverYear
): Promise<Approvers> {
  const department = await getDepartment(ctx, year, departmentName);
  return {
    financeDepartment: yearApprovers.financeDepartment,
    hodEmail: department?.headEmail,
    budgetManagerEmail: yearApprovers.budgetManagerEmail,
    financeHeadEmail: yearApprovers.financeHeadEmail,
    directorEmail: yearApprovers.directorEmail,
  };
}

export async function getApprovers(
  ctx: Ctx,
  year: number,
  departmentName: string
): Promise<Approvers> {
  return await approversIn(ctx, year, departmentName, await approverYear(ctx, year));
}

export async function departmentsHeadedBy(
  ctx: Ctx,
  year: number,
  email: string
): Promise<Doc<"departments">[]> {
  const departments = await ctx.db
    .query("departments")
    .withIndex("by_year_and_headEmail", (q) => q.eq("year", year).eq("headEmail", email))
    .take(200);
  return departments.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
