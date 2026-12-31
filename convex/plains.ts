import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { acceptClaim, dungeonWins, classQuestExp, gainExp, GIANT_SNAIL_KIND, isPlainsMap, isQuestId, isSpoilId, maxHp, PLAINS, questBefore, questExp, questAccepted, questOpen, questReady, QUESTS, questsAfterKills, settledProgress, spoilPrice, START_CREDIT_MINUTES, type Claim, type QuestState, type SpoilId, type PlainsMap } from "../shared/plains";
import { canEquip, classLockOf, classWeaponOf, equippedFor, GEAR, isGearId, ownedCount, sellPrice, STARTER_SWORD, type Equipped, type GearCatalogue, type GearSlot, type GearSpec } from "../shared/plainsGear";
import { isMasteryId, masteryRow, type MasteryId } from "../shared/plainsMasteries";
import { canChooseClassVersion, canRaiseJobSkill, canRaiseMastery, masteryState, CLASS_QUEST_COINS, CLASS_QUEST_LEDGER_ITEM, classLearnedOf, isJobSkillId, oldUnits, ranksBackOf, JOB_MIN_LEVEL, JOB_RESET_COINS, JOB_SKILL_MAX, JOB_SKILL_TABLE, jobArticle, jobOf, jobPointsLeft, JOBS, jobSkillLevel, opensAtOf, pathReset, raisedJobSkill, rootOf, upgradeFrom, upgradeState, type Job, type LearnedJobSkills, PATH_RESET_COINS } from "../shared/plainsJobs";
import { afterDrinking, isPotionId, packPrice, packsThatFit, POTION_CARRY_MAX, POTIONS, potionsOf } from "../shared/plainsPotions";
import { GEAR_KEEPER_NPCS, keeperFirstName, sellsGear, sellsPotion, soldElsewhere, type GearKeeper } from "../shared/plainsShops";
import { hpNow, hpToKeep, restForCap } from "../shared/plainsFountain";
import { admitVisit, overtaken, visitSaved } from "../shared/plainsVisits";
import { canRaise, isSkillId, learnedOf, raised, SKILL_MAX, SKILLS, skillLevel } from "../shared/plainsSkills";
import { cleanHud, slotsAfterLearning } from "../shared/plainsHud";
import { PLACE_TITLES } from "../shared/world";
import { shutTo } from "./environment";
import { CLASS_TRAINERS } from "../shared/plainsClassNotice";
import { shortName } from "../shared/names";
import { awardQuest, ensureWallet } from "./coins";
import { Ctx, optionalEmail, requireEmail } from "./model";
import { blockedEither, fountainArrival, memberByEmail, personArgs, personEmail, placeOf, requireMe } from "./world";
import { profileOf } from "./plainsRest";
import { worldLookValidator } from "./worldData";
import { plainsHudValidator } from "./plainsHudData";
import { plainsCombatValidator } from "./plainsCombatData";
import { combatOf, laterCooldowns, runningCooldowns, withoutMeter } from "../shared/plainsCombat";
import { partyOfUser, partyViewValidator } from "./plainsParty";
import { lastBossKinds } from "../shared/plainsDungeon";
import { isDungeonPlace, type DungeonPlace } from "../shared/world";
import { dungeonJoined, dungeonWon } from "./plainsDungeon";


const questShown = v.object({ kills: v.number(), killsBy: v.optional(v.record(v.string(), v.number())), acceptedAt: v.number(), doneAt: v.optional(v.number()), progress: v.optional(v.record(v.string(), v.number())), goal: v.optional(v.record(v.string(), v.number())), oldGoal: v.optional(v.boolean()) });
const skillsShown = v.array(v.object({ id: v.string(), level: v.number() }));
const jobValidator = v.union(v.literal("mage"), v.literal("archer"), v.literal("rogue"), v.literal("warrior"));
const classQuestShown = v.object({
  accepted: v.optional(v.record(v.string(), v.number())),
  killedAt: v.optional(v.number()),
  doneAt: v.optional(v.number()),
});
const equippedShown = v.object({ sword: v.string(), helmet: v.union(v.string(), v.null()), body: v.union(v.string(), v.null()) });
const shown = v.object({
  level: v.number(),
  exp: v.number(),
  batch: v.number(),
  spoils: v.record(v.string(), v.number()),
  quests: v.optional(v.record(v.string(), questShown)),
  gear: v.optional(v.record(v.string(), v.number())),
  equipped: v.optional(equippedShown),
  potions: v.optional(v.record(v.string(), v.number())),
  potionSlot: v.optional(v.string()),
  hp: v.optional(v.number()),
  restSince: v.optional(v.number()),
  skills: v.optional(skillsShown),
  job: v.optional(jobValidator),
  jobSkills: v.optional(skillsShown),
  jobUpgrades: v.optional(skillsShown),
  classRanks: v.optional(skillsShown),
  ranksBack: v.optional(v.number()),
  jobSince: v.optional(v.number()),
  classQuest: v.optional(classQuestShown),
  hud: v.optional(plainsHudValidator),
});

type JobFields = { job?: Job; jobSkills?: LearnedJobSkills; jobUpgrades?: LearnedJobSkills; classRanks?: LearnedJobSkills; jobSince?: number };
type ClassRow = Pick<Doc<"plainsProfiles">, "job" | "jobSkills" | "jobUpgrades" | "classRanks">;

/** What a class learned, in ranks 1 to 5, however the profile saved it. */
const classLearnedOfRow = (row: ClassRow, job: Job) => classLearnedOf(row.jobSkills, row.jobUpgrades, job, row.classRanks);
/**
 * The fields that save a learned list: `classRanks`, and its copy in old ranks for older apps (`jobUpgrades` left out
 * while none is taken). A profile from before ranks went to 5 also keeps its old lists (`ranksBefore`) and the points that
 * came back, for the notice.
 */
const classPatchOf = (row: ClassRow, job: Job, learned: LearnedJobSkills) => {
  const { jobSkills, jobUpgrades } = oldUnits(learned);
  const back = ranksBackOf(row.jobSkills, row.jobUpgrades, job, row.classRanks);
  const before = row.classRanks === undefined ? { ranksBefore: { jobSkills: row.jobSkills, jobUpgrades: row.jobUpgrades } } : {};
  return { classRanks: learned, jobSkills, jobUpgrades: jobUpgrades.length > 0 ? jobUpgrades : undefined, ...before, ...(back > 0 ? { ranksBack: back } : {}) };
};
type ClassQuestField = { classQuest?: Doc<"plainsProfiles">["classQuest"] };

const classQuestFieldOf = (row: Pick<Doc<"plainsProfiles">, "classQuest"> | null | undefined): ClassQuestField =>
  row?.classQuest ? { classQuest: row.classQuest } : {};

const potionSlotFieldOf = (row: Pick<Doc<"plainsProfiles">, "potionSlot"> | null): { potionSlot?: string } =>
  row?.potionSlot === undefined ? {} : { potionSlot: row.potionSlot };

/**
 * A class and what it has learned. Upgrades are saved in `jobUpgrades`, beside
 * the skills they come from (docs/adr/0026): `jobSkills` stays a list every
 * released app can read. `jobUpgrades` is left out until one is taken.
 */
const jobFieldsOf = (row: (ClassRow & Pick<Doc<"plainsProfiles">, "jobSince">) | null | undefined): JobFields => {
  const job = jobOf(row?.job);
  if (!row || !job) return {};
  const classRanks = classLearnedOfRow(row, job);
  const { jobSkills, jobUpgrades } = oldUnits(classRanks);
  return {
    job,
    jobSkills,
    ...(jobUpgrades.length > 0 ? { jobUpgrades } : {}),
    classRanks,
    ...(row?.jobSince === undefined ? {} : { jobSince: row.jobSince }),
  };
};

/** The class points that came back when ranks went to 5, while the app hasn't shown them: saved once the profile is, else as they would be. */
const ranksBackFieldOf = (row: ClassRow & Pick<Doc<"plainsProfiles">, "ranksBack">): { ranksBack?: number } => {
  const back = row.ranksBack ?? ranksBackOf(row.jobSkills, row.jobUpgrades, jobOf(row.job), row.classRanks);
  return back > 0 ? { ranksBack: back } : {};
};

const FRESH = { level: 1, exp: 0, batch: 0, spoils: {} };

/**
 * Another fighter's card in the Plains (Daniel, 5 Dec: tapping a player "should show their profile card with their
 * level and their gear"). Only someone standing in the same Plains map sees it: that's the only place they can be
 * tapped. `fighter` is the room's id for them, their users id.
 */
export const fighterCard = query({
  args: { fighter: v.string() },
  returns: v.union(
    v.object({
      memberId: v.id("worldMembers"),
      level: v.number(),
      kills: v.number(),
      questsDone: v.number(),
      skills: skillsShown,
      job: v.optional(jobValidator),
      jobSkills: v.optional(skillsShown),
      jobUpgrades: v.optional(skillsShown),
      classRanks: v.optional(skillsShown),
      jobSince: v.optional(v.number()),
    }),
    v.null(),
  ),
  handler: async (ctx, { fighter }) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const me = await memberByEmail(ctx, email);
    const theirEmail = await emailOfUser(ctx, fighter);
    if (!me || !theirEmail || !isPlainsMap(me.place)) return null;
    const them = await memberByEmail(ctx, theirEmail);
    if (!them || them.place !== me.place) return null;
    const row = await profileOf(ctx, theirEmail);
    const level = row ? settledProgress(row).level : FRESH.level;
    const questsDone = Object.values(row?.quests ?? {}).filter((quest) => quest.doneAt !== undefined).length;
    return { memberId: them._id, level, kills: row?.kills ?? 0, questsDone, skills: learnedOf(row?.skills), ...jobFieldsOf(row) };
  },
});

/** Whether a saved row is someone who has been in the fields, not only someone who took a quest or shopped in the Garden. */
const hasEntered = (row: Doc<"plainsProfiles">) => (row.visits?.length ?? 0) > 0 || row.kills > 0 || row.exp > 0 || row.level > 1 || row.batch > 0;

/**
 * Someone's Plains fighter on their World profile, wherever it opens (Daniel, 5 Dec: "when tapping on another
 * person's profile, even in the offline list, I should be able to see their level and what armor and sword"). From
 * what is saved, so it works for someone who is offline. By member id (in the World) or staff profile (not), like
 * the head to head. Reads the member or profile, the two block rows and one plainsProfiles row by its index.
 * Null when you aren't signed in, it's you, or either of you has blocked the other.
 */
export const fighterOf = query({
  args: { ...personArgs, appVersion: v.optional(v.string()) },
  returns: v.union(
    v.null(),
    v.object({ entered: v.literal(false) }),
    v.object({ entered: v.literal(true), level: v.number(), equipped: equippedShown, job: v.optional(jobValidator) }),
  ),
  handler: async (ctx, args) => {
    const email = await optionalEmail(ctx);
    const { appVersion, ...person } = args;
    const other = await personEmail(ctx, person);
    if (!email || !other || other === email || (await blockedEither(ctx, email, other))) return null;
    const row = await profileOf(ctx, other);
    if (!row || !hasEntered(row)) return { entered: false as const };
    const { level } = settledProgress(row);
    const job = canChooseClassVersion(appVersion) ? jobOf(row.job) : undefined;
    return { entered: true as const, level, equipped: equippedFor(row.equipped, level, row.gear ?? {}, job), ...(job ? { job } : {}) };
  },
});

const claimIsValid = (claim: Claim) =>
  Number.isSafeInteger(claim.batch) &&
  claim.batch > 0 &&
  [claim.exp, claim.kills, claim.hp, ...Object.values(claim.spoils)].every((n) => n === undefined || Number.isFinite(n)) &&
  Object.values(claim.killedAt ?? {}).every((times) => times === undefined || (times.length <= claim.kills && times.every(Number.isFinite)));

export const mine = query({
  args: {},
  returns: v.union(shown, v.null()),
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    if (!email) return null;
    const row = await profileOf(ctx, email);
    const quests: Record<string, QuestState> = row?.quests ?? {};
    if (!row) {
      const emptyGear: Record<string, number> = {};
      return { ...FRESH, quests, gear: emptyGear, equipped: equippedFor(undefined, FRESH.level), potions: {}, skills: [], ...jobFieldsOf(null), ...classQuestFieldOf(null), ...potionSlotFieldOf(null) };
    }
    const gear = row.gear ?? {};
    const { level, exp } = settledProgress(row);
    const sameLevel = level === row.level;
    const job = jobOf(row.job);
    return { level, exp, batch: row.batch, spoils: row.spoils, quests, gear, equipped: equippedFor(row.equipped, level, gear, job), potions: potionsOf(row.potions), skills: learnedOf(row.skills),
      ...jobFieldsOf(row),
      ...ranksBackFieldOf(row),
      ...classQuestFieldOf(row),
      ...(row.hud === undefined ? {} : { hud: row.hud }),
      ...potionSlotFieldOf(row),
      ...(row.hp === undefined || !sameLevel ? {} : { hp: row.hp }),
      ...(row.restSince === undefined || !sameLevel ? {} : { restSince: row.restSince }) };
  },
});

export const freshRow = (email: string, now: number): Omit<Doc<"plainsProfiles">, "_id" | "_creationTime"> => ({
  email,
  ...FRESH,
  kills: 0,
  deaths: 0,
  credit: PLAINS.plains1.maxKillsPerMinute * START_CREDIT_MINUTES,
  creditAt: now,
  savedAt: now,
});

const bossKilledAt = (map: DungeonPlace, claim: Claim) => lastBossKinds(map).flatMap((kind) => claim.killedAt?.[kind] ?? []);

type DungeonDays = Pick<Doc<"plainsProfiles">, DungeonPlace>;
const wonOnOf = (map: PlainsMap, days: DungeonDays) => {
  const last = isDungeonPlace(map) ? days[map] : undefined;
  return last ? { wonOn: last.day } : {};
};

const saveMilestone = async (ctx: MutationCtx, email: string, map: string, claim: Claim, now: number) => {
  if (!isPlainsMap(map)) throw new ConvexError("That isn't a map in the fields.");
  if (!claimIsValid(claim)) throw new ConvexError("That save doesn't add up.");
  const row = await profileOf(ctx, email);
  const saved = row ?? freshRow(email, now);
  const visits = saved.visits ?? [];
  const visit = claim.visit === undefined ? undefined : visits.find((v) => v.visit === claim.visit);
  if (claim.visit !== undefined && !visit) return null;
  const stale = visit !== undefined && overtaken(visits, visit.visit);
  const replaced = stale ? { replaced: true } : {};
  const done = visit ? visit.batch : saved.batch;
  if (claim.batch <= done) return { ...settledProgress(saved), batch: done, lost: 0, spoils: saved.spoils, gear: saved.gear ?? {}, ...(Object.keys(saved.quests ?? {}).length > 0 ? { quests: saved.quests } : {}), ...wonOnOf(map, saved), ...replaced };
  const after = acceptClaim(map, saved, claim, now);
  const spoils = { ...saved.spoils };
  for (const [id, count] of Object.entries(after.spoils)) spoils[id] = (spoils[id] ?? 0) + (count ?? 0);
  const gear = { ...(saved.gear ?? {}) };
  for (const [id, count] of Object.entries(after.gear)) gear[id] = (gear[id] ?? 0) + (count ?? 0);
  const won: DungeonDays = isDungeonPlace(map) && dungeonWins(map, after.killsBy) > 0 ? { [map]: await dungeonWon(ctx, map, claim.run, saved[map], Math.min(now, ...bossKilledAt(map, claim))) } : {};
  const drank = Object.keys(after.potions).length > 0;
  const potions = afterDrinking(potionsOf(saved.potions), after.potions);
  const progressed = questsAfterKills(saved.quests ?? {}, after.killsBy, claim.killedAt, map, claim.unseen);
  const bossKills = after.killsBy[GIANT_SNAIL_KIND] ?? 0;
  let classQuestPatch: { classQuest?: NonNullable<Doc<"plainsProfiles">["classQuest"]> } = {};
  if (bossKills > 0 && saved.classQuest?.doneAt === undefined) {
    const times = claim.killedAt?.[GIANT_SNAIL_KIND];
    const latestKill = times && times.length > 0 ? Math.max(...times) : now;
    const prevKill = saved.classQuest?.killedAt ?? 0;
    classQuestPatch = { classQuest: { ...(saved.classQuest ?? {}), killedAt: Math.max(prevKill, latestKill) } };
  }
  const keptHp = claim.hp === undefined || stale ? undefined : hpToKeep(claim.hp, maxHp(after.level, jobOf(saved.job)));
  const restingSince = keptHp === undefined ? undefined : (row?.restSince ?? (await fountainArrival(ctx, email, now)) ?? undefined);
  const kept = stale ? {} : claim.died ? { hp: undefined, restSince: undefined } : claim.hp === undefined ? {} : { hp: keptHp, restSince: restingSince };
  const ult = claim.combat?.ult ?? (claim.died ? 0 : undefined);
  const combat = stale || (claim.combat === undefined && ult === undefined) ? {} : { combat: { ...(saved.combat ?? {}), readyAt: laterCooldowns(runningCooldowns(saved.combat?.readyAt, now), runningCooldowns(claim.combat?.readyAt, now)), ...(ult === undefined ? {} : { ult }) } };
  const next = {
    level: after.level,
    exp: after.exp,
    kills: saved.kills + after.kills,
    deaths: saved.deaths + (claim.died ? 1 : 0),
    spoils,
    ...(Object.keys(after.gear).length > 0 ? { gear } : {}),
    ...(drank ? { potions } : {}),
    ...kept,
    ...combat,
    batch: visit ? saved.batch : claim.batch,
    ...(visit ? { visits: visitSaved(visits, visit.visit, claim.batch) } : {}),
    quests: progressed.quests,
    ...classQuestPatch,
    ...won,
    credit: after.credit,
    creditAt: after.creditAt,
    savedAt: now,
  };
  if (row) await ctx.db.patch("plainsProfiles", row._id, next);
  else await ctx.db.insert("plainsProfiles", { email, ...next });
  return { level: next.level, exp: next.exp, batch: claim.batch, lost: after.lost, spoils, gear, ...(Object.keys(progressed.quests).length > 0 ? { quests: progressed.quests } : {}), ...wonOnOf(map, { ...saved, ...won }), ...replaced };
};

const claimArgs = {
  visit: v.optional(v.number()),
  batch: v.number(),
  exp: v.number(),
  kills: v.number(),
  killsBy: v.optional(v.record(v.string(), v.number())),
  killedAt: v.optional(v.record(v.string(), v.array(v.number()))),
  unseen: v.optional(v.array(v.string())),
  spoils: v.record(v.string(), v.number()),
  gear: v.optional(v.record(v.string(), v.number())),
  potions: v.optional(v.record(v.string(), v.number())),
  hp: v.optional(v.number()),
  died: v.boolean(),
  fled: v.optional(v.boolean()),
  party: v.optional(v.number()),
  run: v.optional(v.string()),
  combat: v.optional(plainsCombatValidator),
};

const savedResult = v.object({ level: v.number(), exp: v.number(), batch: v.number(), lost: v.number(), spoils: v.record(v.string(), v.number()), gear: v.optional(v.record(v.string(), v.number())), quests: v.optional(v.record(v.string(), questShown)), replaced: v.optional(v.boolean()), wonOn: v.optional(v.string()) });

const claimedResult = v.object({
  level: v.number(),
  exp: v.number(),
  coins: v.number(),
  expGained: v.number(),
  levelled: v.boolean(),
  quests: v.record(v.string(), questShown),
});

const emailOfUser = async (ctx: Ctx, userId: string) => {
  const id = ctx.db.normalizeId("users", userId);
  const user = id ? await ctx.db.get("users", id) : null;
  return user?.email?.toLowerCase() ?? null;
};

export const saveFor = internalMutation({
  args: { userId: v.string(), map: v.string(), ...claimArgs },
  returns: v.union(savedResult, v.null()),
  handler: async (ctx, { userId, map, ...claim }) => {
    const email = await emailOfUser(ctx, userId);
    if (!email) return null;
    return await saveMilestone(ctx, email, map, claim, Date.now());
  },
});

export const claimQuestFor = internalMutation({
  args: { userId: v.string(), map: v.string(), quest: v.string() },
  returns: v.union(claimedResult, v.null()),
  handler: async (ctx, { userId, map, quest }) => {
    if (!isPlainsMap(map) || !isQuestId(quest) || QUESTS[quest].map !== map) return null;
    const email = await emailOfUser(ctx, userId);
    if (!email) return null;
    const member = await memberByEmail(ctx, email);
    if (!member || member.place !== map) return null;
    const row = await profileOf(ctx, email);
    const had = row?.quests?.[quest];
    if (!row || !had || !questReady(quest, had)) return null;
    const now = Date.now();
    const coins = QUESTS[quest].coins;
    const expGained = questExp(quest);
    const before = settledProgress(row);
    const after = gainExp(before, expGained);
    const levelled = after.level > before.level;
    await awardQuest(ctx, email, quest, coins, now);
    const quests: Record<string, QuestState> = { ...(row.quests ?? {}), [quest]: { ...had, doneAt: now } };
    await ctx.db.patch("plainsProfiles", row._id, {
      level: after.level,
      exp: after.exp,
      quests,
      ...(after.level > row.level ? { hp: undefined, restSince: undefined } : {}),
      savedAt: now,
    });
    return { level: after.level, exp: after.exp, coins, expGained, levelled, quests };
  },
});

const joinedFields = {
  name: v.string(),
  look: worldLookValidator,
  member: v.optional(v.id("worldMembers")),
  level: v.number(),
  exp: v.number(),
  batch: v.number(),
  spoils: v.record(v.string(), v.number()),
  gear: v.optional(v.record(v.string(), v.number())),
  equipped: equippedShown,
  potions: v.record(v.string(), v.number()),
  hp: v.number(),
  skills: skillsShown,
  job: v.optional(jobValidator),
  jobSkills: v.optional(skillsShown),
  jobUpgrades: v.optional(skillsShown),
  classRanks: v.optional(skillsShown),
  jobSince: v.optional(v.number()),
  hud: v.optional(plainsHudValidator),
  quests: v.optional(v.record(v.string(), questShown)),
  visits: v.array(v.object({ visit: v.number(), batch: v.number() })),
  party: v.optional(v.union(partyViewValidator, v.null())),
  dungeon: v.optional(v.object({ run: v.object({ id: v.id("plainsDungeonRuns"), level: v.number(), size: v.number(), over: v.optional(v.boolean()), copy: v.optional(v.number()), since: v.optional(v.number()) }), wonOn: v.optional(v.string()) })),
  combat: v.optional(plainsCombatValidator),
};

const combatFieldOf = (stored: Doc<"plainsProfiles">["combat"], now: number) => {
  const combat = combatOf(stored, now);
  return Object.keys(combat).length > 0 ? { combat } : {};
};

const joining = async (ctx: Ctx, userId: string, map: string, now: number) => {
  if (!isPlainsMap(map) || shutTo(map)) return null;
  const email = await emailOfUser(ctx, userId);
  if (!email) return null;
  const member = await memberByEmail(ctx, email);
  if (!member || member.place !== map) return null;
  const row = await profileOf(ctx, email);
  const dungeon = isDungeonPlace(map) ? await dungeonJoined(ctx, email, map, row) : null;
  if (isDungeonPlace(map) && !dungeon) return null;
  const progress = row ? { ...settledProgress(row), batch: row.batch, spoils: row.spoils, gear: row.gear ?? {} } : FRESH;
  const job = jobOf(row?.job);
  const equipped = equippedFor(row?.equipped, progress.level, row?.gear ?? {}, job);
  const hp = row && progress.level === row.level ? hpNow(row, maxHp(row.level, job), now) : maxHp(progress.level, job);
  return { email, row, joined: { name: shortName(member.name), look: member.look, member: member._id, ...progress, equipped, potions: potionsOf(row?.potions), hp, skills: learnedOf(row?.skills), ...jobFieldsOf(row), ...(row?.hud ? { hud: row.hud } : {}), quests: row?.quests ?? {}, visits: (row?.visits ?? []).map(({ visit, batch }) => ({ visit, batch })), party: await partyOfUser(ctx, userId), ...(dungeon ? { dungeon } : {}), ...combatFieldOf(row?.combat, now) } };
};

export const joinFor = internalQuery({
  args: { userId: v.string(), map: v.string() },
  returns: v.union(v.object(joinedFields), v.null()),
  handler: async (ctx, { userId, map }) => (await joining(ctx, userId, map, Date.now()))?.joined ?? null,
});

export const acceptQuest = mutation({
  args: { quest: v.string(), showsSavedGoal: v.optional(v.boolean()) },
  returns: v.union(questShown, v.null()),
  handler: async (ctx, { quest, showsSavedGoal }) => {
    const email = await requireEmail(ctx);
    if (!isQuestId(quest)) throw new ConvexError("There's no such quest.");
    const now = Date.now();
    const row = await profileOf(ctx, email);
    const quests: Record<string, QuestState> = { ...(row?.quests ?? {}) };
    const had = quests[quest];
    if (had) return had;
    const before = questBefore(quest);
    if (!questOpen(quest, quests) && before) throw new ConvexError(`Finish "${QUESTS[before].title}" first.`);
    // Quests are taken from their own map's signpost (Daniel, 4 Dec), so only while you're in that map.
    if ((await memberByEmail(ctx, email))?.place !== QUESTS[quest].map) throw new ConvexError(`Take this quest from the signpost in ${PLAINS[QUESTS[quest].map].title}.`);
    quests[quest] = questAccepted(quest, now, showsSavedGoal);
    if (row) await ctx.db.patch("plainsProfiles", row._id, { quests });
    else await ctx.db.insert("plainsProfiles", { ...freshRow(email, now), quests });
    return quests[quest];
  },
});

export const learnSkill = mutation({
  args: { skill: v.string() },
  returns: skillsShown,
  handler: async (ctx, { skill }) => {
    const email = await requireEmail(ctx);
    if (!isSkillId(skill)) throw new ConvexError("There's no such skill.");
    const now = Date.now();
    const row = await profileOf(ctx, email);
    const learned = learnedOf(row?.skills);
    const { level } = row ? settledProgress(row) : FRESH;
    if (skillLevel(learned, skill) >= SKILL_MAX) throw new ConvexError(`${SKILLS[skill].name} is already at its top level.`);
    if (!canRaise(level, learned, skill)) throw new ConvexError("You have no skill points left. You get one each level up to Lv. 10.");
    const skills = raised(learned, skill);
    const slots = row?.hud && skillLevel(learned, skill) === 0 ? slotsAfterLearning(row.hud, skill) : null;
    if (row) await ctx.db.patch("plainsProfiles", row._id, { skills, ...(slots && row.hud ? { hud: { ...row.hud, slots } } : {}) });
    else await ctx.db.insert("plainsProfiles", { ...freshRow(email, now), skills });
    return skills;
  },
});

const raisedMastery = (level: number, job: Job, learned: LearnedJobSkills, skill: MasteryId): LearnedJobSkills => {
  const { name, from, job: owner } = masteryRow(skill);
  if (owner !== job) throw new ConvexError(`${name} is ${jobArticle(owner)} skill.`);
  if (jobSkillLevel(learned, skill) >= JOB_SKILL_MAX) throw new ConvexError(`${name} is already at its top rank.`);
  const state = masteryState(learned, skill);
  if (state === "closed") throw new ConvexError(`${name} is on the path you didn't take.`);
  if (state === "locked") throw new ConvexError(`${name} unlocks when ${JOB_SKILL_TABLE[from].name} reaches rank ${JOB_SKILL_MAX}.`);
  if (!canRaiseMastery(level, job, learned, skill)) throw new ConvexError("You have no class points left. You get one each level.");
  return raisedJobSkill(learned, skill);
};

export const learnJobSkill = mutation({
  args: { skill: v.string() },
  returns: skillsShown,
  handler: async (ctx, { skill }) => {
    const email = await requireEmail(ctx);
    if (!isJobSkillId(skill) && !isMasteryId(skill)) throw new ConvexError("There's no such class skill.");
    const row = await profileOf(ctx, email);
    const job = jobOf(row?.job);
    if (!row || !job) throw new ConvexError("Choose a class first.");
    if (isMasteryId(skill)) {
      const patch = classPatchOf(row, job, raisedMastery(settledProgress(row).level, job, classLearnedOfRow(row, job), skill));
      await ctx.db.patch("plainsProfiles", row._id, patch);
      return patch.jobSkills;
    }
    const spec = JOB_SKILL_TABLE[skill];
    if (spec.job !== job) throw new ConvexError(`${spec.name} is ${jobArticle(spec.job)} skill.`);
    const learned = classLearnedOfRow(row, job);
    const { level } = settledProgress(row);
    if (jobSkillLevel(learned, skill) >= JOB_SKILL_MAX) throw new ConvexError(`${spec.name} is already at its top rank.`);
    const from = upgradeFrom(skill);
    const state = upgradeState(learned, skill);
    if (from !== undefined && state === "locked") throw new ConvexError(`${spec.name} unlocks when ${JOB_SKILL_TABLE[from].name} reaches rank ${JOB_SKILL_MAX}.`);
    if (from !== undefined && state === "closed") throw new ConvexError(`You chose the other path from ${JOB_SKILL_TABLE[from].name}. ${spec.name} stays locked.`);
    if (level < opensAtOf(skill)) throw new ConvexError(`${JOB_SKILL_TABLE[rootOf(skill)].name} opens at Lv. ${opensAtOf(skill)}.`);
    if (jobPointsLeft(level, learned) < 1 || !canRaiseJobSkill(level, job, learned, skill)) throw new ConvexError("You have no class points left. You get one each level.");
    const patch = classPatchOf(row, job, raisedJobSkill(learned, skill));
    await ctx.db.patch("plainsProfiles", row._id, patch);
    return patch.jobSkills;
  },
});

/**
 * The app has shown "N class points came back" (ranks went to 5, 17 Dec 2026): saves the profile in ranks 1 to 5 if
 * it isn't yet (keeping the old lists in `ranksBefore`), so the notice doesn't come again.
 */
export const sawRanksBack = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const email = await requireEmail(ctx);
    const row = await profileOf(ctx, email);
    const job = jobOf(row?.job);
    if (!row || !job) return null;
    const saved = row.classRanks === undefined ? classPatchOf(row, job, classLearnedOfRow(row, job)) : {};
    await ctx.db.patch("plainsProfiles", row._id, { ...saved, ranksBack: undefined });
    return null;
  },
});

export const saveHud = mutation({
  args: plainsHudValidator.fields,
  returns: plainsHudValidator,
  handler: async (ctx, sent) => {
    const email = await requireEmail(ctx);
    const row = await profileOf(ctx, email);
    const hud = cleanHud(sent, learnedOf(row?.skills));
    if (typeof hud === "string") throw new ConvexError(hud);
    if (row) await ctx.db.patch("plainsProfiles", row._id, { hud });
    else await ctx.db.insert("plainsProfiles", { ...freshRow(email, Date.now()), hud });
    return hud;
  },
});

/** `wilfredcamp` (Wilfred in The Lantern Camp) is new: released apps only ever send the other two, or none. */
const keeperArg = v.optional(v.union(v.literal("wilfred"), v.literal("danielkim"), v.literal("wilfredcamp")));

/** What a shop says when you're short: "You need 1 more SOW coin." */
const moreCoins = (short: number) => `You need ${short} more SOW coin${short === 1 ? "" : "s"}.`;

const atKeeper = async (ctx: MutationCtx, keeper: GearKeeper = "wilfred") => {
  const me = await requireMe(ctx);
  const npc = GEAR_KEEPER_NPCS[keeper];
  if (placeOf(me.member) !== npc.place) throw new ConvexError(`Find ${npc.name} in ${PLACE_TITLES[npc.place]} to trade.`);
  return me;
};

const atJobNpc = async (ctx: MutationCtx, job: Job) => {
  const me = await requireMe(ctx);
  const npc = CLASS_TRAINERS[job];
  if (placeOf(me.member) !== npc.place) throw new ConvexError(`Find ${npc.name} in ${PLACE_TITLES[npc.place]} first.`);
  return me;
};

const syncMemberJob = async (ctx: MutationCtx, email: string, job: Job | undefined) => {
  const member = await memberByEmail(ctx, email);
  if (member && member.job !== job) await ctx.db.patch("worldMembers", member._id, { job });
};

const ensureProfile = async (ctx: MutationCtx, email: string, now: number) => {
  const row = await profileOf(ctx, email);
  if (row) return row;
  const fresh = freshRow(email, now);
  const id = await ctx.db.insert("plainsProfiles", fresh);
  return { _id: id, _creationTime: now, ...fresh };
};

export const admitFor = internalMutation({
  args: { userId: v.string(), map: v.string() },
  returns: v.union(v.object({ ...joinedFields, visit: v.number() }), v.null()),
  handler: async (ctx, { userId, map }) => {
    const now = Date.now();
    const found = await joining(ctx, userId, map, now);
    if (!found) return null;
    const row = found.row ?? (await ensureProfile(ctx, found.email, now));
    const admitted = admitVisit(row.visits, map, now);
    await ctx.db.patch("plainsProfiles", row._id, { visits: admitted.visits });
    return { ...found.joined, visit: admitted.visit, visits: admitted.visits.map(({ visit, batch }) => ({ visit, batch })) };
  },
});

const traded = v.object({ balance: v.number(), coins: v.number() });

const wornIn = (row: Doc<"plainsProfiles">): Equipped => equippedFor(row.equipped, settledProgress(row).level, row.gear ?? {}, jobOf(row.job));

export const buyGear = mutation({
  args: { item: v.string(), keeper: keeperArg },
  returns: traded,
  handler: async (ctx, { item, keeper = "wilfred" }) => {
    const me = await atKeeper(ctx, keeper);
    if (!isGearId(item) || item === STARTER_SWORD) throw new ConvexError(`${keeperFirstName(keeper)} doesn't sell that.`);
    const now = Date.now();
    const row = await ensureProfile(ctx, me.email, now);
    const gear = row.gear ?? {};
    if ((gear[item] ?? 0) > 0) throw new ConvexError(`You already have the ${GEAR[item].name.toLowerCase()}.`);
    const lockedTo = classLockOf(item, jobOf(row.job));
    if (lockedTo) throw new ConvexError(`Only ${JOBS[lockedTo].name}s can buy the ${GEAR[item].name.toLowerCase()}.`);
    if (!sellsGear(keeper, item)) throw new ConvexError(soldElsewhere(keeper, (other) => sellsGear(other, item)));
    const price = GEAR[item].price;
    const wallet = await ensureWallet(ctx, me.email, now);
    if (wallet.balance < price) throw new ConvexError(moreCoins(price - wallet.balance));
    const balance = wallet.balance - price;
    await ctx.db.patch("worldWallets", wallet._id, { balance });
    await ctx.db.patch("plainsProfiles", row._id, { gear: { ...gear, [item]: 1 } });
    await ctx.db.insert("coinLedger", { email: me.email, delta: -price, kind: "gear-buy", item, at: now });
    return { balance, coins: -price };
  },
});

export const sellGear = mutation({
  args: { item: v.string(), keeper: keeperArg },
  returns: traded,
  handler: async (ctx, { item, keeper }) => {
    const me = await atKeeper(ctx, keeper);
    if (!isGearId(item)) throw new ConvexError(`${keeperFirstName(keeper ?? "wilfred")} doesn't buy that.`);
    if (item === STARTER_SWORD) throw new ConvexError("Your starter sword stays with you.");
    const now = Date.now();
    const row = await profileOf(ctx, me.email);
    const gear = row?.gear ?? {};
    const have = gear[item] ?? 0;
    if (!row || have < 1) throw new ConvexError("You don't have that.");
    const worn = wornIn(row)[GEAR[item].slot] === item ? 1 : 0;
    if (have - worn < 1) throw new ConvexError("Take it off in your Bag before you sell it.");
    const coins = sellPrice(item);
    const rest = { ...gear };
    if (have > 1) rest[item] = have - 1;
    else delete rest[item];
    const wallet = await ensureWallet(ctx, me.email, now);
    const balance = wallet.balance + coins;
    await ctx.db.patch("worldWallets", wallet._id, { balance });
    await ctx.db.patch("plainsProfiles", row._id, { gear: rest });
    await ctx.db.insert("coinLedger", { email: me.email, delta: coins, kind: "gear-sell", item, at: now });
    return { balance, coins };
  },
});

export const sellSpoils = mutation({
  args: { stack: v.optional(v.string()), keeper: keeperArg },
  returns: traded,
  handler: async (ctx, { stack, keeper }) => {
    const me = await atKeeper(ctx, keeper);
    const now = Date.now();
    const row = await profileOf(ctx, me.email);
    const selling = Object.entries(row?.spoils ?? {}).filter((entry): entry is [SpoilId, number] => isSpoilId(entry[0]) && entry[1] > 0 && (stack === undefined || entry[0] === stack));
    if (!row || selling.length === 0) throw new ConvexError("Nothing to sell.");
    const spoils = { ...row.spoils };
    let coins = 0;
    for (const [id, count] of selling) {
      delete spoils[id];
      coins += count * spoilPrice(id);
      await ctx.db.insert("coinLedger", { email: me.email, delta: count * spoilPrice(id), kind: "spoil-sell", item: id, at: now });
    }
    const wallet = await ensureWallet(ctx, me.email, now);
    const balance = wallet.balance + coins;
    await ctx.db.patch("worldWallets", wallet._id, { balance });
    await ctx.db.patch("plainsProfiles", row._id, { spoils });
    return { balance, coins };
  },
});

export const equip = mutation({
  args: { slot: v.union(v.literal("sword"), v.literal("helmet"), v.literal("body")), item: v.union(v.string(), v.null()) },
  returns: equippedShown,
  handler: async (ctx, { slot, item }) => {
    const me = await requireMe(ctx);
    const now = Date.now();
    const row = await ensureProfile(ctx, me.email, now);
    const gear = row.gear ?? {};
    const worn = wornIn(row);
    const wanted = item ?? (slot === "sword" ? STARTER_SWORD : null);
    if (wanted !== null) {
      if (!isGearId(wanted) || GEAR[wanted].slot !== slot) throw new ConvexError("That doesn't go there.");
      const spec: GearSpec = GEAR[wanted];
      if (ownedCount(gear, wanted) < 1) throw new ConvexError("You don't have that.");
      const level = settledProgress(row).level;
      if (level < spec.level) throw new ConvexError(`Reach Lv. ${spec.level} to equip that.`);
      if (!canEquip(wanted, level, jobOf(row.job))) throw new ConvexError(spec.job ? `Only ${JOBS[spec.job].name}s can equip that.` : "You can't equip that.");
    }
    const next: Record<GearSlot, string | null> = { ...worn, [slot]: wanted };
    await ctx.db.patch("plainsProfiles", row._id, {
      equipped: { sword: next.sword ?? STARTER_SWORD, ...(next.helmet ? { helmet: next.helmet } : {}), ...(next.body ? { body: next.body } : {}) },
    });
    return wornIn({ ...row, equipped: { sword: next.sword ?? undefined, helmet: next.helmet ?? undefined, body: next.body ?? undefined } });
  },
});

export const buyPotions = mutation({
  args: { potion: v.string(), packs: v.number(), keeper: keeperArg },
  returns: v.object({ balance: v.number(), coins: v.number(), held: v.number() }),
  handler: async (ctx, { potion, packs, keeper = "wilfred" }) => {
    const me = await atKeeper(ctx, keeper);
    if (!isPotionId(potion) || !POTIONS[potion].onSale) throw new ConvexError(`${keeperFirstName(keeper)} doesn't sell that.`);
    if (!sellsPotion(keeper, potion)) throw new ConvexError(soldElsewhere(keeper, (other) => sellsPotion(other, potion)));
    if (!Number.isSafeInteger(packs) || packs < 1) throw new ConvexError("Pick how many packs to buy.");
    const now = Date.now();
    const row = await ensureProfile(ctx, me.email, now);
    const held = potionsOf(row.potions);
    if (packs > packsThatFit(held, potion)) throw new ConvexError(`You can carry ${POTION_CARRY_MAX} of each potion at most.`);
    const count = packs * POTIONS[potion].pack;
    const price = packPrice(potion, packs);
    const wallet = await ensureWallet(ctx, me.email, now);
    if (wallet.balance < price) throw new ConvexError(moreCoins(price - wallet.balance));
    const balance = wallet.balance - price;
    const total = (held[potion] ?? 0) + count;
    await ctx.db.patch("worldWallets", wallet._id, { balance });
    await ctx.db.patch("plainsProfiles", row._id, { potions: { ...held, [potion]: total } });
    await ctx.db.insert("coinLedger", { email: me.email, delta: -price, kind: "potion-buy", item: potion, at: now });
    return { balance, coins: -price, held: total };
  },
});

export const choosePotion = mutation({
  args: { potion: v.string() },
  returns: v.string(),
  handler: async (ctx, { potion }) => {
    const email = await requireEmail(ctx);
    if (!isPotionId(potion) || POTIONS[potion].restores !== "hp") throw new ConvexError("That potion can't go in the potion slot.");
    const row = await profileOf(ctx, email);
    if (row) await ctx.db.patch("plainsProfiles", row._id, { potionSlot: potion });
    else await ctx.db.insert("plainsProfiles", { ...freshRow(email, Date.now()), potionSlot: potion });
    return potion;
  },
});

export const equippedAfterJobReset = (
  equipped: Doc<"plainsProfiles">["equipped"],
  owned: Partial<Record<string, number>> | undefined,
  level: number,
  catalogue: GearCatalogue = GEAR,
): Doc<"plainsProfiles">["equipped"] => {
  if (equipped === undefined) return undefined;
  const next = equippedFor(equipped, level, owned ?? {}, undefined, catalogue);
  return {
    sword: next.sword,
    ...(next.helmet ? { helmet: next.helmet } : {}),
    ...(next.body ? { body: next.body } : {}),
  };
};

export const setJobFor = internalMutation({
  args: { email: v.string(), job: jobValidator },
  returns: v.object({ job: jobValidator, jobSince: v.number() }),
  handler: async (ctx, { email, job }) => {
    const normalized = email.toLowerCase();
    const row = await profileOf(ctx, normalized);
    const level = row ? settledProgress(row).level : FRESH.level;
    if (!row || level < JOB_MIN_LEVEL) throw new ConvexError(`Reach Lv. ${JOB_MIN_LEVEL} to choose a class.`);
    if (jobOf(row.job) !== undefined) throw new ConvexError("You already have a class.");
    const now = Date.now();
    const hpPatch = level === row.level ? restForCap(row, maxHp(row.level), maxHp(level, job), now) : { hp: undefined, restSince: undefined };
    await ctx.db.patch("plainsProfiles", row._id, {
      job,
      jobSkills: [],
      jobUpgrades: undefined,
      classRanks: [],
      ranksBack: undefined,
      jobSince: now,
      ...hpPatch,
    });
    await syncMemberJob(ctx, normalized, job);
    return { job, jobSince: now };
  },
});

export const acceptClassQuest = mutation({
  args: { job: jobValidator },
  returns: classQuestShown,
  handler: async (ctx, { job }) => {
    const me = await atJobNpc(ctx, job);
    const now = Date.now();
    const row = await profileOf(ctx, me.email);
    const level = row ? settledProgress(row).level : FRESH.level;
    if (!row || level < JOB_MIN_LEVEL) throw new ConvexError(`Reach Lv. ${JOB_MIN_LEVEL} to start a class quest.`);
    if (jobOf(row.job) !== undefined) throw new ConvexError("You already have a class.");
    const existing = row.classQuest ?? {};
    if (existing.doneAt !== undefined) return existing;
    if (existing.accepted?.[job] !== undefined) return existing;
    const accepted = { ...(existing.accepted ?? {}), [job]: now };
    const classQuest = { ...existing, accepted };
    await ctx.db.patch("plainsProfiles", row._id, { classQuest });
    return classQuest;
  },
});

export const chooseClass = mutation({
  args: { job: jobValidator, appVersion: v.optional(v.string()) },
  returns: v.object({
    job: jobValidator,
    jobSince: v.number(),
    level: v.number(),
    exp: v.number(),
    expGained: v.number(),
    coins: v.number(),
    weapon: v.union(v.string(), v.null()),
    firstTime: v.boolean(),
  }),
  handler: async (ctx, { job, appVersion }) => {
    if (!canChooseClassVersion(appVersion)) throw new ConvexError("Update the app to choose a class.");
    const me = await atJobNpc(ctx, job);
    const now = Date.now();
    const row = await profileOf(ctx, me.email);
    const before = row ? settledProgress(row) : FRESH;
    if (!row || before.level < JOB_MIN_LEVEL) throw new ConvexError(`Reach Lv. ${JOB_MIN_LEVEL} to choose a class.`);
    if (jobOf(row.job) !== undefined) throw new ConvexError("You already have a class.");
    const existing = row.classQuest;
    const firstTime = existing?.doneAt === undefined;
    if (firstTime) {
      const acceptedAt = existing?.accepted?.[job];
      if (acceptedAt === undefined) throw new ConvexError("Accept the class quest here first.");
      if (existing?.killedAt === undefined || existing.killedAt < acceptedAt) throw new ConvexError("Beat the Giant Snail in The Plains 3 first.");
      const expGained = classQuestExp();
      const after = gainExp(before, expGained);
      const coins = CLASS_QUEST_COINS;
      const weapon = classWeaponOf(job);
      const gear = { ...(row.gear ?? {}), [weapon]: ((row.gear ?? {})[weapon] ?? 0) + 1 };
      await awardQuest(ctx, me.email, CLASS_QUEST_LEDGER_ITEM, coins, now);
      const hpPatch = after.level === row.level ? restForCap(row, maxHp(row.level), maxHp(after.level, job), now) : { hp: undefined, restSince: undefined };
      const classQuest = { ...(existing.killedAt === undefined ? {} : { killedAt: existing.killedAt }), doneAt: now };
      await ctx.db.patch("plainsProfiles", row._id, {
        job,
        jobSkills: [],
        jobUpgrades: undefined,
        classRanks: [],
        ranksBack: undefined,
        jobSince: now,
        level: after.level,
        exp: after.exp,
        gear,
        classQuest,
        ...(row.combat?.ult === undefined ? {} : { combat: withoutMeter(row.combat) }),
        ...hpPatch,
        savedAt: now,
      });
      await syncMemberJob(ctx, me.email, job);
      return { job, jobSince: now, level: after.level, exp: after.exp, expGained, coins, weapon, firstTime: true };
    }
    const hpPatch = before.level === row.level ? restForCap(row, maxHp(row.level), maxHp(before.level, job), now) : { hp: undefined, restSince: undefined };
    await ctx.db.patch("plainsProfiles", row._id, {
      job,
      jobSkills: [],
      jobUpgrades: undefined,
      classRanks: [],
      ranksBack: undefined,
      jobSince: now,
      ...(row.combat?.ult === undefined ? {} : { combat: withoutMeter(row.combat) }),
      ...hpPatch,
      savedAt: now,
    });
    await syncMemberJob(ctx, me.email, job);
    return { job, jobSince: now, level: before.level, exp: before.exp, expGained: 0, coins: 0, weapon: null, firstTime: false };
  },
});

/**
 * Switching paths at Wilfred (docs/plains/plans/skills-layer3.md, Q7): an upgrade with the layer 3 under it, or a
 * layer 3 alone, goes, its ranks back as class points, for 50 coins a layer. The class and its skills stay.
 */
export const resetPath = mutation({
  args: { skill: v.string(), showsMasteries: v.optional(v.boolean()), showsChoices: v.optional(v.boolean()) },
  returns: traded,
  handler: async (ctx, { skill, showsChoices }) => {
    const me = await atKeeper(ctx);
    if (!isJobSkillId(skill) && !isMasteryId(skill)) throw new ConvexError("There's no such class skill.");
    const row = await profileOf(ctx, me.email);
    const job = jobOf(row?.job);
    if (!row || !job) throw new ConvexError("You don't have a class.");
    const spec = isMasteryId(skill) ? masteryRow(skill) : JOB_SKILL_TABLE[skill];
    if (spec.job !== job) throw new ConvexError(`${spec.name} is ${jobArticle(spec.job)} skill.`);
    if (!isMasteryId(skill) && upgradeFrom(skill) === undefined) throw new ConvexError(`${spec.name} isn't a path. Reset your class to take it back.`);
    const reset = pathReset(classLearnedOfRow(row, job), skill);
    if (!reset) throw new ConvexError(`You haven't learned ${spec.name}.`);
    const now = Date.now();
    const wallet = await ensureWallet(ctx, me.email, now);
    const coins = showsChoices || isMasteryId(skill) ? reset.coins : PATH_RESET_COINS * reset.gone.filter(isJobSkillId).length;
    if (wallet.balance < coins) throw new ConvexError(moreCoins(coins - wallet.balance));
    const balance = wallet.balance - coins;
    await ctx.db.patch("worldWallets", wallet._id, { balance });
    await ctx.db.patch("plainsProfiles", row._id, classPatchOf(row, job, reset.learned));
    await ctx.db.insert("coinLedger", { email: me.email, delta: -coins, kind: "path-reset", item: skill, at: now });
    return { balance, coins: -coins };
  },
});

export const resetJob = mutation({
  args: {},
  returns: traded,
  handler: async (ctx) => {
    const me = await atKeeper(ctx);
    const row = await profileOf(ctx, me.email);
    const currentJob = jobOf(row?.job);
    if (!row || !currentJob) throw new ConvexError("You don't have a class to reset.");
    const now = Date.now();
    const wallet = await ensureWallet(ctx, me.email, now);
    if (wallet.balance < JOB_RESET_COINS) throw new ConvexError(moreCoins(JOB_RESET_COINS - wallet.balance));
    const balance = wallet.balance - JOB_RESET_COINS;
    const level = settledProgress(row).level;
    const nextEquipped = equippedAfterJobReset(row.equipped, row.gear, level);
    const hpPatch = level === row.level ? restForCap(row, maxHp(row.level, currentJob), maxHp(level), now) : { hp: undefined, restSince: undefined };
    await ctx.db.patch("worldWallets", wallet._id, { balance });
    await ctx.db.patch("plainsProfiles", row._id, {
      job: undefined,
      jobSkills: undefined,
      jobUpgrades: undefined,
      classRanks: undefined,
      ranksBack: undefined,
      jobSince: undefined,
      ...(nextEquipped === undefined ? {} : { equipped: nextEquipped }),
      ...(row.combat?.ult === undefined ? {} : { combat: withoutMeter(row.combat) }),
      ...hpPatch,
    });
    await syncMemberJob(ctx, me.email, undefined);
    await ctx.db.insert("coinLedger", { email: me.email, delta: -JOB_RESET_COINS, kind: "job-reset", item: currentJob, at: now });
    return { balance, coins: -JOB_RESET_COINS };
  },
});
