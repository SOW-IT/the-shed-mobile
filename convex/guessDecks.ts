// Guess! public decks: decks Leaders share with everyone, signed-out phones
// included (Daniel, 19 Dec 2026: "everyone can see"). Private decks stay on
// the phone and never come here. Anyone signed in can report a public deck;
// REPORTS_TO_HIDE reports from different people hide it until an admin takes
// it down or puts it back. A take-down sticks: an owner who makes such a deck
// private leaves it here for admins, and a deck like it shared again waits
// for an admin.
import { ConvexError, v } from "convex/values";
import { assignmentsOf, MEMBER } from "../shared/flow";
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
import { type Ctx, isAdminProfile, optionalEmail, profileForCurrentYear, requireEmail, resolveName } from "./model";

/** Shared decks the library lists, newest first. */
const LIST_MAX = 200;
/** Shared decks one phone asks about at once: its own (MY_DECKS_MAX) and those it added (ADDED_DECKS_MAX) fit. */
const BY_IDS_MAX = 100;
const SEARCH_MAX = 20;
const ADMIN_LIST_MAX = 100;
/**
 * Reports kept on one deck: far past what hides it, and few enough that
 * deleting a deck, with its reports, always fits one mutation. Account
 * deletion deletes PUBLIC_DECKS_MAX + 1 of a Guest's at a time.
 */
export const REPORTS_KEPT = 50;
/** Shown for an owner with no name on file: public reads never carry an email. */
const NO_NAME = "A Leader";

type Status = Doc<"guessDecks">["status"];

const access = async (ctx: Ctx) => {
  const email = await optionalEmail(ctx);
  if (!email) return null;
  const caller = await profileForCurrentYear(ctx, email);
  // Staff and campus leaders: a profile whose only role is Member doesn't count.
  const leader = caller !== null && assignmentsOf(caller.profile).some((a) => a.role !== MEMBER);
  const admin = caller !== null && (await isAdminProfile(ctx, caller.profile));
  return { email, year: caller?.year ?? null, leader, admin };
};

type Access = Awaited<ReturnType<typeof access>>;

const requireAdminAccess = async (ctx: Ctx) => {
  const me = await access(ctx);
  if (!me?.admin) throw new ConvexError("Only admins can do this.");
  return me;
};

const requireLeaderAccess = async (ctx: Ctx, doing: string) => {
  const me = await access(ctx);
  if (!me) throw new ConvexError(`Sign in to ${doing}.`);
  if (!me.leader || me.year === null) throw new ConvexError(`Only Staff and campus leaders can ${doing}. You can still make your decks private.`);
  return { ...me, year: me.year };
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

/**
 * An owner's decks still shared (not made private). PUBLIC_DECKS_MAX at most,
 * so this reads them all, unless two accounts that both shared were merged
 * (`userLink`): `mine` lists those too.
 */
const sharedBy = (ctx: Ctx, email: string) =>
  ctx.db
    .query("guessDecks")
    .withIndex("by_ownerEmail_and_ownerLeft", (q) => q.eq("ownerEmail", email).eq("ownerLeft", undefined))
    .take(PUBLIC_DECKS_MAX + 1);

/**
 * Every deck of an owner's that admins or reports acted on (hidden or taken
 * down, made private since or not): all of them, read to compare a new deck
 * against, so none can be got past by having more.
 */
async function* actedOn(ctx: Ctx, email: string) {
  for (const status of ["hidden", "takenDown"] as const) {
    yield* ctx.db.query("guessDecks").withIndex("by_ownerEmail_and_status", (q) => q.eq("ownerEmail", email).eq("status", status));
  }
}

const ownDeck = async (ctx: MutationCtx, id: Id<"guessDecks">) => {
  const email = await requireEmail(ctx);
  const deck = await ctx.db.get("guessDecks", id);
  if (!deck || deck.ownerLeft) throw new ConvexError("That deck isn't shared any more.");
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

/**
 * Deletes one report and takes it off its deck's count, so the count is always
 * the people whose report still stands. A public deck with none left leaves
 * the admins' list. A hidden one stays hidden and listed until an admin
 * decides.
 */
export const dropReport = async (ctx: MutationCtx, report: Doc<"guessDeckReports">) => {
  await ctx.db.delete("guessDeckReports", report._id);
  const deck = await ctx.db.get("guessDecks", report.deckId);
  if (!deck) return;
  const reportCount = Math.max(0, deck.reportCount - 1);
  await ctx.db.patch("guessDecks", deck._id, { reportCount, ...(reportCount === 0 && deck.status === "public" ? { reportedAt: undefined } : {}) });
};

/** Drops a person's report of a deck that's now their own (`userLink`): `report` takes none from the owner. */
export const dropOwnReport = async (ctx: MutationCtx, deck: Doc<"guessDecks">, ownerEmail: string) => {
  const report = await ctx.db
    .query("guessDeckReports")
    .withIndex("by_deckId_and_reporterEmail", (q) => q.eq("deckId", deck._id).eq("reporterEmail", ownerEmail))
    .first();
  if (report) await dropReport(ctx, report);
};

/**
 * Deletes up to `limit` of a deck's reports. Whether some are left: a deck
 * from before REPORTS_KEPT may have more than one mutation can delete.
 */
const trimReports = async (ctx: MutationCtx, deckId: Id<"guessDecks">, limit: number) => {
  const reports = () => ctx.db.query("guessDeckReports").withIndex("by_deckId_and_reporterEmail", (q) => q.eq("deckId", deckId));
  for (const report of await reports().take(limit)) await ctx.db.delete("guessDeckReports", report._id);
  return (await reports().first()) !== null;
};

/** Takes a deck off the server, with its words and its reports. */
const deleteDeck = async (ctx: MutationCtx, deck: Doc<"guessDecks">) => {
  const words = await wordsRow(ctx, deck._id);
  if (words) await ctx.db.delete("guessDeckWords", words._id);
  await deleteReports(ctx, deck._id);
  await ctx.db.delete("guessDecks", deck._id);
};

/** Makes a shared deck private: a public one goes, a hidden or taken-down one stays for admins (`unpublish`). */
const unshare = async (ctx: MutationCtx, deck: Doc<"guessDecks">) => {
  if (deck.status === "public") await deleteDeck(ctx, deck);
  else await ctx.db.patch("guessDecks", deck._id, { ownerLeft: true });
};

/**
 * A deleted account's shared decks and reports. Its decks are made private, as
 * their owner could; a Guest's go entirely, the ones kept for admins too,
 * since nothing of a Guest's account stays. Its reports go and stop counting:
 * kept without who made them, the same person could sign in again and report
 * a deck twice, enough to hide it alone. Whether there may be more.
 */
export const forgetDecksOf = async (ctx: MutationCtx, email: string, guest: boolean, batch: number): Promise<boolean> => {
  const decks = guest
    ? await ctx.db
        .query("guessDecks")
        .withIndex("by_ownerEmail_and_ownerLeft", (q) => q.eq("ownerEmail", email))
        .take(PUBLIC_DECKS_MAX + 1)
    : await sharedBy(ctx, email);
  // A Guest's deck goes once its reports are gone, REPORTS_KEPT a deck a pass. A public deck of a Leader's has
  // fewer: two hide it, and `restore` deletes them.
  let reportsLeft = false;
  for (const deck of decks) {
    if (guest && (await trimReports(ctx, deck._id, REPORTS_KEPT))) reportsLeft = true;
    else await (guest ? deleteDeck : unshare)(ctx, deck);
  }
  const reports = await ctx.db
    .query("guessDeckReports")
    .withIndex("by_reporterEmail", (q) => q.eq("reporterEmail", email))
    .take(batch);
  for (const report of reports) await dropReport(ctx, report);
  return reportsLeft || decks.length > PUBLIC_DECKS_MAX || reports.length === batch;
};

/** Two decks are alike when they share a name, or half the words of the smaller. */
export const alike = (a: { name: string; words: readonly string[] }, b: { name: string; words: readonly string[] }): boolean => {
  if (wordKey(a.name) === wordKey(b.name)) return true;
  const keys = new Set(a.words.map(wordKey));
  const shared = b.words.filter((word) => keys.has(wordKey(word))).length;
  return shared * 2 >= Math.min(a.words.length, b.words.length);
};

/** Public decks are everyone's to see; a hidden or taken-down one only its owner's and admins'. */
const seenBy = (deck: Doc<"guessDecks">, me: Access) =>
  deck.status === "public" || (me !== null && ((deck.ownerEmail === me.email && !deck.ownerLeft) || me.admin));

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

/** Your own shared decks, whichever phone shared them, so another phone can take them over. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const email = await optionalEmail(ctx);
    if (!email) return [];
    // Every one, past PUBLIC_DECKS_MAX too after a merge: one left out couldn't be made private. LIST_MAX
    // would take about twenty merged accounts that all shared.
    const rows = await ctx.db
      .query("guessDecks")
      .withIndex("by_ownerEmail_and_ownerLeft", (q) => q.eq("ownerEmail", email).eq("ownerLeft", undefined))
      .take(LIST_MAX);
    return rows.map((deck) => ({ id: deck._id, name: deck.name, wordCount: deck.wordCount, status: deck.status }));
  },
});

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
    const admin = me?.admin === true;
    const reasons =
      admin && found.reportCount > 0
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
      editedAt: found.editedAt,
      mine: found.ownerEmail === me?.email && !found.ownerLeft,
      reported: myReport !== null,
      reasons,
      // Admins only: what's on it for them to decide.
      reportCount: admin ? found.reportCount : 0,
      held: admin && found.held === true,
      ownerLeft: admin && found.ownerLeft === true,
    };
  },
});

/**
 * The shared decks a phone keeps (the ones it added, and its owner's own), as
 * they are now. Words come back only for a deck edited since `editedAt`, the
 * phone's copy, to keep reads down. A deck is:
 * - `gone`: deleted or made private (an added copy goes, and so does the
 *   link of the owner's own copy: only ever said to the owner, or of a deck
 *   that's no longer on the server at all);
 * - `removed`: taken down, or made private after a take-down, said to anyone
 *   but its owner (an added copy goes; an owner's copy on a shared phone
 *   keeps its link, as this isn't its owner's answer);
 * - `paused`: hidden after reports, for now (an added copy waits);
 * - `live`: public, or yours (`mine`, signed in only) in any state.
 */
export const decksByIds = query({
  args: { decks: v.array(v.object({ id: v.string(), editedAt: v.number() })) },
  handler: async (ctx, { decks }) => {
    const email = await optionalEmail(ctx);
    const found = await Promise.all(
      decks.slice(0, BY_IDS_MAX).map(async ({ id, editedAt }) => {
        const deckId = ctx.db.normalizeId("guessDecks", id);
        const found = deckId ? await ctx.db.get("guessDecks", deckId) : null;
        const mine = found !== null && email !== null && found.ownerEmail === email;
        if (!found || (mine && found.ownerLeft)) return { id, state: "gone" as const };
        if (!mine && (found.status === "takenDown" || found.ownerLeft)) return { id, state: "removed" as const };
        if (!mine && found.status === "hidden") return { id, state: "paused" as const };
        const words = found.editedAt === editedAt ? undefined : ((await wordsRow(ctx, found._id))?.words ?? []);
        return {
          id,
          state: "live" as const,
          mine,
          name: found.name,
          ownerName: found.ownerName,
          status: found.status,
          editedAt: found.editedAt,
          ...(words ? { words } : {}),
        };
      })
    );
    // Whether this answer was for someone signed in: a phone only changes its
    // own decks on one that was, since signed out a hidden deck of yours looks gone.
    return { signedIn: email !== null, decks: found };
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

/**
 * Makes one of your decks public: Leaders only. It goes up at once, unless
 * you have a hidden or taken-down deck like it: then it waits, hidden, for an
 * admin. Returns its id and state.
 */
export const publish = mutation({
  args: { name: v.string(), words: v.array(v.string()) },
  handler: async (ctx, args) => {
    const me = await requireLeaderAccess(ctx, "make a deck public");
    const { name, words } = cleanDeck(args.name, args.words);
    if ((await sharedBy(ctx, me.email)).length >= PUBLIC_DECKS_MAX) throw new ConvexError(`You can have up to ${PUBLIC_DECKS_MAX} public decks. Make one private first.`);
    let held = false;
    for await (const row of actedOn(ctx, me.email)) {
      const old = await wordsRow(ctx, row._id);
      if (alike({ name, words }, { name: row.name, words: old?.words ?? [] })) {
        held = true;
        break;
      }
    }
    const now = Date.now();
    const status: Status = held ? "hidden" : "public";
    const deckId = await ctx.db.insert("guessDecks", {
      ownerEmail: me.email,
      ownerName: (await resolveName(ctx, me.email, me.year)) ?? NO_NAME,
      name,
      wordCount: words.length,
      status,
      reportCount: 0,
      editedAt: now,
      ...(held ? { held: true, reportedAt: now } : {}),
    });
    await ctx.db.insert("guessDeckWords", { deckId, words, text: words.join(" "), status });
    return { id: deckId, status };
  },
});

/** Changes your public deck's name or words: while you're still a Leader, and not once it's taken down. */
export const update = mutation({
  args: { id: v.id("guessDecks"), name: v.string(), words: v.array(v.string()) },
  handler: async (ctx, args) => {
    const found = await ownDeck(ctx, args.id);
    await requireLeaderAccess(ctx, "change a public deck");
    if (found.status === "takenDown") throw new ConvexError("An admin took this deck down, so it can't be changed. You can still make it private.");
    const { name, words } = cleanDeck(args.name, args.words);
    // Always past the last edit, even two in one millisecond: a phone gets words only when this moves.
    const editedAt = Math.max(Date.now(), found.editedAt + 1);
    await ctx.db.patch("guessDecks", found._id, { name, wordCount: words.length, editedAt });
    const row = await wordsRow(ctx, found._id);
    if (row) await ctx.db.patch("guessDeckWords", row._id, { words, text: words.join(" ") });
    else await ctx.db.insert("guessDeckWords", { deckId: found._id, words, text: words.join(" "), status: found.status });
    return editedAt;
  },
});

/**
 * Makes your public deck private again: it leaves everyone who added it. A
 * public one leaves the server; a hidden or taken-down one stays, with its
 * reports, for admins, and a deck like it shared again waits for them.
 */
export const unpublish = mutation({
  args: { id: v.id("guessDecks") },
  handler: async (ctx, { id }) => {
    const found = await ownDeck(ctx, id);
    await unshare(ctx, found);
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
    if (reason.length > REPORT_REASON_MAX) throw new ConvexError(`Keep the reason to ${REPORT_REASON_MAX} characters.`);
    const found = await ctx.db.get("guessDecks", args.id);
    if (!found || found.status === "takenDown" || found.ownerLeft) throw new ConvexError("That deck isn't shared any more.");
    if (found.ownerEmail === email) throw new ConvexError("You can't report your own deck. Change it or make it private instead.");
    const already = await ctx.db
      .query("guessDeckReports")
      .withIndex("by_deckId_and_reporterEmail", (q) => q.eq("deckId", found._id).eq("reporterEmail", email))
      .unique();
    // Hidden long since: one more changes nothing for the admins, and isn't kept.
    if (already || found.reportCount >= REPORTS_KEPT) return null;
    const now = Date.now();
    await ctx.db.insert("guessDeckReports", { deckId: found._id, reporterEmail: email, reason, createdAt: now });
    const reportCount = found.reportCount + 1;
    const status: Status = reportCount >= REPORTS_TO_HIDE ? "hidden" : found.status;
    await setStatus(ctx, found, status, { reportCount, reportedAt: found.reportedAt ?? now });
    return null;
  },
});

const adminRow = (deck: Doc<"guessDecks">) => ({
  id: deck._id,
  name: deck.name,
  ownerName: deck.ownerName,
  wordCount: deck.wordCount,
  reportCount: deck.reportCount,
  status: deck.status,
  held: deck.held === true,
  ownerLeft: deck.ownerLeft === true,
});

/**
 * Admins: decks waiting for them (reported, or held after a take-down), newest
 * first, then the ones taken down, newest first, so a take-down can be undone.
 */
export const forAdmins = query({
  args: {},
  handler: async (ctx) => {
    const me = await access(ctx);
    if (!me?.admin) return [];
    const waiting = await ctx.db
      .query("guessDecks")
      .withIndex("by_reportedAt", (q) => q.gt("reportedAt", 0))
      .order("desc")
      .take(ADMIN_LIST_MAX);
    const down = await ctx.db
      .query("guessDecks")
      .withIndex("by_status", (q) => q.eq("status", "takenDown"))
      .order("desc")
      .take(ADMIN_LIST_MAX);
    return [...waiting.filter((deck) => deck.status !== "takenDown"), ...down].map(adminRow);
  },
});

/** Admins: takes a shared deck down. Its owner keeps it on their phone. */
export const takeDown = mutation({
  args: { id: v.id("guessDecks") },
  handler: async (ctx, { id }) => {
    await requireAdminAccess(ctx);
    const found = await ctx.db.get("guessDecks", id);
    if (!found) throw new ConvexError("That deck isn't shared any more.");
    await setStatus(ctx, found, "takenDown", { reportedAt: undefined, held: undefined });
    return null;
  },
});

/**
 * Admins: puts a deck up for everyone (reported, held or taken down), its
 * reports cleared. On a public deck it clears the reports. Not one its owner
 * made private.
 */
export const restore = mutation({
  args: { id: v.id("guessDecks") },
  handler: async (ctx, { id }) => {
    await requireAdminAccess(ctx);
    const found = await ctx.db.get("guessDecks", id);
    if (!found) throw new ConvexError("That deck isn't shared any more.");
    if (found.ownerLeft) throw new ConvexError("Its owner made this deck private, so it can't go back up. You can still take it down.");
    await deleteReports(ctx, found._id);
    await setStatus(ctx, found, "public", { reportCount: 0, reportedAt: undefined, held: undefined });
    return null;
  },
});
