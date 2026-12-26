import { v } from "convex/values";
import { assignmentsOf, formatAssignment, type RoleTitles } from "../shared/flow";
import {
  isOrgSearchQuery,
  matchesOrgSearch,
  orgSearchIndexWords,
  orgSearchTerms,
  staffProfileSearchText,
} from "../shared/orgChart";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx, query } from "./_generated/server";
import { viewsAsAdmin } from "./actingAs";
import {
  type Ctx,
  currentStaffYear,
  isSignedIn,
  memoAsync,
  nameWithoutEmail,
  nextStaffYear,
  optionalProfile,
  roleTitlesForYear,
  staffLinkId,
} from "./model";
import { photoUrl } from "./photo";
import { publicStaffYear } from "./staffYear";

export const ORG_SEARCH_LIMIT = 40;
const ORG_SEARCH_CANDIDATES = 100;
const BACKFILL_BATCH_SIZE = 200;
export const ORG_CHART_PROFILES = 1000;

/** The people on a year's chart. Signed-out search looks through the same ones, so whoever it finds is on the chart. */
export const orgChartProfiles = (ctx: Ctx, year: number) =>
  ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", year))
    .take(ORG_CHART_PROFILES);

async function accountsOf(ctx: Ctx, email: string) {
  const user = await ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", email))
    .first();
  const dir = await ctx.db
    .query("directoryUsers")
    .withIndex("by_email", (q) => q.eq("email", email))
    .first();
  return { user, dir };
}

export const searchAllYears = query({
  // `signedOut` as in directory.orgChart.
  args: { query: v.string(), signedOut: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    if (!isOrgSearchQuery(args.query)) return { results: [], more: false };
    const terms = orgSearchTerms(args.query);
    // Signed out, only this staff year's people, as on the chart.
    const signedIn = !args.signedOut && (await isSignedIn(ctx));
    const thisYear = signedIn ? currentStaffYear() : await publicStaffYear(ctx);
    const nextYear = nextStaffYear();
    const caller = signedIn ? await optionalProfile(ctx) : null;
    const canSeeNextYear = await viewsAsAdmin(ctx, caller);
    const visible = (year: number) =>
      year === thisYear || (signedIn && (year < thisYear || (canSeeNextYear && year === nextYear)));
    // Emails are for people with a staff profile, to search by as well as to see.
    const searchable = (text = "") => (caller ? text : text.replace(/\S*@\S*/g, " "));

    const candidates = new Map<Id<"staffProfiles">, Doc<"staffProfiles">>();
    let complete = true;
    // Not the search index signed out: it covers emails and every year, and `more` would say how many it found there.
    if (!signedIn) {
      for (const profile of await orgChartProfiles(ctx, thisYear)) candidates.set(profile._id, profile);
    }
    for (const word of signedIn ? orgSearchIndexWords(terms) : []) {
      const found = await ctx.db
        .query("staffProfiles")
        .withSearchIndex("search_text", (q) => q.search("searchText", word))
        .take(ORG_SEARCH_CANDIDATES);
      complete = found.length < ORG_SEARCH_CANDIDATES;
      if (complete) candidates.clear();
      for (const profile of found) candidates.set(profile._id, profile);
      if (complete) break;
    }
    let matched = [...candidates.values()]
      .filter(
        (profile) =>
          visible(profile.year) &&
          assignmentsOf(profile).length > 0 &&
          matchesOrgSearch(terms, searchable(profile.searchText))
      )
      .sort((a, b) => b.year - a.year);
    const accounts = memoAsync((email: string) => accountsOf(ctx, email));
    const nameOn = async (profile: Doc<"staffProfiles">) => {
      const { user, dir } = await accounts(profile.email);
      return user?.name ?? dir?.name ?? profile.name ?? null;
    };
    if (!signedIn) {
      // The stored text holds every name on file. Signed out, only the name shown may find someone.
      const year = await yearSearchContext(ctx, thisYear);
      const publicly = await Promise.all(
        matched.map(async (profile) =>
          matchesOrgSearch(
            terms,
            staffProfileSearchText({ ...profile, name: nameWithoutEmail(await nameOn(profile)), email: "", ...year })
          )
        )
      );
      matched = matched.filter((_, i) => publicly[i]);
    }
    const shown = matched.slice(0, ORG_SEARCH_LIMIT);

    const titlesByYear = new Map<number, RoleTitles>();
    for (const year of new Set(shown.map((profile) => profile.year))) {
      titlesByYear.set(year, await roleTitlesForYear(ctx, year));
    }
    const people = new Map<string, { email: string; name: string | null; photo: string | null }>();
    for (const profile of shown) {
      if (people.has(profile.email)) continue;
      const { user, dir } = await accounts(profile.email);
      const name = await nameOn(profile);
      people.set(profile.email, {
        email: caller ? profile.email : ((await staffLinkId(ctx, profile.email)) ?? profile._id),
        name: caller ? name : nameWithoutEmail(name),
        photo: await photoUrl(ctx, user, dir),
      });
    }

    const results = shown
      .map((profile) => {
        const person = people.get(profile.email);
        return {
          year: profile.year,
          email: person?.email ?? "",
          name: person?.name ?? null,
          photo: person?.photo ?? null,
          roles: [
            ...new Set(
              assignmentsOf(profile).map((a) => formatAssignment(a, titlesByYear.get(profile.year)))
            ),
          ],
        };
      })
      .sort(
        (a, b) =>
          b.year - a.year || (a.name ?? a.email).localeCompare(b.name ?? b.email)
      );
    return { results, more: matched.length > ORG_SEARCH_LIMIT || !complete };
  },
});

type YearSearchContext = {
  titles: RoleTitles;
  departmentDivisions: Record<string, string>;
};

export async function yearSearchContext(ctx: Ctx, year: number): Promise<YearSearchContext> {
  const departments = await ctx.db
    .query("departments")
    .withIndex("by_year_and_name", (q) => q.eq("year", year))
    .take(500);
  return {
    titles: await roleTitlesForYear(ctx, year),
    departmentDivisions: Object.fromEntries(departments.map((d) => [d.name, d.division])),
  };
}

type ProfileFields = {
  email: string;
  year: number;
  name?: string;
  assignments?: Doc<"staffProfiles">["assignments"];
};

export async function staffSearchText(ctx: Ctx, profile: ProfileFields, year?: YearSearchContext) {
  const { user, dir } = await accountsOf(ctx, profile.email);
  return staffProfileSearchText({
    ...profile,
    otherNames: [user?.name, dir?.name],
    ...(year ?? (await yearSearchContext(ctx, profile.year))),
  });
}

export const refreshSearchText = async (ctx: MutationCtx, profiles: readonly Doc<"staffProfiles">[]) => {
  const years = new Map<number, YearSearchContext>();
  let updated = 0;
  for (const profile of profiles) {
    let year = years.get(profile.year);
    if (!year) {
      year = await yearSearchContext(ctx, profile.year);
      years.set(profile.year, year);
    }
    const searchText = await staffSearchText(ctx, profile, year);
    if (profile.searchText === searchText) continue;
    await ctx.db.patch("staffProfiles", profile._id, { searchText });
    updated++;
  }
  return updated;
};

export const refreshYearSearchText = internalMutation({
  args: { year: v.number() },
  returns: v.object({ updated: v.number() }),
  handler: async (ctx, { year }) => {
    const profiles = await ctx.db
      .query("staffProfiles")
      .withIndex("by_year", (q) => q.eq("year", year))
      .take(2000);
    return { updated: await refreshSearchText(ctx, profiles) };
  },
});

export const backfillSearchText = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  returns: v.object({ updated: v.number() }),
  handler: async (ctx, { cursor }) => {
    const batch = await ctx.db
      .query("staffProfiles")
      .paginate({ cursor: cursor ?? null, numItems: BACKFILL_BATCH_SIZE });
    const updated = await refreshSearchText(ctx, batch.page);
    if (!batch.isDone) {
      await ctx.scheduler.runAfter(0, internal.orgSearch.backfillSearchText, {
        cursor: batch.continueCursor,
      });
    }
    return { updated };
  },
});
