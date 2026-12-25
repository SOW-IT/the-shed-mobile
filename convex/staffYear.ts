import { staffYearForDate, sydneyCalendarYear } from "../shared/flow";
import type { MutationCtx } from "./_generated/server";
import { internalMutation } from "./_generated/server";
import type { Ctx } from "./model";

export interface YearsNow {
  /** The staff year, which changes on 1 October in Sydney. */
  staffYear: number;
  /** The calendar year in Sydney. */
  calendarYear: number;
}

const yearsByClock = (): YearsNow => {
  const now = new Date();
  return { staffYear: staffYearForDate(now), calendarYear: sydneyCalendarYear(now) };
};

// Only a mutation's database has insert.
const canWrite = (ctx: Ctx): ctx is MutationCtx => "insert" in ctx.db;

/**
 * The years it is now, for a query. Convex keeps a query's result for the
 * next time the same person asks, until something it read changes; one that
 * reads the clock is thrown away within seconds and reads everything again.
 * Nearly every signed-in query needs the staff year, so queries read it from
 * a row that `keepYears` changes when the year does. A mutation is never kept,
 * so it goes by the clock, as does a query on a backend with no row yet.
 */
export async function yearsNow(ctx: Ctx): Promise<YearsNow> {
  if (canWrite(ctx)) return yearsByClock();
  const row = await ctx.db.query("currentYears").first();
  return row ? { staffYear: row.staffYear, calendarYear: row.calendarYear } : yearsByClock();
}

/** Run hourly (crons.ts); writes only when a year has changed. */
export const keepYears = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = yearsByClock();
    const row = await ctx.db.query("currentYears").first();
    if (!row) await ctx.db.insert("currentYears", now);
    else if (row.staffYear !== now.staffYear || row.calendarYear !== now.calendarYear) {
      await ctx.db.patch("currentYears", row._id, now);
    }
  },
});
