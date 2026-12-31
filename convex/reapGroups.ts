import { ConvexError, v } from "convex/values";
import { CAMPUS_FIELD_KEY, optionIdForLabel, resolveUniversity } from "../shared/attendanceMemberMeta";
import { assignmentsOf } from "../shared/flow";
import { matchesNameStart } from "../shared/devotionalGroups";
import { subgroupLabel, typedMemberName } from "../shared/rollcall";
import {
  byLeaderThenName,
  cleanGroupName,
  groupPath,
  inviteNotice,
  newStudyNotice,
  REAP_LIMITS,
  ReapError,
} from "../shared/reapGroups";
import { STUDY_LIMITS } from "../shared/studies";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx, query } from "./_generated/server";
import { APPLE_FALLBACK_NAME } from "./appleIdentity";
import { logAttendanceAction } from "./attendanceAudit";
import { allMetadataFields, staffDisplayName } from "./attendanceMembers";
import { keepAccountsOn, memberOfUser, signInEmailsOf } from "./memberAccounts";
import { insertMember } from "./memberCount";
import { type CallerContext, type Ctx, currentStaffYear, optionalUser } from "./model";
import { placeOf, placesIn, placesOf } from "./reapGroupPeople";
import { latestProfileOfMember, leaderWithEmail, optionalLeader, profilesOfMember, staffMemberForEmail } from "./staffMembers";
import { studyPartValidator } from "./studyData";

type Group = Doc<"reapGroups">;
type Member = Doc<"attendanceMembers">;
type MemberId = Id<"attendanceMembers">;

const NAME_MIN = 2;
const NAME_MAX = 80;
const CAMPUSES_MAX = 50;
const UNREAD_MAX = 200;

const campusValidator = v.object({ value: v.string(), label: v.string() });
const pickedStudyValidator = v.object({ _id: v.id("studies"), title: v.string() });

const cleanName = (raw: string): string => {
  try {
    return cleanGroupName(raw);
  } catch (error) {
    throw error instanceof ReapError ? new ConvexError(error.message) : error;
  }
};

const newToken = (): string => crypto.randomUUID().replace(/-/g, "").slice(0, 24);

export const nameOf = async (ctx: Ctx, member: Member): Promise<string> => {
  const profile = await latestProfileOfMember(ctx, member._id);
  return profile ? staffDisplayName(profile, member.name) : member.name;
};

export const campusLabel = (campus: string | undefined) => (campus === undefined ? null : subgroupLabel(campus));

const campusChoices = async (ctx: Ctx) =>
  (
    await ctx.db
      .query("universities")
      .withIndex("by_year_and_name", (q) => q.eq("year", currentStaffYear()))
      .take(CAMPUSES_MAX)
  ).map(({ name }) => ({ value: name, label: subgroupLabel(name) }));

const requireCampus = async (ctx: Ctx, campus: string | null): Promise<string | undefined> => {
  if (campus === null) return undefined;
  if (!(await campusChoices(ctx)).some(({ value }) => value === campus)) throw new ConvexError("Pick a campus from the list.");
  return campus;
};

const myMember = async (ctx: Ctx) => await memberOfUser(ctx, await optionalUser(ctx));

const requireLeader = async (ctx: MutationCtx): Promise<CallerContext> => {
  const caller = await optionalLeader(ctx);
  if (!caller) throw new ConvexError("Only leaders can run a REAP group.");
  return caller;
};

const requireGroup = async (ctx: Ctx, groupId: Id<"reapGroups">): Promise<Group> => {
  const group = await ctx.db.get("reapGroups", groupId);
  if (!group) throw new ConvexError("We couldn't find that group.");
  return group;
};

export const requireOpen = (group: Group) => {
  if (group.endedAt !== undefined) throw new ConvexError("This group has ended, so it can only be read.");
};

const isLeaderNow = async (ctx: Ctx, memberId: MemberId) => {
  const member = await ctx.db.get("attendanceMembers", memberId);
  if (!member) return false;
  const emails = new Set([...(await profilesOfMember(ctx, memberId)).map(({ email }) => email.toLowerCase()), ...(await signInEmailsOf(ctx, member))]);
  for (const email of emails) if (await leaderWithEmail(ctx, email)) return true;
  return false;
};

export const hasLeader = async (ctx: Ctx, groupId: Id<"reapGroups">, except?: MemberId) => {
  for (const { memberId, isLeader } of await placesIn(ctx, groupId, "in")) {
    if (isLeader && memberId !== except && (await isLeaderNow(ctx, memberId))) return true;
  }
  return false;
};

export const runs = async (ctx: Ctx, place: Doc<"reapGroupPeople">) =>
  place.status === "in" && (await optionalLeader(ctx)) !== null && (place.isLeader || !(await hasLeader(ctx, place.groupId)));

export const requireGroupLeader = async (ctx: MutationCtx, groupId: Id<"reapGroups">) => {
  await requireLeader(ctx);
  const group = await requireGroup(ctx, groupId);
  const me = await myMember(ctx);
  const place = me && (await placeOf(ctx, groupId, me._id));
  if (!me || !place || !(await runs(ctx, place))) throw new ConvexError("Only this group's leaders can do that.");
  requireOpen(group);
  return { group, me };
};

export const groupForMe = async (ctx: Ctx, rawId: string) => {
  const groupId = ctx.db.normalizeId("reapGroups", rawId);
  const me = groupId && (await myMember(ctx));
  if (!me) return null;
  const [group, place] = [await ctx.db.get("reapGroups", groupId), await placeOf(ctx, groupId, me._id)];
  return group && place ? { group, place, me } : null;
};

export const studyIdsOf = (group: Group) => (group.studyId ? [group.studyId, ...group.pastStudyIds] : group.pastStudyIds);

export const pickedStudy = async (ctx: Ctx, studyId: Id<"studies">) => {
  const study = await ctx.db.get("studies", studyId);
  return study && { _id: study._id, title: study.title };
};

const requirePublished = async (ctx: Ctx, studyId: Id<"studies">) => {
  const study = await ctx.db.get("studies", studyId);
  if (study?.status !== "published") throw new ConvexError("That study can't be picked any more. Choose another.");
  return study;
};

const groupUrl = (group: Group) => groupPath(group._id);

const inboxesOf = async (ctx: MutationCtx, memberId: MemberId) => {
  const member = await ctx.db.get("attendanceMembers", memberId);
  return member ? (await signInEmailsOf(ctx, member)).filter(Boolean) : [];
};

const tell = async (ctx: MutationCtx, members: readonly MemberId[], group: Group, notice: { title: string; body: string }) => {
  const emails = new Set<string>();
  for (const memberId of members) for (const email of await inboxesOf(ctx, memberId)) emails.add(email);
  if (emails.size === 0) return;
  const url = groupUrl(group);
  for (const userEmail of emails) await ctx.db.insert("notifications", { userEmail, ...notice, url, reapGroupId: group._id, read: false });
  await ctx.scheduler.runAfter(0, internal.push.sendMany, { to: [...emails], ...notice, url });
};

const unreadAbout = (ctx: MutationCtx, email: string, group: Group) =>
  ctx.db
    .query("notifications")
    .withIndex("by_user_and_reapGroup_and_read", (q) => q.eq("userEmail", email).eq("reapGroupId", group._id).eq("read", false))
    .take(UNREAD_MAX);

const groupsWithNews = async (ctx: Ctx, user: Doc<"users"> | null) => {
  const email = user?.email?.toLowerCase();
  const news = new Set<Id<"reapGroups">>();
  if (!email) return news;
  const unreadFirstAfter = (last: Id<"reapGroups"> | undefined) =>
    ctx.db
      .query("notifications")
      .withIndex("by_user_and_reapGroup_and_read", (q) => q.eq("userEmail", email).gt("reapGroupId", last))
      .first();
  for (let row = await unreadFirstAfter(undefined); row?.reapGroupId; row = await unreadFirstAfter(row.reapGroupId)) {
    if (!row.read) news.add(row.reapGroupId);
  }
  return news;
};

const withdraw = async (ctx: MutationCtx, group: Group, place: Doc<"reapGroupPeople">) => {
  await ctx.db.delete("reapGroupPeople", place._id);
  for (const email of await inboxesOf(ctx, place.memberId)) {
    for (const row of await unreadAbout(ctx, email, group)) await ctx.db.delete("notifications", row._id);
  }
};

const requireRoomFor = async (ctx: MutationCtx, memberId: MemberId) => {
  if ((await placesOf(ctx, memberId)).length >= REAP_LIMITS.groups) {
    throw new ConvexError(`Someone can be in at most ${REAP_LIMITS.groups} REAP groups. Leave one first.`);
  }
};

const requireRoom = async (ctx: MutationCtx, groupId: Id<"reapGroups">) => {
  const people = [...(await placesIn(ctx, groupId, "in")), ...(await placesIn(ctx, groupId, "invited"))];
  if (people.length >= REAP_LIMITS.people) throw new ConvexError(`A group can have at most ${REAP_LIMITS.people} people.`);
};

const seat = async (ctx: MutationCtx, group: Group, memberId: MemberId) => {
  const place = await placeOf(ctx, group._id, memberId);
  if (place) {
    if (place.status !== "in") await ctx.db.patch("reapGroupPeople", place._id, { status: "in" });
    return;
  }
  await requireRoom(ctx, group._id);
  await requireRoomFor(ctx, memberId);
  await ctx.db.insert("reapGroupPeople", { groupId: group._id, memberId, status: "in", isLeader: false });
};

const requireAnotherLeader = async (ctx: MutationCtx, groupId: Id<"reapGroups">, except: MemberId) => {
  if (!(await hasLeader(ctx, groupId, except))) {
    throw new ConvexError("The group needs a leader. Make someone else a group leader first, or end the group.");
  }
};

export const menu = query({
  args: {},
  returns: v.object({ inGroup: v.boolean(), news: v.number() }),
  handler: async (ctx) => {
    const user = await optionalUser(ctx);
    const me = await memberOfUser(ctx, user);
    return { inGroup: me !== null && (await placesOf(ctx, me._id, 1)).length > 0, news: (await groupsWithNews(ctx, user)).size };
  },
});

export const mine = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      canStart: v.boolean(),
      invitations: v.array(v.object({ _id: v.id("reapGroups"), name: v.string(), from: v.union(v.string(), v.null()) })),
      groups: v.array(
        v.object({
          _id: v.id("reapGroups"),
          name: v.string(),
          campus: v.union(v.string(), v.null()),
          study: v.union(v.string(), v.null()),
          ended: v.boolean(),
          news: v.boolean(),
        })
      ),
    })
  ),
  handler: async (ctx) => {
    const user = await optionalUser(ctx);
    if (!user) return null;
    const canStart = (await optionalLeader(ctx)) !== null;
    const me = await memberOfUser(ctx, user);
    const news = await groupsWithNews(ctx, user);
    const invitations = [];
    const groups = [];
    for (const place of me ? await placesOf(ctx, me._id) : []) {
      const group = await ctx.db.get("reapGroups", place.groupId);
      if (!group) continue;
      if (place.status === "invited") {
        const from = place.invitedBy ? await ctx.db.get("attendanceMembers", place.invitedBy) : null;
        invitations.push({ _id: group._id, name: group.name, from: from && (await nameOf(ctx, from)) });
        continue;
      }
      const study = group.studyId ? await pickedStudy(ctx, group.studyId) : null;
      groups.push({
        _id: group._id,
        name: group.name,
        campus: campusLabel(group.campus),
        study: study?.title ?? null,
        ended: group.endedAt !== undefined,
        news: news.has(group._id),
      });
    }
    groups.sort((a, b) => a.name.localeCompare(b.name));
    return { canStart, invitations, groups };
  },
});

export const choices = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      campuses: v.array(campusValidator),
      ownCampus: v.union(v.string(), v.null()),
      studies: v.array(v.object({ ...pickedStudyValidator.fields, summary: v.string() })),
    })
  ),
  handler: async (ctx) => {
    const caller = await optionalLeader(ctx);
    if (!caller) return null;
    const campuses = await campusChoices(ctx);
    const own = assignmentsOf(caller.profile).find(({ university }) => university)?.university;
    const studies = await ctx.db
      .query("studies")
      .withIndex("by_status", (q) => q.eq("status", "published"))
      .take(STUDY_LIMITS.studies);
    return {
      campuses,
      ownCampus: campuses.find(({ value }) => value === own)?.value ?? null,
      studies: studies.map(({ _id, title, summary }) => ({ _id, title, summary })).sort((a, b) => a.title.localeCompare(b.title)),
    };
  },
});

export const get = query({
  args: { groupId: v.string() },
  returns: v.union(
    v.null(),
    v.object({ invited: v.literal(true), name: v.string(), leaders: v.array(v.string()) }),
    v.object({
      invited: v.literal(false),
      _id: v.id("reapGroups"),
      name: v.string(),
      campus: v.union(v.string(), v.null()),
      campusLabel: v.union(v.string(), v.null()),
      ended: v.boolean(),
      canLead: v.boolean(),
      linkToken: v.union(v.string(), v.null()),
      study: v.union(
        v.null(),
        v.object({ ...pickedStudyValidator.fields, summary: v.string(), parts: v.array(v.object({ id: v.string(), title: v.string() })) })
      ),
      pastStudies: v.array(pickedStudyValidator),
      people: v.array(
        v.object({ memberId: v.id("attendanceMembers"), name: v.string(), isLeader: v.boolean(), isMe: v.boolean(), mayLead: v.boolean() })
      ),
      waiting: v.array(v.object({ memberId: v.id("attendanceMembers"), name: v.string() })),
    })
  ),
  handler: async (ctx, args) => {
    const mine = await groupForMe(ctx, args.groupId);
    if (!mine) return null;
    const { group, place, me } = mine;
    const named = async (places: readonly Doc<"reapGroupPeople">[]) => {
      const people = [];
      for (const { memberId, isLeader } of places) {
        const member = await ctx.db.get("attendanceMembers", memberId);
        if (member) people.push({ memberId, name: await nameOf(ctx, member), isLeader });
      }
      return people.sort(byLeaderThenName);
    };
    const places = await placesIn(ctx, group._id, "in");
    if (place.status === "invited") {
      const leaders = await named(places.filter(({ isLeader }) => isLeader));
      return { invited: true as const, name: group.name, leaders: leaders.map(({ name }) => name) };
    }
    const canLead = group.endedAt === undefined && (await runs(ctx, place));
    const people = [];
    for (const person of await named(places)) {
      people.push({ ...person, isMe: person.memberId === me._id, mayLead: canLead && (await isLeaderNow(ctx, person.memberId)) });
    }
    const study = group.studyId ? await ctx.db.get("studies", group.studyId) : null;
    const content = study
      ? await ctx.db
          .query("studyContents")
          .withIndex("by_studyId", (q) => q.eq("studyId", study._id))
          .unique()
      : null;
    const pastStudies = [];
    for (const studyId of group.pastStudyIds) {
      const past = await pickedStudy(ctx, studyId);
      if (past) pastStudies.push(past);
    }
    return {
      invited: false as const,
      _id: group._id,
      name: group.name,
      campus: group.campus ?? null,
      campusLabel: campusLabel(group.campus),
      ended: group.endedAt !== undefined,
      canLead,
      linkToken: canLead ? (group.linkToken ?? null) : null,
      study: study && {
        _id: study._id,
        title: study.title,
        summary: study.summary,
        parts: (content?.parts ?? []).map(({ id, title }) => ({ id, title })),
      },
      pastStudies,
      people,
      waiting: canLead ? (await named(await placesIn(ctx, group._id, "invited"))).map(({ memberId, name }) => ({ memberId, name })) : [],
    };
  },
});

export const study = query({
  args: { groupId: v.string(), studyId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      group: v.string(),
      groupId: v.id("reapGroups"),
      studyId: v.id("studies"),
      ended: v.boolean(),
      title: v.string(),
      parts: v.array(studyPartValidator),
      fileUrls: v.array(v.object({ storageId: v.id("_storage"), url: v.union(v.string(), v.null()) })),
    })
  ),
  handler: async (ctx, args) => {
    const mine = await groupForMe(ctx, args.groupId);
    const studyId = ctx.db.normalizeId("studies", args.studyId);
    if (mine?.place.status !== "in" || !studyId || !studyIdsOf(mine.group).includes(studyId)) return null;
    const [row, content] = [
      await ctx.db.get("studies", studyId),
      await ctx.db
        .query("studyContents")
        .withIndex("by_studyId", (q) => q.eq("studyId", studyId))
        .unique(),
    ];
    if (!row || !content) return null;
    const files = content.parts.flatMap((part) => part.files);
    return {
      group: mine.group.name,
      groupId: mine.group._id,
      studyId,
      ended: mine.group.endedAt !== undefined,
      title: row.title,
      parts: content.parts,
      fileUrls: await Promise.all(files.map(async ({ storageId }) => ({ storageId, url: await ctx.storage.getUrl(storageId) }))),
    };
  },
});

export const searchPeople = query({
  args: { groupId: v.id("reapGroups"), search: v.string() },
  returns: v.array(
    v.object({
      memberId: v.id("attendanceMembers"),
      name: v.string(),
      campus: v.union(v.string(), v.null()),
      status: v.union(v.literal("invited"), v.literal("in"), v.literal("none")),
      hasAccount: v.boolean(),
    })
  ),
  handler: async (ctx, { groupId, search }) => {
    const mine = await groupForMe(ctx, groupId);
    const words = search.trim();
    if (!mine || !(await runs(ctx, mine.place)) || words.length < REAP_LIMITS.searchMin) return [];
    const fields = await allMetadataFields(ctx);
    const members = await ctx.db
      .query("attendanceMembers")
      .withSearchIndex("search_name", (q) => q.search("name", words))
      .take(REAP_LIMITS.results);
    const people = [];
    for (const member of members) {
      if (!matchesNameStart(member.name, words.toLowerCase())) continue;
      people.push({
        memberId: member._id,
        name: await nameOf(ctx, member),
        campus: campusLabel(resolveUniversity(fields, member.metadata)),
        status: (await placeOf(ctx, groupId, member._id))?.status ?? ("none" as const),
        hasAccount: (await signInEmailsOf(ctx, member)).length > 0,
      });
    }
    return people;
  },
});

export const start = mutation({
  args: { name: v.string(), campus: v.union(v.string(), v.null()), studyId: v.union(v.id("studies"), v.null()) },
  returns: v.id("reapGroups"),
  handler: async (ctx, args) => {
    const caller = await requireLeader(ctx);
    const name = cleanName(args.name);
    const campus = await requireCampus(ctx, args.campus);
    if (args.studyId) await requirePublished(ctx, args.studyId);
    const memberId = await memberOfLeader(ctx, caller, campus);
    await requireRoomFor(ctx, memberId);
    const groupId = await ctx.db.insert("reapGroups", { name, campus, studyId: args.studyId ?? undefined, pastStudyIds: [], linkToken: newToken() });
    await ctx.db.insert("reapGroupPeople", { groupId, memberId, status: "in", isLeader: true });
    return groupId;
  },
});

export const update = mutation({
  args: { groupId: v.id("reapGroups"), name: v.string(), campus: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { group } = await requireGroupLeader(ctx, args.groupId);
    const campus = args.campus === (group.campus ?? null) ? group.campus : await requireCampus(ctx, args.campus);
    await ctx.db.patch("reapGroups", group._id, { name: cleanName(args.name), campus });
    return null;
  },
});

export const pickStudy = mutation({
  args: { groupId: v.id("reapGroups"), studyId: v.id("studies") },
  returns: v.null(),
  handler: async (ctx, { groupId, studyId }) => {
    const { group, me } = await requireGroupLeader(ctx, groupId);
    if (group.studyId === studyId) return null;
    const { title } = await requirePublished(ctx, studyId);
    const pastStudyIds = studyIdsOf(group).filter((id) => id !== studyId);
    if (pastStudyIds.length >= REAP_LIMITS.studies) {
      throw new ConvexError(`A group can read at most ${REAP_LIMITS.studies} studies. Start a new group for the next one.`);
    }
    await ctx.db.patch("reapGroups", groupId, { studyId, pastStudyIds });
    const others = (await placesIn(ctx, groupId, "in")).map(({ memberId }) => memberId).filter((memberId) => memberId !== me._id);
    await tell(ctx, others, group, newStudyNotice(group.name, title));
    return null;
  },
});

export const setLink = mutation({
  args: { groupId: v.id("reapGroups"), on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { groupId, on }) => {
    const { group } = await requireGroupLeader(ctx, groupId);
    if (on !== (group.linkToken !== undefined)) {
      await ctx.db.patch("reapGroups", groupId, { linkToken: on ? newToken() : undefined });
    }
    return null;
  },
});

export const addPerson = mutation({
  args: { groupId: v.id("reapGroups"), memberId: v.id("attendanceMembers") },
  returns: v.union(v.literal("invited"), v.literal("in")),
  handler: async (ctx, { groupId, memberId }) => {
    const { group, me } = await requireGroupLeader(ctx, groupId);
    const member = await ctx.db.get("attendanceMembers", memberId);
    if (!member) throw new ConvexError("That member no longer exists.");
    const place = await placeOf(ctx, groupId, memberId);
    if (place) return place.status;
    if ((await signInEmailsOf(ctx, member)).length === 0) {
      await seat(ctx, group, memberId);
      return "in";
    }
    await requireRoom(ctx, groupId);
    await requireRoomFor(ctx, memberId);
    await ctx.db.insert("reapGroupPeople", { groupId, memberId, status: "invited", isLeader: false, invitedBy: me._id });
    await tell(ctx, [memberId], group, inviteNotice(await nameOf(ctx, me), group.name));
    return "invited";
  },
});

export const answerInvitation = mutation({
  args: { groupId: v.id("reapGroups"), join: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { groupId, join }) => {
    const mine = await groupForMe(ctx, groupId);
    if (!mine) throw new ConvexError("This invitation has been taken back. Ask the group's leader for another.");
    if (mine.place.status === "in") return null;
    requireOpen(mine.group);
    if (join) await seat(ctx, mine.group, mine.me._id);
    else await withdraw(ctx, mine.group, mine.place);
    return null;
  },
});

export const removePerson = mutation({
  args: { groupId: v.id("reapGroups"), memberId: v.id("attendanceMembers") },
  returns: v.null(),
  handler: async (ctx, { groupId, memberId }) => {
    const { group } = await requireGroupLeader(ctx, groupId);
    const place = await placeOf(ctx, groupId, memberId);
    if (!place) return null;
    if (place.isLeader) throw new ConvexError("Stop them being a group leader first.");
    await withdraw(ctx, group, place);
    return null;
  },
});

export const setLeader = mutation({
  args: { groupId: v.id("reapGroups"), memberId: v.id("attendanceMembers"), leads: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { groupId, memberId, leads }) => {
    await requireGroupLeader(ctx, groupId);
    const place = await placeOf(ctx, groupId, memberId);
    if (place?.status !== "in") throw new ConvexError("They need to join the group first.");
    if (place.isLeader === leads) return null;
    if (leads && !(await isLeaderNow(ctx, memberId))) throw new ConvexError("Only a leader in SOW can lead a REAP group.");
    if (!leads) await requireAnotherLeader(ctx, groupId, memberId);
    await ctx.db.patch("reapGroupPeople", place._id, { isLeader: leads });
    return null;
  },
});

export const leave = mutation({
  args: { groupId: v.id("reapGroups") },
  returns: v.null(),
  handler: async (ctx, { groupId }) => {
    const mine = await groupForMe(ctx, groupId);
    if (!mine) return null;
    requireOpen(mine.group);
    if (mine.place.isLeader) await requireAnotherLeader(ctx, groupId, mine.me._id);
    await withdraw(ctx, mine.group, mine.place);
    return null;
  },
});

export const end = mutation({
  args: { groupId: v.id("reapGroups") },
  returns: v.null(),
  handler: async (ctx, { groupId }) => {
    const { group } = await requireGroupLeader(ctx, groupId);
    for (const place of await placesIn(ctx, groupId, "invited")) await withdraw(ctx, group, place);
    await ctx.db.patch("reapGroups", groupId, { endedAt: Date.now(), linkToken: undefined });
    return null;
  },
});

export const markSeen = mutation({
  args: { groupId: v.id("reapGroups") },
  returns: v.null(),
  handler: async (ctx, { groupId }) => {
    const [group, user] = [await ctx.db.get("reapGroups", groupId), await optionalUser(ctx)];
    if (!group || !user?.email) return null;
    for (const row of await unreadAbout(ctx, user.email.toLowerCase(), group)) await ctx.db.patch("notifications", row._id, { read: true });
    return null;
  },
});

const groupWithLink = async (ctx: Ctx, token: string) => {
  const linkToken = token.trim();
  return linkToken
    ? await ctx.db
        .query("reapGroups")
        .withIndex("by_linkToken", (q) => q.eq("linkToken", linkToken))
        .unique()
    : null;
};

const isFullName = (name: string) => name.length >= NAME_MIN && name.length <= NAME_MAX && !name.includes("@");

const accountOwnName = (user: Doc<"users">): string | null => {
  const name = typedMemberName(user.name ?? "");
  return user.name === APPLE_FALLBACK_NAME || user.name === user.email?.split("@")[0] || !isFullName(name) ? null : name;
};

const newMember = async (ctx: MutationCtx, user: Doc<"users">, rawName: string | undefined, campus: string | undefined): Promise<MemberId> => {
  const name = typedMemberName(rawName ?? "");
  if (!isFullName(name)) throw new ConvexError("Please enter your full name.");
  const email = user.emailVerificationTime === undefined ? undefined : user.email?.trim().toLowerCase();
  const campusField = campus ? (await allMetadataFields(ctx)).find(({ key }) => key === CAMPUS_FIELD_KEY) : undefined;
  const memberId = await insertMember(ctx, {
    name,
    email,
    ...(campus && campusField ? { metadata: { [campusField._id]: optionIdForLabel(campusField.values, campus) } } : {}),
  });
  await keepAccountsOn(ctx, [user], memberId);
  await logAttendanceAction(ctx, {
    actorEmail: email ?? "",
    entityType: "member",
    action: "member.create",
    summary: `Added member "${name}", who joined a REAP group`,
    memberId,
    subjectEmail: email,
  });
  return memberId;
};

export const memberOfLeader = async (ctx: MutationCtx, { email, year }: CallerContext, campus: string | undefined): Promise<MemberId> => {
  const user = await optionalUser(ctx);
  const memberId =
    (await memberOfUser(ctx, user))?._id ?? (await staffMemberForEmail(ctx, email, year, email))?.memberId ?? (user && (await newMember(ctx, user, user.name, campus)));
  if (!memberId) throw new ConvexError("We couldn't tell who you are. Sign out, sign in again and try once more.");
  return memberId;
};

export const joinPage = query({
  args: { token: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      name: v.string(),
      newHere: v.union(v.null(), v.object({ name: v.union(v.string(), v.null()), campuses: v.array(campusValidator) })),
    })
  ),
  handler: async (ctx, { token }) => {
    const user = await optionalUser(ctx);
    const group = user && (await groupWithLink(ctx, token));
    if (!group) return null;
    const known = (await optionalLeader(ctx)) !== null || (await memberOfUser(ctx, user)) !== null;
    return {
      name: group.name,
      newHere: known ? null : { name: accountOwnName(user), campuses: group.campus === undefined ? await campusChoices(ctx) : [] },
    };
  },
});

export const join = mutation({
  args: { token: v.string(), name: v.optional(v.string()), campus: v.optional(v.string()) },
  returns: v.id("reapGroups"),
  handler: async (ctx, args) => {
    const user = await optionalUser(ctx);
    if (!user) throw new ConvexError("Please sign in to do this.");
    const group = await groupWithLink(ctx, args.token);
    if (!group) throw new ConvexError("This link has been turned off. Ask the group's leader for a new one.");
    const leader = await optionalLeader(ctx);
    const memberId =
      (await memberOfUser(ctx, user))?._id ??
      (leader && (await staffMemberForEmail(ctx, leader.email, leader.year, leader.email))?.memberId) ??
      (await newMember(ctx, user, args.name ?? accountOwnName(user) ?? undefined, group.campus ?? (await requireCampus(ctx, args.campus ?? null))));
    await seat(ctx, group, memberId);
    return group._id;
  },
});
