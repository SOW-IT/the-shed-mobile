import { teamsFor } from "./teamJobs";
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, MutationCtx, query, QueryCtx } from "./_generated/server";
import { syncEventRequestLinks } from "./eventRequestLinks";
import { departmentsOf } from "../shared/flow";
import {
  personaApprovesForm,
  personaDepartment,
  personaReviewsEvents,
  personaSeesAllEvents,
  personaSeesForm,
  seesThrough,
  waitsThrough,
  type Lens,
} from "../shared/actingAs";
import { lensFor, personaIsAdmin } from "./actingAs";
import {
  answerForRole,
  answersProblem,
  changedAnswers,
  MAX_ANSWER_LENGTH,
  normalizeAnswers,
  sydneyToday,
  type FormAnswers,
} from "../shared/forms";
import {
  EARLIEST_EVENT_REQUEST_YEAR,
  eventDirectorThresholdOr,
  eventRequestName,
  isSubFormDone,
  isSubFormEditable,
  SUB_FORM_KINDS,
  type EventRequestStatus,
  type SubFormKind,
} from "../shared/eventRequests";
import { designAnswersValidator } from "./designRequestData";
import { EVENT_FIELDS } from "./eventRequestForm";
import {
  accessTo,
  actsAs,
  approverTitleFor,
  canCommentOn,
  canNudge,
  nudgeRecipients,
  emailInbox,
  eventSummary,
  eventUrl,
  isCampusLeader,
  logEvent,
  optionalEventStaff,
  pendingSince,
  recipientsFor,
  requireEvent,
  requireEventStaff,
  seesAll,
  stepApprover,
  subFormsOf,
  tell,
  viewerScope,
  type EventRequest,
  type SubForm,
  type ViewerScope,
} from "./eventRequestAccess";
import {
  type CallerContext,
  Ctx,
  displayName,
  getDepartment,
  getYearSettings,
  memoAsync,
  nameOf,
  resolveName,
} from "./model";

const LIST_LIMIT = 300;
const EVENTS_LIMIT = 300;

type FormSummary = Pick<SubForm, "status" | "step">;

async function withRows(ctx: Ctx, events: EventRequest[]) {
  const nameOf = memoAsync((email: string, year: number) => resolveName(ctx, email, year));
  const rows = await Promise.all(
    events.map(async (event) => {
      const name = nameOf(event.requesterEmail, event.year);
      const forms = await subFormsOf(ctx, event._id);
      const summary = Object.fromEntries(
        SUB_FORM_KINDS.map((k) => [k, { status: forms[k].status, step: forms[k].step }])
      ) as Record<SubFormKind, FormSummary>;
      return { ...event, requesterName: await name, forms: summary };
    })
  );
  return rows.sort((a, b) => (a.startsAt < b.startsAt ? 1 : a.startsAt > b.startsAt ? -1 : 0));
}

const dedupe = (events: EventRequest[]) => [...new Map(events.map((e) => [e._id, e])).values()];

const reviewsAny = (scope: ViewerScope) =>
  SUB_FORM_KINDS.some((k) => scope.teams[k]) || scope.director;

const reviewsEvents = async (ctx: Ctx, caller: CallerContext, lens: Lens) => {
  const teams = await teamsFor(ctx, caller.year);
  return seesThrough(
    lens,
    async () => reviewsAny(await viewerScope(ctx, caller)),
    (persona) => personaReviewsEvents(persona, teams)
  );
};

const seesAllEvents = async (ctx: Ctx, caller: CallerContext, lens: Lens) => {
  if (lens.kind === "all") return true;
  if (lens.kind === "self") return seesAll(await viewerScope(ctx, caller));
  const teams = await teamsFor(ctx, caller.year);
  return personaSeesAllEvents(lens.persona, teams) || personaIsAdmin(lens.persona, teams);
};

export const sideDepartments = async (
  ctx: Ctx,
  caller: CallerContext,
  lens: Lens
): Promise<string[]> => {
  if (lens.kind !== "as") return departmentsOf(caller.profile);
  const department = personaDepartment(lens.persona, await teamsFor(ctx, caller.year));
  return department === null ? [] : [department];
};

export async function reviewForms(ctx: Ctx, caller: CallerContext, lens: Lens) {
  if (!(await reviewsEvents(ctx, caller, lens))) return [];
  const teams = await teamsFor(ctx, caller.year);
  const scopes = new Map<number, Promise<ViewerScope>>();
  const scopeFor = (event: EventRequest) => {
    let found = scopes.get(event.year);
    if (!found) {
      found = viewerScope(ctx, caller, event);
      scopes.set(event.year, found);
    }
    return found;
  };
  const events = await ctx.db
    .query("eventRequests")
    .withIndex("by_status", (q) => q.eq("status", "IN_PROGRESS"))
    .take(LIST_LIMIT);
  const forms: { form: SubForm; event: EventRequest; mine: boolean }[] = [];
  for (const event of events) {
    const all = await subFormsOf(ctx, event._id);
    for (const kind of SUB_FORM_KINDS) {
      const form = all[kind];
      if (form.status !== "PENDING") continue;
      const mine =
        form.submittedBy !== caller.email &&
        (await waitsThrough(
          lens,
          async () => actsAs(ctx, caller, await stepApprover(ctx, event, kind, form.step)),
          (persona) => personaApprovesForm(persona, kind, form.step, teams)
        ));
      const relevant =
        mine ||
        (await seesThrough(
          lens,
          async () => {
            const here = await scopeFor(event);
            return kind === "finance" && form.step === "director"
              ? here.director || here.teams.finance
              : here.teams[kind];
          },
          (persona) => personaSeesForm(persona, kind, form.step, teams)
        ));
      if (relevant) forms.push({ form, event, mine });
    }
  }
  return forms;
}

export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalEventStaff(ctx);
    if (!caller) return null;
    const lens = await lensFor(ctx, caller);
    return {
      year: caller.year,
      departments: departmentsOf(caller.profile),
      reviews: await reviewsEvents(ctx, caller, lens),
      seesAll: await seesAllEvents(ctx, caller, lens),
    };
  },
});

export const waitingOnMe = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalEventStaff(ctx);
    if (!caller) return 0;
    const forms = await reviewForms(ctx, caller, await lensFor(ctx, caller));
    return forms.filter((f) => f.mine).length;
  },
});

async function ownEventsInYear(
  ctx: QueryCtx,
  caller: CallerContext,
  departments: string[],
  year: number
) {
  const events: EventRequest[] = [
    ...(await ctx.db
      .query("eventRequests")
      .withIndex("by_requester_and_year", (q) =>
        q.eq("requesterEmail", caller.email).eq("year", year)
      )
      .take(LIST_LIMIT)),
  ];
  for (const department of departments) {
    events.push(
      ...(await ctx.db
        .query("eventRequests")
        .withIndex("by_department_and_year", (q) =>
          q.eq("department", department).eq("year", year)
        )
        .take(LIST_LIMIT))
    );
  }
  return events;
}

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalEventStaff(ctx);
    if (!caller) return null;
    const departments = await sideDepartments(ctx, caller, await lensFor(ctx, caller));
    const events = [
      ...(await ownEventsInYear(ctx, caller, departments, caller.year)),
      ...(await requesterSideOpenEvents(ctx, caller, departments)),
    ];
    return await withRows(ctx, dedupe(events));
  },
});

export const earlierMine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const caller = await optionalEventStaff(ctx);
    if (!caller) return null;
    const departments = await sideDepartments(ctx, caller, await lensFor(ctx, caller));
    let year = paginationOpts.cursor ? Number(paginationOpts.cursor) : caller.year - 1;
    let events: EventRequest[] = [];
    while (year >= EARLIEST_EVENT_REQUEST_YEAR && events.length === 0) {
      events = dedupe(await ownEventsInYear(ctx, caller, departments, year));
      year--;
    }
    const isDone = year < EARLIEST_EVENT_REQUEST_YEAR;
    return {
      page: await withRows(ctx, events),
      isDone,
      continueCursor: isDone ? "" : String(year),
    };
  },
});

export const review = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalEventStaff(ctx);
    if (!caller) return null;
    const forms = await reviewForms(ctx, caller, await lensFor(ctx, caller));
    const rows = await withRows(ctx, dedupe(forms.map((f) => f.event)));
    return rows
      .map((row) => {
        const own = forms.filter((f) => f.event._id === row._id);
        const waitingSince = Math.min(...own.map((f) => pendingSince(f.form)));
        return {
          ...row,
          waitingSince,
          waitingOnMe: own.filter((f) => f.mine).map((f) => f.form.kind),
        };
      })
      .sort((a, b) => a.waitingSince - b.waitingSince);
  },
});

export async function requesterSideOpenEvents(
  ctx: Ctx,
  caller: CallerContext,
  departments: string[]
): Promise<EventRequest[]> {
  const events: EventRequest[] = await ctx.db
    .query("eventRequests")
    .withIndex("by_requester_and_status", (q) =>
      q.eq("requesterEmail", caller.email).eq("status", "IN_PROGRESS")
    )
    .take(LIST_LIMIT);
  for (const department of departments) {
    events.push(
      ...(await ctx.db
        .query("eventRequests")
        .withIndex("by_department_and_status", (q) =>
          q.eq("department", department).eq("status", "IN_PROGRESS")
        )
        .take(LIST_LIMIT))
    );
  }
  return dedupe(events);
}

export const all = query({
  args: { year: v.number() },
  handler: async (ctx, args) => {
    const caller = await optionalEventStaff(ctx);
    if (!caller || !(await seesAllEvents(ctx, caller, await lensFor(ctx, caller)))) return null;
    const events = await ctx.db
      .query("eventRequests")
      .withIndex("by_year_and_number", (q) => q.eq("year", args.year))
      .order("desc")
      .take(LIST_LIMIT);
    if (args.year === caller.year) {
      events.push(
        ...(await ctx.db
          .query("eventRequests")
          .withIndex("by_status", (q) => q.eq("status", "IN_PROGRESS"))
          .take(LIST_LIMIT))
      );
    }
    return await withRows(ctx, dedupe(events));
  },
});

export const earlierAll = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const caller = await optionalEventStaff(ctx);
    if (!caller || !(await seesAllEvents(ctx, caller, await lensFor(ctx, caller)))) return null;
    const result = await ctx.db
      .query("eventRequests")
      .withIndex("by_year_and_number", (q) => q.lt("year", caller.year))
      .order("desc")
      .paginate(paginationOpts);
    return { ...result, page: await withRows(ctx, result.page) };
  },
});

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const caller = await optionalEventStaff(ctx);
    if (!caller) return null;
    const id = ctx.db.normalizeId("eventRequests", args.id);
    const event = id ? await ctx.db.get("eventRequests", id) : null;
    if (!event) return null;
    const access = await accessTo(ctx, caller, event);
    if (!access.canView) return null;
    const forms = await subFormsOf(ctx, event._id);
    const open = event.status !== "CANCELLED";
    // A campus leader who is an admin can look through a lens, but every
    // event action still turns them away.
    const acts = !isCampusLeader(caller);
    const formViews = {} as Record<
      SubFormKind,
      SubForm & {
        submittedByName: string | null;
        decidedByName: string | null;
        directorApprovedByName: string | null;
        nudgedByName: string | null;
        // Who a reminder sent now would go to.
        nudgeNames: string[];
        approverTitle: string;
        approverName: string | null;
        can: { fill: boolean; decide: boolean; reopen: boolean; comment: boolean; remind: boolean };
      }
    >;
    for (const kind of SUB_FORM_KINDS) {
      const form = forms[kind];
      const approver = await stepApprover(ctx, event, kind, form.step);
      formViews[kind] = {
        ...form,
        submittedByName: await nameOf(ctx, form.submittedBy, event.year),
        decidedByName: await nameOf(ctx, form.decidedBy, event.year),
        directorApprovedByName: await nameOf(ctx, form.directorApprovedBy, event.year),
        nudgedByName: await nameOf(ctx, form.nudgedBy, event.year),
        nudgeNames: await Promise.all(
          nudgeRecipients(event, form, caller).map(async (email) => (await nameOf(ctx, email, event.year)) ?? email)
        ),
        approverTitle: await approverTitleFor(ctx, approver, kind, form.step),
        approverName: await nameOf(ctx, approver?.email, event.year),
        can: {
          fill:
            acts &&
            access.requesterSide &&
            event.status === "IN_PROGRESS" &&
            isSubFormEditable(form.status),
          decide:
            acts &&
            event.status === "IN_PROGRESS" &&
            form.status === "PENDING" &&
            form.submittedBy !== caller.email &&
            (await actsAs(ctx, caller, approver)),
          reopen: acts && access.requesterSide && open && isSubFormDone(form.status),
          comment: acts && canCommentOn(access, kind),
          remind: await canNudge(ctx, caller, event, form, access),
        },
      };
    }
    const settings = await getYearSettings(ctx, event.year);
    return {
      event,
      requesterName: await nameOf(ctx, event.requesterEmail, event.year),
      cancelledByName: await nameOf(ctx, event.cancelledBy, event.year),
      forms: formViews,
      // This server takes a save's `editedFrom`. The web app can be some minutes newer than the server.
      checksEditedFrom: true,
      directorThreshold: eventDirectorThresholdOr(settings?.eventDirectorApprovalThreshold),
      can: {
        edit: acts && access.requesterSide && event.status === "IN_PROGRESS",
        cancel: acts && access.requesterSide && open,
      },
    };
  },
});

export const timeline = query({
  args: { id: v.id("eventRequests") },
  handler: async (ctx, args) => {
    const caller = await optionalEventStaff(ctx);
    if (!caller) return null;
    const event = await ctx.db.get("eventRequests", args.id);
    if (!event || !(await accessTo(ctx, caller, event)).canView) return null;
    const events = await ctx.db
      .query("eventRequestEvents")
      .withIndex("by_eventRequest", (q) => q.eq("eventRequestId", args.id))
      .order("desc")
      .take(EVENTS_LIMIT);
    return await Promise.all(
      events.map(async (row) => ({
        at: row._creationTime,
        action: row.action,
        form: row.form ?? null,
        actorName: await displayName(ctx, row.actorEmail, event.year),
        detail: row.detail ?? null,
      }))
    );
  },
});

async function checkedEvent(
  ctx: Ctx,
  caller: CallerContext,
  raw: FormAnswers,
  previous?: FormAnswers
) {
  const answers = normalizeAnswers(EVENT_FIELDS, raw);
  const problem = answersProblem(EVENT_FIELDS, answers, sydneyToday(), previous);
  if (problem) throw new ConvexError(problem);
  const department = answerForRole(EVENT_FIELDS, answers, "department");
  const own = departmentsOf(caller.profile);
  const allowed =
    department === previous?.department ||
    (own.length > 0
      ? own.includes(department)
      : (await getDepartment(ctx, caller.year, department)) !== null);
  if (!allowed) {
    throw new ConvexError("The lead department has to be one you're in.");
  }
  return {
    answers,
    department,
    name: answerForRole(EVENT_FIELDS, answers, "title"),
    startsAt: answerForRole(EVENT_FIELDS, answers, "start"),
    endsAt: answerForRole(EVENT_FIELDS, answers, "end"),
    location: answerForRole(EVENT_FIELDS, answers, "location"),
  };
}

export const create = mutation({
  args: { answers: designAnswersValidator },
  handler: async (ctx, args) => {
    const caller = await requireEventStaff(ctx);
    const filed = await checkedEvent(ctx, caller, args.answers);
    const last = await ctx.db
      .query("eventRequests")
      .withIndex("by_year_and_number", (q) => q.eq("year", caller.year))
      .order("desc")
      .first();
    const id = await ctx.db.insert("eventRequests", {
      year: caller.year,
      number: (last?.number ?? 0) + 1,
      requesterEmail: caller.email,
      submittedAt: Date.now(),
      ...filed,
      status: "IN_PROGRESS",
    });
    for (const kind of SUB_FORM_KINDS) {
      await ctx.db.insert("eventSubForms", {
        eventRequestId: id,
        kind,
        status: "DRAFT",
        ...(kind === "marketing" ? { answers: {} } : {}),
        ...(kind === "risk" ? { risk: { noRisks: false, risks: [] } } : {}),
        ...(kind === "finance" ? { finance: { income: [], expenses: [] } } : {}),
      });
    }
    await logEvent(ctx, id, caller.email, "created");
    return id;
  },
});

async function tellReviewersOfChange(
  ctx: MutationCtx,
  event: EventRequest,
  actor: string,
  what: { subject: string; pushTitle: string; body: string },
  include: (form: SubForm) => boolean
) {
  const forms = await subFormsOf(ctx, event._id);
  for (const kind of SUB_FORM_KINDS) {
    const form = forms[kind];
    if (!include(form)) continue;
    const message = { actor, ...what, url: eventUrl(event, { form: kind }) };
    const approver = await stepApprover(ctx, event, kind, form.step);
    await tell(ctx, event, await recipientsFor(ctx, approver), message, { email: false });
    await emailInbox(ctx, kind, message);
  }
}

export const update = mutation({
  args: { id: v.id("eventRequests"), answers: designAnswersValidator },
  handler: async (ctx, args) => {
    const caller = await requireEventStaff(ctx);
    const event = await requireEvent(ctx, args.id);
    if (!(await accessTo(ctx, caller, event)).requesterSide) {
      throw new ConvexError("Only the requester and their department can edit this event.");
    }
    if (event.status !== "IN_PROGRESS") {
      throw new ConvexError(
        event.status === "APPROVED"
          ? "This event is approved. Reopen one of its forms to make changes."
          : "This event is cancelled, so it can't be edited."
      );
    }
    const filed = await checkedEvent(ctx, caller, args.answers, event.answers);
    const changed = changedAnswers(EVENT_FIELDS, event.answers, filed.answers);
    if (changed.length === 0) return null;
    await ctx.db.patch("eventRequests", event._id, { ...filed, editedAt: Date.now() });
    await syncEventRequestLinks(ctx, event._id, caller.email);
    await logEvent(ctx, event._id, caller.email, "edited", { detail: changed.join(", ") });
    const updated = await requireEvent(ctx, event._id);
    const summary = await eventSummary(ctx, updated);
    await tellReviewersOfChange(
      ctx,
      updated,
      caller.email,
      {
        subject: `${eventRequestName(updated)} was edited`,
        pushTitle: "Event edited",
        body: `The requester changed: ${changed.join(", ")}.\n\n${summary}`,
      },
      (form) => form.status === "PENDING" || form.status === "APPROVED"
    );
    return null;
  },
});

export const cancel = mutation({
  args: { id: v.id("eventRequests"), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const caller = await requireEventStaff(ctx);
    const event = await requireEvent(ctx, args.id);
    if (!(await accessTo(ctx, caller, event)).requesterSide) {
      throw new ConvexError("Only the requester and their department can cancel this event.");
    }
    if (event.status === "CANCELLED") {
      throw new ConvexError("This event is already cancelled.");
    }
    const note = args.note?.trim() || undefined;
    if (note && note.length > MAX_ANSWER_LENGTH) {
      throw new ConvexError(`The note can be at most ${MAX_ANSWER_LENGTH} characters.`);
    }
    await ctx.db.patch("eventRequests", event._id, {
      status: "CANCELLED" satisfies EventRequestStatus,
      cancelledAt: Date.now(),
      cancelledBy: caller.email,
      cancelNote: note,
    });
    await syncEventRequestLinks(ctx, event._id, caller.email);
    await logEvent(ctx, event._id, caller.email, "cancelled", { detail: note });
    const summary = await eventSummary(ctx, event);
    const noteLine = note ? `\nNote: ${note}` : "";
    await tellReviewersOfChange(
      ctx,
      event,
      caller.email,
      {
        subject: `${eventRequestName(event)} was cancelled`,
        pushTitle: "Event cancelled",
        body: `The event isn't going ahead; nothing more is needed.${noteLine}\n\n${summary}`,
      },
      (form) => form.status !== "DRAFT"
    );
    return null;
  },
});

// Removes cancelled event requests for good (such as test ones), with their
// forms, history and comments. Run from the CLI; one that isn't cancelled, or
// still has an attendance event on the Calendar, is refused.
export const removeCancelled = internalMutation({
  args: { ids: v.array(v.id("eventRequests")) },
  handler: async (ctx, args) => {
    for (const id of args.ids) {
      const event = await requireEvent(ctx, id);
      if (event.status !== "CANCELLED" || event.attendanceEventId || event.calendarEntryId) {
        throw new ConvexError(
          `Only a cancelled event request with nothing on the Calendar can be removed (${event.name}).`
        );
      }
    }
    for (const id of args.ids) {
      for (const form of await ctx.db
        .query("eventSubForms")
        .withIndex("by_eventRequest_and_kind", (q) => q.eq("eventRequestId", id))
        .collect()) {
        await ctx.db.delete("eventSubForms", form._id);
      }
      for (const row of await ctx.db
        .query("eventRequestEvents")
        .withIndex("by_eventRequest", (q) => q.eq("eventRequestId", id))
        .collect()) {
        await ctx.db.delete("eventRequestEvents", row._id);
      }
      for (const comment of await ctx.db
        .query("eventRequestComments")
        .withIndex("by_eventRequest_and_form_and_postedAt", (q) => q.eq("eventRequestId", id))
        .collect()) {
        await ctx.db.delete("eventRequestComments", comment._id);
      }
      for (const read of await ctx.db
        .query("eventRequestCommentReads")
        .withIndex("by_eventRequest_and_form_and_user", (q) => q.eq("eventRequestId", id))
        .collect()) {
        await ctx.db.delete("eventRequestCommentReads", read._id);
      }
      await ctx.db.delete("eventRequests", id);
    }
    return null;
  },
});
