import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { parseDayKey, shiftDay } from "../shared/calendar";
import {
  cleanPokeMessage,
  DEFAULT_POKE_MESSAGE,
  effectiveSharingLevel,
  firstNameOf,
  GROUP_POKE_COOLDOWN_MS,
  highestSharingLevel,
  INVITE_SEARCH_MIN,
  INVITES_A_DAY,
  isDateInRange,
  isDevotionalDone,
  LEVEL_NOTICE_DELAY_MS,
  LEVEL_NOTICE_GAP_MS,
  levelNoticeText,
  maskedEmail,
  matchesNameStart,
  sydneyDateTime,
  validateGroupInput,
  type DevotionalSharingLevel,
} from "../shared/devotionalGroups";
import { monthBounds, validateDevotionalMonth, validateTodayDevotionalDate } from "../shared/devotionals";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { devotionalSharingLevelValidator } from "./devotionalGroupData";
import { currentStaffYear, memoAsync, optionalProfile, optionalUser, requireEmail, resolveName, type Ctx } from "./model";
import { photoFor } from "./photo";
import { appUrl } from "./requests";

const MEMBER_LIMIT = 200;
export const GROUP_LIMIT = 100;
const INVITABLE_SCAN_LIMIT = 1000;
const INVITABLE_RESULT_LIMIT = 60;
const NAME_SEARCH_RESULT_LIMIT = 10;
const REMINDER_GROUP_BATCH = 4;
const NOTIFICATION_PURGE_BATCH = 200;

const userByEmail = (ctx: Ctx, email: string) =>
  ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", email))
    .first();

const personName = async (ctx: Ctx, email: string, user?: Doc<"users"> | null): Promise<string> => {
  const resolved = await resolveName(ctx, email, currentStaffYear());
  if (resolved) return resolved;
  const row = user === undefined ? await userByEmail(ctx, email) : user;
  return row?.name?.trim() || email.split("@")[0];
};

const wantsDevotionalNudges = async (ctx: Ctx, email: string) =>
  (await userByEmail(ctx, email))?.devotionalReminders !== false;

const personSummary = async (ctx: Ctx, email: string) => {
  const user = await userByEmail(ctx, email);
  const [name, photo] = await Promise.all([
    personName(ctx, email, user),
    photoFor(ctx, user, email),
  ]);
  return { email, name, photo };
};

/**
 * Who `invite` is for. Someone not on staff or leading a campus is given a person's masked email and account id in
 * place of the email (`handleOf`), and apps out now send back whatever stood in `email`.
 */
const handleOf = (user: Doc<"users">, email: string) => `${maskedEmail(email)} ${user._id}`;

const invitedAccount = async (ctx: Ctx, sent: string) => {
  const id = ctx.db.normalizeId("users", sent.trim().split(" ").at(-1) ?? "");
  return id ? await ctx.db.get("users", id) : await userByEmail(ctx, sent.trim().toLowerCase());
};

const personalLevelOf = async (
  ctx: Ctx,
  email: string
): Promise<DevotionalSharingLevel | null> => {
  const setting = await ctx.db
    .query("devotionalSharingSettings")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();
  return setting?.level ?? null;
};

export const membershipOf = (ctx: Ctx, groupId: Id<"devotionalGroups">, email: string) =>
  ctx.db
    .query("devotionalGroupMembers")
    .withIndex("by_groupId_and_email", (q) => q.eq("groupId", groupId).eq("email", email))
    .unique();

/** Checked again as a group's push goes out: they may have left, or turned reminders off, since it was queued. */
export const stillWantsGroupPush = async (ctx: Ctx, groupId: Id<"devotionalGroups">, email: string): Promise<boolean> =>
  (await membershipOf(ctx, groupId, email))?.status === "member" && (await wantsDevotionalNudges(ctx, email));

const membersOf = (ctx: Ctx, groupId: Id<"devotionalGroups">) =>
  ctx.db
    .query("devotionalGroupMembers")
    .withIndex("by_groupId_and_status", (q) => q.eq("groupId", groupId).eq("status", "member"))
    .take(MEMBER_LIMIT);

const invitesOf = (ctx: Ctx, groupId: Id<"devotionalGroups">) =>
  ctx.db
    .query("devotionalGroupMembers")
    .withIndex("by_groupId_and_status", (q) => q.eq("groupId", groupId).eq("status", "invited"))
    .take(MEMBER_LIMIT);

const sharesFrom = (group: Doc<"devotionalGroups">, member: Doc<"devotionalGroupMembers">): string =>
  member.email !== group.ownerEmail && member.joinedOn && member.joinedOn > group.startDate
    ? member.joinedOn
    : group.startDate;

/** What a member's devotionals share in this group before their own setting: never more than they agreed to. */
const agreedLevel = (group: Doc<"devotionalGroups">, member: Doc<"devotionalGroupMembers">) =>
  member.email === group.ownerEmail ? group.sharingLevel : effectiveSharingLevel(group.sharingLevel, member.sharingLevel);

const membersOnDay = (
  group: Doc<"devotionalGroups">,
  members: Doc<"devotionalGroupMembers">[],
  day: string
) => members.filter((member) => sharesFrom(group, member) <= day);

export const markGroupNotificationsRead = async (
  ctx: MutationCtx,
  email: string,
  groupId: Id<"devotionalGroups">
) => {
  const unread = await ctx.db
    .query("notifications")
    .withIndex("by_user_and_devotionalGroup_and_read", (q) =>
      q.eq("userEmail", email).eq("devotionalGroupId", groupId).eq("read", false)
    )
    .take(50);
  for (const row of unread) {
    await ctx.db.patch("notifications", row._id, { read: true });
  }
};

const purgeGroupNotificationsBatch = async (ctx: MutationCtx, groupId: Id<"devotionalGroups">) => {
  const batch = await ctx.db
    .query("notifications")
    .withIndex("by_devotionalGroup", (q) => q.eq("devotionalGroupId", groupId))
    .take(NOTIFICATION_PURGE_BATCH);
  for (const row of batch) {
    await ctx.db.delete("notifications", row._id);
  }
  if (batch.length === NOTIFICATION_PURGE_BATCH) {
    await ctx.scheduler.runAfter(0, internal.devotionalGroups.purgeGroupNotifications, { groupId });
  }
};

export const deleteGroupData = async (
  ctx: MutationCtx,
  group: Doc<"devotionalGroups">,
  notifications: "now" | "later" = "now"
) => {
  for (;;) {
    const batch = await ctx.db
      .query("devotionalGroupMembers")
      .withIndex("by_groupId_and_status", (q) => q.eq("groupId", group._id))
      .take(MEMBER_LIMIT);
    if (batch.length === 0) break;
    for (const row of batch) {
      await ctx.db.delete("devotionalGroupMembers", row._id);
    }
  }
  for (;;) {
    const passages = await ctx.db
      .query("devotionalGroupPassages")
      .withIndex("by_groupId_and_date", (q) => q.eq("groupId", group._id))
      .take(MEMBER_LIMIT);
    for (const row of passages) await ctx.db.delete("devotionalGroupPassages", row._id);
    if (passages.length < MEMBER_LIMIT) break;
  }
  await ctx.db.delete("devotionalGroups", group._id);
  if (notifications === "now") await purgeGroupNotificationsBatch(ctx, group._id);
  else await ctx.scheduler.runAfter(0, internal.devotionalGroups.purgeGroupNotifications, { groupId: group._id });
};

export const purgeGroupNotifications = internalMutation({
  args: { groupId: v.id("devotionalGroups") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await purgeGroupNotificationsBatch(ctx, args.groupId);
    return null;
  },
});

const myCurrentMemberships = async (ctx: Ctx, email: string, today: string | null) => {
  if (!today) {
    return await ctx.db
      .query("devotionalGroupMembers")
      .withIndex("by_email_and_status_and_groupEndDate", (q) => q.eq("email", email).eq("status", "member"))
      .take(GROUP_LIMIT);
  }
  const [current, unstamped] = await Promise.all([
    ctx.db
      .query("devotionalGroupMembers")
      .withIndex("by_email_and_status_and_groupEndDate", (q) =>
        q.eq("email", email).eq("status", "member").gte("groupEndDate", today)
      )
      .take(GROUP_LIMIT),
    ctx.db
      .query("devotionalGroupMembers")
      .withIndex("by_email_and_status_and_groupEndDate", (q) =>
        q.eq("email", email).eq("status", "member").eq("groupEndDate", undefined)
      )
      .take(GROUP_LIMIT),
  ]);
  return [...current, ...unstamped];
};

export const mySummary = query({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const today = parseDayKey(args.today);
    const [memberRows, inviteRows, personalSharingLevel] = await Promise.all([
      myCurrentMemberships(ctx, email, today),
      ctx.db
        .query("devotionalGroupMembers")
        .withIndex("by_email_and_status_and_groupEndDate", (q) => q.eq("email", email).eq("status", "invited"))
        .take(GROUP_LIMIT),
      personalLevelOf(ctx, email),
    ]);

    const cachedName = memoAsync((target: string) => personName(ctx, target));
    const cachedDoneToday = memoAsync(async (target: string): Promise<boolean> => {
      if (!today) return false;
      const row = await ctx.db
        .query("devotionals")
        .withIndex("by_email_and_date", (q) => q.eq("email", target).eq("date", today))
        .unique();
      return isDevotionalDone(row);
    });

    const groups = [];
    for (const membership of memberRows) {
      const group = await ctx.db.get("devotionalGroups", membership.groupId);
      if (!group || (today && group.endDate < today)) continue;
      let todayDone: number | null = null;
      let todayTotal: number | null = null;
      if (today && isDateInRange(today, group.startDate, group.endDate)) {
        const groupMembers = membersOnDay(group, await membersOf(ctx, group._id), today);
        const statuses = await Promise.all(groupMembers.map((m) => cachedDoneToday(m.email)));
        todayDone = statuses.filter(Boolean).length;
        todayTotal = groupMembers.length;
      }
      groups.push({
        id: group._id,
        name: group.name,
        startDate: group.startDate,
        endDate: group.endDate,
        sharingLevel: group.sharingLevel,
        agreedLevel: agreedLevel(group, membership),
        ownerEmail: group.ownerEmail,
        ownerName: await cachedName(group.ownerEmail),
        isOwner: group.ownerEmail === email,
        memberCount: group.memberCount,
        todayDone,
        todayTotal,
      });
    }
    groups.sort((a, b) => {
      const aStarted = !today || a.startDate <= today;
      const bStarted = !today || b.startDate <= today;
      if (aStarted !== bStarted) return aStarted ? -1 : 1;
      if (!aStarted && a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
      return a.name.localeCompare(b.name);
    });

    const invites = [];
    for (const invite of inviteRows) {
      const group = await ctx.db.get("devotionalGroups", invite.groupId);
      if (!group) continue;
      invites.push({
        groupId: group._id,
        groupName: group.name,
        ownerName: await cachedName(group.ownerEmail),
        sharingLevel: group.sharingLevel,
        invitedAt: invite.invitedAt,
      });
    }
    invites.sort((a, b) => b.invitedAt - a.invitedAt);

    const defaultGroupLevel = highestSharingLevel(groups.map((g) => g.agreedLevel));
    return {
      groups,
      invites,
      personalSharingLevel,
      defaultGroupLevel,
    };
  },
});

export const pastGroups = query({
  args: { today: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const today = parseDayKey(args.today);
    if (!today) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db
      .query("devotionalGroupMembers")
      .withIndex("by_email_and_status_and_groupEndDate", (q) =>
        q.eq("email", email).eq("status", "member").lt("groupEndDate", today)
      )
      .order("desc")
      .paginate(args.paginationOpts);
    const page = [];
    for (const membership of result.page) {
      const group = await ctx.db.get("devotionalGroups", membership.groupId);
      if (!group || group.endDate >= today) continue;
      page.push({
        id: group._id,
        name: group.name,
        startDate: group.startDate,
        endDate: group.endDate,
        sharingLevel: group.sharingLevel,
        isOwner: group.ownerEmail === email,
        memberCount: group.memberCount,
      });
    }
    return { ...result, page };
  },
});

export const mySharingContext = query({
  args: { date: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const dayKey = args.date ? parseDayKey(args.date) : null;
    const [memberRows, personalLevel] = await Promise.all([
      ctx.db
        .query("devotionalGroupMembers")
        .withIndex("by_email_and_status_and_groupEndDate", (q) => q.eq("email", email).eq("status", "member"))
        .take(GROUP_LIMIT),
      personalLevelOf(ctx, email),
    ]);

    const allLevels: DevotionalSharingLevel[] = [];
    const dateLevels: DevotionalSharingLevel[] = [];
    for (const row of memberRows) {
      const group = await ctx.db.get("devotionalGroups", row.groupId);
      if (!group) continue;
      allLevels.push(agreedLevel(group, row));
      if (dayKey && isDateInRange(dayKey, group.startDate, group.endDate)) {
        dateLevels.push(agreedLevel(group, row));
      }
    }
    const defaultGroupLevel =
      highestSharingLevel(dateLevels.length > 0 ? dateLevels : allLevels);
    return {
      personalLevel,
      groupCount: allLevels.length,
      activeGroupCount: dateLevels.length,
      defaultGroupLevel,
    };
  },
});

export const getGroup = query({
  args: { groupId: v.string(), today: v.string() },
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const groupId = ctx.db.normalizeId("devotionalGroups", args.groupId);
    if (!groupId) return null;
    const group = await ctx.db.get("devotionalGroups", groupId);
    if (!group) return null;
    const membership = await membershipOf(ctx, group._id, email);
    if (!membership) return null;

    const ownerName = await personName(ctx, group.ownerEmail);
    if (membership.status === "invited") {
      return {
        kind: "invited" as const,
        id: group._id,
        name: group.name,
        ownerName,
        sharingLevel: group.sharingLevel,
      };
    }

    const isOwner = group.ownerEmail === email;
    const today = parseDayKey(args.today);
    const [memberRows, inviteRows, personalSharingLevel] = await Promise.all([
      membersOf(ctx, group._id),
      isOwner ? invitesOf(ctx, group._id) : Promise.resolve([]),
      personalLevelOf(ctx, email),
    ]);

    const members = await Promise.all(
      memberRows.map(async (row) => {
        const person = await personSummary(ctx, row.email);
        return {
          ...person,
          isOwner: row.email === group.ownerEmail,
          isMe: row.email === email,
        };
      })
    );
    members.sort((a, b) => {
      if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const seesEmails = inviteRows.length > 0 && (await optionalProfile(ctx)) !== null;
    const pendingInvites = await Promise.all(
      inviteRows.map(async (row) => {
        const [person, user] = await Promise.all([personSummary(ctx, row.email), userByEmail(ctx, row.email)]);
        return {
          ...person,
          email: seesEmails || !user ? person.email : handleOf(user, row.email),
          invitedAt: row.invitedAt,
        };
      })
    );
    pendingInvites.sort((a, b) => b.invitedAt - a.invitedAt);

    let todayDone: number | null = null;
    let todayTotal: number | null = null;
    let meDoneToday = false;
    let pokeableCount = 0;
    if (today && isDateInRange(today, group.startDate, group.endDate)) {
      const sharingToday = new Set(membersOnDay(group, memberRows, today).map((row) => row.email));
      const unfinishedOthers: string[] = [];
      const doneFlags = await Promise.all(
        memberRows.map(async (row) => {
          const entry = await ctx.db
            .query("devotionals")
            .withIndex("by_email_and_date", (q) => q.eq("email", row.email).eq("date", today))
            .unique();
          const done = isDevotionalDone(entry);
          if (row.email === email) meDoneToday = done;
          else if (!done && sharingToday.has(row.email)) unfinishedOthers.push(row.email);
          return done && sharingToday.has(row.email);
        })
      );
      todayDone = doneFlags.filter(Boolean).length;
      todayTotal = sharingToday.size;
      if (meDoneToday) {
        const nudgeable = await Promise.all(
          unfinishedOthers.map((other) => wantsDevotionalNudges(ctx, other))
        );
        pokeableCount = nudgeable.filter(Boolean).length;
      }
    }

    return {
      kind: "member" as const,
      id: group._id,
      name: group.name,
      startDate: group.startDate,
      endDate: group.endDate,
      sharingLevel: group.sharingLevel,
      ownerEmail: group.ownerEmail,
      ownerName,
      isOwner,
      memberCount: memberRows.length,
      personalSharingLevel,
      effectiveMyLevel: effectiveSharingLevel(agreedLevel(group, membership), personalSharingLevel),
      todayDone,
      todayTotal,
      meDoneToday,
      pokeAgainAt: group.lastPokedAt === undefined ? 0 : group.lastPokedAt + GROUP_POKE_COOLDOWN_MS,
      pokeableCount,
      members,
      pendingInvites,
    };
  },
});

export const monthProgress = query({
  args: {
    groupId: v.id("devotionalGroups"),
    year: v.number(),
    month: v.number(),
  },
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    if (!validateDevotionalMonth(args.year, args.month)) {
      throw new ConvexError("Pick a valid month.");
    }
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group) return null;
    const membership = await membershipOf(ctx, group._id, email);
    if (!membership || membership.status !== "member") return null;

    const memberRows = await membersOf(ctx, group._id);
    const { from, to } = monthBounds(args.year, args.month);
    const rangeFrom = from > group.startDate ? from : group.startDate;
    const rangeTo = to < group.endDate ? to : group.endDate;
    const doneCounts: Record<string, number> = {};
    const dayTotals: Record<string, number> = {};

    if (rangeFrom <= rangeTo) {
      for (const member of memberRows) {
        const joined = sharesFrom(group, member);
        const memberFrom = joined > rangeFrom ? joined : rangeFrom;
        if (memberFrom > rangeTo) continue;
        for (let day = memberFrom; day <= rangeTo; day = shiftDay(day, 1)) {
          dayTotals[day] = (dayTotals[day] ?? 0) + 1;
        }
        const entries = await ctx.db
          .query("devotionals")
          .withIndex("by_email_and_date", (q) =>
            q.eq("email", member.email).gte("date", memberFrom).lte("date", rangeTo)
          )
          .take(31);
        for (const entry of entries) {
          if (isDevotionalDone(entry)) {
            doneCounts[entry.date] = (doneCounts[entry.date] ?? 0) + 1;
          }
        }
      }
    }

    return {
      year: args.year,
      month: args.month,
      totalMembers: memberRows.length,
      doneCounts,
      dayTotals,
    };
  },
});

export const dayDetail = query({
  args: {
    groupId: v.id("devotionalGroups"),
    date: v.string(),
  },
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const dayKey = parseDayKey(args.date);
    if (!dayKey) return null;
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group) return null;
    const membership = await membershipOf(ctx, group._id, email);
    if (!membership || membership.status !== "member") return null;
    if (!isDateInRange(dayKey, group.startDate, group.endDate)) return null;

    const memberRows = membersOnDay(group, await membersOf(ctx, group._id), dayKey);
    const entries = await Promise.all(
      memberRows.map(async (row) => {
        const [person, devotional, personalLevel] = await Promise.all([
          personSummary(ctx, row.email),
          ctx.db
            .query("devotionals")
            .withIndex("by_email_and_date", (q) => q.eq("email", row.email).eq("date", dayKey))
            .unique(),
          personalLevelOf(ctx, row.email),
        ]);
        const done = isDevotionalDone(devotional);
        const level = effectiveSharingLevel(agreedLevel(group, row), personalLevel);
        const showPassage = done && (level === "passage" || level === "everything");
        const showEverything = done && level === "everything";
        return {
          email: person.email,
          name: person.name,
          photo: person.photo,
          isOwner: row.email === group.ownerEmail,
          isMe: row.email === email,
          done,
          effectiveLevel: level,
          passage: showPassage && devotional ? devotional.passage : null,
          notes: showEverything && devotional ? devotional.notes : null,
          prayer: showEverything && devotional ? devotional.prayerPoints : null,
        };
      })
    );

    entries.sort((a, b) => {
      if (a.done !== b.done) return a.done ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    return {
      date: dayKey,
      doneCount: entries.filter((e) => e.done).length,
      totalMembers: entries.length,
      members: entries,
    };
  },
});

export const searchInvitableUsers = query({
  args: {
    groupId: v.id("devotionalGroups"),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group || group.ownerEmail !== email) {
      throw new ConvexError("Only the group owner can invite members.");
    }

    const queryText = (args.search ?? "").trim().toLowerCase();
    const seesEveryone = (await optionalProfile(ctx)) !== null;
    if (!seesEveryone && queryText.length < INVITE_SEARCH_MIN) return [];

    const [memberRows, inviteRows, users] = await Promise.all([
      membersOf(ctx, group._id),
      invitesOf(ctx, group._id),
      ctx.db.query("users").take(INVITABLE_SCAN_LIMIT),
    ]);

    const statusByEmail = new Map<string, "member" | "invited">();
    for (const m of memberRows) statusByEmail.set(m.email, "member");
    for (const i of inviteRows) statusByEmail.set(i.email, "invited");

    const byEmail = new Map<string, Doc<"users">>();
    for (const user of users) {
      const normalized = user.email?.trim().toLowerCase();
      if (!normalized || normalized === email) continue;
      if (!byEmail.has(normalized)) byEmail.set(normalized, user);
    }

    const matched = [...byEmail.entries()]
      .map(([candidateEmail, user]) => ({
        email: candidateEmail,
        accountName: user.name?.trim() || candidateEmail.split("@")[0],
        user,
      }))
      .filter((c) =>
        seesEveryone
          ? !queryText || c.accountName.toLowerCase().includes(queryText) || c.email.includes(queryText)
          : c.email === queryText || (c.accountName.toLowerCase() !== c.email.split("@")[0] && matchesNameStart(c.accountName, queryText))
      )
      .sort((a, b) => a.accountName.localeCompare(b.accountName))
      .slice(0, seesEveryone ? INVITABLE_RESULT_LIMIT : NAME_SEARCH_RESULT_LIMIT);

    const people = await Promise.all(
      matched.map(async (c) => {
        const [name, photo] = await Promise.all([
          personName(ctx, c.email, c.user),
          photoFor(ctx, c.user, c.email),
        ]);
        return {
          email: seesEveryone ? c.email : handleOf(c.user, c.email),
          shownEmail: seesEveryone ? c.email : maskedEmail(c.email),
          name,
          photo,
          status: statusByEmail.get(c.email) ?? ("none" as const),
        };
      })
    );
    return people.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    sharingLevel: devotionalSharingLevelValidator,
  },
  returns: v.object({ groupId: v.id("devotionalGroups") }),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const checked = validateGroupInput(args);
    if (!checked.ok) throw new ConvexError(checked.error);
    const now = Date.now();
    const groupId = await ctx.db.insert("devotionalGroups", {
      ...checked.normalized,
      ownerEmail: email,
      memberCount: 1,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.insert("devotionalGroupMembers", {
      groupId,
      email,
      status: "member",
      invitedAt: now,
      joinedAt: now,
      groupEndDate: checked.normalized.endDate,
    });
    return { groupId };
  },
});

/** The group's `levelNotice` after its level changes: the waiting notice starts over, or goes if members already know. */
const planLevelNotice = async (
  ctx: MutationCtx,
  group: Doc<"devotionalGroups">,
  level: DevotionalSharingLevel,
  now: number
): Promise<Doc<"devotionalGroups">["levelNotice"]> => {
  const before = group.levelNotice;
  if (before?.jobId) await ctx.scheduler.cancel(before.jobId);
  const toldLevel = before?.jobId ? before.toldLevel : group.sharingLevel;
  const notice = { toldLevel, changedAt: now, ...(before?.sentAt === undefined ? {} : { sentAt: before.sentAt }) };
  if (level === toldLevel) return notice;
  const sendAt = Math.max(now + LEVEL_NOTICE_DELAY_MS, (before?.sentAt ?? 0) + LEVEL_NOTICE_GAP_MS);
  const jobId = await ctx.scheduler.runAt(sendAt, internal.devotionalGroups.sendLevelNotice, { groupId: group._id });
  return { ...notice, jobId };
};

export const sendLevelNotice = internalMutation({
  args: { groupId: v.id("devotionalGroups") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    const notice = group?.levelNotice;
    if (!group || !notice?.jobId) return null;
    await ctx.db.patch("devotionalGroups", group._id, {
      levelNotice: { toldLevel: group.sharingLevel, changedAt: notice.changedAt, sentAt: Date.now() },
    });

    const url = `/devotionals/groups/${group._id}?sharing=1`;
    const text = levelNoticeText(group.name, group.sharingLevel);
    const pushTo: string[] = [];
    for (const { email, joinedAt } of await membersOf(ctx, group._id)) {
      // Only the owner changes the level, and someone who joined since saw the new one on their invite.
      if (email === group.ownerEmail || (joinedAt !== undefined && joinedAt >= notice.changedAt)) continue;
      if (notice.sentAt !== undefined) {
        // Only the last notice can still be unread. Reading from when it went out keeps older reminders from hiding it.
        const from = notice.sentAt - 60_000;
        const unread = await ctx.db
          .query("notifications")
          .withIndex("by_user_and_devotionalGroup_and_read", (q) =>
            q.eq("userEmail", email).eq("devotionalGroupId", group._id).eq("read", false).gte("_creationTime", from)
          )
          .take(50);
        for (const row of unread) {
          if (row.url === url) await ctx.db.delete("notifications", row._id);
        }
      }
      await ctx.db.insert("notifications", { userEmail: email, ...text, url, devotionalGroupId: group._id, read: false });
      if (await wantsDevotionalNudges(ctx, email)) pushTo.push(email);
    }
    if (pushTo.length > 0) {
      await ctx.scheduler.runAfter(0, internal.push.sendMany, { to: pushTo, ...text, url, devotionalGroupId: group._id });
    }
    return null;
  },
});

export const update = mutation({
  args: {
    groupId: v.id("devotionalGroups"),
    name: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    sharingLevel: devotionalSharingLevelValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group) throw new ConvexError("We couldn't find that group. It may have been deleted.");
    if (group.ownerEmail !== email) {
      throw new ConvexError("Only the group owner can edit this group.");
    }
    const checked = validateGroupInput(args);
    if (!checked.ok) throw new ConvexError(checked.error);
    const now = Date.now();
    await ctx.db.patch("devotionalGroups", group._id, {
      ...checked.normalized,
      ...(checked.normalized.sharingLevel !== group.sharingLevel
        ? { levelNotice: await planLevelNotice(ctx, group, checked.normalized.sharingLevel, now) }
        : {}),
      updatedAt: now,
    });
    const rows = await ctx.db
      .query("devotionalGroupMembers")
      .withIndex("by_groupId_and_status", (q) => q.eq("groupId", group._id))
      .take(MEMBER_LIMIT);
    const { startDate, endDate, sharingLevel } = checked.normalized;
    for (const row of rows) {
      const joined = row.status === "member" && row.email !== group.ownerEmail;
      // Lowering the group's level lowers what each member agreed to, so raising it again asks them again.
      const agreed = effectiveSharingLevel(sharingLevel, agreedLevel(group, row));
      const changes = {
        ...(row.groupEndDate !== endDate ? { groupEndDate: endDate } : {}),
        ...(joined && sharingLevel !== group.sharingLevel && row.sharingLevel !== agreed ? { sharingLevel: agreed } : {}),
        ...(joined && startDate < group.startDate && !row.joinedOn ? { joinedOn: group.startDate } : {}),
      };
      if (Object.keys(changes).length > 0) await ctx.db.patch("devotionalGroupMembers", row._id, changes);
    }
    return null;
  },
});

export const removeGroup = mutation({
  args: { groupId: v.id("devotionalGroups") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group) throw new ConvexError("We couldn't find that group. It may have been deleted.");
    if (group.ownerEmail !== email) {
      throw new ConvexError("Only the group owner can delete this group.");
    }
    await deleteGroupData(ctx, group);
    return null;
  },
});

export const invite = mutation({
  args: {
    groupId: v.id("devotionalGroups"),
    email: v.string(),
  },
  returns: v.object({ alreadyInvited: v.boolean() }),
  handler: async (ctx, args) => {
    const ownerEmail = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group) throw new ConvexError("We couldn't find that group. It may have been deleted.");
    if (group.ownerEmail !== ownerEmail) {
      throw new ConvexError("Only the group owner can invite members.");
    }
    const account = args.email.trim() ? await invitedAccount(ctx, args.email) : null;
    const targetEmail = (account?.email ?? args.email).trim().toLowerCase();
    if (!targetEmail || targetEmail === ownerEmail) {
      throw new ConvexError("Choose someone else to invite.");
    }
    if (!account?.email) {
      throw new ConvexError("That person hasn't joined The SHED yet.");
    }
    const existing = await membershipOf(ctx, group._id, targetEmail);
    if (existing?.status === "member") {
      throw new ConvexError("They're already in this group.");
    }
    if (existing?.status === "invited") {
      return { alreadyInvited: true };
    }
    const [memberRows, inviteRows] = await Promise.all([membersOf(ctx, group._id), invitesOf(ctx, group._id)]);
    if (memberRows.length + inviteRows.length >= MEMBER_LIMIT) {
      throw new ConvexError(`A group can have at most ${MEMBER_LIMIT} people.`);
    }

    const now = Date.now();
    const day = sydneyDateTime(now).date;
    const owner = await optionalUser(ctx);
    const sent = owner?.devotionalInvites?.day === day ? owner.devotionalInvites.sent : 0;
    if (sent >= INVITES_A_DAY) {
      throw new ConvexError(`You can send ${INVITES_A_DAY} invites a day. Try again tomorrow.`);
    }
    if (owner) await ctx.db.patch("users", owner._id, { devotionalInvites: { day, sent: sent + 1 } });
    await ctx.db.insert("devotionalGroupMembers", {
      groupId: group._id,
      email: targetEmail,
      status: "invited",
      invitedBy: ownerEmail,
      invitedAt: now,
      groupEndDate: group.endDate,
    });

    const ownerFirst = firstNameOf(await personName(ctx, ownerEmail));
    const message = `${ownerFirst} invited you to ${group.name}`;
    const url = `/devotionals/groups/${group._id}`;
    await ctx.db.insert("notifications", {
      userEmail: targetEmail,
      title: message,
      body: "Tap to accept or decline.",
      url,
      devotionalGroupId: group._id,
      read: false,
    });
    await ctx.scheduler.runAfter(0, internal.push.send, {
      to: targetEmail,
      title: message,
      body: "Tap to accept or decline.",
      url,
    });
    const written = (await optionalProfile(ctx)) ? message : "You're invited to a devotional group";
    await ctx.scheduler.runAfter(0, internal.emails.send, {
      to: targetEmail,
      subject: written,
      body: `${written}.\n\nOpen in The SHED: ${appUrl(url)}`,
    });
    return { alreadyInvited: false };
  },
});

export const respondInvite = mutation({
  args: {
    groupId: v.id("devotionalGroups"),
    accept: v.boolean(),
    // The level the invite showed. Left out by apps from before it.
    sharingLevel: v.optional(devotionalSharingLevelValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group) throw new ConvexError("We couldn't find that group. It may have been deleted.");
    const membership = await membershipOf(ctx, group._id, email);
    if (!membership || membership.status !== "invited") {
      throw new ConvexError("We couldn't find that invite. It may have been cancelled.");
    }
    if (args.accept) {
      const now = Date.now();
      await ctx.db.patch("devotionalGroupMembers", membership._id, {
        status: "member",
        joinedAt: now,
        joinedOn: sydneyDateTime(now).date,
        sharingLevel: effectiveSharingLevel(group.sharingLevel, args.sharingLevel),
        groupEndDate: group.endDate,
      });
      await ctx.db.patch("devotionalGroups", group._id, {
        memberCount: group.memberCount + 1,
      });
    } else {
      await ctx.db.delete("devotionalGroupMembers", membership._id);
    }
    await markGroupNotificationsRead(ctx, email, group._id);
    return null;
  },
});

/** A member agrees to share more. `sharingLevel` is the level they were shown; what is kept is never above the group's. */
export const agreeToSharingLevel = mutation({
  args: { groupId: v.id("devotionalGroups"), sharingLevel: devotionalSharingLevelValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    const membership = await membershipOf(ctx, args.groupId, email);
    if (!group || membership?.status !== "member") throw new ConvexError("You aren't in this group.");
    await ctx.db.patch("devotionalGroupMembers", membership._id, { sharingLevel: effectiveSharingLevel(group.sharingLevel, args.sharingLevel) });
    return null;
  },
});

export const removeMember = mutation({
  args: {
    groupId: v.id("devotionalGroups"),
    email: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const ownerEmail = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group) throw new ConvexError("We couldn't find that group. It may have been deleted.");
    if (group.ownerEmail !== ownerEmail) {
      throw new ConvexError("Only the group owner can remove members.");
    }
    const targetEmail = ((await invitedAccount(ctx, args.email))?.email ?? args.email).trim().toLowerCase();
    if (targetEmail === ownerEmail) {
      throw new ConvexError("You can't remove yourself. Delete the group instead.");
    }
    const membership = await membershipOf(ctx, group._id, targetEmail);
    if (!membership) throw new ConvexError("That person isn't in this group any more.");
    await ctx.db.delete("devotionalGroupMembers", membership._id);
    if (membership.status === "invited") {
      await markGroupNotificationsRead(ctx, targetEmail, group._id);
    } else {
      await ctx.db.patch("devotionalGroups", group._id, {
        memberCount: Math.max(1, group.memberCount - 1),
      });
    }
    return null;
  },
});

export const leave = mutation({
  args: { groupId: v.id("devotionalGroups") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group) throw new ConvexError("We couldn't find that group. It may have been deleted.");
    if (group.ownerEmail === email) {
      throw new ConvexError("You own this group. Delete it instead of leaving.");
    }
    const membership = await membershipOf(ctx, group._id, email);
    if (!membership || membership.status !== "member") {
      throw new ConvexError("You aren't in this group.");
    }
    await ctx.db.delete("devotionalGroupMembers", membership._id);
    await ctx.db.patch("devotionalGroups", group._id, {
      memberCount: Math.max(1, group.memberCount - 1),
    });
    return null;
  },
});

export const setPersonalSharingLevel = mutation({
  args: { level: devotionalSharingLevelValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const existing = await ctx.db
      .query("devotionalSharingSettings")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch("devotionalSharingSettings", existing._id, {
        level: args.level,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("devotionalSharingSettings", {
        email,
        level: args.level,
        updatedAt: now,
      });
    }
    return null;
  },
});

export const poke = mutation({
  args: {
    groupId: v.id("devotionalGroups"),
    today: v.string(),
    message: v.optional(v.string()),
  },
  returns: v.union(
    v.object({ ok: v.literal(true), pokedCount: v.number() }),
    v.object({ ok: v.literal(false), retryInMs: v.number() })
  ),
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const group = await ctx.db.get("devotionalGroups", args.groupId);
    if (!group) throw new ConvexError("We couldn't find that group. It may have been deleted.");
    const membership = await membershipOf(ctx, group._id, email);
    if (!membership || membership.status !== "member") {
      throw new ConvexError("You aren't in this group.");
    }

    const now = Date.now();
    const todayCheck = validateTodayDevotionalDate(args.today, now);
    if (!todayCheck.ok) throw new ConvexError(todayCheck.error);
    const today = todayCheck.date;
    if (!isDateInRange(today, group.startDate, group.endDate)) {
      throw new ConvexError("This group isn't active today.");
    }

    const myEntry = await ctx.db
      .query("devotionals")
      .withIndex("by_email_and_date", (q) => q.eq("email", email).eq("date", today))
      .unique();
    if (!isDevotionalDone(myEntry)) {
      throw new ConvexError("Do today's devotional before poking the group.");
    }

    const checkedMessage = cleanPokeMessage(args.message);
    if (!checkedMessage.ok) {
      throw new ConvexError(checkedMessage.error);
    }

    if (group.lastPokedAt !== undefined) {
      const waited = now - group.lastPokedAt;
      if (waited < GROUP_POKE_COOLDOWN_MS) {
        return { ok: false as const, retryInMs: GROUP_POKE_COOLDOWN_MS - waited };
      }
    }

    const activeMembers = membersOnDay(group, await membersOf(ctx, group._id), today);
    const others = activeMembers.filter((member) => member.email !== email);
    const statuses = await Promise.all(
      others.map(async (member) => {
        const entry = await ctx.db
          .query("devotionals")
          .withIndex("by_email_and_date", (q) => q.eq("email", member.email).eq("date", today))
          .unique();
        return { email: member.email, done: isDevotionalDone(entry) };
      })
    );
    const unfinished = statuses.filter((s) => !s.done).map((s) => s.email);
    if (unfinished.length === 0) {
      throw new ConvexError("Everyone has already done today's devotional.");
    }
    const nudgeable = await Promise.all(unfinished.map((other) => wantsDevotionalNudges(ctx, other)));
    const recipients = unfinished.filter((_, index) => nudgeable[index]);
    if (recipients.length === 0) {
      throw new ConvexError("Everyone who hasn't done today's devotional has turned off devotional reminders.");
    }

    await ctx.db.patch("devotionalGroups", group._id, { lastPokedAt: now });

    const senderFirst = firstNameOf(await personName(ctx, email));
    const title = `${senderFirst} poked ${group.name}`;
    const body = checkedMessage.message ?? DEFAULT_POKE_MESSAGE;
    const url = `/devotionals/${today}`;
    for (const recipient of recipients) {
      await ctx.db.insert("notifications", {
        userEmail: recipient,
        title,
        body,
        url,
        devotionalGroupId: group._id,
        read: false,
      });
    }
    await ctx.scheduler.runAfter(0, internal.push.sendMany, {
      to: recipients,
      title,
      body,
      url,
    });
    return { ok: true as const, pokedCount: recipients.length };
  },
});

const sendReminderBatch = async (
  ctx: MutationCtx,
  today: string,
  cursor: string | null
): Promise<number> => {
  const now = Date.now();
  const page = await ctx.db
    .query("devotionalGroups")
    .withIndex("by_endDate", (q) => q.gte("endDate", today))
    .paginate({ numItems: REMINDER_GROUP_BATCH, cursor });
  if (!page.isDone) {
    await ctx.scheduler.runAfter(0, internal.devotionalGroups.sendRemindersFrom, {
      date: today,
      cursor: page.continueCursor,
    });
  }
  const activeGroups = page.page.filter((g) => g.startDate <= today);

  const groupsByEmail = new Map<string, Doc<"devotionalGroups">[]>();
  for (const group of activeGroups) {
    const members = await membersOf(ctx, group._id);
    for (const member of members) {
      const list = groupsByEmail.get(member.email);
      if (list) list.push(group);
      else groupsByEmail.set(member.email, [group]);
    }
  }

  let notified = 0;
  for (const [email, groups] of groupsByEmail.entries()) {
    const user = await userByEmail(ctx, email);
    if (user?.devotionalReminders === false) continue;

    const alreadySent = await ctx.db
      .query("devotionalReminderLogs")
      .withIndex("by_email_and_date", (q) => q.eq("email", email).eq("date", today))
      .unique();
    if (alreadySent) continue;

    const entry = await ctx.db
      .query("devotionals")
      .withIndex("by_email_and_date", (q) => q.eq("email", email).eq("date", today))
      .unique();
    if (isDevotionalDone(entry)) continue;

    await ctx.db.insert("devotionalReminderLogs", {
      email,
      date: today,
      sentAt: now,
    });

    const title = "Devotional reminder";
    const body =
      groups.length === 1
        ? `You haven't done today's devotional for ${groups[0].name} yet.`
        : "You haven't done today's devotional yet.";
    const url = `/devotionals/${today}`;
    await ctx.db.insert("notifications", {
      userEmail: email,
      title,
      body,
      url,
      ...(groups.length === 1 ? { devotionalGroupId: groups[0]._id } : {}),
      read: false,
    });
    await ctx.scheduler.runAfter(0, internal.push.send, {
      to: email,
      title,
      body,
      url,
    });
    notified++;
  }

  return notified;
};

export const sendDailyReminders = internalMutation({
  args: {},
  returns: v.object({ skipped: v.boolean(), notified: v.number() }),
  handler: async (ctx) => {
    const { date: today, hour } = sydneyDateTime(Date.now());
    if (hour !== 20) return { skipped: true, notified: 0 };
    return { skipped: false, notified: await sendReminderBatch(ctx, today, null) };
  },
});

export const sendRemindersFrom = internalMutation({
  args: { date: v.string(), cursor: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => await sendReminderBatch(ctx, args.date, args.cursor),
});
