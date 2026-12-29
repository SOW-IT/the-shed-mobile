import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, MutationCtx, query } from "./_generated/server";
import { isMemberOfDepartment, rolloverGraceEndMs, withinRolloverAuthGrace } from "../shared/flow";
import {
  cleanNameList,
  DEFAULT_GRIEVANCE_CATEGORIES,
  DEFAULT_GRIEVANCE_DEPARTMENTS,
  grievanceDetailLines,
  grievanceProblem,
  grievanceRef,
  isOpenGrievance,
  MAX_GRIEVANCE_DEPARTMENTS,
  MAX_GRIEVANCE_OPTION,
  MAX_GRIEVANCE_OPTIONS,
  MAX_GRIEVANCE_TEXT,
  normalizeGrievance,
  OPEN_GRIEVANCE_STATUSES,
} from "../shared/grievances";
import { grievanceFields } from "./grievanceData";
import {
  accountsWith,
  Ctx,
  currentStaffYear,
  nameOf,
  nameWithoutEmail,
  optionalEmail,
  optionalProfile,
  optionalUser,
  profileForCurrentYear,
} from "./model";
import { appUrl, notify } from "./requests";
import { personaDepartment } from "../shared/actingAs";
import { lensFor } from "./actingAs";
import { teamsFor } from "./teamJobs";

type Grievance = Doc<"grievances">;

const LIST_LIMIT = 500;
const CARRY_BATCH = 100;
const EVENTS_LIMIT = 200;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_EMAIL = 3;
const MAX_GLOBAL = 30;
const PRUNE_BATCH = 50;

export const grievanceUrl = (g: Pick<Grievance, "_id">) => `/grievances/${g._id}`;

async function readSettings(ctx: Ctx) {
  const row = await ctx.db.query("grievanceSettings").first();
  return {
    departments: row?.departments ?? DEFAULT_GRIEVANCE_DEPARTMENTS,
    categories: row?.categories ?? DEFAULT_GRIEVANCE_CATEGORIES,
  };
}

async function saveSettings(
  ctx: MutationCtx,
  patch: Partial<{ departments: string[]; categories: string[] }>
) {
  const row = await ctx.db.query("grievanceSettings").first();
  if (row) await ctx.db.patch("grievanceSettings", row._id, patch);
  else await ctx.db.insert("grievanceSettings", { ...(await readSettings(ctx)), ...patch });
}

// Called when an admin renames a department. This year's rename swaps the
// name; renaming next year's adds the new name so this year's team keeps working.
export async function renameGrievanceDepartment(
  ctx: MutationCtx,
  year: number,
  oldName: string,
  newName: string
) {
  const { departments } = await readSettings(ctx);
  if (!departments.includes(oldName) || departments.includes(newName)) return;
  await saveSettings(ctx, {
    departments:
      year === currentStaffYear()
        ? departments.map((d) => (d === oldName ? newName : d))
        : [...departments, newName],
  });
}

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((value, i) => value === b[i]);

const inDepartments = (profile: Doc<"staffProfiles">, departments: string[]) =>
  departments.some((d) => isMemberOfDepartment(profile, d));

export async function grievanceTeam(ctx: Ctx, departmentList?: string[]): Promise<string[]> {
  const departments = departmentList ?? (await readSettings(ctx)).departments;
  const emails = new Set<string>();
  for await (const profile of ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", currentStaffYear()))) {
    if (inDepartments(profile, departments)) emails.add(profile.email);
  }
  return [...emails].sort();
}

// Department heads always hold an assignment in their department, so this covers them too.
async function handlerEmail(ctx: Ctx): Promise<string | null> {
  const caller = await optionalProfile(ctx);
  if (!caller) return null;
  const { departments } = await readSettings(ctx);
  return inDepartments(caller.profile, departments) ? caller.email : null;
}

async function openHeldBy(ctx: Ctx, email: string): Promise<number> {
  let count = 0;
  for await (const _ of ctx.db
    .query("grievances")
    .withIndex("by_assigneeEmail_and_status", (q) =>
      q.eq("assigneeEmail", email).eq("status", "IN_PROGRESS")
    )) {
    count++;
  }
  return count;
}

const HANDOVER_DEADLINE = "31 December";

// The team's view, for screens and badges. An admin on the team who is acting
// as a role outside it sees what that role would; handling still needs the team.
async function viewingAsHandler(ctx: Ctx): Promise<string | null> {
  const email = await handlerEmail(ctx);
  const caller = email ? await optionalProfile(ctx) : null;
  if (!email || !caller) return null;
  const lens = await lensFor(ctx, caller);
  if (lens.kind !== "as") return email;
  const department = personaDepartment(lens.persona, await teamsFor(ctx, caller.year));
  return department !== null && (await readSettings(ctx)).departments.includes(department)
    ? email
    : null;
}

async function requireHandler(ctx: Ctx): Promise<string> {
  const email = await handlerEmail(ctx);
  if (!email) throw new ConvexError("Only the grievance team can do this.");
  return email;
}

async function requireOpen(ctx: Ctx, id: Id<"grievances">): Promise<Grievance> {
  const grievance = await ctx.db.get("grievances", id);
  if (!grievance) throw new ConvexError("We couldn't find that grievance.");
  if (!isOpenGrievance(grievance.status)) {
    throw new ConvexError("This grievance is already closed.");
  }
  return grievance;
}

const logEvent = async (
  ctx: MutationCtx,
  grievanceId: Id<"grievances">,
  actorEmail: string,
  action: string,
  detail?: string
) => {
  await ctx.db.insert("grievanceEvents", { grievanceId, action, actorEmail, detail });
};

/** Only notices to whoever raised a grievance have this title; the team's say what happened. */
const RAISER_TITLE = "Grievance update";

async function tellSubmitter(
  ctx: MutationCtx,
  g: Grievance,
  opts: { actor: string; subject: string; body: string; replyTo?: string }
) {
  const link = g.accountEmail ? `\n\nFollow it in The SHED: ${appUrl(grievanceUrl(g))}` : "";
  await ctx.scheduler.runAfter(0, internal.emails.send, {
    to: g.email,
    subject: opts.subject,
    body: `Hi ${g.name},\n\n${opts.body}${link}\n\nBlessings,\nThe SOW team`,
    ...(opts.replyTo ? { replyTo: opts.replyTo } : {}),
  });
  if (g.accountEmail && !(await canGoByEmail(ctx, g.accountEmail))) {
    await ctx.db.patch("grievances", g._id, { keptUpdates: [...(g.keptUpdates ?? []), opts.subject] });
    return;
  }
  await notify(ctx, {
    to: g.accountEmail,
    actor: opts.actor,
    subject: opts.subject,
    pushTitle: RAISER_TITLE,
    body: opts.subject,
    url: grievanceUrl(g),
    grievanceId: g._id,
    email: false,
  });
}

// In-app and push only: grievances never go to a team inbox.
async function tellTeam(
  ctx: MutationCtx,
  g: Grievance,
  opts: {
    actor: string | undefined;
    title: string;
    body: string;
    personal?: { to: string; title: string; body: string };
  }
) {
  for (const to of await grievanceTeam(ctx)) {
    if (to === g.accountEmail) continue;
    const message = opts.personal?.to === to ? opts.personal : opts;
    await notify(ctx, {
      to,
      actor: opts.actor,
      subject: message.title,
      body: message.body,
      url: grievanceUrl(g),
      grievanceId: g._id,
      email: false,
    });
  }
}

const raisedByAccount = (ctx: Ctx, userId: Id<"users">) =>
  ctx.db.query("grievances").withIndex("by_raisedBy_and_accountEmail", (q) => q.eq("raisedBy", userId));

/** Those with no account recorded, which go by the email. */
const raisedWithOnly = (ctx: Ctx, email: string) =>
  ctx.db
    .query("grievances")
    .withIndex("by_accountEmail_and_raisedBy", (q) => q.eq("accountEmail", email).eq("raisedBy", undefined));

/** Whether an email is enough to say whose something is. */
const canGoByEmail = async (ctx: Ctx, email: string) => (await accountsWith(ctx, email)) < 2;

/** Whether one with no account recorded is certain to be this account's. */
const canBeFrom = async (ctx: Ctx, g: Grievance, email: string, account: Doc<"users"> | null) =>
  (account === null || account._creationTime <= g._creationTime) && (await canGoByEmail(ctx, email));

/** The notices to whoever raised it, at most `limit`. A handler can have some of the team's about the same one. */
const noticesToRaiser = async (ctx: MutationCtx, email: string, grievanceId: Id<"grievances">, limit = Infinity) => {
  const notices: Doc<"notifications">[] = [];
  for await (const notice of ctx.db
    .query("notifications")
    .withIndex("by_user_and_grievance_and_read", (q) => q.eq("userEmail", email).eq("grievanceId", grievanceId))) {
    if (notice.title === RAISER_TITLE) notices.push(notice);
    if (notices.length === limit) break;
  }
  return notices;
};

/** Takes them out of the feed, and keeps the unread ones for later. */
async function keepBackNotices(ctx: MutationCtx, g: Grievance) {
  if (!g.accountEmail) return;
  const notices = await noticesToRaiser(ctx, g.accountEmail, g._id);
  if (notices.length === 0) return;
  for (const notice of notices) await ctx.db.delete("notifications", notice._id);
  await ctx.db.patch("grievances", g._id, {
    keptUpdates: [...(g.keptUpdates ?? []), ...notices.filter((n) => !n.read).map((n) => n.body)],
  });
}

/** The team's notices go with a handler's assignments; those to whoever raised one, with settleGrievances. */
export async function moveTeamNotices(ctx: MutationCtx, from: string, to: string) {
  const notices = await ctx.db
    .query("notifications")
    .withIndex("by_user_and_grievance_and_read", (q) => q.eq("userEmail", from).gt("grievanceId", undefined))
    .collect();
  for (const { _id, title } of notices) {
    if (title !== RAISER_TITLE) await ctx.db.patch("notifications", _id, { userEmail: to });
  }
}

/**
 * For one where it isn't certain whose it is: only the team keeps it. Changes at most `limit` rows and says how many.
 * Its email goes last: it's how the next pass finds the notices that are left.
 */
async function leaveWithTeam(ctx: MutationCtx, g: Grievance, limit = Infinity): Promise<number> {
  const notices = g.accountEmail ? await noticesToRaiser(ctx, g.accountEmail, g._id, limit) : [];
  for (const notice of notices) await ctx.db.delete("notifications", notice._id);
  if (notices.length === limit) return limit;
  await ctx.db.patch("grievances", g._id, { accountEmail: undefined, keptUpdates: undefined });
  return notices.length + 1;
}

/** Runs `settle` on each, which has to take it out of `next`'s range. */
async function settleEach(next: () => Promise<Grievance | null>, settle: (g: Grievance) => Promise<void>) {
  for (let g = await next(); g; g = await next()) await settle(g);
}

/**
 * At each sign-in: records whose the grievances from before raisedBy are, where that is certain, and brings the
 * account's own to its email. `oldEmails` are those its staff profiles had until now. Reads only what has to change.
 */
export async function settleGrievances(ctx: MutationCtx, userId: Id<"users">, email: string, oldEmails: string[]) {
  const account = await ctx.db.get("users", userId);
  for (const old of oldEmails) {
    const vacated = (await accountsWith(ctx, old)) === 0;
    await settleEach(
      () => raisedWithOnly(ctx, old).first(),
      async (g) => {
        if (vacated && (await canBeFrom(ctx, g, old, account))) {
          await ctx.db.patch("grievances", g._id, { raisedBy: userId });
        } else await leaveWithTeam(ctx, g);
      }
    );
  }

  const alone = await canGoByEmail(ctx, email);
  if (alone) {
    await settleEach(
      () => raisedWithOnly(ctx, email).first(),
      async (g) => {
        if (await canBeFrom(ctx, g, email, account)) await ctx.db.patch("grievances", g._id, { raisedBy: userId });
        else await leaveWithTeam(ctx, g);
      }
    );
  } else {
    for await (const g of ctx.db
      .query("grievances")
      .withIndex("by_accountEmail_and_raisedBy", (q) => q.eq("accountEmail", email))) {
      await keepBackNotices(ctx, g);
    }
  }

  const elsewhere = async () => {
    const before = await ctx.db
      .query("grievances")
      .withIndex("by_raisedBy_and_accountEmail", (q) => q.eq("raisedBy", userId).lt("accountEmail", email))
      .first();
    if (before) return before;
    return await ctx.db
      .query("grievances")
      .withIndex("by_raisedBy_and_accountEmail", (q) => q.eq("raisedBy", userId).gt("accountEmail", email))
      .first();
  };
  await settleEach(elsewhere, async (g) => {
    if (!alone) await keepBackNotices(ctx, g);
    else if (g.accountEmail) {
      for (const notice of await noticesToRaiser(ctx, g.accountEmail, g._id)) {
        await ctx.db.patch("notifications", notice._id, { userEmail: email });
      }
    }
    await ctx.db.patch("grievances", g._id, { accountEmail: email });
  });

  if (!alone) return;
  await settleEach(
    () =>
      ctx.db
        .query("grievances")
        .withIndex("by_raisedBy_and_keptUpdates", (q) => q.eq("raisedBy", userId).gt("keptUpdates", undefined))
        .first(),
    async (g) => {
      // In the feed only, with no push: they aren't new.
      for (const body of g.keptUpdates ?? []) {
        await ctx.db.insert("notifications", { userEmail: email, title: RAISER_TITLE, body, url: grievanceUrl(g), grievanceId: g._id, read: false });
      }
      await ctx.db.patch("grievances", g._id, { keptUpdates: undefined });
    }
  );
}

// Signed-in people are limited per account only; the shared cap applies to
// signed-out sending, so it can't lock out anyone who signs in.
async function checkRateLimit(ctx: MutationCtx, fromEmail: string, signedIn: boolean) {
  const now = Date.now();
  const mine = (
    await ctx.db
      .query("grievanceRateLimit")
      .withIndex("by_email_and_time", (q) =>
        q.eq("fromEmail", fromEmail).gt("submittedAt", now - RATE_WINDOW_MS)
      )
      .take(2 * MAX_PER_EMAIL)
  ).filter((row) => row.signedIn === signedIn);
  if (mine.length >= MAX_PER_EMAIL) {
    throw new ConvexError("You've sent a few grievances recently. Please wait an hour.");
  }
  const everyone = signedIn
    ? []
    : await ctx.db
        .query("grievanceRateLimit")
        .withIndex("by_signedIn_and_time", (q) =>
          q.eq("signedIn", false).gt("submittedAt", now - RATE_WINDOW_MS)
        )
        .take(MAX_GLOBAL);
  if (everyone.length >= MAX_GLOBAL) {
    throw new ConvexError(
      "The grievance form is busy right now. Please sign in, or try again later."
    );
  }
  const stale = await ctx.db
    .query("grievanceRateLimit")
    .withIndex("by_time", (q) => q.lte("submittedAt", now - RATE_WINDOW_MS))
    .take(PRUNE_BATCH);
  for (const row of stale) await ctx.db.delete("grievanceRateLimit", row._id);
  await ctx.db.insert("grievanceRateLimit", { fromEmail, signedIn, submittedAt: now });
}

export const settings = query({
  args: {},
  handler: async (ctx) => await readSettings(ctx),
});

const STALE =
  "Someone else changed this while you were editing. Close it and open it again to see their changes.";

export const setDepartments = mutation({
  // `expected` is the list the editor started from, so a stale edit can't undo someone else's.
  args: { departments: v.array(v.string()), expected: v.array(v.string()) },
  handler: async (ctx, args) => {
    await requireHandler(ctx);
    const cleaned = cleanNameList(args.departments, {
      one: "department",
      max: MAX_GRIEVANCE_DEPARTMENTS,
      maxLength: MAX_GRIEVANCE_OPTION,
    });
    if ("problem" in cleaned) throw new ConvexError(cleaned.problem);
    if (!sameList((await readSettings(ctx)).departments, args.expected)) {
      throw new ConvexError(STALE);
    }
    if ((await grievanceTeam(ctx, cleaned.list)).length === 0) {
      throw new ConvexError(
        `Nobody in ${cleaned.list.join(", ")} has a role in ${currentStaffYear()}, so nobody could see or handle grievances.`
      );
    }
    await saveSettings(ctx, { departments: cleaned.list });
    return null;
  },
});

export const setCategories = mutation({
  args: { categories: v.array(v.string()), expected: v.array(v.string()) },
  handler: async (ctx, args) => {
    await requireHandler(ctx);
    const cleaned = cleanNameList(args.categories, {
      one: "option",
      max: MAX_GRIEVANCE_OPTIONS,
      maxLength: MAX_GRIEVANCE_OPTION,
    });
    if ("problem" in cleaned) throw new ConvexError(cleaned.problem);
    if (!sameList((await readSettings(ctx)).categories, args.expected)) {
      throw new ConvexError(STALE);
    }
    await saveSettings(ctx, { categories: cleaned.list });
    return null;
  },
});

export const submit = mutation({
  args: grievanceFields,
  handler: async (ctx, args) => {
    const accountEmail = (await optionalEmail(ctx)) ?? undefined;
    const input = normalizeGrievance({ ...args, email: accountEmail ?? args.email });
    const problem = grievanceProblem(input, (await readSettings(ctx)).categories);
    if (problem) throw new ConvexError(problem);
    await checkRateLimit(ctx, input.email, accountEmail !== undefined);

    const id = await ctx.db.insert("grievances", {
      ...input,
      ref: crypto.randomUUID(),
      year: currentStaffYear(),
      submittedAt: Date.now(),
      accountEmail,
      raisedBy: (await optionalUser(ctx))?._id,
      status: "SUBMITTED",
    });
    await logEvent(ctx, id, input.email, "submitted");

    const g = (await ctx.db.get("grievances", id)) as Grievance;
    await tellSubmitter(ctx, g, {
      actor: input.email,
      subject: "We've received your grievance",
      body:
        "Thank you for telling us. Your grievance has gone to SOW's grievance team, and only they can see it. " +
        "We'll email you when someone is looking after it and when it's resolved, " +
        "and you can reply to those emails to talk with them.\n\n" +
        grievanceDetailLines(g).join("\n\n"),
    });
    await tellTeam(ctx, g, {
      actor: accountEmail,
      title: "New grievance",
      body: `Grievance ${grievanceRef(g.ref)} is waiting for someone to take it on.`,
    });
    return id;
  },
});

export const assign = mutation({
  args: { id: v.id("grievances"), assigneeEmail: v.string() },
  handler: async (ctx, args) => {
    const actor = await requireHandler(ctx);
    const g = await requireOpen(ctx, args.id);
    if (!(await grievanceTeam(ctx)).includes(args.assigneeEmail)) {
      throw new ConvexError("Grievances can only be given to someone on the grievance team.");
    }
    if (g.assigneeEmail === args.assigneeEmail) return null;
    const first = g.status === "SUBMITTED";
    await ctx.db.patch("grievances", g._id, {
      assigneeEmail: args.assigneeEmail,
      ...(first ? { status: "IN_PROGRESS" as const, inProgressAt: Date.now() } : {}),
    });
    const assignee = (await nameOf(ctx, args.assigneeEmail)) as string;
    const taken = args.assigneeEmail === actor;
    await logEvent(ctx, g._id, actor, taken ? "taken" : "assigned", taken ? undefined : assignee);
    await tellSubmitter(ctx, g, {
      actor,
      replyTo: args.assigneeEmail,
      ...(first
        ? {
            subject: "Your grievance is in progress",
            body: `${assignee} from SOW's grievance team is looking after your grievance. They may contact you to talk it through, and you can reply to this email to reach them.`,
          }
        : {
            subject: "Someone new is looking after your grievance",
            body: `${assignee} from SOW's grievance team is now looking after your grievance. Reply to this email to reach them.`,
          }),
    });
    const ref = grievanceRef(g.ref);
    const actorName = (await nameOf(ctx, actor)) as string;
    await tellTeam(ctx, g, {
      actor,
      title: taken ? `${assignee} took on grievance ${ref}` : `Grievance ${ref} given to ${assignee}`,
      body: taken ? `${assignee} is looking after it.` : `${actorName} gave it to ${assignee}.`,
      personal: {
        to: args.assigneeEmail,
        title: `You're looking after grievance ${ref}`,
        body: `${actorName} gave it to you.`,
      },
    });
    return null;
  },
});

export const close = mutation({
  args: {
    id: v.id("grievances"),
    outcome: v.union(v.literal("RESOLVED"), v.literal("NOT_PROCEEDING")),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    const actor = await requireHandler(ctx);
    const note = args.note.trim();
    if (!note) {
      throw new ConvexError("Add a note for the person who raised it. We'll email it to them.");
    }
    if (note.length > MAX_GRIEVANCE_TEXT) {
      throw new ConvexError(`The note can be at most ${MAX_GRIEVANCE_TEXT} characters.`);
    }
    const g = await requireOpen(ctx, args.id);
    if (args.outcome === "RESOLVED" && g.status === "SUBMITTED") {
      throw new ConvexError("Take the grievance on before marking it resolved.");
    }
    await ctx.db.patch("grievances", g._id, {
      status: args.outcome,
      closedAt: Date.now(),
      closedBy: actor,
      closingNote: note,
    });
    const resolved = args.outcome === "RESOLVED";
    await logEvent(ctx, g._id, actor, resolved ? "resolved" : "not-proceeding", note);
    await tellSubmitter(ctx, g, {
      actor,
      replyTo: g.assigneeEmail ?? actor,
      subject: resolved ? "Your grievance has been resolved" : "An update on your grievance",
      body: `${
        resolved
          ? `Your grievance has been resolved.\n\nOutcome: ${note}`
          : `Your grievance won't be taken further.\n\nReason: ${note}`
      }\n\nIf you'd like to talk about it, reply to this email.`,
    });
    const ref = grievanceRef(g.ref);
    await tellTeam(ctx, g, {
      actor,
      title: resolved ? `Grievance ${ref} resolved` : `Grievance ${ref} closed, not proceeding`,
      body: `${(await nameOf(ctx, actor)) as string} ${resolved ? "resolved" : "closed"} it.`,
    });
    return null;
  },
});

/**
 * Deletes the grievances this account raised, open or closed, each with its history and everyone's notifications
 * about it. At most `batch` rows a pass; says whether more may be left. One they only look after is someone else's
 * and stays, still assigned to them as when a handler leaves the team, until the team passes it on. One sent signed
 * out stays too: anyone could have typed that email. So does one where it isn't certain whose it is, with the team.
 */
export const forgetGrievancesOf = async (
  ctx: MutationCtx,
  userId: Id<"users">,
  email: string | undefined,
  batch: number
): Promise<boolean> => {
  let left = batch;
  const account = await ctx.db.get("users", userId);
  while (left > 0) {
    const g = (await raisedByAccount(ctx, userId).first()) ?? (email ? await raisedWithOnly(ctx, email).first() : null);
    if (!g) return false;
    if (!g.raisedBy && email && !(await canBeFrom(ctx, g, email, account))) {
      if (left < batch) break;
      left -= await leaveWithTeam(ctx, g, left);
      continue;
    }
    const events = await ctx.db
      .query("grievanceEvents")
      .withIndex("by_grievance", (q) => q.eq("grievanceId", g._id))
      .take(left);
    for (const event of events) await ctx.db.delete("grievanceEvents", event._id);
    left -= events.length;
    if (left === 0) break;
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_grievance", (q) => q.eq("grievanceId", g._id))
      .take(left);
    for (const row of notifications) await ctx.db.delete("notifications", row._id);
    left -= notifications.length;
    // The grievance goes last: it's how the next pass finds the rest.
    if (left === 0) break;
    await ctx.db.delete("grievances", g._id);
    left--;
  }
  return true;
};

// 1 October: grievances still open move to the new staff year's list.
export const carryForward = internalMutation({
  args: {},
  handler: async (ctx) => {
    const year = currentStaffYear();
    let moved = 0;
    for (const status of OPEN_GRIEVANCE_STATUSES) {
      // Each moved grievance leaves the range, so keep taking batches until none are left.
      for (;;) {
        const batch = await ctx.db
          .query("grievances")
          .withIndex("by_status_and_year", (q) => q.eq("status", status).lt("year", year))
          .take(CARRY_BATCH);
        if (batch.length === 0) break;
        for (const g of batch) {
          await ctx.db.patch("grievances", g._id, { year });
          await logEvent(ctx, g._id, "system", "carried-over", `${g.year} → ${year}`);
          moved++;
        }
      }
    }
    return { moved };
  },
});

export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const isHandler = (await viewingAsHandler(ctx)) !== null;
    const outgoing = isHandler && !(await grievanceTeam(ctx)).includes(email);
    return {
      email,
      isHandler,
      handover: outgoing
        ? { open: await openHeldBy(ctx, email), until: rolloverGraceEndMs(currentStaffYear()) }
        : null,
    };
  },
});

// 1 December: whoever still looks after open grievances without a role on
// this year's team is asked to hand them over before the rollover grace ends.
export const remindOutgoingHandlers = internalMutation({
  args: {},
  handler: async (ctx) => {
    const year = currentStaffYear();
    if (!withinRolloverAuthGrace(year)) return { reminded: 0 };
    const team = new Set(await grievanceTeam(ctx));
    const { departments } = await readSettings(ctx);
    const held = new Map<string, number>();
    for await (const g of ctx.db
      .query("grievances")
      .withIndex("by_status_and_year", (q) => q.eq("status", "IN_PROGRESS"))) {
      if (!g.assigneeEmail || team.has(g.assigneeEmail)) continue;
      held.set(g.assigneeEmail, (held.get(g.assigneeEmail) ?? 0) + 1);
    }
    for (const email of held.keys()) {
      const holder = await profileForCurrentYear(ctx, email);
      if (!holder || !inDepartments(holder.profile, departments)) held.delete(email);
    }
    for (const [email, open] of held) {
      const count = open === 1 ? "1 open grievance" : `${open} open grievances`;
      await notify(ctx, {
        to: email,
        subject: `Hand over your grievances by ${HANDOVER_DEADLINE}`,
        body:
          `You're looking after ${count} but aren't on ${year}'s grievance team. ` +
          `Give them to someone on the team, or resolve them, by ${HANDOVER_DEADLINE}; after that you won't be able to open them.`,
        url: "/grievances?tab=submitted",
      });
    }
    return { reminded: held.size };
  },
});

const withoutUpkeep = ({ raisedBy: _raisedBy, keptUpdates: _keptUpdates, ...rest }: Grievance) => rest;

// Staff emails are for people with a staff profile; the names are sent beside them.
const withoutStaffEmails = <G extends { assigneeEmail?: string; closedBy?: string }>(grievance: G): G => ({
  ...grievance,
  assigneeEmail: undefined,
  closedBy: undefined,
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const user = await optionalUser(ctx);
    const rows = [
      ...(user ? await raisedByAccount(ctx, user._id).order("desc").take(LIST_LIMIT) : []),
      ...((await canGoByEmail(ctx, email)) ? await raisedWithOnly(ctx, email).order("desc").take(LIST_LIMIT) : []).filter(
        (g) => !user || user._creationTime <= g._creationTime
      ),
    ]
      .sort((a, b) => b._creationTime - a._creationTime)
      .slice(0, LIST_LIMIT);
    const onStaff = (await optionalProfile(ctx)) !== null;
    // The reference is for the team only.
    return rows.map(withoutUpkeep).map(({ ref: _ref, ...rest }) => (onStaff ? rest : withoutStaffEmails(rest)));
  },
});

// Only years grievances have been listed in, newest first, always including this one.
export const years = query({
  args: {},
  handler: async (ctx) => {
    if (!(await viewingAsHandler(ctx))) return null;
    const years = new Set([currentStaffYear()]);
    let row = await ctx.db.query("grievances").withIndex("by_year").first();
    while (row) {
      years.add(row.year);
      const after = row.year;
      row = await ctx.db
        .query("grievances")
        .withIndex("by_year", (q) => q.gt("year", after))
        .first();
    }
    return [...years].sort((a, b) => b - a);
  },
});

export const submitted = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    if (!(await viewingAsHandler(ctx))) return null;
    const rows = await ctx.db
      .query("grievances")
      .withIndex("by_year", (q) => q.eq("year", args.year))
      .take(LIST_LIMIT);
    // Open ones from earlier years belong to this year even before 1 October's move runs.
    if (args.year === currentStaffYear()) {
      for (const status of OPEN_GRIEVANCE_STATUSES) {
        rows.push(
          ...(await ctx.db
            .query("grievances")
            .withIndex("by_status_and_year", (q) => q.eq("status", status).lt("year", args.year))
            .take(LIST_LIMIT))
        );
      }
    }
    return rows.map(withoutUpkeep).sort((a, b) => a.submittedAt - b.submittedAt);
  },
});

export const waitingOnMe = query({
  args: {},
  handler: async (ctx) => {
    const email = await viewingAsHandler(ctx);
    if (!email) return 0;
    const waiting = await ctx.db
      .query("grievances")
      .withIndex("by_status_and_year", (q) => q.eq("status", "SUBMITTED"))
      .take(LIST_LIMIT);
    return waiting.length + (await openHeldBy(ctx, email));
  },
});

export const team = query({
  args: {},
  handler: async (ctx) => {
    if (!(await viewingAsHandler(ctx))) return null;
    return await Promise.all(
      (await grievanceTeam(ctx)).map(async (email) => ({
        email,
        name: (await nameOf(ctx, email)) as string,
      }))
    );
  },
});

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const id = ctx.db.normalizeId("grievances", args.id);
    const g = id ? await ctx.db.get("grievances", id) : null;
    if (!g) return null;
    const isHandler = (await viewingAsHandler(ctx)) !== null;
    const user = await optionalUser(ctx);
    const isTheirs = g.raisedBy
      ? g.raisedBy === user?._id
      : g.accountEmail === email && (await canBeFrom(ctx, g, email, user));
    if (!isHandler && !isTheirs) return null;
    const open = isOpenGrievance(g.status);
    const { ref, ...rest } = withoutUpkeep(g);
    const onStaff = (await optionalProfile(ctx)) !== null;
    const assigneeName = await nameOf(ctx, g.assigneeEmail, g.year);
    const closedByName = await nameOf(ctx, g.closedBy, g.year);
    return {
      grievance: onStaff ? rest : withoutStaffEmails(rest),
      // The reference is for the team only.
      ref: isHandler ? ref : null,
      assigneeName: onStaff || !assigneeName ? assigneeName : nameWithoutEmail(assigneeName),
      closedByName: onStaff || !closedByName ? closedByName : nameWithoutEmail(closedByName),
      isHandler,
      can: {
        take: isHandler && open && g.assigneeEmail !== email,
        assign: isHandler && open,
        resolve: isHandler && g.status === "IN_PROGRESS",
        close: isHandler && open,
      },
    };
  },
});

export const timeline = query({
  args: { id: v.id("grievances") },
  handler: async (ctx, args) => {
    const g = await ctx.db.get("grievances", args.id);
    if (!g || !(await viewingAsHandler(ctx))) return null;
    const events = await ctx.db
      .query("grievanceEvents")
      .withIndex("by_grievance", (q) => q.eq("grievanceId", args.id))
      .order("desc")
      .take(EVENTS_LIMIT);
    return await Promise.all(
      events.reverse().map(async (event) => ({
        at: event._creationTime,
        action: event.action,
        actorName:
          event.actorEmail === "system"
            ? "The SHED"
            : event.action === "submitted"
              ? g.name
              : ((await nameOf(ctx, event.actorEmail, g.year)) as string),
        detail: event.detail ?? null,
      }))
    );
  },
});
