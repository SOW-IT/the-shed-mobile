import { SUB_FORM_JOBS, subFormTeam, type TeamJob, type Teams } from "../shared/teams";
import { teamsFor } from "./teamJobs";
import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { MutationCtx } from "./_generated/server";
import { lensFor } from "./actingAs";
import { lensIsCampusLeader } from "../shared/actingAs";
import { syncEventRequestLinks } from "./eventRequestLinks";
import { isMemberOfDepartment } from "../shared/flow";
import { formatDateTimeRange } from "../shared/forms";
import {
  eventRequestName,
  eventStatusFor,
  SUB_FORM_INBOXES,
  SUB_FORM_KINDS,
  SUB_FORM_LABELS,
  type FinanceStep,
  type SubFormKind,
} from "../shared/eventRequests";
import {
  actAsEmails,
  type CallerContext,
  Ctx,
  displayName,
  getApprovers,
  getDepartment,
  isAdminProfile,
  optionalProfile,
  requireProfile,
  withDelegatesForYear,
} from "./model";
import { appUrl, notify } from "./requests";
import { yearsNow } from "./staffYear";
import { isCampusLeaderProfile } from "../shared/mentoring";

export type EventRequest = Doc<"eventRequests">;
export type SubForm = Doc<"eventSubForms">;
export type SubForms = Record<SubFormKind, SubForm>;

export const isCampusLeader = (caller: CallerContext) => isCampusLeaderProfile(caller.profile);

const seesStaffViews = async (ctx: Ctx, caller: CallerContext): Promise<boolean> =>
  !lensIsCampusLeader(await lensFor(ctx, caller), isCampusLeader(caller));

export async function optionalEventStaff(ctx: Ctx): Promise<CallerContext | null> {
  const caller = await optionalProfile(ctx);
  return caller && (await seesStaffViews(ctx, caller)) ? caller : null;
}

export async function requireEventStaff(ctx: Ctx): Promise<CallerContext> {
  const caller = await requireProfile(ctx);
  if (isCampusLeader(caller)) {
    throw new ConvexError("Event requests are for SOW staff, not campus leaders.");
  }
  return caller;
}

export type Approver = { email: string; year: number };

const approverYears = async (ctx: Ctx, event: Pick<EventRequest, "year">) => [
  ...new Set([(await yearsNow(ctx)).staffYear, event.year]),
];

export async function headOf(
  ctx: Ctx,
  event: Pick<EventRequest, "year">,
  department: string
): Promise<Approver | null> {
  for (const year of await approverYears(ctx, event)) {
    const email = (await getDepartment(ctx, year, department))?.headEmail;
    if (email) return { email, year };
  }
  return null;
}

export async function teamHeadOf(
  ctx: Ctx,
  event: Pick<EventRequest, "year">,
  job: TeamJob
): Promise<Approver | null> {
  for (const year of await approverYears(ctx, event)) {
    const department = (await teamsFor(ctx, year))[job];
    const email = (await getDepartment(ctx, year, department))?.headEmail;
    if (email) return { email, year };
  }
  return null;
}

export async function directorOf(
  ctx: Ctx,
  event: Pick<EventRequest, "year">
): Promise<Approver | null> {
  for (const year of await approverYears(ctx, event)) {
    const email = (await getApprovers(ctx, year, "")).directorEmail;
    if (email) return { email, year };
  }
  return null;
}

export const stepApprover = (
  ctx: Ctx,
  event: Pick<EventRequest, "year">,
  kind: SubFormKind,
  step: FinanceStep | undefined
): Promise<Approver | null> =>
  kind === "finance" && step === "director"
    ? directorOf(ctx, event)
    : teamHeadOf(ctx, event, SUB_FORM_JOBS[kind]);

export const recipientsFor = async (ctx: Ctx, approver: Approver | null) =>
  approver ? await withDelegatesForYear(ctx, approver.year, approver.email) : [];

export async function actsAs(
  ctx: Ctx,
  caller: CallerContext,
  approver: Approver | null
): Promise<boolean> {
  if (!approver) return false;
  return (await actAsEmails(ctx, approver.year, caller.email)).has(approver.email);
}

export const formName = (kind: SubFormKind) => `${SUB_FORM_LABELS[kind]} form`;

export const approverTitle = (teams: Teams, kind: SubFormKind, step: FinanceStep | undefined) =>
  kind === "finance" && step === "director" ? "the Director" : `the ${subFormTeam(teams, kind)} Head`;

// Named from the year the approver was found in, so the title matches the person.
export const approverTitleFor = async (
  ctx: Ctx,
  approver: Approver | null,
  kind: SubFormKind,
  step: FinanceStep | undefined
) => approverTitle(await teamsFor(ctx, approver?.year ?? (await yearsNow(ctx)).staffYear), kind, step);

export const stepApproverTitle = async (
  ctx: Ctx,
  event: Pick<EventRequest, "year">,
  kind: SubFormKind,
  step: FinanceStep | undefined
) => approverTitleFor(ctx, await stepApprover(ctx, event, kind, step), kind, step);

export interface ViewerScope {
  teams: Record<SubFormKind, boolean>;
  director: boolean;
  events: boolean;
  admin: boolean;
}

export async function viewerScope(
  ctx: Ctx,
  caller: CallerContext,
  event: Pick<EventRequest, "year"> = { year: caller.year }
): Promise<ViewerScope> {
  const callerTeams = await teamsFor(ctx, caller.profile.year);
  const teams = {} as Record<SubFormKind, boolean>;
  for (const kind of SUB_FORM_KINDS) {
    teams[kind] =
      isMemberOfDepartment(caller.profile, subFormTeam(callerTeams, kind)) ||
      (await actsAs(ctx, caller, await teamHeadOf(ctx, event, SUB_FORM_JOBS[kind])));
  }
  return {
    teams,
    director: await actsAs(ctx, caller, await directorOf(ctx, event)),
    events: isMemberOfDepartment(caller.profile, callerTeams.events),
    admin: await isAdminProfile(ctx, caller.profile),
  };
}

export const seesAll = (scope: ViewerScope) =>
  scope.admin || scope.events || scope.director || SUB_FORM_KINDS.some((k) => scope.teams[k]);

export interface EventAccess extends ViewerScope {
  requesterSide: boolean;
  canView: boolean;
}

export async function accessTo(
  ctx: Ctx,
  caller: CallerContext,
  event: EventRequest
): Promise<EventAccess> {
  return await accessResolver(ctx, caller)(event);
}

// accessTo for many events at once: the lookups only depend on each event's
// year and department, so they're done once per year and department.
export function accessResolver(ctx: Ctx, caller: CallerContext) {
  const scopes = new Map<number, Promise<ViewerScope>>();
  const heads = new Map<string, Promise<boolean>>();
  return async (event: EventRequest): Promise<EventAccess> => {
    let scope = scopes.get(event.year);
    if (!scope) {
      scope = viewerScope(ctx, caller, event);
      scopes.set(event.year, scope);
    }
    const key = `${event.year} ${event.department}`;
    let head = heads.get(key);
    if (!head) {
      head = headOf(ctx, event, event.department).then((h) => actsAs(ctx, caller, h));
      heads.set(key, head);
    }
    const requesterSide =
      event.requesterEmail === caller.email ||
      isMemberOfDepartment(caller.profile, event.department) ||
      (await head);
    const resolved = await scope;
    return { ...resolved, requesterSide, canView: requesterSide || seesAll(resolved) };
  };
}

// The event request something on the Calendar came from, but only when this
// viewer can open it, so a link never leads to "not found".
export async function openableEventRequest(
  ctx: Ctx,
  caller: CallerContext,
  id: Id<"eventRequests"> | undefined
): Promise<Id<"eventRequests"> | null> {
  if (!id || isCampusLeader(caller) || !(await seesStaffViews(ctx, caller))) return null;
  const event = await ctx.db.get("eventRequests", id);
  return event && (await accessTo(ctx, caller, event)).canView ? id : null;
}

export const canCommentOn = (access: EventAccess, kind: SubFormKind) =>
  access.requesterSide || access.teams[kind] || (kind === "finance" && access.director);

// A form still to be submitted can be chased by hand, once a day, by whoever
// reviews event forms and by the Head of the event's department.
export const NUDGE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

// Who it goes to: the requester, and whoever submitted it before it was sent back.
export const nudgeRecipients = (event: EventRequest, form: SubForm, caller: CallerContext) =>
  [...new Set([event.requesterEmail, form.submittedBy])].filter(
    (email): email is string => !!email && email !== caller.email
  );

export async function canNudge(
  ctx: Ctx,
  caller: CallerContext,
  event: EventRequest,
  form: SubForm,
  access: EventAccess
): Promise<boolean> {
  if (isCampusLeader(caller) || event.status !== "IN_PROGRESS") return false;
  if (form.status !== "DRAFT" && form.status !== "CHANGES_REQUESTED") return false;
  if (nudgeRecipients(event, form, caller).length === 0) return false;
  return seesAll(access) || (await actsAs(ctx, caller, await headOf(ctx, event, event.department)));
}

export async function requireEvent(ctx: Ctx, id: Id<"eventRequests">) {
  const event = await ctx.db.get("eventRequests", id);
  if (!event) throw new ConvexError("We couldn't find that event request. It may have been removed.");
  return event;
}

export const pendingSince = (form: Pick<SubForm, "submittedAt" | "directorApprovedAt">): number =>
  Math.max(form.submittedAt ?? 0, form.directorApprovedAt ?? 0);

export async function subFormsOf(ctx: Ctx, id: Id<"eventRequests">): Promise<SubForms> {
  const rows = await ctx.db
    .query("eventSubForms")
    .withIndex("by_eventRequest_and_kind", (q) => q.eq("eventRequestId", id))
    .take(SUB_FORM_KINDS.length);
  const forms = Object.fromEntries(rows.map((row) => [row.kind, row]));
  for (const kind of SUB_FORM_KINDS) {
    if (!forms[kind]) throw new ConvexError("This event request is missing a form.");
  }
  return forms as SubForms;
}

export const logEvent = async (
  ctx: MutationCtx,
  eventRequestId: Id<"eventRequests">,
  actorEmail: string,
  action: string,
  opts: { form?: SubFormKind; detail?: string } = {}
) => {
  await ctx.db.insert("eventRequestEvents", {
    eventRequestId,
    action,
    actorEmail,
    ...opts,
  });
};

export const eventUrl = (
  event: Pick<EventRequest, "_id">,
  opts: { form?: SubFormKind; thread?: boolean } = {}
) =>
  `/event-requests/${event._id}${opts.form ? `/${opts.form}` : ""}${opts.thread ? "?thread=1" : ""}`;

export async function eventSummary(ctx: Ctx, event: EventRequest) {
  const requester = await displayName(ctx, event.requesterEmail, event.year);
  return [
    event.name,
    `When: ${formatDateTimeRange(event.startsAt, event.endsAt)}`,
    `Where: ${event.location}`,
    `Requester: ${requester} (${event.department})`,
  ].join("\n");
}

export type Message = {
  actor: string;
  subject: string;
  pushTitle: string;
  body: string;
  url: string;
};

export async function tell(
  ctx: MutationCtx,
  event: EventRequest,
  to: readonly (string | undefined)[],
  message: Message,
  opts: { email?: boolean } = {}
) {
  for (const email of new Set(to.filter((e): e is string => !!e))) {
    await notify(ctx, {
      to: email,
      actor: message.actor,
      subject: message.subject,
      pushTitle: message.pushTitle,
      body: message.body,
      url: message.url,
      eventRequestId: event._id,
      email: opts.email ?? true,
    });
  }
}

export async function emailInbox(
  ctx: MutationCtx,
  kind: SubFormKind,
  message: Pick<Message, "subject" | "body" | "url">
) {
  await ctx.scheduler.runAfter(0, internal.emails.send, {
    to: SUB_FORM_INBOXES[kind],
    subject: message.subject,
    body: `${message.body}\n\nOpen in The SHED: ${appUrl(message.url)}`,
  });
}

export async function teamOf(ctx: Ctx, job: TeamJob): Promise<string[]> {
  const { staffYear: year } = await yearsNow(ctx);
  const department = (await teamsFor(ctx, year))[job];
  const emails = new Set<string>();
  for await (const profile of ctx.db
    .query("staffProfiles")
    .withIndex("by_year", (q) => q.eq("year", year))) {
    if (isMemberOfDepartment(profile, department)) emails.add(profile.email);
  }
  const head = (await getDepartment(ctx, year, department))?.headEmail;
  if (head) emails.add(head);
  return [...emails];
}

export async function settleEvent(ctx: MutationCtx, eventId: Id<"eventRequests">, actor: string) {
  const event = await requireEvent(ctx, eventId);
  if (event.status === "CANCELLED") return;
  const forms = await subFormsOf(ctx, event._id);
  const status = eventStatusFor(SUB_FORM_KINDS.map((k) => forms[k].status));
  if (status === event.status) return;
  if (status === "IN_PROGRESS") {
    await ctx.db.patch("eventRequests", event._id, { status, approvedAt: undefined });
    return;
  }
  await ctx.db.patch("eventRequests", event._id, { status, approvedAt: Date.now() });
  await syncEventRequestLinks(ctx, event._id, actor);
  await logEvent(ctx, event._id, actor, "event-approved");
  const summary = await eventSummary(ctx, event);
  const message = {
    actor,
    subject: `${eventRequestName(event)} is approved`,
    pushTitle: "Event approved",
    body: `Marketing, Risk and Finance have all signed off, so the event can go ahead.\n\n${summary}`,
    url: eventUrl(event),
  };
  const head = await headOf(ctx, event, event.department);
  await tell(ctx, event, [event.requesterEmail, ...(await recipientsFor(ctx, head))], message);
  for (const kind of SUB_FORM_KINDS) await emailInbox(ctx, kind, message);
}
