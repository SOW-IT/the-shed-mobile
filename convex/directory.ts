import { v } from "convex/values";
import {
  lensIsCampusLeader,
  personaApproves,
  personaHeads,
  personaInDepartment,
  personaIsBudgetManager,
  personaIsCampusLeader,
  personaIsDirector,
  seesThrough,
} from "../shared/actingAs";
import {
  assignmentsOf,
  departmentsOf,
  DIRECTOR,
  divisionsOf,
  HEAD_OF_DIVISION,
  isMemberOfDepartment,
  roleNeedsUniversity,
  roleTitle,
} from "../shared/flow";
import type { Doc } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import {
  actingAsView,
  lensFor,
  personaIsAdmin,
  viewsAsAdmin,
} from "./actingAs";
import {
  assignableRoleRows,
  currentStaffYear,
  delegatorsForYear,
  departmentsHeadedBy,
  getApprovers,
  getProfile,
  isAdminProfile,
  leadsACampus,
  isSignedIn,
  nameWithoutEmail,
  nextStaffYear,
  optionalEmail,
  optionalProfile,
  optionalUser,
  rolesOf,
  roleTitlesForYear,
  roleTitlesFrom,
  staffLinkId,
} from "./model";
import { canEditFinanceSettings } from "./admin";
import { publicStaffYear, yearsNow } from "./staffYear";
import { photoUrl } from "./photo";
import { teamsFor } from "./teamJobs";

export const me = query({
  args: {},
  handler: async (ctx) => {
    const { staffYear } = await yearsNow(ctx);
    const caller = await optionalProfile(ctx);
    const email = caller?.email ?? (await optionalEmail(ctx));
    if (!email) {
      const user = await optionalUser(ctx);
      if (!user) return null;
      const photo = await photoUrl(ctx, user, null);
      return {
        email: "",
        year: staffYear,
        name: user.name ?? null,
        photo,
        profile: null,
      };
    }
    const year = caller?.year ?? staffYear;
    const settings = await ctx.db
      .query("yearSettings")
      .withIndex("by_year", (q) => q.eq("year", year))
      .first();

    const isPraiseManager =
      caller?.profile.year === staffYear &&
      (settings?.praiseManagerEmails ?? []).some(
        (managerEmail) => managerEmail.toLowerCase() === email.toLowerCase(),
      );
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .first();
    const profile = caller?.profile ?? null;
    const dirUser = await ctx.db
      .query("directoryUsers")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    const photo = await photoUrl(ctx, user, dirUser);
    const name = user?.name ?? dirUser?.name ?? profile?.name ?? null;
    if (!profile) {
      return {
        email,
        year,
        name,
        photo,
        profile: null,
        isPraiseManager: false,
        canManagePraiseList: false,
        songsSkipReview: false,
      };
    }
    const approvers = await getApprovers(
      ctx,
      year,
      departmentsOf(profile)[0] ?? divisionsOf(profile)[0] ?? "",
    );
    const headedDepartments = (await departmentsHeadedBy(ctx, year, email)).map(
      (d) => d.name,
    );
    const [delegatedTo, prevDelegatedTo] = await Promise.all([
      delegatorsForYear(ctx, year, email),
      delegatorsForYear(ctx, year - 1, email),
    ]);
    const isDelegate = delegatedTo.length > 0 || prevDelegatedTo.length > 0;
    const mentorship = await ctx.db
      .query("mentorships")
      .withIndex("by_mentorEmail_and_year", (q) =>
        q.eq("mentorEmail", email).eq("year", staffYear),
      )
      .first();
    const isAdmin = await isAdminProfile(ctx, profile);
    const teams = await teamsFor(ctx, year);
    const lens = await lensFor(ctx, { email, year, profile }, isAdmin);
    const persona = lens.kind === "as" ? lens.persona : null;
    const roleTitles = await roleTitlesForYear(ctx, year);
    const isFinanceHead = approvers.financeHeadEmail === email;
    const isRealCampusLeader = assignmentsOf(profile).some((a) =>
      roleNeedsUniversity(a.role),
    );
    const isApprover =
      headedDepartments.some((d) => d !== teams.finance) ||
      approvers.budgetManagerEmail === email ||
      isFinanceHead ||
      rolesOf(profile).includes(DIRECTOR) ||
      isDelegate;
    return {
      email,
      year,
      name,
      photo,
      profile: {
        roles: rolesOf(profile),
        assignments: assignmentsOf(profile),
        department: departmentsOf(profile)[0] ?? null,
        division: divisionsOf(profile)[0] ?? null,
        departments: departmentsOf(profile),
        divisions: divisionsOf(profile),
      },
      // The Praise List's review tab follows the role being previewed; the
      // buttons need a real Praise Manager as well, as the mutations check.
      isPraiseManager: await seesThrough(
        lens,
        () => isPraiseManager,
        (p) => p.role === "praiseManager",
      ),
      canManagePraiseList:
        isPraiseManager && (persona === null || persona.role === "praiseManager"),
      songsSkipReview: isPraiseManager,
      isAdmin: persona ? personaIsAdmin(persona, teams) : isAdmin,
      isFinance: await seesThrough(
        lens,
        () => isMemberOfDepartment(profile, teams.finance),
        (p) => personaInDepartment(p, teams.finance, teams),
      ),
      isDirector: persona
        ? personaIsDirector(persona)
        : rolesOf(profile).includes(DIRECTOR),
      isBudgetManager: persona
        ? personaIsBudgetManager(persona)
        : approvers.budgetManagerEmail === email,
      isFinanceHead: persona
        ? personaHeads(persona, teams.finance)
        : isFinanceHead,
      teams,
      headedDepartments: persona
        ? persona.role === "head"
          ? [persona.department]
          : []
        : headedDepartments,
      isDelegate,
      isApprover: await seesThrough(lens, () => isApprover, personaApproves),
      isCampusLeader: lensIsCampusLeader(lens, isRealCampusLeader),
      canRequestEvents: !isRealCampusLeader,
      canManageAttendance: persona
        ? personaIsAdmin(persona, teams) || personaIsCampusLeader(persona)
        : isAdmin || leadsACampus(profile),
      roleTitles,
      isMentor: mentorship !== null,
      listsChurch: profile.year === year && assignmentsOf(profile).length > 0,
      actingAs: actingAsView(lens, roleTitles),
    };
  },
});

export const nameForEmail = query({
  args: { email: v.string(), year: v.optional(v.number()) },
  handler: async (ctx, args) => {
    if ((await optionalProfile(ctx)) === null) return null;
    const year = args.year ?? currentStaffYear();
    const profile = await getProfile(ctx, args.email, year);
    if (profile?.name) return profile.name;
    const dirUser = await ctx.db
      .query("directoryUsers")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();
    return dirUser?.name ?? null;
  },
});

export const availableYears = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if ((await optionalEmail(ctx)) === null) return null;
    const thisYear = currentStaffYear();
    const nextYear = nextStaffYear();
    const canSeeNextYear = await viewsAsAdmin(ctx, caller);
    const divisions = await ctx.db.query("divisions").take(1000);
    return [...new Set([...divisions.map((d) => d.year), thisYear, nextYear])]
      .filter((y) => y <= thisYear || (canSeeNextYear && y === nextYear))
      .sort((a, b) => b - a);
  },
});

const INTERIM_DIRECTOR = "Interim Director";
const FALLBACK_DIVISION = "General";

const CAMPUS_ROLE_ORDER = [
  "President",
  "Vice President",
  "Executive",
  "Student Leader",
] as const;
const campusRoleRank = (roles: string[]) => {
  const idx = CAMPUS_ROLE_ORDER.findIndex((r) => roles.includes(r));
  return idx === -1 ? CAMPUS_ROLE_ORDER.length : idx;
};

// The same bound as the take(1000) of every division this replaced.
const MAX_DIVISION_YEARS = 1000;

// The years that have divisions, one index read per year rather than every division of every year.
async function divisionYears(ctx: QueryCtx): Promise<number[]> {
  const years: number[] = [];
  const first: Doc<"divisions"> | null = await ctx.db.query("divisions").withIndex("by_year_and_name").first();
  for (let next = first; next && years.length < MAX_DIVISION_YEARS; ) {
    const year: number = next.year;
    years.push(year);
    next = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) => q.gt("year", year))
      .first();
  }
  return years;
}

export const orgChart = query({
  // A signed-out screen says so: the app keeps answers by what was asked, so it never gets back one from before signing out.
  args: { year: v.optional(v.number()), signedOut: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    // Signed out, anyone sees this staff year's chart, whichever year they ask for.
    const signedIn = !args.signedOut && (await isSignedIn(ctx));
    const thisYear = signedIn ? (await yearsNow(ctx)).staffYear : await publicStaffYear(ctx);
    const nextYear = thisYear + 1;
    const caller = signedIn ? await optionalProfile(ctx) : null;
    const canSeeNextYear = await viewsAsAdmin(ctx, caller);

    const requestedYear = (signedIn ? args.year : undefined) ?? thisYear;
    const year =
      requestedYear > thisYear &&
      !(canSeeNextYear && requestedYear === nextYear)
        ? thisYear
        : requestedYear;

    const availableYears = [
      ...new Set([...(signedIn ? await divisionYears(ctx) : []), thisYear, year]),
    ]
      .filter((y) => y <= thisYear || (canSeeNextYear && y === nextYear))
      .sort((a, b) => b - a);

    const divisions = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) => q.eq("year", year))
      .take(200);
    const departments = await ctx.db
      .query("departments")
      .withIndex("by_year_and_name", (q) => q.eq("year", year))
      .take(200);
    const universities = await ctx.db
      .query("universities")
      .withIndex("by_year_and_name", (q) => q.eq("year", year))
      .take(200);
    const profiles = await ctx.db
      .query("staffProfiles")
      .withIndex("by_year", (q) => q.eq("year", year))
      .take(1000);
    const titles = await roleTitlesForYear(ctx, year);
    const titled = (role: string) => roleTitle(role, titles);

    const nameByEmail: Record<string, string | null> = {};
    const photoByEmail: Record<string, string | null> = {};
    const accountIdByEmail = new Map<string, string | undefined>();
    for (const profile of profiles) {
      const user = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", profile.email))
        .first();
      const dir = await ctx.db
        .query("directoryUsers")
        .withIndex("by_email", (q) => q.eq("email", profile.email))
        .first();
      accountIdByEmail.set(profile.email, user?._id ?? dir?._id);
      nameByEmail[profile.email] =
        user?.name ?? dir?.name ?? profile.name ?? null;
      photoByEmail[profile.email] = await photoUrl(ctx, user, dir);
    }
    // Without a staff profile the chart is the same, with an id in place of each email.
    const linkByEmail = new Map<string, string>();
    if (!caller) {
      const heads = [...divisions, ...departments].flatMap((d) => (d.headEmail ? [d.headEmail] : []));
      for (const email of new Set([...profiles.map((p) => p.email), ...heads])) {
        const link = accountIdByEmail.get(email) ?? (await staffLinkId(ctx, email));
        linkByEmail.set(email, link ?? `staff-${linkByEmail.size + 1}`);
      }
    }
    const person = (email: string, role?: string) => ({
      email: caller ? email : (linkByEmail.get(email) ?? ""),
      name: caller ? (nameByEmail[email] ?? null) : nameWithoutEmail(nameByEmail[email]),
      photo: photoByEmail[email] ?? null,
      role: role ?? null,
    });

    const assignmentsFor = (p: (typeof profiles)[number]) =>
      p.assignments ?? [];
    const rolesFor = (p: (typeof profiles)[number]) => [
      ...new Set(assignmentsFor(p).map((a) => a.role)),
    ];

    const directorProfile =
      profiles.find((p) => rolesFor(p).includes(DIRECTOR)) ??
      profiles.find((p) => rolesFor(p).includes(INTERIM_DIRECTOR)) ??
      null;
    const directorEmail = directorProfile?.email ?? null;
    const directorRole =
      directorProfile && rolesFor(directorProfile).includes(DIRECTOR)
        ? DIRECTOR
        : INTERIM_DIRECTOR;

    const staffPeople = profiles
      .filter((p) => {
        const myAssignments = assignmentsFor(p);
        const hasRealDivision = myAssignments.some(
          (a) => a.division && a.division !== FALLBACK_DIVISION,
        );
        const hasDept = myAssignments.some((a) => a.department);
        const isCampus = myAssignments.some(
          (a) => a.university && roleNeedsUniversity(a.role),
        );
        const hasStaffRole = rolesFor(p).some((r) => !roleNeedsUniversity(r));
        return (
          !hasDept &&
          !hasRealDivision &&
          !isCampus &&
          hasStaffRole &&
          p.email !== directorEmail
        );
      })
      // Signed out, the order goes by the names shown: it mustn't say where an email comes in the alphabet.
      .sort((a, b) =>
        signedIn
          ? (nameByEmail[a.email] ?? a.email).localeCompare(nameByEmail[b.email] ?? b.email)
          : nameWithoutEmail(nameByEmail[a.email]).localeCompare(nameWithoutEmail(nameByEmail[b.email])),
      )
      .map((p) => person(p.email, rolesFor(p).map(titled).join(", ")));

    const generalExists = divisions.some((d) => d.name === FALLBACK_DIVISION);
    const staffUnderGeneral = generalExists && departments.length === 0;

    return {
      year,
      availableYears,
      nextYear: canSeeNextYear ? nextYear : null,
      roleTitles: titles,
      director: directorProfile
        ? person(directorProfile.email, titled(directorRole))
        : null,
      staff: staffUnderGeneral ? [] : staffPeople,
      divisions: divisions.map((division) => {
        const divisionHead =
          division.headEmail ??
          profiles.find((p) =>
            assignmentsFor(p).some(
              (a) =>
                a.role === HEAD_OF_DIVISION && a.division === division.name,
            ),
          )?.email;
        const realDepartments = departments
          .filter((department) => department.division === division.name)
          .map((department) => ({
            name: department.name,
            colour: department.colour ?? null,
            head: department.headEmail ? person(department.headEmail) : null,
            members: profiles
              .filter(
                (p) =>
                  assignmentsFor(p).some(
                    (a) => a.department === department.name,
                  ) &&
                  p.email !== department.headEmail &&
                  p.email !== directorEmail,
              )
              .map((p) =>
                person(
                  p.email,
                  assignmentsFor(p)
                    .filter((a) => a.department === department.name)
                    .map((a) => titled(a.role))
                    .join(", "),
                ),
              ),
          }));
        return {
          name: division.name,
          head: divisionHead
            ? person(divisionHead, titled(HEAD_OF_DIVISION))
            : null,
          departments:
            staffUnderGeneral && division.name === FALLBACK_DIVISION
              ? [
                  {
                    name: "Staff",
                    colour: null,
                    head: null,
                    members: staffPeople,
                  },
                ]
              : realDepartments,
        };
      }),
      universities: universities.map((university) => ({
        name: university.name,
        members: profiles
          .filter(
            (p) =>
              assignmentsFor(p).some(
                (a) =>
                  a.university === university.name &&
                  roleNeedsUniversity(a.role),
              ) && p.email !== directorEmail,
          )
          .sort(
            (a, b) => campusRoleRank(rolesFor(a)) - campusRoleRank(rolesFor(b)),
          )
          .map((p) =>
            person(
              p.email,
              assignmentsFor(p)
                .filter(
                  (a) =>
                    a.university === university.name &&
                    roleNeedsUniversity(a.role),
                )
                .map((a) => titled(a.role))
                .join(", "),
            ),
          ),
      })),
    };
  },
});

export const yearStructure = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    if ((await optionalEmail(ctx)) === null) return null;
    // Emails and approval amounts are for people with a staff profile. Next year's Finance Head gets only what
    // Finance settings shows.
    const onStaff = (await optionalProfile(ctx)) !== null;
    const seesSettings = onStaff || (await canEditFinanceSettings(ctx, args.year));
    const departments = await ctx.db
      .query("departments")
      .withIndex("by_year_and_name", (q) => q.eq("year", args.year))
      .take(200);
    const divisions = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) => q.eq("year", args.year))
      .take(200);
    const universities = await ctx.db
      .query("universities")
      .withIndex("by_year_and_name", (q) => q.eq("year", args.year))
      .take(200);
    const roles = await ctx.db
      .query("roles")
      .withIndex("by_year_and_name", (q) => q.eq("year", args.year))
      .take(200);
    const settings = seesSettings
      ? await ctx.db
          .query("yearSettings")
          .withIndex("by_year", (q) => q.eq("year", args.year))
          .first()
      : null;
    return {
      divisions: divisions.map((d) => ({
        name: d.name,
        headEmail: (onStaff && d.headEmail) || null,
      })),
      departments: departments.map((d) => ({
        name: d.name,
        division: d.division,
        headEmail: (onStaff && d.headEmail) || null,
        colour: d.colour ?? null,
      })),
      universities: universities.map((u) => u.name),
      roles: assignableRoleRows(roles).map((r) => r.name),
      roleTitles: roleTitlesFrom(roles),
      budgetManagerEmail: settings?.budgetManagerEmail ?? null,
      praiseManagerEmails: (onStaff && settings?.praiseManagerEmails) || [],
      directorApprovalThreshold: settings?.directorApprovalThreshold ?? null,
      eventDirectorApprovalThreshold:
        settings?.eventDirectorApprovalThreshold ?? null,
    };
  },
});
