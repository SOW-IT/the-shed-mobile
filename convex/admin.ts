import { ConvexError, type Infer, v } from "convex/values";
import { personaInDepartment } from "../shared/actingAs";
import type { Audience } from "../shared/announcements";
import { ACTIVITY_EMAIL_LIMIT } from "../shared/userActivity";
import {
  Assignment,
  assignmentFor,
  assignmentsOf,
  CHAPLAINCY_DEPARTMENT,
  dedupeAssignments,
  departmentsOf,
  DIRECTOR,
  HEAD_OF_DEPARTMENT,
  HEAD_OF_DIVISION,
  isChaplainRole,
  isMemberOfDepartment,
  isSystemRole,
  requestCompleted,
  roleNeedsDepartment,
  roleNeedsUniversity,
  ROLES,
  rolesNeedUniversity,
  STAFF_ROLE,
  STAFF_SIDE_ROLES,
  staffYearStartMs,
} from "../shared/flow";
import { personDisplayName } from "../shared/rollcall";
import {
  previousStaffYearByEmailKey,
  previousStaffYearForEmail,
  staffEmailCandidates,
} from "../shared/rollcallImport";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  MutationCtx,
  query,
  QueryCtx,
} from "./_generated/server";
import { lensFor, personaIsAdmin } from "./actingAs";
import { logAttendanceAction } from "./attendanceAudit";
import { DESIGN_REQUEST_FIELDS } from "./designRequestForm";
import { EVENT_FIELDS } from "./eventRequestForm";
import { renameGrievanceDepartment } from "./grievances";
import {
  actAsEmails,
  assertManagedYear,
  assignableRoleRows,
  changeDirector,
  currentStaffYear,
  DELEGATION_QUERY_LIMIT,
  findProfileForYear,
  getApprovers,
  getDepartment,
  getProfile,
  getYearSettings,
  incomingStaffYear,
  isAdminProfile,
  isOrgEmail,
  optionalEmail,
  optionalProfile,
  requireAdmin,
  requireEmail,
  resolveStaffIdentity,
  rolesOf,
  takeStandInOffHold,
} from "./model";
import { staffSearchText, yearSearchContext } from "./orgSearch";
import { hasSignedIn } from "./presence";
import { yearsNow } from "./staffYear";
import {
  attachMember,
  isAssigned,
  leaveStaff,
  staffProfileOfMember,
} from "./staffMembers";
import {
  assertNoTeamJobs,
  renameTeamDepartment,
  settleTeamsAfterCopy,
  teamsFor,
} from "./teamJobs";
import { sameEmail } from "../shared/memberMerge";
import { env } from "./environment";
import { HR_DIVISION } from "../shared/twigAbsence";

const syncDirectorCacheAfterProfileChange = async (
  ctx: MutationCtx,
  year: number,
  email: string,
  nowDirector: boolean,
  previous: Doc<"staffProfiles"> | null,
) => {
  const wasDirector = previous ? rolesOf(previous).includes(DIRECTOR) : false;
  if (!nowDirector && !wasDirector) return;
  const before = (await getYearSettings(ctx, year))?.directorEmail ?? (wasDirector ? email : undefined);
  await changeDirector(ctx, year, before, nowDirector ? email : undefined);
};

const setLeaver = async (
  ctx: MutationCtx,
  year: number,
  email: string,
  leaving: boolean,
) => {
  const existing = await ctx.db
    .query("leavers")
    .withIndex("by_year_and_email", (q) =>
      q.eq("year", year).eq("email", email),
    )
    .unique();
  if (leaving && !existing) {
    await ctx.db.insert("leavers", { year, email });
  } else if (!leaving && existing) {
    await ctx.db.delete("leavers", existing._id);
  }
};

const leaverEmailSet = async (
  ctx: QueryCtx,
  year: number,
): Promise<Set<string>> => {
  const rows = await ctx.db
    .query("leavers")
    .withIndex("by_year", (q) => q.eq("year", year))
    .take(1000);
  return new Set(rows.map((r) => r.email));
};

const allowedRolesForYear = async (
  ctx: MutationCtx,
  year: number,
): Promise<Set<string>> => {
  const rows = assignableRoleRows(
    await ctx.db
      .query("roles")
      .withIndex("by_year_and_name", (q) => q.eq("year", year))
      .take(500),
  );
  return rows.length > 0
    ? new Set(rows.map((r) => r.name))
    : new Set<string>(ROLES);
};

const isHeadRole = (role: string): boolean =>
  role === HEAD_OF_DEPARTMENT || role === HEAD_OF_DIVISION;

const patchFromAssignments = async (
  ctx: MutationCtx,
  profile: Doc<"staffProfiles">,
  assignments: Assignment[],
) => {
  const deduped = dedupeAssignments(assignments);
  await ctx.db.patch("staffProfiles", profile._id, {
    assignments: deduped,
    searchText: await staffSearchText(ctx, { ...profile, assignments: deduped }),
  });
};

const writeStaffProfile = async (
  ctx: MutationCtx,
  existing: Doc<"staffProfiles"> | null,
  email: string,
  year: number,
  assignments: Assignment[],
): Promise<Id<"staffProfiles">> => {
  const identity = await resolveStaffIdentity(ctx, email);
  const name = existing?.name ?? identity.name;
  const fields = {
    assignments,
    importId: existing?.importId ?? identity.importId,
    name,
    userId: existing?.userId ?? identity.userId,
    searchText: await staffSearchText(ctx, { email, year, name, assignments }),
  };
  const profileId =
    existing?._id ??
    (await ctx.db.insert("staffProfiles", { email, year, ...fields }));
  if (existing) await ctx.db.patch("staffProfiles", existing._id, fields);
  const actorEmail = (await optionalEmail(ctx)) ?? "system:staff-assign";
  await attachMember(ctx, profileId, actorEmail);
  const memberId = (await ctx.db.get("staffProfiles", profileId))?.memberId;
  if (memberId) {
    await logAttendanceAction(ctx, {
      actorEmail,
      entityType: "member",
      action: "member.staffProfile",
      summary: `Set ${email}'s ${year} staff roles: ${assignments.map((a) => a.role).join(", ") || "none"}`,
      memberId,
      subjectEmail: email,
    });
  }
  return profileId;
};

const grantHead = async (
  ctx: MutationCtx,
  year: number,
  email: string,
  role: typeof HEAD_OF_DEPARTMENT | typeof HEAD_OF_DIVISION,
  scopeName: string,
) => {
  const headAssignment: Assignment =
    role === HEAD_OF_DEPARTMENT
      ? { role, department: scopeName }
      : { role, division: scopeName };
  const profile = await findProfileForYear(ctx, email, year);
  if (!profile) {
    await writeStaffProfile(ctx, null, email, year, [headAssignment]);
    return;
  }
  const kept = assignmentsOf(profile).filter((a) => {
    if (a.role === role) {
      const existingScope =
        role === HEAD_OF_DEPARTMENT ? a.department : a.division;
      return existingScope !== scopeName;
    }
    if (
      role === HEAD_OF_DEPARTMENT &&
      !isHeadRole(a.role) &&
      a.department === scopeName
    ) {
      return false;
    }
    return true;
  });
  await patchFromAssignments(ctx, profile, [...kept, headAssignment]);
};

const revokeHead = async (
  ctx: MutationCtx,
  year: number,
  email: string,
  role: typeof HEAD_OF_DEPARTMENT | typeof HEAD_OF_DIVISION,
  scopeName: string,
) => {
  const profile = await getProfile(ctx, email, year);
  if (!profile) return;
  const scopeKey = role === HEAD_OF_DEPARTMENT ? "department" : "division";
  const remaining = assignmentsOf(profile).filter(
    (a) => !(a.role === role && a[scopeKey] === scopeName),
  );
  const finalAssignments =
    remaining.length > 0 ? remaining : [{ role: STAFF_ROLE }];
  await patchFromAssignments(ctx, profile, finalAssignments);
};

type ScopeKey = "department" | "division" | "university";

const remapScope = (
  assignments: Assignment[],
  key: ScopeKey,
  oldName: string,
  newName: string,
): Assignment[] =>
  assignments.map((a) => (a[key] === oldName ? { ...a, [key]: newName } : a));

const renameScopeInProfiles = async (
  ctx: MutationCtx,
  year: number,
  key: ScopeKey,
  oldName: string,
  newName: string,
) => {
  for await (const profile of ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", year))) {
    const current = assignmentsOf(profile);
    if (!current.some((a) => a[key] === oldName)) continue;
    await ctx.db.patch("staffProfiles", profile._id, {
      assignments: remapScope(current, key, oldName, newName),
    });
  }
  await ctx.scheduler.runAfter(0, internal.orgSearch.refreshYearSearchText, { year });
};

// Saved acting-as choices are checked against the current year's departments,
// so only a rename in the current year moves them.
const renameActingAsDepartment = async (
  ctx: MutationCtx,
  oldName: string,
  newName: string,
) => {
  for (const row of await ctx.db.query("actingAs").take(500)) {
    const { persona } = row;
    if (
      (persona.role === "staff" || persona.role === "head") &&
      persona.department === oldName
    ) {
      await ctx.db.patch("actingAs", row._id, {
        persona: { ...persona, department: newName },
      });
    }
  }
};

const APP_KEYED_DEPARTMENTS: readonly string[] = [CHAPLAINCY_DEPARTMENT];

// HR_DIVISION reviews TWIG absence requests (convex/twigAbsences.ts).
const APP_KEYED_DIVISIONS: readonly string[] = [HR_DIVISION];

const assertRenamable = (
  kind: "department" | "division",
  oldName: string,
  newName: string,
) => {
  const keyed =
    kind === "department" ? APP_KEYED_DEPARTMENTS : APP_KEYED_DIVISIONS;
  if (newName !== oldName && keyed.includes(oldName)) {
    throw new ConvexError(
      `The ${oldName} ${kind} can't be renamed: the app uses its name for admin rights, approvals or review teams.`,
    );
  }
};

export const lockedNames = query({
  args: {},
  handler: async () => ({
    departments: [...APP_KEYED_DEPARTMENTS],
    divisions: [...APP_KEYED_DIVISIONS],
  }),
});

const renameInScheduledAnnouncements = async (
  ctx: MutationCtx,
  year: number,
  key: keyof Audience,
  oldName: string,
  newName: string,
) => {
  for await (const announcement of ctx.db
    .query("announcements")
    .withIndex("by_status_and_sendAt", (q) => q.eq("status", "scheduled"))) {
    if ((announcement.year ?? currentStaffYear()) !== year) continue;
    const names = announcement.audience[key];
    if (!names.includes(oldName)) continue;
    await ctx.db.patch("announcements", announcement._id, {
      audience: {
        ...announcement.audience,
        [key]: names.map((name) => (name === oldName ? newName : name)),
      },
    });
  }
};

type FormAnswers = Doc<"eventRequests">["answers"];

const departmentAnswerKey = (
  fields: readonly { key: string; role?: string }[],
) => fields.find((field) => field.role === "department")?.key;

const withRenamedDepartment = (
  answers: FormAnswers,
  key: string | undefined,
  oldName: string,
  newName: string,
): FormAnswers =>
  key && answers[key] === oldName ? { ...answers, [key]: newName } : answers;

const renameDepartmentInFormRequests = async (
  ctx: MutationCtx,
  year: number,
  oldName: string,
  newName: string,
) => {
  const eventKey = departmentAnswerKey(EVENT_FIELDS);
  const events = await ctx.db
    .query("eventRequests")
    .withIndex("by_department_and_year", (q) =>
      q.eq("department", oldName).eq("year", year),
    )
    .collect();
  for (const event of events) {
    await ctx.db.patch("eventRequests", event._id, {
      department: newName,
      answers: withRenamedDepartment(event.answers, eventKey, oldName, newName),
    });
  }
  const designKey = departmentAnswerKey(DESIGN_REQUEST_FIELDS);
  for await (const design of ctx.db
    .query("designRequests")
    .withIndex("by_year_and_number", (q) => q.eq("year", year))) {
    if (design.department !== oldName) continue;
    await ctx.db.patch("designRequests", design._id, {
      department: newName,
      answers: withRenamedDepartment(
        design.answers,
        designKey,
        oldName,
        newName,
      ),
    });
  }
};

const assertNobodyHolds = async (
  ctx: MutationCtx,
  year: number,
  label: string,
  holds: (assignment: Assignment) => boolean,
) => {
  const holders: string[] = [];
  for await (const profile of ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", year))) {
    if (assignmentsOf(profile).some(holds))
      holders.push(personDisplayName(profile.name, profile.email));
  }
  if (holders.length === 0) return;
  const named =
    holders.length > 3
      ? `${holders.slice(0, 3).join(", ")} and ${holders.length - 3} more`
      : holders.join(", ");
  throw new ConvexError(
    `${label} is still assigned to ${named} in ${year}. Reassign them first.`,
  );
};

const departmentRequestsInYear = (
  ctx: MutationCtx,
  year: number,
  department: string,
) =>
  ctx.db.query("requests").withIndex("by_department", (q) =>
    q
      .eq("department", department)
      .gte("_creationTime", staffYearStartMs(year))
      .lt("_creationTime", staffYearStartMs(year + 1)),
  );

const assertNoOpenRequests = async (
  ctx: MutationCtx,
  year: number,
  department: string,
) => {
  for await (const request of departmentRequestsInYear(ctx, year, department)) {
    if (!requestCompleted(request)) {
      throw new ConvexError(
        `"${department}" still has open requests in ${year}. Complete or cancel them first.`,
      );
    }
  }
};

const clearBudgetManagerIfNotFinance = async (
  ctx: MutationCtx,
  year: number,
  email: string,
  assignments: Assignment[],
) => {
  const finance = (await teamsFor(ctx, year)).finance;
  if (assignments.some((a) => a.department === finance)) return;
  const settings = await getYearSettings(ctx, year);
  if (settings?.budgetManagerEmail === email) {
    await ctx.db.patch("yearSettings", settings._id, {
      budgetManagerEmail: undefined,
    });
  }
};

const directoryNamesByEmail = async (
  ctx: QueryCtx,
): Promise<Map<string, string | null>> => {
  const directoryUsers = await ctx.db.query("directoryUsers").take(4000);
  return new Map(directoryUsers.map((u) => [u.email, u.name ?? null] as const));
};

const assertRolesAllowed = async (
  ctx: MutationCtx,
  year: number,
  roles: Iterable<string>,
) => {
  const allowed = await allowedRolesForYear(ctx, year);
  for (const role of roles) {
    if (!allowed.has(role)) {
      throw new ConvexError(
        `Pick roles from the ${year} list.`,
      );
    }
  }
};

const HEAD_VIA_STRUCTURE_MESSAGE =
  "Head of Department and Head of Division are assigned through the Structure section. Edit the department or division directly to change its head.";

const assertSingleDirector = async (
  ctx: MutationCtx,
  year: number,
  email: string,
) => {
  for await (const profile of ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", year))) {
    if (profile.email !== email && rolesOf(profile).includes(DIRECTOR)) {
      throw new ConvexError(
        `${profile.email} is already the Director for ${year}. There can only be one.`,
      );
    }
  }
};

const assertNotPureRoleReduction = (
  existing: Doc<"staffProfiles"> | null,
  submittedRoles: string[],
) => {
  if (!existing || rolesOf(existing).some(isHeadRole)) return;
  const currentRoles = rolesOf(existing);
  const isPureReduction =
    submittedRoles.every((r) => currentRoles.includes(r)) &&
    currentRoles.some((r) => !submittedRoles.includes(r));
  if (isPureReduction) {
    throw new ConvexError(
      "Roles can only be removed from people who are Head of Department or Head of Division.",
    );
  }
};

const mergeWithPreservedHeads = (
  existing: Doc<"staffProfiles"> | null,
  submitted: Assignment[],
): Assignment[] => {
  const preservedHead = existing
    ? assignmentsOf(existing).filter((a) => isHeadRole(a.role))
    : [];
  const headedDepts = new Set(
    preservedHead
      .filter((a) => a.role === HEAD_OF_DEPARTMENT && a.department)
      .map((a) => a.department),
  );
  const submittedKept = submitted.filter(
    (a) => !(a.department && headedDepts.has(a.department)),
  );
  return dedupeAssignments([...submittedKept, ...preservedHead]);
};

const assertUniversityExists = async (
  ctx: MutationCtx,
  year: number,
  name: string,
) => {
  const exists = await ctx.db
    .query("universities")
    .withIndex("by_year_and_name", (q) => q.eq("year", year).eq("name", name))
    .unique();
  if (!exists) {
    throw new ConvexError(`University "${name}" doesn't exist in ${year}.`);
  }
};

const assertChaplaincyExists = async (ctx: MutationCtx, year: number) => {
  const chaplaincy = await getDepartment(ctx, year, CHAPLAINCY_DEPARTMENT);
  if (!chaplaincy) {
    throw new ConvexError(
      `The "${CHAPLAINCY_DEPARTMENT}" department doesn't exist in ${year}. Create it first.`,
    );
  }
};

// What the admin chose for the new Director's existing stand-ins, as they were shown: any other, or one that is
// for someone else by now, stays on hold.
const standInChoice = v.object({
  keep: v.boolean(),
  shown: v.array(v.object({ id: v.id("approverDelegations"), toEmail: v.string() })),
});
type StandInChoice = Infer<typeof standInChoice>;

/** Returns the emails of those it was asked to keep but left on hold, as they have no profile that year. */
const settleStandIns = async (
  ctx: MutationCtx,
  year: number,
  email: string,
  { keep, shown }: StandInChoice,
): Promise<string[]> => {
  const stillOnHold: string[] = [];
  for (const { id, toEmail } of shown) {
    const row = await ctx.db.get("approverDelegations", id);
    if (!row?.awaitingAdmin || row.year !== year || row.fromEmail !== email || row.toEmail !== toEmail) continue;
    if (!keep) await ctx.db.delete("approverDelegations", id);
    // As when confirming in Finance settings, a stand-in needs a profile that year.
    else if (await getProfile(ctx, toEmail, year)) await takeStandInOffHold(ctx, row);
    else stillOnHold.push(toEmail);
  }
  return stillOnHold;
};

const saveStaffProfile = async (
  ctx: MutationCtx,
  existing: Doc<"staffProfiles"> | null,
  email: string,
  year: number,
  assignments: Assignment[],
  standIns: StandInChoice | undefined,
): Promise<{ profileId: Id<"staffProfiles">; standInsStillOnHold: string[] }> => {
  await clearBudgetManagerIfNotFinance(ctx, year, email, assignments);
  await setLeaver(ctx, year, email, false);
  const profileId = await writeStaffProfile(
    ctx,
    existing,
    email,
    year,
    assignments,
  );
  await syncDirectorCacheAfterProfileChange(
    ctx,
    year,
    email,
    assignments.some((a) => a.role === DIRECTOR),
    existing,
  );
  return { profileId, standInsStillOnHold: standIns ? await settleStandIns(ctx, year, email, standIns) : [] };
};

export const setStaffProfile = mutation({
  args: {
    email: v.string(),
    year: v.number(),
    roles: v.optional(v.array(v.string())),
    department: v.optional(v.string()),
    division: v.optional(v.string()),
    university: v.optional(v.string()),
    assignments: v.optional(
      v.array(
        v.object({
          role: v.string(),
          department: v.optional(v.string()),
          division: v.optional(v.string()),
          university: v.optional(v.string()),
        }),
      ),
    ),
    // Left out by released apps: a new Director's stand-ins then wait in Finance settings.
    standIns: v.optional(standInChoice),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const email = args.email.trim().toLowerCase();
    if (!email.includes("@")) throw new ConvexError("Enter a valid email.");

    const existing = await findProfileForYear(ctx, email, args.year);
    const existingHeadRoles = existing
      ? rolesOf(existing).filter(isHeadRole)
      : [];

    if (args.assignments !== undefined) {
      const drafts = args.assignments;
      if (drafts.length === 0)
        throw new ConvexError("Add at least one assignment.");

      await assertRolesAllowed(
        ctx,
        args.year,
        drafts.map((a) => a.role),
      );
      for (const a of drafts) {
        if (isHeadRole(a.role) && !existingHeadRoles.includes(a.role)) {
          throw new ConvexError(HEAD_VIA_STRUCTURE_MESSAGE);
        }
      }

      const submittedRoles = [...new Set(drafts.map((a) => a.role))];
      if (submittedRoles.includes(DIRECTOR)) {
        await assertSingleDirector(ctx, args.year, email);
      }

      const builtAssignments: Assignment[] = [];
      for (const draft of drafts) {
        if (isHeadRole(draft.role)) continue;
        const built = assignmentFor(draft.role, {
          department: draft.department,
          university: draft.university,
        });
        if (built.department && built.department !== CHAPLAINCY_DEPARTMENT) {
          const exists = await getDepartment(ctx, args.year, built.department);
          if (!exists) {
            throw new ConvexError(
              `Department "${built.department}" doesn't exist in ${args.year}.`,
            );
          }
        }
        if (isChaplainRole(draft.role))
          await assertChaplaincyExists(ctx, args.year);
        if (built.university)
          await assertUniversityExists(ctx, args.year, built.university);
        if (roleNeedsUniversity(draft.role) && !built.university) {
          throw new ConvexError(
            `Campus roles (Student Leader, President, Vice President, Executive) need a university that exists in ${args.year}.`,
          );
        }
        if (
          roleNeedsDepartment(draft.role) &&
          !isChaplainRole(draft.role) &&
          !built.department
        ) {
          throw new ConvexError(`${draft.role} needs a department.`);
        }
        builtAssignments.push(built);
      }

      assertNotPureRoleReduction(existing, submittedRoles);
      const assignments = mergeWithPreservedHeads(existing, builtAssignments);
      return await saveStaffProfile(
        ctx,
        existing,
        email,
        args.year,
        assignments,
        args.standIns,
      );
    }

    const roles = [...new Set(args.roles ?? [])];
    if (roles.length === 0) throw new ConvexError("Pick at least one role.");
    await assertRolesAllowed(ctx, args.year, roles);

    if (roles.some((r) => isHeadRole(r) && !existingHeadRoles.includes(r))) {
      throw new ConvexError(HEAD_VIA_STRUCTURE_MESSAGE);
    }
    if (roles.includes(DIRECTOR)) {
      await assertSingleDirector(ctx, args.year, email);
    }

    const nonHeadRoles = roles.filter((r) => !isHeadRole(r));
    const needsUniversity = rolesNeedUniversity(nonHeadRoles);
    const hasBlockingRole = STAFF_SIDE_ROLES.some((r) =>
      nonHeadRoles.includes(r),
    );
    let university: string | undefined;
    if (!hasBlockingRole) {
      const raw = args.university?.trim();
      if (raw) {
        await assertUniversityExists(ctx, args.year, raw);
        university = raw;
      } else if (needsUniversity) {
        throw new ConvexError(
          `Campus roles (Student Leader, President, Vice President, Executive) need a university that exists in ${args.year}.`,
        );
      }
    }
    const needsPickedDepartment = nonHeadRoles.some(
      (r) => roleNeedsDepartment(r) && !isChaplainRole(r),
    );
    let department: string | undefined;
    if (needsPickedDepartment) {
      department = args.department;
      const exists =
        department && (await getDepartment(ctx, args.year, department));
      if (!exists) {
        throw new ConvexError(
          `Department "${args.department ?? ""}" doesn't exist in ${args.year}.`,
        );
      }
    }
    if (nonHeadRoles.some(isChaplainRole))
      await assertChaplaincyExists(ctx, args.year);

    assertNotPureRoleReduction(existing, roles);
    const submitted = nonHeadRoles.map((role) =>
      assignmentFor(role, { department, university }),
    );
    const assignments = mergeWithPreservedHeads(existing, submitted);
    return await saveStaffProfile(ctx, existing, email, args.year, assignments, args.standIns);
  },
});

export const removeStaffProfile = mutation({
  args: { email: v.string(), year: v.number() },
  handler: async (ctx, args) => {
    const { email: actorEmail } = await requireAdmin(ctx);
    assertManagedYear(args.year);
    const email = args.email.trim().toLowerCase();
    const profile = await getProfile(ctx, email, args.year);
    const wasDirector = profile ? rolesOf(profile).includes(DIRECTOR) : false;
    if (profile) await ctx.db.delete("staffProfiles", profile._id);
    if (
      profile?.memberId &&
      isAssigned(profile) &&
      args.year === currentStaffYear() &&
      !(await staffProfileOfMember(ctx, profile.memberId, args.year))
    ) {
      await leaveStaff(ctx, profile.memberId, profile, args.year, actorEmail);
    } else if (profile?.memberId) {
      await logAttendanceAction(ctx, {
        actorEmail,
        entityType: "member",
        action: "member.staffProfile",
        summary: `Removed ${email}'s ${args.year} staff profile`,
        memberId: profile.memberId,
        subjectEmail: email,
      });
    }
    const settings = await getYearSettings(ctx, args.year);
    if (settings?.budgetManagerEmail === email) {
      await ctx.db.patch("yearSettings", settings._id, {
        budgetManagerEmail: undefined,
      });
    }
    if (
      settings?.praiseManagerEmails?.some(
        (managerEmail) => sameEmail(managerEmail, email),
      )
    ) {
      await ctx.db.patch("yearSettings", settings._id, {
        praiseManagerEmails: settings.praiseManagerEmails.filter(
          (managerEmail) => !sameEmail(managerEmail, email),
        ),
      });
    }
    if (wasDirector) {
      await changeDirector(ctx, args.year, email, undefined);
    }
    const yearDepartments = await ctx.db
      .query("departments")
      .withIndex("by_year_and_name", (q) => q.eq("year", args.year))
      .take(200);
    for (const dept of yearDepartments) {
      if (dept.headEmail === email) {
        await ctx.db.patch("departments", dept._id, { headEmail: undefined });
      }
    }
    const yearDivisions = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) => q.eq("year", args.year))
      .take(200);
    for (const div of yearDivisions) {
      if (div.headEmail === email) {
        await ctx.db.patch("divisions", div._id, { headEmail: undefined });
      }
    }
    await setLeaver(ctx, args.year, email, true);
    return null;
  },
});

export const listStaffProfiles = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    if ((await optionalEmail(ctx)) === null) return null;
    await requireAdmin(ctx);
    const profiles = await ctx.db
      .query("staffProfiles")
      .withIndex("by_year", (q) => q.eq("year", args.year))
      .take(1000);
    const directoryNameByEmail = await directoryNamesByEmail(ctx);
    const rows = [];
    for (const profile of profiles) {
      rows.push({
        ...profile,
        roles: rolesOf(profile),
        assignments: assignmentsOf(profile),
        name: profile.name ?? directoryNameByEmail.get(profile.email) ?? null,
        signedIn: await hasSignedIn(ctx, profile.email),
      });
    }
    return rows;
  },
});

export const listUnassignedUsers = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    if ((await optionalEmail(ctx)) === null) return null;
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").take(1000);
    const directoryNameByEmail = await directoryNamesByEmail(ctx);
    const leaverEmails = await leaverEmailSet(ctx, args.year);
    const allProfiles = await ctx.db.query("staffProfiles").take(4000);
    const currentKeys = new Set<string>();
    for (const profile of allProfiles) {
      if (profile.year !== args.year) continue;
      for (const key of staffEmailCandidates(profile.email))
        currentKeys.add(key);
    }
    const previousByEmail = previousStaffYearByEmailKey(allProfiles, args.year);
    const unassigned: {
      email: string;
      name: string | null;
      previousYear: number | null;
    }[] = [];
    for (const user of users) {
      if (!user.email || leaverEmails.has(user.email)) continue;
      if (!isOrgEmail(user.email)) continue;
      const keys = staffEmailCandidates(user.email);
      if (keys.some((key) => currentKeys.has(key))) continue;
      unassigned.push({
        email: user.email,
        name: user.name ?? directoryNameByEmail.get(user.email) ?? null,
        previousYear:
          previousStaffYearForEmail(previousByEmail, user.email) ?? null,
      });
    }
    return unassigned;
  },
});

export const listLeavers = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    if ((await optionalEmail(ctx)) === null) return null;
    await requireAdmin(ctx);
    const rows = await ctx.db
      .query("leavers")
      .withIndex("by_year", (q) => q.eq("year", args.year))
      .take(1000);
    const directoryNameByEmail = await directoryNamesByEmail(ctx);
    const leavers: { email: string; name: string | null }[] = [];
    for (const row of rows) {
      if (await getProfile(ctx, row.email, args.year)) continue;
      const user = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", row.email))
        .first();
      leavers.push({
        email: row.email,
        name: user?.name ?? directoryNameByEmail.get(row.email) ?? null,
      });
    }
    return leavers;
  },
});


const appPlatformValidator = v.union(v.literal("ios"), v.literal("android"));

const userActivityValidator = v.object({
  email: v.string(),
  versions: v.array(
    v.object({
      platform: appPlatformValidator,
      version: v.string(),
      seenAt: v.number(),
    }),
  ),
  lastSeenAt: v.union(v.number(), v.null()),
});

const activityFor = async (ctx: QueryCtx, email: string) => {
  const byPlatform = new Map<
    Doc<"appInstalls">["platform"],
    Doc<"appInstalls">
  >();
  let lastSeenAt: number | null = null;
  for (const candidate of staffEmailCandidates(email)) {
    const installs = await ctx.db
      .query("appInstalls")
      .withIndex("by_email_and_platform", (q) => q.eq("email", candidate))
      .take(2);
    for (const install of installs) {
      const known = byPlatform.get(install.platform);
      if (!known || install.seenAt > known.seenAt) {
        byPlatform.set(install.platform, install);
      }
    }
    const seen = await ctx.db
      .query("lastSeen")
      .withIndex("by_email", (q) => q.eq("email", candidate))
      .unique();
    if (seen && (lastSeenAt === null || seen.at > lastSeenAt)) {
      lastSeenAt = seen.at;
    }
  }
  const versions = [...byPlatform.values()]
    .sort((a, b) => b.seenAt - a.seenAt)
    .map(({ platform, version, seenAt }) => ({ platform, version, seenAt }));
  return { email, versions, lastSeenAt };
};

export const userActivity = query({
  args: { emails: v.array(v.string()) },
  returns: v.union(v.array(userActivityValidator), v.null()),
  handler: async (ctx, args) => {
    if ((await optionalEmail(ctx)) === null) return null;
    await requireAdmin(ctx);
    const emails = [...new Set(args.emails)].slice(0, ACTIVITY_EMAIL_LIMIT);
    const rows = [];
    for (const email of emails) rows.push(await activityFor(ctx, email));
    return rows;
  },
});

export const markLeaving = mutation({
  args: { email: v.string(), year: v.number() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    await setLeaver(ctx, args.year, args.email.trim().toLowerCase(), true);
    return null;
  },
});

export const unmarkLeaving = mutation({
  args: { email: v.string(), year: v.number() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    await setLeaver(ctx, args.year, args.email.trim().toLowerCase(), false);
    return null;
  },
});

export const upsertDivision = mutation({
  args: {
    year: v.number(),
    name: v.string(),
    headEmail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const name = args.name.trim();
    if (!name) throw new ConvexError("Enter a name for the division.");
    const headEmail = args.headEmail?.trim().toLowerCase() || undefined;
    const existing = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", name),
      )
      .unique();
    const oldHeadEmail = existing?.headEmail;
    let divisionId;
    if (existing) {
      await ctx.db.patch("divisions", existing._id, { headEmail });
      divisionId = existing._id;
    } else {
      divisionId = await ctx.db.insert("divisions", {
        year: args.year,
        name,
        headEmail,
      });
    }

    if (headEmail) {
      await grantHead(ctx, args.year, headEmail, HEAD_OF_DIVISION, name);
    }

    if (oldHeadEmail && oldHeadEmail !== headEmail) {
      await revokeHead(ctx, args.year, oldHeadEmail, HEAD_OF_DIVISION, name);
    }

    return divisionId;
  },
});

export const updateDivision = mutation({
  args: {
    year: v.number(),
    oldName: v.string(),
    newName: v.string(),
    headEmail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const oldName = args.oldName.trim();
    const newName = args.newName.trim();
    if (!newName) throw new ConvexError("Enter a name for the division.");
    const headEmail = args.headEmail?.trim().toLowerCase() || undefined;

    const existing = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", oldName),
      )
      .unique();
    if (!existing) throw new ConvexError(`We couldn't find the division "${oldName}". It may have been renamed or deleted.`);

    const oldHeadEmail = existing.headEmail;
    assertRenamable("division", oldName, newName);

    if (newName !== oldName) {
      const conflict = await ctx.db
        .query("divisions")
        .withIndex("by_year_and_name", (q) =>
          q.eq("year", args.year).eq("name", newName),
        )
        .unique();
      if (conflict)
        throw new ConvexError(`A division named "${newName}" already exists.`);

      await ctx.db.patch("divisions", existing._id, {
        name: newName,
        headEmail,
      });

      const departments = await ctx.db
        .query("departments")
        .withIndex("by_year_and_name", (q) => q.eq("year", args.year))
        .take(200);
      for (const dept of departments) {
        if (dept.division === oldName) {
          await ctx.db.patch("departments", dept._id, { division: newName });
        }
      }
      await renameScopeInProfiles(ctx, args.year, "division", oldName, newName);
      await renameInScheduledAnnouncements(
        ctx,
        args.year,
        "divisions",
        oldName,
        newName,
      );
    } else {
      await ctx.db.patch("divisions", existing._id, { headEmail });
    }

    if (headEmail) {
      await grantHead(ctx, args.year, headEmail, HEAD_OF_DIVISION, newName);
    }
    if (oldHeadEmail && oldHeadEmail !== headEmail) {
      await revokeHead(ctx, args.year, oldHeadEmail, HEAD_OF_DIVISION, newName);
    }

    return existing._id;
  },
});

export const removeDivision = mutation({
  args: { year: v.number(), name: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const division = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", args.name),
      )
      .unique();
    if (!division) return null;

    const departments = await ctx.db
      .query("departments")
      .withIndex("by_year_and_name", (q) => q.eq("year", args.year))
      .take(200);
    const divDepts = departments.filter((d) => d.division === args.name);
    const deptNames = new Set(divDepts.map((d) => d.name));

    for (const dept of divDepts) {
      await assertNoOpenRequests(ctx, args.year, dept.name);
    }
    await assertNobodyHolds(
      ctx,
      args.year,
      `The ${args.name} division or one of its departments`,
      (a) => a.division === args.name || deptNames.has(a.department ?? ""),
    );

    for (const dept of divDepts)
      await assertNoTeamJobs(ctx, args.year, dept.name);
    for (const dept of divDepts) {
      await ctx.db.delete("departments", dept._id);
    }
    await ctx.db.delete("divisions", division._id);
    return null;
  },
});

export const upsertUniversity = mutation({
  args: { year: v.number(), name: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const name = args.name.trim();
    if (!name) throw new ConvexError("Enter a name for the university.");
    const existing = await ctx.db
      .query("universities")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", name),
      )
      .unique();
    if (existing) return existing._id;
    const id = await ctx.db.insert("universities", { year: args.year, name });
    return id;
  },
});

export const updateUniversity = mutation({
  args: { year: v.number(), oldName: v.string(), newName: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const oldName = args.oldName.trim();
    const newName = args.newName.trim();
    if (!newName) throw new ConvexError("Enter a name for the university.");

    const existing = await ctx.db
      .query("universities")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", oldName),
      )
      .unique();
    if (!existing) throw new ConvexError(`We couldn't find the university "${oldName}". It may have been renamed or deleted.`);

    if (newName !== oldName) {
      const conflict = await ctx.db
        .query("universities")
        .withIndex("by_year_and_name", (q) =>
          q.eq("year", args.year).eq("name", newName),
        )
        .unique();
      if (conflict)
        throw new ConvexError(
          `A university named "${newName}" already exists.`,
        );

      await ctx.db.patch("universities", existing._id, { name: newName });
      await renameScopeInProfiles(
        ctx,
        args.year,
        "university",
        oldName,
        newName,
      );
      await renameInScheduledAnnouncements(
        ctx,
        args.year,
        "campuses",
        oldName,
        newName,
      );
    }

    return existing._id;
  },
});

export const removeUniversity = mutation({
  args: { year: v.number(), name: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const university = await ctx.db
      .query("universities")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", args.name),
      )
      .unique();
    if (!university) return null;
    await assertNobodyHolds(
      ctx,
      args.year,
      args.name,
      (a) => a.university === args.name,
    );
    await ctx.db.delete("universities", university._id);
    return null;
  },
});

export const upsertRole = mutation({
  args: { year: v.number(), name: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const name = args.name.trim();
    if (!name) throw new ConvexError("Enter a name for the role.");
    const existing = await ctx.db
      .query("roles")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", name),
      )
      .unique();
    if (existing) return existing._id;
    return await ctx.db.insert("roles", { year: args.year, name });
  },
});

export const updateRole = mutation({
  args: { year: v.number(), oldName: v.string(), newName: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const oldName = args.oldName.trim();
    const newName = args.newName.trim();
    if (!newName) throw new ConvexError("Enter a name for the role.");
    if (isSystemRole(oldName) || isSystemRole(newName)) {
      throw new ConvexError(
        "This role is managed by the app and can't be renamed.",
      );
    }

    const existing = await ctx.db
      .query("roles")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", oldName),
      )
      .unique();
    if (!existing) throw new ConvexError(`We couldn't find the role "${oldName}". It may have been renamed or deleted.`);

    if (newName !== oldName) {
      const conflict = await ctx.db
        .query("roles")
        .withIndex("by_year_and_name", (q) =>
          q.eq("year", args.year).eq("name", newName),
        )
        .unique();
      if (conflict)
        throw new ConvexError(`A role named "${newName}" already exists.`);

      await ctx.db.patch("roles", existing._id, { name: newName });

      for await (const profile of ctx.db
        .query("staffProfiles")
        .withIndex("by_year", (q) => q.eq("year", args.year))) {
        const current = assignmentsOf(profile);
        if (!current.some((a) => a.role === oldName)) continue;
        await patchFromAssignments(
          ctx,
          profile,
          current.map((a) =>
            a.role === oldName ? { ...a, role: newName } : a,
          ),
        );
      }
      await renameInScheduledAnnouncements(
        ctx,
        args.year,
        "roles",
        oldName,
        newName,
      );
    }

    return existing._id;
  },
});

export const removeRole = mutation({
  args: { year: v.number(), name: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const name = args.name.trim();
    if (isSystemRole(name)) {
      throw new ConvexError(
        "This role is managed by the app and can't be deleted.",
      );
    }
    const role = await ctx.db
      .query("roles")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", name),
      )
      .unique();
    if (!role) return null;
    let inUse = 0;
    for await (const profile of ctx.db
      .query("staffProfiles")
      .withIndex("by_year", (q) => q.eq("year", args.year))) {
      if (assignmentsOf(profile).some((a) => a.role === name)) inUse++;
    }
    if (inUse > 0) {
      throw new ConvexError(
        `"${name}" is still assigned to ${inUse} ${inUse === 1 ? "person" : "people"} in ${args.year}. Reassign them first.`,
      );
    }
    await ctx.db.delete("roles", role._id);
    return null;
  },
});

export const upsertDepartment = mutation({
  args: {
    year: v.number(),
    name: v.string(),
    division: v.string(),
    headEmail: v.optional(v.string()),
    colour: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const name = args.name.trim();
    if (!name) throw new ConvexError("Enter a name for the department.");
    const division = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", args.division),
      )
      .unique();
    if (!division) {
      throw new ConvexError(
        `Division "${args.division}" doesn't exist in ${args.year}.`,
      );
    }
    const headEmail = args.headEmail?.trim().toLowerCase() || undefined;
    const existing = await getDepartment(ctx, args.year, name);
    const oldHeadEmail = existing?.headEmail;
    let departmentId;
    if (existing) {
      await ctx.db.patch("departments", existing._id, {
        division: args.division,
        headEmail,
        colour: args.colour ?? existing.colour,
      });
      departmentId = existing._id;
    } else {
      departmentId = await ctx.db.insert("departments", {
        year: args.year,
        name,
        division: args.division,
        headEmail,
        colour: args.colour,
      });
    }

    if (headEmail) {
      await grantHead(ctx, args.year, headEmail, HEAD_OF_DEPARTMENT, name);
    }

    if (oldHeadEmail && oldHeadEmail !== headEmail) {
      await revokeHead(ctx, args.year, oldHeadEmail, HEAD_OF_DEPARTMENT, name);
    }

    return departmentId;
  },
});

export const people = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    if ((await optionalEmail(ctx)) === null) return null;
    if (!(await financeSettingsViewer(ctx, args.year))) {
      throw new ConvexError(
        "Only admins and the finance team can view people.",
      );
    }
    const byEmail = new Map<
      string,
      {
        email: string;
        name: string | null;
        department: string | null;
        departments: string[];
      }
    >();
    // Next year's Finance Head, before they're on staff, sees only that year's people.
    const onStaff = (await optionalProfile(ctx)) !== null;
    const directory = onStaff ? await ctx.db.query("directoryUsers").take(4000) : [];
    for (const user of directory) {
      byEmail.set(user.email, {
        email: user.email,
        name: user.name ?? null,
        department: null,
        departments: [],
      });
    }
    const users = onStaff ? await ctx.db.query("users").take(1000) : [];
    for (const user of users) {
      if (!user.email || !isOrgEmail(user.email)) continue;
      const existing = byEmail.get(user.email);
      byEmail.set(user.email, {
        email: user.email,
        name: user.name ?? existing?.name ?? null,
        department: existing?.department ?? null,
        departments: existing?.departments ?? [],
      });
    }
    const profiles = await ctx.db
      .query("staffProfiles")
      .withIndex("by_year", (q) => q.eq("year", args.year))
      .take(1000);
    for (const profile of profiles) {
      const existing = byEmail.get(profile.email);
      const departments = departmentsOf(profile);
      byEmail.set(profile.email, {
        email: profile.email,
        name: existing?.name ?? profile.name ?? null,
        department: departments[0] ?? null,
        departments,
      });
    }
    return [...byEmail.values()].sort((a, b) =>
      (a.name ?? a.email).localeCompare(b.name ?? b.email),
    );
  },
});

export const updateDepartment = mutation({
  args: {
    year: v.number(),
    oldName: v.string(),
    newName: v.string(),
    division: v.string(),
    headEmail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const oldName = args.oldName.trim();
    const newName = args.newName.trim();
    if (!newName) throw new ConvexError("Enter a name for the department.");

    const divisionDoc = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", args.year).eq("name", args.division),
      )
      .unique();
    if (!divisionDoc) {
      throw new ConvexError(
        `Division "${args.division}" doesn't exist in ${args.year}.`,
      );
    }

    const headEmail = args.headEmail?.trim().toLowerCase() || undefined;
    const existing = await getDepartment(ctx, args.year, oldName);
    if (!existing) throw new ConvexError(`We couldn't find the department "${oldName}". It may have been renamed or deleted.`);

    const oldHeadEmail = existing.headEmail;
    assertRenamable("department", oldName, newName);

    if (newName !== oldName) {
      const conflict = await getDepartment(ctx, args.year, newName);
      if (conflict)
        throw new ConvexError(
          `A department named "${newName}" already exists.`,
        );

      await ctx.db.patch("departments", existing._id, {
        name: newName,
        division: args.division,
        headEmail,
      });

      await renameScopeInProfiles(
        ctx,
        args.year,
        "department",
        oldName,
        newName,
      );
      for await (const request of departmentRequestsInYear(
        ctx,
        args.year,
        oldName,
      )) {
        await ctx.db.patch("requests", request._id, { department: newName });
      }
      await renameDepartmentInFormRequests(ctx, args.year, oldName, newName);
      await renameInScheduledAnnouncements(
        ctx,
        args.year,
        "departments",
        oldName,
        newName,
      );
      await renameGrievanceDepartment(ctx, args.year, oldName, newName);
      await renameTeamDepartment(ctx, args.year, oldName, newName);
      if (args.year === currentStaffYear()) {
        await renameActingAsDepartment(ctx, oldName, newName);
      }
    } else {
      await ctx.db.patch("departments", existing._id, {
        division: args.division,
        headEmail,
      });
      if (existing.division !== args.division) {
        await ctx.scheduler.runAfter(0, internal.orgSearch.refreshYearSearchText, { year: args.year });
      }
    }

    if (headEmail) {
      await grantHead(ctx, args.year, headEmail, HEAD_OF_DEPARTMENT, newName);
    }
    if (oldHeadEmail && oldHeadEmail !== headEmail) {
      await revokeHead(
        ctx,
        args.year,
        oldHeadEmail,
        HEAD_OF_DEPARTMENT,
        newName,
      );
    }

    return existing._id;
  },
});

export const removeDepartment = mutation({
  args: { year: v.number(), name: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);
    const department = await getDepartment(ctx, args.year, args.name);
    if (!department) return null;

    await assertNoOpenRequests(ctx, args.year, args.name);
    await assertNobodyHolds(
      ctx,
      args.year,
      args.name,
      (a) => a.department === args.name,
    );
    await assertNoTeamJobs(ctx, args.year, args.name);

    await ctx.db.delete("departments", department._id);
    return null;
  },
});

const financeHeadEmail = async (
  ctx: QueryCtx,
  year: number,
): Promise<string | undefined> =>
  (await getDepartment(ctx, year, (await teamsFor(ctx, year)).finance))
    ?.headEmail;

// Only admins and the Finance Head themselves change Finance settings; a delegate sees them.
export const canEditFinanceSettings = async (
  ctx: QueryCtx,
  year: number,
): Promise<boolean> => {
  const email = await requireEmail(ctx);
  const caller = await optionalProfile(ctx);
  if (caller && (await isAdminProfile(ctx, caller.profile))) return true;
  if ((await financeHeadEmail(ctx, year)) !== email) return false;
  // Next year's Finance Head may not be on staff yet this year.
  return caller !== null || (year > (await yearsNow(ctx)).staffYear && (await getProfile(ctx, email, year)) !== null);
};

// The Director a year's stand-ins are for: that year's, or the year before's until it has one.
const directorForStandIns = async (ctx: QueryCtx, year: number): Promise<string | null> =>
  (await getApprovers(ctx, year, "")).directorEmail ??
  (await getApprovers(ctx, year - 1, "")).directorEmail ??
  null;

const callerIsAdmin = async (ctx: QueryCtx): Promise<boolean> => {
  const caller = await optionalProfile(ctx);
  return caller !== null && (await isAdminProfile(ctx, caller.profile));
};

const requireMaySetStandInFor = async (ctx: QueryCtx, year: number, email: string): Promise<void> => {
  const director = await directorForStandIns(ctx, year);
  if (director && sameEmail(director, email) && !(await callerIsAdmin(ctx))) {
    throw new ConvexError("Only admins set the Director's stand-in.");
  }
};

const requireFinanceSettingsEditor = async (
  ctx: QueryCtx,
  year: number,
  action: string,
): Promise<void> => {
  if (!(await canEditFinanceSettings(ctx, year))) {
    throw new ConvexError(`Only admins or the Finance Head can ${action}.`);
  }
};

const financeSettingsViewer = async (
  ctx: QueryCtx,
  year: number,
): Promise<boolean> => {
  if (await canEditFinanceSettings(ctx, year)) return true;
  const caller = await optionalProfile(ctx);
  if (!caller) return false;
  const head = await financeHeadEmail(ctx, year);
  if (head && (await actAsEmails(ctx, year, caller.email)).has(head)) return true;
  return isMemberOfDepartment(
    caller.profile,
    (await teamsFor(ctx, caller.year)).finance,
  );
};

// canSetDelegations always equals canEdit; released apps still read it.
export const financeSettingsRole = query({
  args: { year: v.number() },
  returns: v.object({
    canView: v.boolean(),
    canEdit: v.boolean(),
    canSetDelegations: v.boolean(),
    // The Director, for an editor who isn't an admin: only admins set their stand-in.
    adminsSetStandInFor: v.optional(v.string()),
  }),
  handler: async (ctx, args) => {
    if ((await optionalEmail(ctx)) === null)
      return { canView: false, canEdit: false, canSetDelegations: false };
    const canEdit = await canEditFinanceSettings(ctx, args.year);
    const canView = canEdit || (await financeSettingsViewer(ctx, args.year));
    // An admin acting as a role sees them only if that role would.
    const caller = await optionalProfile(ctx);
    const lens = caller ? await lensFor(ctx, caller) : null;
    if (caller && lens?.kind === "as") {
      const teams = await teamsFor(ctx, caller.year);
      const roleSees =
        personaIsAdmin(lens.persona, teams) ||
        personaInDepartment(lens.persona, teams.finance, teams);
      return {
        canView: canView && roleSees,
        canEdit: canEdit && roleSees,
        canSetDelegations: canEdit && roleSees,
      };
    }
    const director =
      canEdit && !(await callerIsAdmin(ctx)) ? await directorForStandIns(ctx, args.year) : null;
    return {
      canView,
      canEdit,
      canSetDelegations: canEdit,
      ...(director ? { adminsSetStandInFor: director } : {}),
    };
  },
});

export const setBudgetManager = mutation({
  args: { year: v.number(), email: v.string() },
  handler: async (ctx, args) => {
    await requireFinanceSettingsEditor(
      ctx,
      args.year,
      "set the Budget Manager",
    );
    assertManagedYear(args.year);
    const email = args.email.trim().toLowerCase();
    const profile = await getProfile(ctx, email, args.year);
    const finance = (await teamsFor(ctx, args.year)).finance;
    if (!profile || !isMemberOfDepartment(profile, finance)) {
      throw new ConvexError(
        `The Budget Manager must be from the ${finance} department in ${args.year}.`,
      );
    }
    const settings = await getYearSettings(ctx, args.year);
    if (settings) {
      await ctx.db.patch("yearSettings", settings._id, {
        budgetManagerEmail: email,
      });
      return settings._id;
    }
    return await ctx.db.insert("yearSettings", {
      year: args.year,
      budgetManagerEmail: email,
    });
  },
});

export const addPraiseManager = mutation({
  args: {
    year: v.number(),
    email: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);

    const email = args.email.trim().toLowerCase();

    if (!(await getProfile(ctx, email, args.year))) {
      throw new ConvexError(`${email} has no staff profile for ${args.year}.`);
    }

    const settings = await getYearSettings(ctx, args.year);

    const emails = [
      ...new Set([
        ...(settings?.praiseManagerEmails ?? []).map((managerEmail) =>
          managerEmail.trim().toLowerCase(),
        ),
        email,
      ]),
    ];

    if (settings) {
      await ctx.db.patch("yearSettings", settings._id, {
        praiseManagerEmails: emails,
      });
      return settings._id;
    }

    return await ctx.db.insert("yearSettings", {
      year: args.year,
      praiseManagerEmails: emails,
    });
  },
});

export const removePraiseManager = mutation({
  args: {
    year: v.number(),
    email: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    assertManagedYear(args.year);

    const settings = await getYearSettings(ctx, args.year);
    if (!settings) return null;

    const email = args.email.trim().toLowerCase();

    await ctx.db.patch("yearSettings", settings._id, {
      praiseManagerEmails: (settings.praiseManagerEmails ?? []).filter(
        (managerEmail) => !sameEmail(managerEmail, email),
      ),
    });

    return null;
  },
});

export const setDirectorThreshold = mutation({
  args: { year: v.number(), amount: v.number() },
  handler: async (ctx, args) => {
    await requireFinanceSettingsEditor(
      ctx,
      args.year,
      "change the Director approval threshold",
    );
    assertManagedYear(args.year);
    if (!(args.amount > 0)) {
      throw new ConvexError("Enter a threshold above $0.");
    }
    const settings = await getYearSettings(ctx, args.year);
    if (settings) {
      await ctx.db.patch("yearSettings", settings._id, {
        directorApprovalThreshold: args.amount,
      });
      return settings._id;
    }
    return await ctx.db.insert("yearSettings", {
      year: args.year,
      directorApprovalThreshold: args.amount,
    });
  },
});

export const setEventDirectorThreshold = mutation({
  args: { year: v.number(), amount: v.number() },
  handler: async (ctx, args) => {
    await requireFinanceSettingsEditor(
      ctx,
      args.year,
      "change the event Director approval threshold",
    );
    assertManagedYear(args.year);
    if (!(args.amount > 0)) {
      throw new ConvexError("Enter a threshold above $0.");
    }
    const settings = await getYearSettings(ctx, args.year);
    if (settings) {
      await ctx.db.patch("yearSettings", settings._id, {
        eventDirectorApprovalThreshold: args.amount,
      });
      return settings._id;
    }
    return await ctx.db.insert("yearSettings", {
      year: args.year,
      eventDirectorApprovalThreshold: args.amount,
    });
  },
});

export const financeMembers = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    if ((await optionalEmail(ctx)) === null) return null;
    if (!(await financeSettingsViewer(ctx, args.year))) return null;
    const finance = (await teamsFor(ctx, args.year)).finance;
    const profiles = await ctx.db
      .query("staffProfiles")
      .withIndex("by_year", (q) => q.eq("year", args.year))
      .take(1000);
    return profiles
      .filter((p) => isMemberOfDepartment(p, finance))
      .map((p) => ({ email: p.email, name: p.name ?? null }));
  },
});

export const listDelegations = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    if ((await optionalEmail(ctx)) === null) return null;
    if (!(await financeSettingsViewer(ctx, args.year))) {
      throw new ConvexError(
        "Only admins and the finance team can view delegations.",
      );
    }
    const rows = await ctx.db
      .query("approverDelegations")
      .withIndex("by_year", (q) => q.eq("year", args.year))
      .take(DELEGATION_QUERY_LIMIT);
    return rows.map((r) => ({
      id: r._id,
      fromEmail: r.fromEmail,
      toEmail: r.toEmail,
      awaitingAdmin: r.awaitingAdmin === true,
    }));
  },
});

export const addDelegation = mutation({
  args: {
    year: v.number(),
    fromEmail: v.string(),
    toEmail: v.string(),
    // The one on hold that the caller is confirming: if it has gone, nothing is added in its place.
    confirming: v.optional(v.id("approverDelegations")),
  },
  handler: async (ctx, args) => {
    await requireFinanceSettingsEditor(ctx, args.year, "set delegations");
    assertManagedYear(args.year);
    const fromEmail = args.fromEmail.trim().toLowerCase();
    const toEmail = args.toEmail.trim().toLowerCase();
    if (!fromEmail.includes("@") || !toEmail.includes("@")) {
      throw new ConvexError("Pick both people from the list.");
    }
    if (fromEmail === toEmail) {
      throw new ConvexError("Pick two different people.");
    }
    await requireMaySetStandInFor(ctx, args.year, fromEmail);
    if (!(await getProfile(ctx, fromEmail, args.year))) {
      throw new ConvexError(`${fromEmail} has no profile for ${args.year}.`);
    }
    if (!(await getProfile(ctx, toEmail, args.year))) {
      throw new ConvexError(`${toEmail} has no profile for ${args.year}.`);
    }
    const existing = await ctx.db
      .query("approverDelegations")
      .withIndex("by_year_and_from_and_to", (q) =>
        q
          .eq("year", args.year)
          .eq("fromEmail", fromEmail)
          .eq("toEmail", toEmail),
      )
      .unique();
    if (args.confirming && existing?._id !== args.confirming) {
      if (!existing) throw new ConvexError("That stand-in has been removed, so there's nothing to confirm.");
      if (existing.awaitingAdmin) {
        throw new ConvexError("That stand-in has gone on hold again since you opened it. Check it and confirm again.");
      }
      // Another admin got there first.
      return existing._id;
    }
    if (existing) {
      // Adding one that's on hold confirms it. Only an admin gets this far for the Director.
      return existing.awaitingAdmin ? await takeStandInOffHold(ctx, existing) : existing._id;
    }
    return await ctx.db.insert("approverDelegations", {
      year: args.year,
      fromEmail,
      toEmail,
    });
  },
});

export const removeDelegation = mutation({
  args: { id: v.id("approverDelegations") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get("approverDelegations", args.id);
    await requireFinanceSettingsEditor(ctx, row?.year ?? currentStaffYear(), "remove delegations");
    // Its id changes when it comes off hold, so the same stand-in may still be there and active.
    if (!row) {
      throw new ConvexError("That stand-in was changed or removed by someone else, so nothing was removed. Check the list.");
    }
    await requireMaySetStandInFor(ctx, row.year, row.fromEmail);
    await ctx.db.delete("approverDelegations", args.id);
    return null;
  },
});

const copyYearData = async (ctx: MutationCtx, from: number, to: number) => {
  if (from === to) throw new ConvexError("from and to must differ.");
  const directorBefore = (await getApprovers(ctx, to, "")).directorEmail;
  const counts = {
    divisions: 0,
    departments: 0,
    universities: 0,
    roles: 0,
    profiles: 0,
    budgetManagers: 0,
    directorThresholds: 0,
  };

  for await (const division of ctx.db
    .query("divisions")
    .withIndex("by_year_and_name", (q) => q.eq("year", from))) {
    const existing = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", to).eq("name", division.name),
      )
      .first();
    const fields = { headEmail: division.headEmail };
    if (existing) {
      await ctx.db.patch("divisions", existing._id, fields);
    } else {
      await ctx.db.insert("divisions", {
        year: to,
        name: division.name,
        ...fields,
      });
    }
    counts.divisions++;
  }
  for await (const department of ctx.db
    .query("departments")
    .withIndex("by_year_and_name", (q) => q.eq("year", from))) {
    const existing = await ctx.db
      .query("departments")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", to).eq("name", department.name),
      )
      .first();
    const fields = {
      division: department.division,
      headEmail: department.headEmail,
      colour: department.colour,
    };
    if (existing) {
      await ctx.db.patch("departments", existing._id, fields);
    } else {
      await ctx.db.insert("departments", {
        year: to,
        name: department.name,
        ...fields,
      });
    }
    counts.departments++;
  }
  for await (const university of ctx.db
    .query("universities")
    .withIndex("by_year_and_name", (q) => q.eq("year", from))) {
    const existing = await ctx.db
      .query("universities")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", to).eq("name", university.name),
      )
      .first();
    if (!existing) {
      await ctx.db.insert("universities", { year: to, name: university.name });
    }
    counts.universities++;
  }
  for await (const role of ctx.db
    .query("roles")
    .withIndex("by_year_and_name", (q) => q.eq("year", from))) {
    const existing = await ctx.db
      .query("roles")
      .withIndex("by_year_and_name", (q) =>
        q.eq("year", to).eq("name", role.name),
      )
      .first();
    if (!existing) {
      await ctx.db.insert("roles", {
        year: to,
        name: role.name,
        standsFor: role.standsFor,
      });
    }
    counts.roles++;
  }
  const toSearch = await yearSearchContext(ctx, to);
  for await (const profile of ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", from))) {
    const fields = {
      assignments: assignmentsOf(profile),
      name: profile.name,
      userId: profile.userId,
      importId: profile.importId,
      memberId: profile.memberId,
    };
    const byPerson = profile.importId
      ? await ctx.db
          .query("staffProfiles")
          .withIndex("by_importId", (q) => q.eq("importId", profile.importId))
          .take(100)
      : [];
    const existing =
      byPerson.find((p) => p.year === to) ??
      (await ctx.db
        .query("staffProfiles")
        .withIndex("by_email_and_year", (q) =>
          q.eq("email", profile.email).eq("year", to),
        )
        .first());
    if (existing) {
      await ctx.db.patch("staffProfiles", existing._id, {
        ...fields,
        searchText: await staffSearchText(ctx, { ...fields, email: existing.email, year: to }, toSearch),
      });
    } else {
      await ctx.db.insert("staffProfiles", {
        email: profile.email,
        year: to,
        ...fields,
        searchText: await staffSearchText(ctx, { ...fields, email: profile.email, year: to }, toSearch),
      });
    }
    counts.profiles++;
  }

  const fromSettings = await getYearSettings(ctx, from);
  if (
    fromSettings?.budgetManagerEmail ||
    fromSettings?.praiseManagerEmails?.length ||
    fromSettings?.directorApprovalThreshold !== undefined ||
    fromSettings?.eventDirectorApprovalThreshold !== undefined
  ) {
    const toSettings = await getYearSettings(ctx, to);
    const patch: {
      budgetManagerEmail?: string;
      praiseManagerEmails?: string[];
      directorApprovalThreshold?: number;
      eventDirectorApprovalThreshold?: number;
    } = {};
    if (fromSettings.praiseManagerEmails?.length) {
      patch.praiseManagerEmails = fromSettings.praiseManagerEmails;
    }
    if (fromSettings.eventDirectorApprovalThreshold !== undefined) {
      patch.eventDirectorApprovalThreshold =
        fromSettings.eventDirectorApprovalThreshold;
    }
    if (fromSettings.budgetManagerEmail) {
      patch.budgetManagerEmail = fromSettings.budgetManagerEmail;
      counts.budgetManagers++;
    }
    if (fromSettings.directorApprovalThreshold !== undefined) {
      patch.directorApprovalThreshold = fromSettings.directorApprovalThreshold;
      counts.directorThresholds++;
    }
    if (toSettings) {
      await ctx.db.patch("yearSettings", toSettings._id, patch);
    } else {
      await ctx.db.insert("yearSettings", { year: to, ...patch });
    }
  }

  let directorEmail: string | undefined;
  for await (const profile of ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", to))) {
    if (rolesOf(profile).includes(DIRECTOR)) {
      directorEmail = profile.email;
      break;
    }
  }
  const toSettingsId = await changeDirector(ctx, to, directorBefore, directorEmail);
  await ctx.db.patch("yearSettings", toSettingsId, {
    rolloverCopiedFrom: from,
    rolloverCompletedAt: Date.now(),
  });

  await settleTeamsAfterCopy(ctx, to);
  return counts;
};

type CopyYearCounts = Awaited<ReturnType<typeof copyYearData>>;

const alreadyCopiedFrom = async (
  ctx: MutationCtx,
  from: number,
  to: number,
): Promise<boolean> => {
  const settings = await getYearSettings(ctx, to);
  return (
    settings?.rolloverCopiedFrom === from &&
    settings.rolloverCompletedAt !== undefined
  );
};

export const copyYear = internalMutation({
  args: {
    from: v.number(),
    to: v.number(),
    force: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (!args.force && (await alreadyCopiedFrom(ctx, args.from, args.to))) {
      throw new ConvexError(
        `${args.to} was already copied from ${args.from}. Pass force:true to overwrite.`,
      );
    }
    return await copyYearData(ctx, args.from, args.to);
  },
});

const PREFILL_NOTIFY_EMAILS = ["info@sow.org.au", "it@sow.org.au"] as const;

// Runs as the staff year changes on 1 October. The new year was prefilled a year
// earlier, so a Budget Manager, Praise Manager or threshold set since then may be missing from
// it: fill any gap from the year that just ended, and never overwrite.
export const carryFinanceSettingsForward = internalMutation({
  args: {},
  handler: async (ctx) => {
    const year = currentStaffYear();
    const previous = await getYearSettings(ctx, year - 1);
    if (!previous) return { carried: [] };
    const settings = await getYearSettings(ctx, year);
    const patch: {
      budgetManagerEmail?: string;
      praiseManagerEmails?: string[];
      directorApprovalThreshold?: number;
      eventDirectorApprovalThreshold?: number;
    } = {};
    if (
      settings?.directorApprovalThreshold === undefined &&
      previous.directorApprovalThreshold !== undefined
    ) {
      patch.directorApprovalThreshold = previous.directorApprovalThreshold;
    }
    if (
      settings?.eventDirectorApprovalThreshold === undefined &&
      previous.eventDirectorApprovalThreshold !== undefined
    ) {
      patch.eventDirectorApprovalThreshold =
        previous.eventDirectorApprovalThreshold;
    }
    if (!settings?.budgetManagerEmail && previous.budgetManagerEmail) {
      const profile = await getProfile(ctx, previous.budgetManagerEmail, year);
      if (
        profile &&
        isMemberOfDepartment(profile, (await teamsFor(ctx, year)).finance)
      ) {
        patch.budgetManagerEmail = previous.budgetManagerEmail;
      }
    }
    // Only when the new year has never had a list: an emptied one stays empty.
    if (settings?.praiseManagerEmails === undefined && previous.praiseManagerEmails?.length) {
      // Only those still on staff in the new year can review music requests.
      const stillStaff: string[] = [];
      for (const email of previous.praiseManagerEmails) {
        if (await getProfile(ctx, email, year)) stillStaff.push(email);
      }
      if (stillStaff.length > 0) patch.praiseManagerEmails = stillStaff;
    }
    const carried = Object.keys(patch);
    if (carried.length === 0) return { carried };
    if (settings) await ctx.db.patch("yearSettings", settings._id, patch);
    else await ctx.db.insert("yearSettings", { year, ...patch });
    console.log(
      `carryFinanceSettingsForward: ${year} took ${carried.join(", ")} from ${year - 1}`,
    );
    return { carried };
  },
});

const prefillNextStaffYearHandler = async (ctx: MutationCtx) => {
  const from = incomingStaffYear();
  const to = from + 1;
  const recomputeInsights = async () => {
    await ctx.scheduler.runAfter(0, internal.attendanceMetrics.recomputeAll, {
      staffYear: from,
    });
  };
  if (await alreadyCopiedFrom(ctx, from, to)) {
    console.log(
      `prefillNextStaffYear: skipping — ${to} already copied from ${from}`,
    );
    await recomputeInsights();
    return {
      skipped: true as const,
      from,
      to,
      divisions: 0,
      departments: 0,
      universities: 0,
      roles: 0,
      profiles: 0,
      budgetManagers: 0,
      directorThresholds: 0,
    };
  }
  const counts: CopyYearCounts = await copyYearData(ctx, from, to);
  const subject = `The SHED: staff year prefill, ${from} copied to ${to}`;
  const siteUrl = env("SITE_URL") ?? env("APP_URL") ?? "unknown";
  const body = [
    `The annual staff-year prefill ran and copied ${from} into ${to}.`,
    "",
    "Copied:",
    `  Divisions:    ${counts.divisions}`,
    `  Departments:  ${counts.departments}`,
    `  Universities: ${counts.universities}`,
    `  Roles:        ${counts.roles}`,
    `  Staff profiles: ${counts.profiles}`,
    `  Budget manager: ${counts.budgetManagers === 1 ? "yes" : "none"}`,
    `  Director threshold: ${counts.directorThresholds === 1 ? "yes" : "none"}`,
    "",
    `${to} is now ready to configure in The SHED as the next staff year after ${from}.`,
    "",
    `Deployment: ${siteUrl}`,
  ].join("\n");
  for (const address of PREFILL_NOTIFY_EMAILS) {
    await ctx.scheduler.runAfter(0, internal.emails.send, {
      to: address,
      subject,
      body,
    });
  }
  await recomputeInsights();
  return { skipped: false as const, from, to, ...counts };
};

export const prefillNextStaffYear = internalMutation({
  args: {},
  handler: prefillNextStaffYearHandler,
});

const ORG_STRUCTURE: Record<string, string[]> = {
  Governance: ["Data and IT", "Finance", "Compliance"],
  Engagement: ["Marketing", "Alumni"],
  "Human Resources": ["People and Culture", "Training and Development"],
  Operations: ["Events", "Missions", CHAPLAINCY_DEPARTMENT],
};

const UNIVERSITIES = [
  "Macquarie University",
  "University of New South Wales",
  "University of Sydney",
  "University of Technology, Sydney",
  "Western Sydney University",
];

export const seed = internalMutation({
  args: { adminEmail: v.string() },
  handler: async (ctx, args) => {
    const year = currentStaffYear();
    const email = args.adminEmail.trim().toLowerCase();

    const oldDepartments = await ctx.db
      .query("departments")
      .withIndex("by_year_and_name", (q) => q.eq("year", year))
      .take(200);
    const headsByName: Record<string, string | undefined> = {};
    const coloursByName: Record<string, string | undefined> = {};
    for (const department of oldDepartments) {
      headsByName[department.name] = department.headEmail;
      coloursByName[department.name] = department.colour;
      await ctx.db.delete("departments", department._id);
    }
    const oldDivisions = await ctx.db
      .query("divisions")
      .withIndex("by_year_and_name", (q) => q.eq("year", year))
      .take(200);
    const divisionHeadsByName: Record<string, string | undefined> = {};
    for (const division of oldDivisions) {
      divisionHeadsByName[division.name] = division.headEmail;
      await ctx.db.delete("divisions", division._id);
    }

    for (const [division, departments] of Object.entries(ORG_STRUCTURE)) {
      await ctx.db.insert("divisions", {
        year,
        name: division,
        headEmail: divisionHeadsByName[division],
      });
      for (const name of departments) {
        await ctx.db.insert("departments", {
          year,
          name,
          division,
          headEmail: headsByName[name],
          colour: coloursByName[name],
        });
      }
    }

    for (const name of UNIVERSITIES) {
      const existing = await ctx.db
        .query("universities")
        .withIndex("by_year_and_name", (q) =>
          q.eq("year", year).eq("name", name),
        )
        .unique();
      if (!existing) {
        await ctx.db.insert("universities", { year, name });
      }
    }

    const profile = await getProfile(ctx, email, year);
    if (!profile) {
      const assignments = [{ role: STAFF_ROLE, department: "Data and IT" }];
      await ctx.db.insert("staffProfiles", {
        email,
        year,
        assignments,
        searchText: await staffSearchText(ctx, { email, year, assignments }),
      });
    }
    return { year, admin: email };
  },
});
