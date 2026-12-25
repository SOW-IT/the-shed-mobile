import { v } from "convex/values";
import { PLOT_COUNT } from "../shared/farm";
import { NOTICES_MAX } from "../shared/worldNotices";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { internalMutation, MutationCtx } from "./_generated/server";
import { walletOf } from "./coins";
import { animalsOf, buildingsOf, farmOf } from "./farmData";
import { dropOwnReport, dropReport } from "./guessDecks";
import { isOrgEmail } from "./model";
import { refreshSearchText, staffSearchText } from "./orgSearch";

/**
 * Whether one account went from one email to the other. A profile can be matched to the wrong person, so what is private
 * or their own moves only when no account is left on the old email and exactly one has the new one.
 */
export const emailChanged = async (ctx: MutationCtx, from: string, to: string) =>
  from !== to && (await accountsWith(ctx, from)) === 0 && (await accountsWith(ctx, to)) === 1;

/** How many accounts have an email, counted up to 2. */
const accountsWith = async (ctx: MutationCtx, email: string) =>
  (
    await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .take(2)
  ).length;

const LEGACY_EMAIL_DOMAINS = ["sowaustralia.com"];

const LEGACY_CLAIM_NOTIFY_EMAIL = "it@sow.org.au";

async function rekeyEmail(ctx: MutationCtx, oldEmail: string, newEmail: string) {
  const profiles = await ctx.db
    .query("staffProfiles")
    .withIndex("by_email_and_year", (q) => q.eq("email", oldEmail))
    .take(100);
  for (const profile of profiles) {
    const existing = await ctx.db
      .query("staffProfiles")
      .withIndex("by_email_and_year", (q) =>
        q.eq("email", newEmail).eq("year", profile.year)
      )
      .unique();
    if (existing) {
      await ctx.db.delete("staffProfiles", profile._id);
    } else {
      await ctx.db.patch("staffProfiles", profile._id, {
        email: newEmail,
        searchText: await staffSearchText(ctx, { ...profile, email: newEmail }),
      });
    }
  }

  for (;;) {
    const requests = await ctx.db
      .query("requests")
      .withIndex("by_requester", (q) => q.eq("requesterEmail", oldEmail))
      .take(500);
    if (requests.length === 0) break;
    for (const request of requests) {
      await ctx.db.patch("requests", request._id, { requesterEmail: newEmail });
    }
  }

  const departments = await ctx.db.query("departments").take(2000);
  for (const department of departments) {
    if (department.headEmail === oldEmail) {
      await ctx.db.patch("departments", department._id, { headEmail: newEmail });
    }
  }

  const divisions = await ctx.db.query("divisions").take(2000);
  for (const division of divisions) {
    if (division.headEmail === oldEmail) {
      await ctx.db.patch("divisions", division._id, { headEmail: newEmail });
    }
  }

  const settings = await ctx.db.query("yearSettings").take(100);
  const isOldEmail = (e: string | undefined) => e?.toLowerCase() === oldEmail.toLowerCase();
  for (const setting of settings) {
    const praiseManagers = setting.praiseManagerEmails ?? [];
    const renamedPraiseManagers = praiseManagers.map((e) => (isOldEmail(e) ? newEmail : e));
    const patch = {
      ...(isOldEmail(setting.budgetManagerEmail) ? { budgetManagerEmail: newEmail } : {}),
      ...(isOldEmail(setting.directorEmail) ? { directorEmail: newEmail } : {}),
      ...(praiseManagers.some(isOldEmail)
        ? {
            praiseManagerEmails: renamedPraiseManagers.filter(
              (e, i) =>
                renamedPraiseManagers.findIndex((other) => other.toLowerCase() === e.toLowerCase()) === i
            ),
          }
        : {}),
    };
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch("yearSettings", setting._id, patch);
    }
  }

  const delegations = await ctx.db.query("approverDelegations").take(2000);
  for (const delegation of delegations) {
    const nextFrom = delegation.fromEmail === oldEmail ? newEmail : delegation.fromEmail;
    const nextTo = delegation.toEmail === oldEmail ? newEmail : delegation.toEmail;
    if (nextFrom === delegation.fromEmail && nextTo === delegation.toEmail) continue;
    const collidesWithExisting =
      nextFrom !== nextTo &&
      (await ctx.db
        .query("approverDelegations")
        .withIndex("by_year_and_from_and_to", (q) =>
          q.eq("year", delegation.year).eq("fromEmail", nextFrom).eq("toEmail", nextTo)
        )
        .first()) !== null;
    if (nextFrom === nextTo || collidesWithExisting) {
      await ctx.db.delete("approverDelegations", delegation._id);
    } else {
      await ctx.db.patch("approverDelegations", delegation._id, {
        fromEmail: nextFrom,
        toEmail: nextTo,
      });
    }
  }

  const mentored = await ctx.db
    .query("mentorships")
    .withIndex("by_menteeEmail_and_year", (q) => q.eq("menteeEmail", oldEmail))
    .take(100);
  for (const mentorship of mentored) {
    const taken = await ctx.db
      .query("mentorships")
      .withIndex("by_menteeEmail_and_year", (q) =>
        q.eq("menteeEmail", newEmail).eq("year", mentorship.year)
      )
      .first();
    if (taken || mentorship.mentorEmail === newEmail) {
      await ctx.db.delete("mentorships", mentorship._id);
    } else {
      await ctx.db.patch("mentorships", mentorship._id, { menteeEmail: newEmail });
    }
  }
  const mentoring = await ctx.db
    .query("mentorships")
    .withIndex("by_mentorEmail_and_year", (q) => q.eq("mentorEmail", oldEmail))
    .take(500);
  for (const mentorship of mentoring) {
    if (mentorship.menteeEmail === newEmail) {
      await ctx.db.delete("mentorships", mentorship._id);
    } else {
      await ctx.db.patch("mentorships", mentorship._id, { mentorEmail: newEmail });
    }
  }

  const tokens = await ctx.db
    .query("pushTokens")
    .withIndex("by_email", (q) => q.eq("email", oldEmail))
    .take(50);
  for (const token of tokens) {
    await ctx.db.patch("pushTokens", token._id, { email: newEmail });
  }

  const choice = await ctx.db
    .query("actingAs")
    .withIndex("by_email", (q) => q.eq("email", oldEmail))
    .unique();
  if (choice) {
    const taken = await ctx.db
      .query("actingAs")
      .withIndex("by_email", (q) => q.eq("email", newEmail))
      .unique();
    if (taken) await ctx.db.delete("actingAs", choice._id);
    else await ctx.db.patch("actingAs", choice._id, { email: newEmail });
  }

  const adminRows = await ctx.db
    .query("admins")
    .withIndex("by_email", (q) => q.eq("email", oldEmail))
    .take(10);
  for (const admin of adminRows) {
    const taken = await ctx.db
      .query("admins")
      .withIndex("by_email", (q) => q.eq("email", newEmail))
      .first();
    if (taken) await ctx.db.delete("admins", admin._id);
    else await ctx.db.patch("admins", admin._id, { email: newEmail });
  }

  const newHasPreferred = (
    await ctx.db
      .query("savedBankAccounts")
      .withIndex("by_email", (q) => q.eq("email", newEmail))
      .take(100)
  ).some((account) => account.preferred === true);
  const savedAccounts = await ctx.db
    .query("savedBankAccounts")
    .withIndex("by_email", (q) => q.eq("email", oldEmail))
    .take(100);
  for (const account of savedAccounts) {
    const taken = await ctx.db
      .query("savedBankAccounts")
      .withIndex("by_email_bsb_accountNumber", (q) =>
        q.eq("email", newEmail).eq("bsb", account.bsb).eq("accountNumber", account.accountNumber)
      )
      .first();
    if (taken) {
      await ctx.db.delete("savedBankAccounts", account._id);
    } else {
      await ctx.db.patch("savedBankAccounts", account._id, {
        email: newEmail,
        ...(newHasPreferred ? { preferred: undefined } : {}),
      });
    }
  }

  await inBatches(
    () =>
      ctx.db
        .query("musicRequests")
        .withIndex("by_requester", (q) => q.eq("requesterEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("musicRequests", row._id, { requesterEmail: newEmail })
  );
  await inBatches(
    () =>
      ctx.db
        .query("designRequests")
        .withIndex("by_requester_and_year", (q) => q.eq("requesterEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("designRequests", row._id, { requesterEmail: newEmail })
  );
  await inBatches(
    () =>
      ctx.db
        .query("eventRequests")
        .withIndex("by_requester_and_year", (q) => q.eq("requesterEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("eventRequests", row._id, { requesterEmail: newEmail })
  );
  await inBatches(
    () =>
      ctx.db
        .query("announcements")
        .withIndex("by_sender_and_status", (q) => q.eq("senderEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("announcements", row._id, { senderEmail: newEmail })
  );
  // Those still to be sent to people picked by name. 500 is all of them: only admins schedule, up to 10 each.
  const scheduled = await ctx.db
    .query("announcements")
    .withIndex("by_status_and_sendAt", (q) => q.eq("status", "scheduled"))
    .take(500);
  for (const { _id, people } of scheduled) {
    if (!people?.some(isOldEmail)) continue;
    await ctx.db.patch("announcements", _id, {
      people: [...new Set(people.map((e) => (isOldEmail(e) ? newEmail : e)))],
    });
  }
  await inBatches(
    () =>
      ctx.db
        .query("eventSubForms")
        .withIndex("by_submittedBy", (q) => q.eq("submittedBy", oldEmail))
        .take(500),
    (row) => ctx.db.patch("eventSubForms", row._id, { submittedBy: newEmail })
  );
  await inBatches(
    () =>
      ctx.db
        .query("grievances")
        .withIndex("by_assigneeEmail_and_status", (q) => q.eq("assigneeEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("grievances", row._id, { assigneeEmail: newEmail })
  );
  // Not those about a grievance: linkUserProfiles moves them, once it's certain whose they are.
  await inBatches(
    () =>
      ctx.db
        .query("notifications")
        .withIndex("by_user_and_grievance_and_read", (q) => q.eq("userEmail", oldEmail).eq("grievanceId", undefined))
        .take(500),
    (row) => ctx.db.patch("notifications", row._id, { userEmail: newEmail })
  );
  // Guess! decks they shared: without this only an admin could change one or take it down. If both emails shared,
  // this can pass PUBLIC_DECKS_MAX. None is made private for that: its words may be on no other phone.
  await inBatches(
    () =>
      ctx.db
        .query("guessDecks")
        .withIndex("by_ownerEmail_and_status", (q) => q.eq("ownerEmail", oldEmail))
        .take(500),
    async (row) => {
      await ctx.db.patch("guessDecks", row._id, { ownerEmail: newEmail });
      await dropOwnReport(ctx, row, newEmail);
    }
  );
  await inBatches(
    () =>
      ctx.db
        .query("guessDeckReports")
        .withIndex("by_reporterEmail", (q) => q.eq("reporterEmail", oldEmail))
        .take(500),
    async (row) => {
      // One report a person, and none on their own deck, as `report` has it.
      const taken = await ctx.db
        .query("guessDeckReports")
        .withIndex("by_deckId_and_reporterEmail", (q) => q.eq("deckId", row.deckId).eq("reporterEmail", newEmail))
        .first();
      const deck = await ctx.db.get("guessDecks", row.deckId);
      if (taken || deck?.ownerEmail === newEmail) await dropReport(ctx, row);
      else await ctx.db.patch("guessDeckReports", row._id, { reporterEmail: newEmail });
    }
  );
  // World reports they made or were named in, so deleting the account later finds them under this email.
  await inBatches(
    () =>
      ctx.db
        .query("worldReports")
        .withIndex("by_reporterEmail_and_createdAt", (q) => q.eq("reporterEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("worldReports", row._id, { reporterEmail: newEmail })
  );
  await inBatches(
    () =>
      ctx.db
        .query("worldReports")
        .withIndex("by_reportedEmail", (q) => q.eq("reportedEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("worldReports", row._id, { reportedEmail: newEmail })
  );
}

const holdGrievances = (ctx: MutationCtx, oldEmail: string, userId: Id<"users">) =>
  inBatches(
    () =>
      ctx.db
        .query("grievances")
        .withIndex("by_accountEmail", (q) => q.eq("accountEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("grievances", row._id, { accountEmail: undefined, heldFor: userId })
  );

const grievanceNotices = (ctx: MutationCtx, email: string) => () =>
  ctx.db
    .query("notifications")
    .withIndex("by_user_and_grievance_and_read", (q) => q.eq("userEmail", email).gt("grievanceId", undefined))
    .take(500);

const handOverGrievances = (ctx: MutationCtx, userId: Id<"users">, email: string) =>
  inBatches(
    () =>
      ctx.db
        .query("grievances")
        .withIndex("by_heldFor", (q) => q.eq("heldFor", userId))
        .take(500),
    (row) => ctx.db.patch("grievances", row._id, { accountEmail: email, heldFor: undefined })
  );

async function inBatches<T>(
  nextBatch: () => Promise<T[]>,
  move: (row: T) => Promise<void>
) {
  for (;;) {
    const rows = await nextBatch();
    if (rows.length === 0) return;
    for (const row of rows) await move(row);
  }
}

export async function linkUserProfiles(ctx: MutationCtx, userId: Id<"users">) {
  const user = await ctx.db.get("users", userId);
  const email = user?.email?.toLowerCase();
  if (!email) return;

  const bound = await ctx.db
    .query("staffProfiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .take(100);
  const oldEmails = [...new Set(bound.map((p) => p.email))].filter(
    (e) => e !== email
  );
  for (const oldEmail of oldEmails) {
    await rekeyEmail(ctx, oldEmail, email);
    // Their own, so only for a profile this account already had: the matches below can be someone else's.
    // Blocks in the sign-in, so none lapses; the rest after it, as it can be too much to move in one go.
    if (await emailChanged(ctx, oldEmail, email)) {
      await moveBlocks(ctx, oldEmail, email);
      await moveAbsences(ctx, oldEmail, email);
      await inBatches(grievanceNotices(ctx, oldEmail), (row) =>
        ctx.db.patch("notifications", row._id, { userEmail: email })
      );
    }
    if ((await accountsWith(ctx, oldEmail)) === 0) {
      await holdGrievances(ctx, oldEmail, userId);
      // Any not moved above would be read by whoever has either email next.
      await inBatches(grievanceNotices(ctx, oldEmail), (row) => ctx.db.delete("notifications", row._id));
    }
    await ctx.scheduler.runAfter(0, internal.devotionals.moveToEmail, { from: oldEmail, to: email });
    await ctx.scheduler.runAfter(0, internal.userLink.moveWorldToEmail, { from: oldEmail, to: email });
  }

  // On every sign-in, as the email may have been shared at the one that changed it.
  if ((await accountsWith(ctx, email)) === 1) await handOverGrievances(ctx, userId, email);

  let unbound = await ctx.db
    .query("staffProfiles")
    .withIndex("by_email_and_year", (q) => q.eq("email", email))
    .take(100);
  if (bound.length === 0 && unbound.length === 0 && isOrgEmail(email)) {
    const localPart = email.split("@")[0];
    for (const domain of LEGACY_EMAIL_DOMAINS) {
      const legacyEmail = `${localPart}@${domain}`;
      const legacy = await ctx.db
        .query("staffProfiles")
        .withIndex("by_email_and_year", (q) => q.eq("email", legacyEmail))
        .take(100);
      if (legacy.length > 0) {
        if (legacy.some((p) => p.userId !== undefined && p.userId !== userId)) {
          break;
        }
        await rekeyEmail(ctx, legacyEmail, email);
        await ctx.scheduler.runAfter(0, internal.emails.send, {
          to: LEGACY_CLAIM_NOTIFY_EMAIL,
          subject: `Legacy profile claim: ${legacyEmail} → ${email}`,
          body:
            `${email} signed in for the first time and automatically claimed ` +
            `the profiles previously keyed to ${legacyEmail} (${legacy.length} ` +
            `profile year(s), plus their requests and org placements).\n\n` +
            `If these are two different people, this needs to be undone. ` +
            `Contact Data and IT to re-key the affected rows.`,
        });
        unbound = await ctx.db
          .query("staffProfiles")
          .withIndex("by_email_and_year", (q) => q.eq("email", email))
          .take(100);
        break;
      }
    }
  }
  for (const profile of unbound) {
    if (profile.userId === undefined) {
      await ctx.db.patch("staffProfiles", profile._id, { userId });
    }
  }

  const importIds = new Set<string>();
  for (const profile of [...bound, ...unbound]) {
    if (profile.importId !== undefined) importIds.add(profile.importId);
  }
  for (const importId of importIds) {
    const siblings = await ctx.db
      .query("staffProfiles")
      .withIndex("by_importId", (q) => q.eq("importId", importId))
      .take(100);
    const siblingEmails = new Set<string>();
    for (const profile of siblings) {
      if (profile.userId !== userId) {
        await ctx.db.patch("staffProfiles", profile._id, { userId });
      }
      if (profile.email !== email) siblingEmails.add(profile.email);
    }
    for (const oldEmail of siblingEmails) {
      await rekeyEmail(ctx, oldEmail, email);
    }
  }

  const personKey = [...importIds][0] ?? userId;
  const mine = await ctx.db
    .query("staffProfiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .take(100);
  await refreshSearchText(ctx, mine);
  for (const profile of mine) {
    if (profile.importId === undefined) {
      await ctx.db.patch("staffProfiles", profile._id, { importId: personKey });
    }
  }
}

/** Coin and golf rows moved in one go; both keep every one ever made. */
const HISTORY_BATCH = 500;

const plainsProfileOf = (ctx: MutationCtx, email: string) =>
  ctx.db
    .query("plainsProfiles")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

const homeOf = (ctx: MutationCtx, owner: string) =>
  ctx.db
    .query("worldHomes")
    .withIndex("by_owner", (q) => q.eq("owner", owner))
    .unique();

/** Their coins and what coins bought: home, farm and fighter. False where the new email has any, as two can't be mixed. */
async function moveBelongings(ctx: MutationCtx, from: string, to: string) {
  if ((await walletOf(ctx, to)) || (await homeOf(ctx, to)) || (await farmOf(ctx, to)) || (await plainsProfileOf(ctx, to))) return false;
  const [wallet, home, farm, fighter] = [await walletOf(ctx, from), await homeOf(ctx, from), await farmOf(ctx, from), await plainsProfileOf(ctx, from)];
  if (wallet) await ctx.db.patch("worldWallets", wallet._id, { email: to });
  if (home) await ctx.db.patch("worldHomes", home._id, { owner: to });
  if (farm) await ctx.db.patch("worldFarms", farm._id, { owner: to });
  if (fighter) await ctx.db.patch("plainsProfiles", fighter._id, { email: to });

  // Who fed and watered, first: these find the animals and plants by their owner.
  const renamed = <Care extends { email: string }>(care: Care[]) => care.map((one) => (one.email === from ? { ...one, email: to } : one));
  const feeding = await ctx.db
    .query("worldFeeders")
    .withIndex("by_email_and_owner", (q) => q.eq("email", from))
    .take(HISTORY_BATCH);
  for (const row of feeding) {
    for (const animal of await animalsOf(ctx, row.owner)) await ctx.db.patch("worldAnimals", animal._id, { feedings: renamed(animal.feedings) });
    await ctx.db.patch("worldFeeders", row._id, { email: to });
  }
  const watering = await ctx.db
    .query("worldWaterers")
    .withIndex("by_email_and_owner", (q) => q.eq("email", from))
    .take(HISTORY_BATCH);
  const plantsOf = (owner: string) =>
    ctx.db
      .query("worldPlants")
      .withIndex("by_owner_and_plot", (q) => q.eq("owner", owner))
      .take(PLOT_COUNT);
  for (const row of watering) {
    for (const plant of await plantsOf(row.owner)) await ctx.db.patch("worldPlants", plant._id, { waterings: renamed(plant.waterings) });
    await ctx.db.patch("worldWaterers", row._id, { email: to });
  }

  for (const building of await buildingsOf(ctx, from)) await ctx.db.patch("worldBuildings", building._id, { owner: to });
  for (const animal of await animalsOf(ctx, from)) await ctx.db.patch("worldAnimals", animal._id, { owner: to });
  for (const plant of await plantsOf(from)) await ctx.db.patch("worldPlants", plant._id, { owner: to });
  const feeders = await ctx.db
    .query("worldFeeders")
    .withIndex("by_owner", (q) => q.eq("owner", from))
    .take(HISTORY_BATCH);
  for (const row of feeders) await ctx.db.patch("worldFeeders", row._id, { owner: to });
  const waterers = await ctx.db
    .query("worldWaterers")
    .withIndex("by_owner", (q) => q.eq("owner", from))
    .take(HISTORY_BATCH);
  for (const row of waterers) await ctx.db.patch("worldWaterers", row._id, { owner: to });
  return true;
}

/** What someone has once each: their look, best scores and café tallies. One the new email already has stays as it is. */
async function moveOneOfEach(ctx: MutationCtx, from: string, to: string) {
  const lookOf = (email: string) =>
    ctx.db
      .query("worldLooks")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
  const look = await lookOf(from);
  if (look && !(await lookOf(to))) await ctx.db.patch("worldLooks", look._id, { email: to });

  const scores = await ctx.db
    .query("gameScores")
    .withIndex("by_email_and_game_and_version", (q) => q.eq("email", from))
    .take(HISTORY_BATCH);
  for (const score of scores) {
    const taken = await ctx.db
      .query("gameScores")
      .withIndex("by_email_and_game_and_version", (q) => q.eq("email", to).eq("game", score.game).eq("version", score.version))
      .first();
    if (!taken) await ctx.db.patch("gameScores", score._id, { email: to });
  }

  const records = await ctx.db
    .query("cafeRecords")
    .withIndex("by_email_and_kind", (q) => q.eq("email", from))
    .take(HISTORY_BATCH);
  for (const record of records) {
    const taken = await ctx.db
      .query("cafeRecords")
      .withIndex("by_email_and_kind", (q) => q.eq("email", to).eq("kind", record.kind))
      .first();
    if (!taken) await ctx.db.patch("cafeRecords", record._id, { email: to });
  }
}

/** An approved absence left behind would count as "Absent without leave" in Insights. Its reason is private. */
const moveAbsences = (ctx: MutationCtx, from: string, to: string) =>
  inBatches(
    () =>
      ctx.db
        .query("twigAbsences")
        .withIndex("by_requesterEmail_and_day", (q) => q.eq("requesterEmail", from))
        .take(500),
    (row) => ctx.db.patch("twigAbsences", row._id, { requesterEmail: to })
  );

async function moveBlocks(ctx: MutationCtx, from: string, to: string) {
  const blocked = (email: string, blockedEmail: string) =>
    ctx.db
      .query("worldBlocks")
      .withIndex("by_email_and_blockedEmail", (q) => q.eq("email", email).eq("blockedEmail", blockedEmail))
      .first();
  const mine = await ctx.db
    .query("worldBlocks")
    .withIndex("by_email_and_blockedEmail", (q) => q.eq("email", from))
    .take(HISTORY_BATCH);
  for (const block of mine) {
    if (!(await blocked(to, block.blockedEmail))) await ctx.db.patch("worldBlocks", block._id, { email: to });
  }
  const ofMe = await ctx.db
    .query("worldBlocks")
    .withIndex("by_blockedEmail", (q) => q.eq("blockedEmail", from))
    .take(HISTORY_BATCH);
  for (const block of ofMe) {
    if (!(await blocked(block.email, to))) await ctx.db.patch("worldBlocks", block._id, { blockedEmail: to });
  }
  // A block hides notices by who wrote them.
  for (const notice of await ctx.db.query("worldNotices").take(NOTICES_MAX)) {
    if (notice.authorEmail === from) await ctx.db.patch("worldNotices", notice._id, { authorEmail: to });
  }
}

/** Brings someone's World and games to their new email. `history` is a later batch, once the rest has moved. */
export const moveWorldToEmail = internalMutation({
  args: { from: v.string(), to: v.string(), history: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { from, to, history }) => {
    if (!(await emailChanged(ctx, from, to))) return null;
    if (!history) {
      await moveOneOfEach(ctx, from, to);
      if (!(await moveBelongings(ctx, from, to))) return null;
    }
    const coins = await ctx.db
      .query("coinLedger")
      .withIndex("by_email_and_at", (q) => q.eq("email", from))
      .take(HISTORY_BATCH);
    for (const row of coins) await ctx.db.patch("coinLedger", row._id, { email: to });
    const rounds = await ctx.db
      .query("golfRounds")
      .withIndex("by_email_and_course", (q) => q.eq("email", from))
      .take(HISTORY_BATCH);
    for (const row of rounds) await ctx.db.patch("golfRounds", row._id, { email: to });
    if (coins.length === HISTORY_BATCH || rounds.length === HISTORY_BATCH) {
      await ctx.scheduler.runAfter(0, internal.userLink.moveWorldToEmail, { from, to, history: true });
    }
    return null;
  },
});
