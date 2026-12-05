import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { acceptClaim, gainExp, isPlainsMap, isQuestId, isSpoilId, maxHp, PLAINS, questBefore, questExp, questOpen, questReady, QUESTS, questsAfterKills, settledProgress, spoilPrice, START_CREDIT_MINUTES, type Claim, type QuestState, type SpoilId } from "../shared/plains";
import { canEquip, equippedFor, GEAR, isGearId, ownedCount, sellPrice, STARTER_SWORD, type Equipped, type GearSlot } from "../shared/plainsGear";
import { afterDrinking, isPotionId, packsThatFit, POTION_CARRY_MAX, POTION_PACK, POTIONS, potionsOf } from "../shared/plainsPotions";
import { hpNow, hpToKeep } from "../shared/plainsFountain";
import { admitVisit, overtaken, visitSaved } from "../shared/plainsVisits";
import { canRaise, isSkillId, learnedOf, raised, SKILL_MAX, SKILLS, skillLevel } from "../shared/plainsSkills";
import { cleanHud, slotsAfterLearning } from "../shared/plainsHud";
import { WILFRED } from "../shared/world";
import { shortName } from "../shared/names";
import { awardQuest, ensureWallet } from "./coins";
import { Ctx, optionalEmail, requireEmail } from "./model";
import { fountainArrival, memberByEmail, placeOf, requireMe } from "./world";
import { profileOf } from "./plainsRest";
import { worldLookValidator } from "./worldData";
import { plainsHudValidator } from "./plainsHudData";


const questShown = v.object({ kills: v.number(), killsBy: v.optional(v.record(v.string(), v.number())), acceptedAt: v.number(), doneAt: v.optional(v.number()) });
const skillsShown = v.array(v.object({ id: v.string(), level: v.number() }));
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
  hp: v.optional(v.number()),
  restSince: v.optional(v.number()),
  skills: v.optional(skillsShown),
  hud: v.optional(plainsHudValidator),
});

const FRESH = { level: 1, exp: 0, batch: 0, spoils: {} };

/**
 * Another fighter's card in the Plains (Daniel, 5 Dec: tapping a player "should show their profile card with their
 * level and their gear"). Only someone standing in the same Plains map sees it: that's the only place they can be
 * tapped. `fighter` is the room's id for them, their users id.
 */
export const fighterCard = query({
  args: { fighter: v.string() },
  returns: v.union(
    v.object({ memberId: v.id("worldMembers"), level: v.number(), kills: v.number(), questsDone: v.number(), skills: skillsShown }),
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
    return { memberId: them._id, level, kills: row?.kills ?? 0, questsDone, skills: learnedOf(row?.skills) };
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
    if (!row) return { ...FRESH, quests, gear: {}, equipped: equippedFor(undefined, FRESH.level), potions: {}, skills: [] };
    const gear = row.gear ?? {};
    const { level, exp } = settledProgress(row);
    const sameLevel = level === row.level;
    return { level, exp, batch: row.batch, spoils: row.spoils, quests, gear, equipped: equippedFor(row.equipped, level, gear), potions: potionsOf(row.potions), skills: learnedOf(row.skills),
      ...(row.hud === undefined ? {} : { hud: row.hud }),
      ...(row.hp === undefined || !sameLevel ? {} : { hp: row.hp }),
      ...(row.restSince === undefined || !sameLevel ? {} : { restSince: row.restSince }) };
  },
});

const freshRow = (email: string, now: number): Omit<Doc<"plainsProfiles">, "_id" | "_creationTime"> => ({
  email,
  ...FRESH,
  kills: 0,
  deaths: 0,
  credit: PLAINS.plains1.maxKillsPerMinute * START_CREDIT_MINUTES,
  creditAt: now,
  savedAt: now,
});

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
  if (claim.batch <= done) return { ...settledProgress(saved), batch: done, lost: 0, spoils: saved.spoils, ...(Object.keys(saved.quests ?? {}).length > 0 ? { quests: saved.quests } : {}), ...replaced };
  const after = acceptClaim(map, saved, claim, now);
  const spoils = { ...saved.spoils };
  for (const [id, count] of Object.entries(after.spoils)) spoils[id] = (spoils[id] ?? 0) + (count ?? 0);
  const gear = { ...(saved.gear ?? {}) };
  for (const [id, count] of Object.entries(after.gear)) gear[id] = (gear[id] ?? 0) + (count ?? 0);
  const drank = Object.keys(after.potions).length > 0;
  const potions = afterDrinking(potionsOf(saved.potions), after.potions);
  const progressed = questsAfterKills(saved.quests ?? {}, after.killsBy, claim.killedAt);
  const keptHp = claim.hp === undefined || stale ? undefined : hpToKeep(claim.hp, maxHp(after.level));
  const restingSince = keptHp === undefined ? undefined : (row?.restSince ?? (await fountainArrival(ctx, email, now)) ?? undefined);
  const kept = stale ? {} : claim.died ? { hp: undefined, restSince: undefined } : claim.hp === undefined ? {} : { hp: keptHp, restSince: restingSince };
  const next = {
    level: after.level,
    exp: after.exp,
    kills: saved.kills + after.kills,
    deaths: saved.deaths + (claim.died ? 1 : 0),
    spoils,
    ...(Object.keys(after.gear).length > 0 ? { gear } : {}),
    ...(drank ? { potions } : {}),
    ...kept,
    batch: visit ? saved.batch : claim.batch,
    ...(visit ? { visits: visitSaved(visits, visit.visit, claim.batch) } : {}),
    quests: progressed.quests,
    credit: after.credit,
    creditAt: after.creditAt,
    savedAt: now,
  };
  if (row) await ctx.db.patch("plainsProfiles", row._id, next);
  else await ctx.db.insert("plainsProfiles", { email, ...next });
  return { level: next.level, exp: next.exp, batch: claim.batch, lost: after.lost, spoils, ...(Object.keys(progressed.quests).length > 0 ? { quests: progressed.quests } : {}), ...replaced };
};

const claimArgs = {
  visit: v.optional(v.number()),
  batch: v.number(),
  exp: v.number(),
  kills: v.number(),
  killsBy: v.optional(v.record(v.string(), v.number())),
  killedAt: v.optional(v.record(v.string(), v.array(v.number()))),
  spoils: v.record(v.string(), v.number()),
  gear: v.optional(v.record(v.string(), v.number())),
  potions: v.optional(v.record(v.string(), v.number())),
  hp: v.optional(v.number()),
  died: v.boolean(),
  fled: v.optional(v.boolean()),
};

const savedResult = v.object({ level: v.number(), exp: v.number(), batch: v.number(), lost: v.number(), spoils: v.record(v.string(), v.number()), quests: v.optional(v.record(v.string(), questShown)), replaced: v.optional(v.boolean()) });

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
  level: v.number(),
  exp: v.number(),
  batch: v.number(),
  spoils: v.record(v.string(), v.number()),
  equipped: equippedShown,
  potions: v.record(v.string(), v.number()),
  hp: v.number(),
  skills: skillsShown,
  hud: v.optional(plainsHudValidator),
  quests: v.optional(v.record(v.string(), questShown)),
  visits: v.array(v.object({ visit: v.number(), batch: v.number() })),
};

const joining = async (ctx: Ctx, userId: string, map: string, now: number) => {
  if (!isPlainsMap(map)) return null;
  const email = await emailOfUser(ctx, userId);
  if (!email) return null;
  const member = await memberByEmail(ctx, email);
  if (!member || member.place !== map) return null;
  const row = await profileOf(ctx, email);
  const progress = row ? { ...settledProgress(row), batch: row.batch, spoils: row.spoils } : FRESH;
  const equipped = equippedFor(row?.equipped, progress.level, row?.gear ?? {});
  const hp = row && progress.level === row.level ? hpNow(row, maxHp(row.level), now) : maxHp(progress.level);
  return { email, row, joined: { name: shortName(member.name), look: member.look, ...progress, equipped, potions: potionsOf(row?.potions), hp, skills: learnedOf(row?.skills), ...(row?.hud ? { hud: row.hud } : {}), quests: row?.quests ?? {}, visits: (row?.visits ?? []).map(({ visit, batch }) => ({ visit, batch })) } };
};

export const joinFor = internalQuery({
  args: { userId: v.string(), map: v.string() },
  returns: v.union(v.object(joinedFields), v.null()),
  handler: async (ctx, { userId, map }) => (await joining(ctx, userId, map, Date.now()))?.joined ?? null,
});

export const acceptQuest = mutation({
  args: { quest: v.string() },
  returns: v.union(questShown, v.null()),
  handler: async (ctx, { quest }) => {
    const email = await requireEmail(ctx);
    if (!isQuestId(quest)) throw new ConvexError("There's no such quest.");
    const now = Date.now();
    const row = await profileOf(ctx, email);
    const quests: Record<string, QuestState> = { ...(row?.quests ?? {}) };
    const had = quests[quest];
    if (had) return had;
    const before = questBefore(quest);
    if (!questOpen(quest, quests) && before) throw new ConvexError(`Finish ${QUESTS[before].title} first.`);
    // Quests are taken from their own map's signpost (Daniel, 4 Dec), so only while you're in that map.
    if ((await memberByEmail(ctx, email))?.place !== QUESTS[quest].map) throw new ConvexError(`Take this quest from the signpost in ${PLAINS[QUESTS[quest].map].title}.`);
    quests[quest] = { kills: 0, acceptedAt: now };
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
    if (!canRaise(level, learned, skill)) throw new ConvexError("You have no skill points left. You get one each level.");
    const skills = raised(learned, skill);
    const slots = row?.hud && skillLevel(learned, skill) === 0 ? slotsAfterLearning(row.hud, skill) : null;
    if (row) await ctx.db.patch("plainsProfiles", row._id, { skills, ...(slots && row.hud ? { hud: { ...row.hud, slots } } : {}) });
    else await ctx.db.insert("plainsProfiles", { ...freshRow(email, now), skills });
    return skills;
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

const WILFRED_NAME = WILFRED.name.split(" ")[0];

const atWilfred = async (ctx: MutationCtx) => {
  const me = await requireMe(ctx);
  if (placeOf(me.member) !== WILFRED.place) throw new ConvexError(`Find ${WILFRED.name} in the Garden to trade.`);
  return me;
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

const wornIn = (row: Doc<"plainsProfiles">): Equipped => equippedFor(row.equipped, settledProgress(row).level, row.gear ?? {});

export const buyGear = mutation({
  args: { item: v.string() },
  returns: traded,
  handler: async (ctx, { item }) => {
    const me = await atWilfred(ctx);
    if (!isGearId(item) || item === STARTER_SWORD) throw new ConvexError(`${WILFRED_NAME} doesn't sell that.`);
    const now = Date.now();
    const row = await ensureProfile(ctx, me.email, now);
    const gear = row.gear ?? {};
    if ((gear[item] ?? 0) > 0) throw new ConvexError(`You already have a ${GEAR[item].name.toLowerCase()}.`);
    const price = GEAR[item].price;
    const wallet = await ensureWallet(ctx, me.email, now);
    if (wallet.balance < price) throw new ConvexError(`You need ${price - wallet.balance} more coins.`);
    const balance = wallet.balance - price;
    await ctx.db.patch("worldWallets", wallet._id, { balance });
    await ctx.db.patch("plainsProfiles", row._id, { gear: { ...gear, [item]: 1 } });
    await ctx.db.insert("coinLedger", { email: me.email, delta: -price, kind: "gear-buy", item, at: now });
    return { balance, coins: -price };
  },
});

export const sellGear = mutation({
  args: { item: v.string() },
  returns: traded,
  handler: async (ctx, { item }) => {
    const me = await atWilfred(ctx);
    if (!isGearId(item)) throw new ConvexError(`${WILFRED_NAME} doesn't buy that.`);
    if (item === STARTER_SWORD) throw new ConvexError("Your Starter sword stays with you.");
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
  args: { stack: v.optional(v.string()) },
  returns: traded,
  handler: async (ctx, { stack }) => {
    const me = await atWilfred(ctx);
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
    if (isPlainsMap(me.member.place)) throw new ConvexError("Change your gear once you're back in the Garden.");
    const now = Date.now();
    const row = await ensureProfile(ctx, me.email, now);
    const gear = row.gear ?? {};
    const worn = wornIn(row);
    const wanted = item ?? (slot === "sword" ? STARTER_SWORD : null);
    if (wanted !== null) {
      if (!isGearId(wanted) || GEAR[wanted].slot !== slot) throw new ConvexError("That doesn't go there.");
      if (ownedCount(gear, wanted) < 1) throw new ConvexError("You don't have that.");
      if (!canEquip(wanted, settledProgress(row).level)) throw new ConvexError(`Lv. ${GEAR[wanted].level} to equip.`);
    }
    const next: Record<GearSlot, string | null> = { ...worn, [slot]: wanted };
    await ctx.db.patch("plainsProfiles", row._id, {
      equipped: { sword: next.sword ?? STARTER_SWORD, ...(next.helmet ? { helmet: next.helmet } : {}), ...(next.body ? { body: next.body } : {}) },
    });
    return wornIn({ ...row, equipped: { sword: next.sword ?? undefined, helmet: next.helmet ?? undefined, body: next.body ?? undefined } });
  },
});

export const buyPotions = mutation({
  args: { potion: v.string(), packs: v.number() },
  returns: v.object({ balance: v.number(), coins: v.number(), held: v.number() }),
  handler: async (ctx, { potion, packs }) => {
    const me = await atWilfred(ctx);
    if (!isPotionId(potion) || !POTIONS[potion].onSale) throw new ConvexError(`${WILFRED_NAME} doesn't sell that.`);
    if (!Number.isSafeInteger(packs) || packs < 1) throw new ConvexError("Pick how many packs to buy.");
    const now = Date.now();
    const row = await ensureProfile(ctx, me.email, now);
    const held = potionsOf(row.potions);
    if (packs > packsThatFit(held, potion)) throw new ConvexError(`You can carry ${POTION_CARRY_MAX} at most.`);
    const count = packs * POTION_PACK;
    const price = POTIONS[potion].packPrice * packs;
    const wallet = await ensureWallet(ctx, me.email, now);
    if (wallet.balance < price) throw new ConvexError(`You need ${price - wallet.balance} more coins.`);
    const balance = wallet.balance - price;
    const total = (held[potion] ?? 0) + count;
    await ctx.db.patch("worldWallets", wallet._id, { balance });
    await ctx.db.patch("plainsProfiles", row._id, { potions: { ...held, [potion]: total } });
    await ctx.db.insert("coinLedger", { email: me.email, delta: -price, kind: "potion-buy", item: potion, at: now });
    return { balance, coins: -price, held: total };
  },
});
