// Guess! public decks: decks Leaders share with everyone, signed-out phones
// included (Daniel, 19 Dec 2026: "everyone can see"). Private decks stay on
// the phone and never come here. Anyone signed in can report a
// public deck; REPORTS_TO_HIDE reports from different people hide it until an
// admin takes it down or puts it back.
import { ConvexError, v } from "convex/values";
import {
  deckNameProblem,
  deckWordsProblem,
  PUBLIC_DECKS_MAX,
  PUBLISH_MIN,
  REPORT_REASON_MAX,
  REPORTS_TO_HIDE,
  tidy,
  wordKey,
} from "../shared/guessWords";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { type Ctx, displayName, isAdminProfile, optionalEmail, profileForCurrentYear, requireEmail } from "./model";
import { isAssigned } from "./staffMembers";

/** Shared decks the library lists, newest first. */
const LIST_MAX = 200;
/** Shared decks one phone asks about at once (the ones it added, and its own). */
const BY_IDS_MAX = 60;
const SEARCH_MAX = 20;
const REPORTED_MAX = 100;

type Status = Doc<"guessDecks">["status"];

const access = async (ctx: Ctx) => {
  const email = await optionalEmail(ctx);
  if (!email) return null;
  const caller = await profileForCurrentYear(ctx, email);
  const leader = caller !== null && isAssigned(caller.profile);
  const admin = caller !== null && (await isAdminProfile(ctx, caller.profile));
  return { email, year: caller?.year ?? null, leader, admin };
};

const requireAdminAccess = async (ctx: Ctx) => {
  const me = await access(ctx);
  if (!me?.admin) throw new ConvexError("Only admins can do this.");
  return me;
};

const cleanDeck = (name: string, words: readonly string[]) => {
  const cleanName = tidy(name);
  const nameProblem = deckNameProblem(cleanName);
  if (nameProblem) throw new ConvexError(nameProblem);
  const cleanWords = words.map(tidy);
  const wordsProblem = deckWordsProblem(cleanWords, PUBLISH_MIN);
  if (wordsProblem) throw new ConvexError(wordsProblem);
  return { name: cleanName, words: cleanWords };
};

const wordsRow = (ctx: Ctx, deckId: Id<"guessDecks">) =>
  ctx.db
    .query("guessDeckWords")
    .withIndex("by_deckId", (q) => q.eq("deckId", deckId))
    .unique();

const ownDeck = async (ctx: MutationCtx, id: Id<"guessDecks">) => {
  const email = await requireEmail(ctx);
  const deck = await ctx.db.get("guessDecks", id);
  if (!deck) throw new ConvexError("That deck isn't shared any more.");
  if (deck.ownerEmail !== email) throw new ConvexError("Only the person who shared this deck can change it.");
  return deck;
};

const setStatus = async (ctx: MutationCtx, deck: Doc<"guessDecks">, status: Status, fields: Partial<Doc<"guessDecks">> = {}) => {
  await ctx.db.patch("guessDecks", deck._id, { status, ...fields });
  const words = await wordsRow(ctx, deck._id);
  if (words) await ctx.db.patch("guessDeckWords", words._id, { status });
};

const deleteReports = async (ctx: MutationCtx, deckId: Id<"guessDecks">) => {
  for await (const report of ctx.db.query("guessDeckReports").withIndex("by_deckId_and_reporterEmail", (q) => q.eq("deckId", deckId))) {
    await ctx.db.delete("guessDeckReports", report._id);
  }
};

/** What the signed-in person may do with shared decks; null when signed out. */
export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const me = await access(ctx);
    return me ? { canPublish: me.leader, isAdmin: me.admin } : null;
  },
});

/** Everyone's public decks, newest first: names and counts, not words. Signed out too. */
export const listShared = query({
  args: {},
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    const decks = await ctx.db
      .query("guessDecks")
      .withIndex("by_status", (q) => q.eq("status", "public"))
      .order("desc")
      .take(LIST_MAX);
    return decks.map((deck) => ({
      id: deck._id,
      name: deck.name,
      ownerName: deck.ownerName,
      wordCount: deck.wordCount,
      mine: deck.ownerEmail === email,
    }));
  },
});

type Access = Awaited<ReturnType<typeof access>>;

/** Public decks are everyone's to see; a hidden or taken-down one only its owner's and admins'. */
const seenBy = (deck: Doc<"guessDecks">, me: Access, { admins = true } = {}) =>
  deck.status === "public" || (me !== null && (deck.ownerEmail === me.email || (admins && me.admin)));

/** One shared deck with its words, for its library page. Null when it's gone or hidden from you. */
export const deck = query({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const me = await access(ctx);
    const deckId = ctx.db.normalizeId("guessDecks", id);
    if (!deckId) return null;
    const found = await ctx.db.get("guessDecks", deckId);
    if (!found || !seenBy(found, me)) return null;
    const words = await wordsRow(ctx, deckId);
    const reported = found.reportCount > 0 && me?.admin === true;
    const reasons = reported
      ? (
          await ctx.db
            .query("guessDeckReports")
            .withIndex("by_deckId_and_reporterEmail", (q) => q.eq("deckId", deckId))
            .take(10)
        ).map((report) => report.reason)
      : [];
    const myReport = me
      ? await ctx.db
          .query("guessDeckReports")
          .withIndex("by_deckId_and_reporterEmail", (q) => q.eq("deckId", deckId).eq("reporterEmail", me.email))
          .unique()
      : null;
    return {
      id: found._id,
      name: found.name,
      ownerName: found.ownerName,
      words: words?.words ?? [],
      status: found.status,
      mine: found.ownerEmail === me?.email,
      reported: myReport !== null,
      reasons,
    };
  },
});

/**
 * The shared decks a phone keeps (the ones it added, and its owner's own), as
 * they are now. A deck that's gone, or no longer public to this person, comes
 * back with `live: false` and no words, so the phone can let it go.
 */
export const decksByIds = query({
  args: { ids: v.array(v.string()) },
  handler: async (ctx, { ids }) => {
    const me = await access(ctx);
    return await Promise.all(
      ids.slice(0, BY_IDS_MAX).map(async (id) => {
        const deckId = ctx.db.normalizeId("guessDecks", id);
        const found = deckId ? await ctx.db.get("guessDecks", deckId) : null;
        if (!found || !seenBy(found, me, { admins: false })) return { id, live: false as const };
        const words = await wordsRow(ctx, found._id);
        return {
          id,
          live: true as const,
          name: found.name,
          ownerName: found.ownerName,
          status: found.status,
          words: words?.words ?? [],
        };
      })
    );
  },
});

/** Public decks with a word like `term`: each with up to 5 of its matching words. Signed out too. */
export const search = query({
  args: { term: v.string() },
  handler: async (ctx, { term }) => {
    const email = await optionalEmail(ctx);
    const needle = wordKey(term);
    if (needle.length < 2) return [];
    const rows = await ctx.db
      .query("guessDeckWords")
      .withSearchIndex("search_text", (q) => q.search("text", needle).eq("status", "public"))
      .take(SEARCH_MAX);
    const found = await Promise.all(
      rows.map(async (row) => {
        const deck = await ctx.db.get("guessDecks", row.deckId);
        const words = row.words.filter((word) => wordKey(word).includes(needle)).slice(0, 5);
        return deck && deck.status === "public" && words.length > 0 ? { id: deck._id, name: deck.name, ownerName: deck.ownerName, words, mine: deck.ownerEmail === email } : null;
      })
    );
    return found.filter((row) => row !== null);
  },
});

/** Makes one of your decks public: Leaders only. Returns its id on the server. */
export const publish = mutation({
  args: { name: v.string(), words: v.array(v.string()) },
  handler: async (ctx, args) => {
    const me = await access(ctx);
    if (!me) throw new ConvexError("Sign in to make a deck public.");
    if (!me.leader || me.year === null) throw new ConvexError("Only Staff and campus leaders can make a deck public.");
    const { name, words } = cleanDeck(args.name, args.words);
    const mine = await ctx.db
      .query("guessDecks")
      .withIndex("by_ownerEmail", (q) => q.eq("ownerEmail", me.email))
      .take(PUBLIC_DECKS_MAX);
    if (mine.length >= PUBLIC_DECKS_MAX) throw new ConvexError(`You can have up to ${PUBLIC_DECKS_MAX} public decks. Make one private first.`);
    const now = Date.now();
    const deckId = await ctx.db.insert("guessDecks", {
      ownerEmail: me.email,
      ownerName: await displayName(ctx, me.email, me.year),
      name,
      wordCount: words.length,
      status: "public",
      reportCount: 0,
      editedAt: now,
    });
    await ctx.db.insert("guessDeckWords", { deckId, words, text: words.join(" "), status: "public" });
    return deckId;
  },
});

/** Changes your public deck's name or words. Not once an admin has taken it down. */
export const update = mutation({
  args: { id: v.id("guessDecks"), name: v.string(), words: v.array(v.string()) },
  handler: async (ctx, args) => {
    const found = await ownDeck(ctx, args.id);
    if (found.status === "takenDown") throw new ConvexError("An admin took this deck down, so it can't be changed. You can still make it private.");
    const { name, words } = cleanDeck(args.name, args.words);
    await ctx.db.patch("guessDecks", found._id, { name, wordCount: words.length, editedAt: Date.now() });
    const row = await wordsRow(ctx, found._id);
    if (row) await ctx.db.patch("guessDeckWords", row._id, { words, text: words.join(" ") });
    else await ctx.db.insert("guessDeckWords", { deckId: found._id, words, text: words.join(" "), status: found.status });
    return null;
  },
});

/** Makes your public deck private again: it leaves the server, and everyone who added it. */
export const unpublish = mutation({
  args: { id: v.id("guessDecks") },
  handler: async (ctx, { id }) => {
    const found = await ownDeck(ctx, id);
    const row = await wordsRow(ctx, found._id);
    if (row) await ctx.db.delete("guessDeckWords", row._id);
    await deleteReports(ctx, found._id);
    await ctx.db.delete("guessDecks", found._id);
    return null;
  },
});

/** Reports someone's public deck, once per person. Enough reports hide it until an admin looks. */
export const report = mutation({
  args: { id: v.id("guessDecks"), reason: v.string() },
  handler: async (ctx, args) => {
    const email = await requireEmail(ctx);
    const reason = tidy(args.reason);
    if (!reason) throw new ConvexError("Say what's wrong with the deck.");
    if (reason.length > REPORT_REASON_MAX) throw new ConvexError(`Keep the reason to ${REPORT_REASON_MAX} letters.`);
    const found = await ctx.db.get("guessDecks", args.id);
    if (!found || found.status === "takenDown") throw new ConvexError("That deck isn't shared any more.");
    if (found.ownerEmail === email) throw new ConvexError("You can't report your own deck. Change it or make it private instead.");
    const already = await ctx.db
      .query("guessDeckReports")
      .withIndex("by_deckId_and_reporterEmail", (q) => q.eq("deckId", found._id).eq("reporterEmail", email))
      .unique();
    if (already) return null;
    const now = Date.now();
    await ctx.db.insert("guessDeckReports", { deckId: found._id, reporterEmail: email, reason, createdAt: now });
    const reportCount = found.reportCount + 1;
    const status: Status = reportCount >= REPORTS_TO_HIDE ? "hidden" : found.status;
    await setStatus(ctx, found, status, { reportCount, reportedAt: found.reportedAt ?? now });
    return null;
  },
});

/** Admins: decks with reports nobody has dealt with, newest report first. */
export const reported = query({
  args: {},
  handler: async (ctx) => {
    const me = await access(ctx);
    if (!me?.admin) return [];
    const decks = await ctx.db
      .query("guessDecks")
      .withIndex("by_reportedAt", (q) => q.gt("reportedAt", 0))
      .order("desc")
      .take(REPORTED_MAX);
    return decks
      .filter((deck) => deck.status !== "takenDown")
      .map((deck) => ({ id: deck._id, name: deck.name, ownerName: deck.ownerName, wordCount: deck.wordCount, reportCount: deck.reportCount, hidden: deck.status === "hidden" }));
  },
});

/** Admins: takes a shared deck down. Its owner keeps it on their phone. */
export const takeDown = mutation({
  args: { id: v.id("guessDecks") },
  handler: async (ctx, { id }) => {
    await requireAdminAccess(ctx);
    const found = await ctx.db.get("guessDecks", id);
    if (!found) throw new ConvexError("That deck isn't shared any more.");
    await setStatus(ctx, found, "takenDown", { reportedAt: undefined });
    return null;
  },
});

/** Admins: puts a reported or taken-down deck back, its reports cleared. */
export const restore = mutation({
  args: { id: v.id("guessDecks") },
  handler: async (ctx, { id }) => {
    await requireAdminAccess(ctx);
    const found = await ctx.db.get("guessDecks", id);
    if (!found) throw new ConvexError("That deck isn't shared any more.");
    await deleteReports(ctx, found._id);
    await setStatus(ctx, found, "public", { reportCount: 0, reportedAt: undefined });
    return null;
  },
});
