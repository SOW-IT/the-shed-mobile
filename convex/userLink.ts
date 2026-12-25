import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { MutationCtx } from "./_generated/server";
import { dropOwnReport, dropReport } from "./guessDecks";
import { isOrgEmail, setStandInsOnHold } from "./model";
import { refreshSearchText, staffSearchText } from "./orgSearch";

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
    // Where one of the two is the Director, the other's stand-ins become the Director's.
    const director = setting.directorEmail?.toLowerCase();
    if (director === oldEmail.toLowerCase()) await setStandInsOnHold(ctx, setting.year, newEmail, true);
    else if (director === newEmail.toLowerCase()) await setStandInsOnHold(ctx, setting.year, oldEmail, true);
  }

  const delegations = await ctx.db.query("approverDelegations").take(2000);
  for (const delegation of delegations) {
    const nextFrom = delegation.fromEmail === oldEmail ? newEmail : delegation.fromEmail;
    const nextTo = delegation.toEmail === oldEmail ? newEmail : delegation.toEmail;
    if (nextFrom === delegation.fromEmail && nextTo === delegation.toEmail) continue;
    const same =
      nextFrom === nextTo
        ? null
        : await ctx.db
            .query("approverDelegations")
            .withIndex("by_year_and_from_and_to", (q) =>
              q.eq("year", delegation.year).eq("fromEmail", nextFrom).eq("toEmail", nextTo)
            )
            .first();
    if (nextFrom === nextTo || same) {
      // Of two that become one, a confirmed one counts.
      if (same?.awaitingAdmin && !delegation.awaitingAdmin) {
        await ctx.db.patch("approverDelegations", same._id, { awaitingAdmin: undefined });
      }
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
        .query("eventSubForms")
        .withIndex("by_submittedBy", (q) => q.eq("submittedBy", oldEmail))
        .take(500),
    (row) => ctx.db.patch("eventSubForms", row._id, { submittedBy: newEmail })
  );
  await inBatches(
    () =>
      ctx.db
        .query("grievances")
        .withIndex("by_accountEmail", (q) => q.eq("accountEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("grievances", row._id, { accountEmail: newEmail })
  );
  await inBatches(
    () =>
      ctx.db
        .query("grievances")
        .withIndex("by_assigneeEmail_and_status", (q) => q.eq("assigneeEmail", oldEmail))
        .take(500),
    (row) => ctx.db.patch("grievances", row._id, { assigneeEmail: newEmail })
  );
  await inBatches(
    () =>
      ctx.db
        .query("notifications")
        .withIndex("by_user", (q) => q.eq("userEmail", oldEmail))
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
    // Private, so only for a profile this account already had: the matches below can be someone else's.
    // After the sign-in rather than in it, as a long journal is too much to move in one go.
    await ctx.scheduler.runAfter(0, internal.devotionals.moveToEmail, { from: oldEmail, to: email });
  }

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
