import { teamsFor } from "./teamJobs";
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { formatAmount, sumAmounts, toCents } from "../shared/money";
import {
  type ApprovalStatus,
  APPROVED,
  assignmentsOf,
  currentStep,
  DECLINED,
  DIRECTOR,
  directorThresholdOr,
  EARLIEST_REQUEST_YEAR,
  HEAD_OF_DEPARTMENT,
  HEAD_OF_DIVISION,
  isMemberOfDepartment,
  PENDING,
  requestCompleted,
  requestDeclined,
  requestFullyApproved,
  requestStaffYear,
  MAX_STEP_ACTOR_REQUESTS,
  REVIEWED_LIMIT,
  staffYearStartMs,
  STEP_FIELDS,
  STEP_LABELS,
} from "../shared/flow";
import {
  personaHeads,
  personaHoldsStep,
  personaInDepartment,
  personaSeesRequest,
  seesThrough,
  type Lens,
} from "../shared/actingAs";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { lensFor } from "./actingAs";
import { rememberBankAccount } from "./bankAccounts";
import {
  internalMutation,
  mutation,
  MutationCtx,
  query,
  QueryCtx,
} from "./_generated/server";
import {
  actAsEmails,
  approversIn,
  approverYear,
  type Approvers,
  type CallerContext,
  Ctx,
  currentStaffYear,
  delegatesForYear,
  delegatorsForYear,
  departmentsHeadedBy,
  displayName,
  financeApprovers,
  getApprovers,
  getDepartment,
  getDivision,
  getProfile,
  getYearSettings,
  memoAsync,
  optionalProfile,
  requireProfile,
  resolveName,
  rolesOf,
  withDelegatesForYear,
} from "./model";
import { yearsNow } from "./staffYear";
import { env } from "./environment";

type Step = keyof typeof STEP_FIELDS;

const stepValidator = v.union(
  v.literal("hod"),
  v.literal("budgetManager"),
  v.literal("director"),
  v.literal("financeHead")
);

const REQUEST_CLEANUP_BATCH_SIZE = 200;
const LIVE_REQUESTS_PER_YEAR_LIMIT = 1000;
const REQUEST_EVENTS_LIMIT = 200;

const AUTO_APPROVED = "auto-approved";
const APPROVAL_ACTIONS = new Set(["approved", "declined", AUTO_APPROVED]);
const isApprovalAction = (action: string): boolean => APPROVAL_ACTIONS.has(action);
const newestFirst = (a: Doc<"requestEvents">, b: Doc<"requestEvents">) =>
  b._creationTime - a._creationTime || (a._id < b._id ? 1 : a._id > b._id ? -1 : 0);

export async function* approvalEventsBy(ctx: QueryCtx, email: string): AsyncGenerator<Doc<"requestEvents">> {
  const streams = await Promise.all(
    [...APPROVAL_ACTIONS].map(async (action) => {
      const rows = ctx.db
        .query("requestEvents")
        .withIndex("by_actor_and_action", (q) => q.eq("actorEmail", email).eq("action", action))
        .order("desc")
        [Symbol.asyncIterator]();
      const first = await rows.next();
      return { rows, head: first.done ? null : first.value };
    })
  );
  try {
    for (;;) {
      let newest: (typeof streams)[number] | null = null;
      for (const stream of streams) {
        if (stream.head && (!newest?.head || newestFirst(stream.head, newest.head) < 0)) newest = stream;
      }
      if (!newest?.head) return;
      yield newest.head;
      const after = await newest.rows.next();
      newest.head = after.done ? null : after.value;
    }
  } finally {
    await Promise.all(streams.flatMap((stream) => (stream.rows.return ? [stream.rows.return()] : [])));
  }
}

const autoApproverOf = (event: Doc<"requestEvents"> | undefined): string | null =>
  event?.action === AUTO_APPROVED ? event.actorEmail : null;

const recentRequestEvents = (ctx: Ctx, requestId: Id<"requests">) =>
  ctx.db
    .query("requestEvents")
    .withIndex("by_request", (q) => q.eq("requestId", requestId))
    .order("desc")
    .take(REQUEST_EVENTS_LIMIT);

export const approverEmailFor = (
  step: Step,
  approvers: Approvers
): string | undefined => {
  switch (step) {
    case "hod":
      return approvers.hodEmail;
    case "budgetManager":
      return approvers.budgetManagerEmail;
    case "director":
      return approvers.directorEmail;
    case "financeHead":
      return approvers.financeHeadEmail;
  }
};

const requestSummary = (r: Doc<"requests">) =>
  `Requester: ${r.requesterEmail}\nDepartment: ${r.department}\nAmount: $${formatAmount(r.amount)}\nDescription: ${r.description}`;

const logEvent = async (
  ctx: MutationCtx,
  requestId: Id<"requests">,
  actorEmail: string,
  action: string,
  step?: Step,
  detail?: string
) => {
  await ctx.db.insert("requestEvents", {
    requestId,
    action,
    step,
    actorEmail,
    detail,
  });
};

export const appUrl = (path?: string) => {
  const base = (
    env("SITE_URL")?.trim() ||
    env("APP_URL")?.trim() ||
    "https://theshed.sow.org.au"
  ).replace(/\/+$/, "");
  return `${base}${path ?? ""}`;
};

export const notify = async (
  ctx: MutationCtx,
  opts: {
    to: string | undefined;
    actor?: string;
    subject: string;
    pushTitle?: string;
    body: string;
    url?: string;
    requestId?: Id<"requests">;
    designRequestId?: Id<"designRequests">;
    eventRequestId?: Id<"eventRequests">;
    grievanceId?: Id<"grievances">;
    email?: boolean;
  }
) => {
  const {
    to,
    actor,
    subject,
    pushTitle,
    body,
    url,
    requestId,
    designRequestId,
    eventRequestId,
    grievanceId,
    email = true,
  } = opts;
  if (!to) return;
  if (email) {
    const link = url;
    await ctx.scheduler.runAfter(0, internal.emails.send, {
      to,
      subject,
      body: `${body}\n\nOpen in The SHED: ${appUrl(link)}`,
    });
  }
  if (actor && to === actor) return;
  const title = pushTitle ?? subject;
  const lead = body.split("\n")[0];
  await ctx.db.insert("notifications", {
    userEmail: to,
    title,
    body: lead,
    url,
    ...(requestId ? { requestId } : {}),
    ...(designRequestId ? { designRequestId } : {}),
    ...(eventRequestId ? { eventRequestId } : {}),
    ...(grievanceId ? { grievanceId } : {}),
    read: false,
  });
  await ctx.scheduler.runAfter(0, internal.push.send, {
    to,
    title,
    body: lead,
    url,
  });
};

export const requestUrl = (
  to: string,
  request: Pick<Doc<"requests">, "_id" | "requesterEmail">,
  opts?: { thread?: boolean }
): string => {
  const tab = to === request.requesterEmail ? "mine" : "review";
  let url = `/?tab=${tab}`;
  if (opts?.thread) url += `&focus=${request._id}&thread=1`;
  return url;
};

export const involvedApproverEmails = (
  request: Doc<"requests">,
  approvers: Approvers,
  statuses: ApprovalStatus[]
): string[] => {
  const steps: [Step, ApprovalStatus | undefined, string | undefined][] = [
    ["hod", request.approvedByHOD, approvers.hodEmail],
    ["budgetManager", request.approvedByBudgetManager, approvers.budgetManagerEmail],
    ["director", request.approvedByDirector, approvers.directorEmail],
    ["financeHead", request.approvedByFinanceHead, approvers.financeHeadEmail],
  ];
  const emails: string[] = [];
  for (const [step, status, email] of steps) {
    if (status === undefined) continue;
    if (step === "hod" && request.department === approvers.financeDepartment) continue;
    if (email && statuses.includes(status)) emails.push(email);
  }
  return [...new Set(emails)].filter((e) => e !== request.requesterEmail);
};

export const nextApproverWithYear = (
  request: Doc<"requests">,
  approvers: Approvers,
  fallback?: Approvers
): { email: string; year: number } | undefined => {
  const step = currentStep(request);
  if (step === null) return undefined;
  const primary = approverEmailFor(step, approvers);
  if (primary) return { email: primary, year: requestStaffYear(request) };
  const secondary = fallback ? approverEmailFor(step, fallback) : undefined;
  if (secondary) return { email: secondary, year: currentStaffYear() };
  return undefined;
};

export const nextApproverEmail = (
  request: Doc<"requests">,
  approvers: Approvers,
  fallback?: Approvers
): string | undefined => nextApproverWithYear(request, approvers, fallback)?.email;

export async function actionOwnerEmail(
  ctx: QueryCtx | MutationCtx,
  request: Doc<"requests">
): Promise<string | undefined> {
  const year = currentStaffYear();
  const reqYear = requestStaffYear(request);
  const approvers = await getApprovers(ctx, reqYear, request.department);
  const currentApprovers =
    reqYear === year
      ? approvers
      : await getApprovers(ctx, year, request.department);

  if (currentStep(request) !== null) {
    return nextApproverEmail(request, approvers, currentApprovers);
  }
  if (requestDeclined(request) || !requestFullyApproved(request)) return undefined;
  if (!request.receipt) return request.requesterEmail;
  if (request.paid === false) {
    const finance = await financeApprovers(ctx, reqYear);
    const financeNow = reqYear === year ? finance : await financeApprovers(ctx, year);
    return finance.financeHeadEmail ?? financeNow.financeHeadEmail;
  }
  return undefined;
}

const notifyNextActor = async (
  ctx: MutationCtx,
  request: Doc<"requests">,
  approvers: Approvers,
  fallback?: Approvers,
  actor?: string
) => {
  const step = currentStep(request);
  if (step !== null) {
    const next = nextApproverWithYear(request, approvers, fallback);
    const recipients = next
      ? await withDelegatesForYear(ctx, next.year, next.email)
      : [];
    for (const to of recipients) {
      await notify(ctx, {
        to,
        actor,
        subject: `A reimbursement request of $${formatAmount(request.amount)} needs your ${STEP_LABELS[step]} approval`,
        pushTitle: "Approval needed",
        body: `The request below is waiting on your approval in The SHED.\n\n${requestSummary(request)}`,
        url: requestUrl(to, request),
        requestId: request._id,
      });
    }
  } else if (requestFullyApproved(request)) {
    await notify(ctx, {
      to: request.requesterEmail,
      actor,
      subject: `Your reimbursement request of $${formatAmount(request.amount)} has been approved`,
      pushTitle: "Request approved",
      body: `Your request has been fully approved. Open it in The SHED and tap Add receipt so Finance can pay you.\n\n${requestSummary(request)}`,
      url: requestUrl(request.requesterEmail, request),
      requestId: request._id,
    });
    for (const email of involvedApproverEmails(request, approvers, [APPROVED])) {
      await notify(ctx, {
        to: email,
        actor,
        subject: `The $${formatAmount(request.amount)} request by ${request.requesterEmail} is fully approved`,
        pushTitle: "Request approved",
        body: `Every step has approved this request; the requester has been asked for their receipt.\n\n${requestSummary(request)}`,
        url: requestUrl(email, request),
        requestId: request._id,
      });
    }
  }
};

const MAX_REQUEST_AMOUNT = 1_000_000;

async function startingApprovals(
  ctx: QueryCtx | MutationCtx,
  opts: {
    email: string;
    roles: string[];
    year: number;
    department: string;
    division: string;
    amount: number;
  }
) {
  const { email, roles, year, department, amount } = opts;
  const approvers = await getApprovers(ctx, year, department);
  const yearSettings = await getYearSettings(ctx, year);
  const needsDirector = amount >= directorThresholdOr(yearSettings?.directorApprovalThreshold);

  let approvedByHOD: ApprovalStatus = PENDING;
  let approvedByBudgetManager: ApprovalStatus = PENDING;
  let approvedByDirector: ApprovalStatus | undefined = needsDirector ? PENDING : undefined;
  let approvedByFinanceHead: ApprovalStatus = PENDING;

  if (department === approvers.financeDepartment) approvedByHOD = APPROVED;
  const divisionDoc = await getDivision(ctx, year, opts.division);
  if (
    approvers.hodEmail === email ||
    roles.includes(DIRECTOR) ||
    divisionDoc?.headEmail === email
  ) {
    approvedByHOD = APPROVED;
  }
  if (approvers.budgetManagerEmail === email) approvedByBudgetManager = APPROVED;
  if (needsDirector && (roles.includes(DIRECTOR) || approvers.directorEmail === email)) {
    approvedByDirector = APPROVED;
  }
  if (approvers.financeHeadEmail === email) {
    approvedByHOD = APPROVED;
    approvedByBudgetManager = APPROVED;
    approvedByFinanceHead = APPROVED;
  }
  return { approvers, approvedByHOD, approvedByBudgetManager, approvedByDirector, approvedByFinanceHead };
}

export const approvalPreview = query({
  args: { department: v.string(), amount: v.number() },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const department = args.department.trim();
    const departmentDoc = department ? await getDepartment(ctx, caller.year, department) : null;
    if (!departmentDoc) return null;
    const start = await startingApprovals(ctx, {
      email: caller.email,
      roles: rolesOf(caller.profile),
      year: caller.year,
      department,
      division: departmentDoc.division,
      amount: Number.isFinite(args.amount) && args.amount > 0 ? args.amount : 0,
    });
    const steps: [Step, ApprovalStatus | undefined, string | undefined][] = [
      ["hod", start.approvedByHOD, start.approvers.hodEmail],
      ["budgetManager", start.approvedByBudgetManager, start.approvers.budgetManagerEmail],
      ["director", start.approvedByDirector, start.approvers.directorEmail],
      ["financeHead", start.approvedByFinanceHead, start.approvers.financeHeadEmail],
    ];
    return await Promise.all(
      steps
        .filter(([, status]) => status !== undefined)
        .map(async ([step, status, officeholder]) => ({
          step,
          label: STEP_LABELS[step],
          name: officeholder ? await resolveName(ctx, officeholder, caller.year) : null,
          skipped: status === APPROVED,
        }))
    );
  },
});

export const submit = mutation({
  args: {
    description: v.string(),
    amount: v.number(),
    department: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { email, year, profile } = await requireProfile(ctx);
    if (!Number.isFinite(args.amount) || !(args.amount > 0)) {
      throw new ConvexError("Enter an amount above $0.");
    }
    if (args.amount > MAX_REQUEST_AMOUNT) {
      throw new ConvexError(
        `Amounts above $${formatAmount(MAX_REQUEST_AMOUNT)} can't be submitted here. Talk to Finance directly.`
      );
    }
    if (args.description.trim() === "") {
      throw new ConvexError("Say what the request is for.");
    }

    const roles = rolesOf(profile);
    const assignments = assignmentsOf(profile);

    let department = args.department?.trim();
    if (!department) {
      department =
        assignments.find((a) => a.role === HEAD_OF_DEPARTMENT && a.department)
          ?.department ?? assignments.find((a) => a.department)?.department;
    }
    if (!department) {
      const headedDivision = assignments.find(
        (a) => a.role === HEAD_OF_DIVISION && a.division
      )?.division;
      if (headedDivision) {
        const yearDepartments = await ctx.db
          .query("departments")
          .withIndex("by_year_and_name", (q) => q.eq("year", year))
          .take(200);
        department = yearDepartments.find(
          (d) => d.division === headedDivision
        )?.name;
      }
    }
    if (!department) {
      throw new ConvexError("Pick a department for this request.");
    }
    const departmentDoc = await getDepartment(ctx, year, department);
    if (!departmentDoc) {
      throw new ConvexError(`Department "${department}" doesn't exist in ${year}.`);
    }

    const {
      approvers,
      approvedByHOD,
      approvedByBudgetManager,
      approvedByDirector,
      approvedByFinanceHead,
    } = await startingApprovals(ctx, {
      email,
      roles,
      year,
      department,
      division: departmentDoc.division,
      amount: args.amount,
    });

    const missing: string[] = [];
    if (approvedByHOD === PENDING && !approvers.hodEmail) {
      missing.push(`Head for the ${department} department`);
    }
    if (approvedByBudgetManager === PENDING && !approvers.budgetManagerEmail) {
      missing.push("Budget Manager");
    }
    if (approvedByDirector === PENDING && !approvers.directorEmail) {
      missing.push("Director");
    }
    if (approvedByFinanceHead === PENDING && !approvers.financeHeadEmail) {
      missing.push(`Head for the ${approvers.financeDepartment} department`);
    }
    if (missing.length > 0) {
      throw new ConvexError(
        `This request can't be submitted yet. ${year} has no ${missing.join(
          ", no "
        )}. Ask an admin to complete the organisation setup.`
      );
    }

    const id = await ctx.db.insert("requests", {
      requesterEmail: email,
      department,
      description: args.description.trim(),
      amount: args.amount,
      approvedByHOD,
      approvedByBudgetManager,
      approvedByDirector,
      approvedByFinanceHead,
    });

    await logEvent(ctx, id, email, "submitted");
    const autoApproved: [Step, ApprovalStatus | undefined][] = [
      ["hod", approvedByHOD],
      ["budgetManager", approvedByBudgetManager],
      ["director", approvedByDirector],
      ["financeHead", approvedByFinanceHead],
    ];
    for (const [step, status] of autoApproved) {
      if (status === APPROVED) {
        await logEvent(ctx, id, email, AUTO_APPROVED, step);
      }
    }

    const request = await ctx.db.get("requests", id);
    if (request) {
      await notify(ctx, {
        to: email,
        actor: email,
        subject: `Your reimbursement request of $${formatAmount(request.amount)} has been submitted`,
        pushTitle: "Request submitted",
        body: `Your request has been submitted and sent for approval. You'll be emailed once it's fully approved.\n\n${requestSummary(request)}`,
        url: requestUrl(request.requesterEmail, request),
        requestId: request._id,
      });
      await notifyNextActor(ctx, request, approvers, undefined, email);
    }
    return id;
  },
});

export const requesterRequestsInYear = (ctx: Ctx, email: string, y: number) =>
  ctx.db
    .query("requests")
    .withIndex("by_requester", (q) =>
      q
        .eq("requesterEmail", email)
        .gte("_creationTime", staffYearStartMs(y))
        .lt("_creationTime", staffYearStartMs(y + 1))
    );

export const yearRequests = async (ctx: QueryCtx | MutationCtx, year: number) =>
  await ctx.db
    .query("requests")
    .withIndex("by_creation_time", (q) =>
      q
        .gte("_creationTime", staffYearStartMs(year))
        .lt("_creationTime", staffYearStartMs(year + 1))
    )
    .order("desc")
    .take(LIVE_REQUESTS_PER_YEAR_LIMIT);

// Paid requests are most of a staff year, and none of them is waiting on anyone, so
// readers that only want open work read the unpaid ones (no receipt yet, or awaiting
// payment) by index instead of the whole year.
const unpaidYearRequests = async (ctx: QueryCtx | MutationCtx, year: number) => {
  const unpaid = async (paid: false | undefined) =>
    await ctx.db
      .query("requests")
      .withIndex("by_paid", (q) =>
        q
          .eq("paid", paid)
          .gte("_creationTime", staffYearStartMs(year))
          .lt("_creationTime", staffYearStartMs(year + 1))
      )
      .order("desc")
      .take(LIVE_REQUESTS_PER_YEAR_LIMIT);
  const [noReceipt, awaitingPayment] = await Promise.all([unpaid(undefined), unpaid(false)]);
  return [...noReceipt, ...awaitingPayment]
    .sort((a, b) => b._creationTime - a._creationTime)
    .slice(0, LIVE_REQUESTS_PER_YEAR_LIMIT);
};

const carriedOverRequests = async (ctx: QueryCtx | MutationCtx, year: number) =>
  (await unpaidYearRequests(ctx, year - 1)).filter((r) => !requestCompleted(r));

/** This staff year's requests, newest first, then last year's still-open ones. */
export const openRequestsAcrossYears = async (
  ctx: QueryCtx | MutationCtx,
  year: number
) => [...(await yearRequests(ctx, year)), ...(await carriedOverRequests(ctx, year))];

/** Whether {@link openRequestsAcrossYears} lists this request, without reading the list. */
export const isOpenAcrossYears = (request: Doc<"requests">, year: number) => {
  const madeAt = request._creationTime;
  if (madeAt < staffYearStartMs(year - 1) || madeAt >= staffYearStartMs(year + 1)) return false;
  return madeAt >= staffYearStartMs(year) || !requestCompleted(request);
};

/**
 * {@link openRequestsAcrossYears} without this year's paid requests: everything a
 * review queue, the Reviewed list or a reminder can still act on.
 */
export const unpaidRequestsAcrossYears = async (
  ctx: QueryCtx | MutationCtx,
  year: number
) => [...(await unpaidYearRequests(ctx, year)), ...(await carriedOverRequests(ctx, year))];

export const makeApproverResolver = (ctx: Ctx) => {
  const yearApprovers = memoAsync((year: number) => approverYear(ctx, year));
  return memoAsync(async (year: number, department: string) =>
    approversIn(ctx, year, department, await yearApprovers(year))
  );
};

const makeActAsResolver = (ctx: Ctx, email: string) =>
  memoAsync((year: number) => actAsEmails(ctx, year, email));

const receiptSummary = (request: Doc<"requests">): Doc<"requests">["receipt"] =>
  request.receipt
    ? { totalAmount: request.receipt.totalAmount, recipients: [] }
    : undefined;

async function canViewReceiptDetails(
  ctx: QueryCtx,
  caller: CallerContext,
  request: Doc<"requests">
): Promise<boolean> {
  if (!request.receipt) return true;
  if (request.requesterEmail === caller.email) return true;
  if (await inFinanceTeam(ctx, caller)) return true;

  const reqYear = requestStaffYear(request);
  const requestYearFinance = await financeApprovers(ctx, reqYear);
  const actAsRequest = await actAsEmails(ctx, reqYear, caller.email);
  if (
    requestYearFinance.financeHeadEmail !== undefined &&
    actAsRequest.has(requestYearFinance.financeHeadEmail)
  ) {
    return true;
  }
  if (reqYear === caller.year) return false;

  const currentFinance = await financeApprovers(ctx, caller.year);
  const actAsCurrent = await actAsEmails(ctx, caller.year, caller.email);
  return (
    currentFinance.financeHeadEmail !== undefined &&
    actAsCurrent.has(currentFinance.financeHeadEmail)
  );
}

const CHAIN_STATUSES = [PENDING, APPROVED, DECLINED];

type VisibilityLookups = {
  inFinance: () => Promise<boolean>;
  approversFor: (year: number, department: string) => Promise<Approvers>;
  actAsIn: (year: number) => Promise<Set<string>>;
};

async function seesRequestWith(
  ctx: QueryCtx,
  caller: CallerContext,
  request: Doc<"requests">,
  lookups: VisibilityLookups
): Promise<boolean> {
  if (request.requesterEmail === caller.email) return true;
  if (await lookups.inFinance()) return true;
  for (const year of new Set([requestStaffYear(request), caller.year])) {
    const approvers = await lookups.approversFor(year, request.department);
    const chain = involvedApproverEmails(request, approvers, CHAIN_STATUSES);
    if (chain.length === 0) continue;
    const actAs = await lookups.actAsIn(year);
    if (chain.some((email) => actAs.has(email))) return true;
  }
  const events = await recentRequestEvents(ctx, request._id);
  return events.some((event) => event.actorEmail === caller.email);
}

export async function canSeeRequest(
  ctx: QueryCtx,
  caller: CallerContext,
  request: Doc<"requests">
): Promise<boolean> {
  return await seesRequestWith(ctx, caller, request, {
    inFinance: () => inFinanceTeam(ctx, caller),
    approversFor: (year, department) => getApprovers(ctx, year, department),
    actAsIn: (year) => actAsEmails(ctx, year, caller.email),
  });
}

/**
 * {@link canSeeRequest} for checking many requests in one query: the Finance team,
 * each department's approvers and the caller's delegations are read once, not per request.
 */
export const makeRequestVisibility = (ctx: QueryCtx, caller: CallerContext) => {
  const lookups: VisibilityLookups = {
    inFinance: memoAsync(() => inFinanceTeam(ctx, caller)),
    approversFor: makeApproverResolver(ctx),
    actAsIn: makeActAsResolver(ctx, caller.email),
  };
  return (request: Doc<"requests">) => seesRequestWith(ctx, caller, request, lookups);
};

export async function viewsRequest(
  ctx: QueryCtx,
  caller: CallerContext,
  request: Doc<"requests">,
  lens: Lens
): Promise<boolean> {
  const teams = await teamsFor(ctx, caller.year);
  return (
    (await seesThrough(lens, () => false, (p) => personaSeesRequest(p, request, teams))) ||
    (await canSeeRequest(ctx, caller, request))
  );
}

async function seesReceiptDetails(
  ctx: QueryCtx,
  caller: CallerContext,
  request: Doc<"requests">,
  lens: Lens
): Promise<boolean> {
  const teams = await teamsFor(ctx, caller.year);
  return (
    (await seesThrough(lens, () => false, (p) => personaInDepartment(p, teams.finance, teams))) ||
    (await canViewReceiptDetails(ctx, caller, request))
  );
}

async function requestForCaller(
  ctx: QueryCtx,
  caller: CallerContext,
  request: Doc<"requests">,
  lens: Lens
): Promise<Doc<"requests">> {
  if (await seesReceiptDetails(ctx, caller, request, lens)) return request;
  return { ...request, receipt: receiptSummary(request) };
}

const inFinanceTeam = async (ctx: QueryCtx, caller: CallerContext) =>
  isMemberOfDepartment(caller.profile, (await teamsFor(ctx, caller.profile.year)).finance);

export const seesAllRequests = async (ctx: QueryCtx, caller: CallerContext) => {
  const teams = await teamsFor(ctx, caller.year);
  return await seesThrough(
    await lensFor(ctx, caller),
    () => inFinanceTeam(ctx, caller),
    (p) => personaInDepartment(p, teams.finance, teams)
  );
};

const MINE_PER_YEAR_LIMIT = 200;

const requesterYearPage = (ctx: Ctx, email: string, y: number) =>
  requesterRequestsInYear(ctx, email, y).order("desc").take(MINE_PER_YEAR_LIMIT);

const carriedIntoMine = (request: Doc<"requests">, year: number): boolean =>
  requestStaffYear(request) === year - 1 && !requestCompleted(request);

export const mineTabRequests = async (
  ctx: Ctx,
  email: string,
  year: number
): Promise<Doc<"requests">[]> => {
  const current = await requesterYearPage(ctx, email, year);
  const carriedOver = (await requesterYearPage(ctx, email, year - 1)).filter((r) =>
    carriedIntoMine(r, year)
  );
  return [...current, ...carriedOver];
};

const requesterRequestsBefore = (ctx: QueryCtx, email: string, year: number) =>
  ctx.db
    .query("requests")
    .withIndex("by_requester", (q) =>
      q.eq("requesterEmail", email).lt("_creationTime", staffYearStartMs(year))
    )
    .order("desc");

// The newest earlier request nearly always answers it (one that isn't still
// open from last year is on Past): reading all of them (up to 201) to say yes
// cost every staff member opening Reimbursements a few KB a run, and reran it
// whenever one changed. Only when the newest is carried into Mine does it read
// the rest. Both reads have a limit, so neither streams an unbounded range.
const hasPastRequests = async (ctx: QueryCtx, email: string, year: number) => {
  const [newest] = await requesterRequestsBefore(ctx, email, year).take(1);
  if (!newest) return false;
  if (!carriedIntoMine(newest, year)) return true;
  const rest = await requesterRequestsBefore(ctx, email, year).take(MINE_PER_YEAR_LIMIT + 1);
  return rest.some((request, at) => at >= MINE_PER_YEAR_LIMIT || !carriedIntoMine(request, year));
};

const carriedIdsOnMine = async (ctx: QueryCtx, email: string, year: number) =>
  new Set(
    (await requesterYearPage(ctx, email, year - 1))
      .filter((request) => carriedIntoMine(request, year))
      .map((request) => request._id)
  );

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const rows = await mineTabRequests(ctx, caller.email, caller.year);
    return rows.sort((a, b) => b._creationTime - a._creationTime);
  },
});

export const requestYears = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const hasPast = await hasPastRequests(ctx, caller.email, caller.year);
    // A role being previewed has no review history of its own.
    if ((await lensFor(ctx, caller)).kind === "as") return { reviewedBefore: false, hasPast };
    for (let y = (await yearsNow(ctx)).staffYear; y >= EARLIEST_REQUEST_YEAR; y--) {
      if (await reviewedSomeIn(ctx, caller.email, y)) return { reviewedBefore: true, hasPast };
    }
    return { reviewedBefore: false, hasPast };
  },
});

const REVIEWED_YEAR_PROBE_REQUESTS = 50;

const reviewEventsFor = (ctx: QueryCtx, email: string, year: number) =>
  ctx.db
    .query("requestEvents")
    .withIndex("by_actor", (q) =>
      q
        .eq("actorEmail", email)
        .gte("_creationTime", staffYearStartMs(year))
        .lt("_creationTime", staffYearStartMs(year + 2))
    );

const reviewedRequestOf = (
  request: Doc<"requests"> | null,
  email: string,
  year: number
): request is Doc<"requests"> =>
  request !== null && request.requesterEmail !== email && requestStaffYear(request) === year;

const reviewedSomeIn = async (ctx: QueryCtx, email: string, year: number): Promise<boolean> => {
  const looked = new Set<Id<"requests">>();
  for await (const event of reviewEventsFor(ctx, email, year)) {
    if (!isApprovalAction(event.action) || looked.has(event.requestId)) continue;
    if (looked.size >= REVIEWED_YEAR_PROBE_REQUESTS) return false;
    looked.add(event.requestId);
    if (reviewedRequestOf(await ctx.db.get("requests", event.requestId), email, year)) return true;
  }
  return false;
};

export const earlierMine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const result = await requesterRequestsBefore(ctx, caller.email, caller.year).paginate(
      paginationOpts
    );
    const onMine = result.page.some((request) => carriedIntoMine(request, caller.year))
      ? await carriedIdsOnMine(ctx, caller.email, caller.year)
      : new Set<Id<"requests">>();
    return { ...result, page: result.page.filter((request) => !onMine.has(request._id)) };
  },
});

export const earlierAll = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const caller = await optionalProfile(ctx);
    if (!caller || !(await seesAllRequests(ctx, caller))) return null;
    return await ctx.db
      .query("requests")
      .withIndex("by_creation_time", (q) =>
        q.lt("_creationTime", staffYearStartMs(caller.year))
      )
      .order("desc")
      .paginate(paginationOpts);
  },
});

export const reviewedHistory = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const lens = await lensFor(ctx, caller);
    const result = await ctx.db
      .query("requestEvents")
      .withIndex("by_actor", (q) => q.eq("actorEmail", caller.email))
      .order("desc")
      .paginate(paginationOpts);
    const seen = new Set<Id<"requests">>();
    const page: (Doc<"requests"> & { reviewedAt: number })[] = [];
    for (const event of result.page) {
      if (!isApprovalAction(event.action) || seen.has(event.requestId)) continue;
      seen.add(event.requestId);
      const request = await ctx.db.get("requests", event.requestId);
      if (request === null || request.requesterEmail === caller.email) continue;
      page.push({
        ...(await requestForCaller(ctx, caller, request, lens)),
        reviewedAt: event._creationTime,
      });
    }
    return { ...result, page };
  },
});

export const lastMovementAt = async (ctx: Ctx, request: Doc<"requests">): Promise<number> => {
  const latest = await ctx.db
    .query("requestEvents")
    .withIndex("by_request", (q) => q.eq("requestId", request._id))
    .order("desc")
    .first();
  return Math.max(request._creationTime, latest?._creationTime ?? 0);
};

export type ReviewRow = Doc<"requests"> & {
  waitingSince: number;
  canAct: boolean;
  waiting: boolean;
};

export type ReviewQueues = {
  hod: ReviewRow[];
  budgetManager: ReviewRow[];
  director: ReviewRow[];
  financeHead: ReviewRow[];
  readyToPay: ReviewRow[];
};

const oldestFirst = (rows: ReviewRow[]) => rows.sort((a, b) => a.waitingSince - b.waitingSince);

export async function mayReviewReimbursements(
  ctx: Ctx,
  email: string,
  year: number
): Promise<boolean> {
  for (const y of [year, year - 1]) {
    if ((await departmentsHeadedBy(ctx, y, email)).length > 0) return true;
    const settings = await getYearSettings(ctx, y);
    if (settings?.budgetManagerEmail === email || settings?.directorEmail === email) {
      return true;
    }
    const profile = await getProfile(ctx, email, y);
    if (profile && rolesOf(profile).includes(DIRECTOR)) return true;
    if ((await delegatorsForYear(ctx, y, email)).length > 0) return true;
  }
  return false;
}

/**
 * `waitingSince: false` is for callers that only count rows or collect their ids:
 * it skips the latest-event lookup each row needs for its waiting time and order,
 * and leaves waitingSince at the request's creation time.
 */
export async function reviewQueues(
  ctx: Ctx,
  caller: CallerContext,
  open: Doc<"requests">[],
  lens: Lens,
  { waitingSince = true }: { waitingSince?: boolean } = {}
): Promise<ReviewQueues> {
  const { email, year } = caller;
  const approversFor = makeApproverResolver(ctx);
  const callerRolesIn = memoAsync(async (y: number): Promise<string[]> => {
    const profileForYear = await getProfile(ctx, email, y);
    return profileForYear ? rolesOf(profileForYear) : [];
  });
  const actAsIn = makeActAsResolver(ctx, email);
  const teams = await teamsFor(ctx, year);

  const queues: Record<Step, ReviewRow[]> = {
    hod: [],
    budgetManager: [],
    director: [],
    financeHead: [],
  };
  const readyToPay: ReviewRow[] = [];
  const row = async (request: Doc<"requests">, canAct: boolean): Promise<ReviewRow> => ({
    ...request,
    waitingSince: waitingSince ? await lastMovementAt(ctx, request) : request._creationTime,
    canAct,
    waiting: lens.kind === "as" || canAct,
  });

  for (const request of open) {
    const reqYear = requestStaffYear(request);
    const requestYearApprovers = await approversFor(reqYear, request.department);
    const thisYear =
      reqYear === year
        ? requestYearApprovers
        : await approversFor(year, request.department);
    const actAsRequestYear = await actAsIn(reqYear);
    const actAsThisYear =
      reqYear === year ? actAsRequestYear : await actAsIn(year);
    const matches = (pick: (a: Approvers) => string | undefined) => {
      const reqApprover = pick(requestYearApprovers);
      const nowApprover = pick(thisYear);
      return (
        (reqApprover !== undefined && actAsRequestYear.has(reqApprover)) ||
        (nowApprover !== undefined && actAsThisYear.has(nowApprover))
      );
    };

    if (request.receipt !== undefined && request.paid === false) {
      const pays = matches((a) => a.financeHeadEmail);
      if (await seesThrough(lens, () => pays, (p) => personaHeads(p, teams.finance))) {
        readyToPay.push(await row(request, pays));
      }
    }

    if (request.requesterEmail === email || requestCompleted(request)) continue;
    const step = currentStep(request);
    if (step === null) continue;
    const canAct =
      step === "director"
        ? (await callerRolesIn(reqYear)).includes(DIRECTOR) ||
          (await callerRolesIn(year)).includes(DIRECTOR) ||
          matches((a) => a.directorEmail)
        : matches((a) => approverEmailFor(step, a));
    if (
      await seesThrough(
        lens,
        () => canAct,
        (p) => personaHoldsStep(p, step, request.department, teams)
      )
    ) {
      queues[step].push(await row(request, canAct));
    }
  }

  return {
    hod: oldestFirst(queues.hod),
    budgetManager: oldestFirst(queues.budgetManager),
    director: oldestFirst(queues.director),
    financeHead: oldestFirst(queues.financeHead),
    readyToPay: oldestFirst(readyToPay),
  };
}

export const toReview = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    return await reviewQueues(
      ctx,
      caller,
      await unpaidRequestsAcrossYears(ctx, caller.year),
      await lensFor(ctx, caller)
    );
  },
});


export const reviewed = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const lens = await lensFor(ctx, caller);
    if (lens.kind === "as") return [];
    const open = await unpaidRequestsAcrossYears(ctx, caller.year);
    const queues = await reviewQueues(ctx, caller, open, lens, { waitingSince: false });
    const seen = new Set<Id<"requests">>(
      Object.values(queues).flatMap((rows) => rows.filter((r) => r.canAct).map((r) => r._id))
    );
    const reviewedIds: Id<"requests">[] = [];
    for await (const event of approvalEventsBy(ctx, caller.email)) {
      if (seen.has(event.requestId)) continue;
      seen.add(event.requestId);
      reviewedIds.push(event.requestId);
      if (reviewedIds.length >= REVIEWED_LIMIT) break;
    }

    const approversFor = makeApproverResolver(ctx);
    const actAsIn = makeActAsResolver(ctx, caller.email);
    const receiptWaitingIds: Id<"requests">[] = [];
    for (const request of open) {
      if (receiptWaitingIds.length >= REVIEWED_LIMIT) break;
      if (seen.has(request._id)) continue;
      if (request.requesterEmail === caller.email) continue;
      if (!requestFullyApproved(request) || request.receipt) continue;
      const reqYear = requestStaffYear(request);
      const approvers = await approversFor(reqYear, request.department);
      const actAs = await actAsIn(reqYear);
      const approvedApprovers = involvedApproverEmails(request, approvers, [APPROVED]);
      if (!approvedApprovers.some((email) => actAs.has(email))) continue;
      seen.add(request._id);
      receiptWaitingIds.push(request._id);
    }
    const reviewedAndReceiptWaitingIds = [
      ...reviewedIds.slice(0, Math.max(0, REVIEWED_LIMIT - receiptWaitingIds.length)),
      ...receiptWaitingIds,
    ];

    const docs = await Promise.all(
      reviewedAndReceiptWaitingIds.map((id) => ctx.db.get("requests", id))
    );
    return await Promise.all(
      docs
        .filter((r): r is Doc<"requests"> => r !== null)
        .map((request) => requestForCaller(ctx, caller, request, lens))
    );
  },
});

export const allRequests = query({
  args: {},
  handler: async (ctx) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    if (!(await seesAllRequests(ctx, caller))) {
      throw new ConvexError("Only Finance staff can view all requests.");
    }
    return await openRequestsAcrossYears(ctx, caller.year);
  },
});

export const requestsForExport = query({
  args: { years: v.array(v.number()) },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    if (!(await seesAllRequests(ctx, caller))) {
      throw new ConvexError("Only Finance staff can export requests.");
    }
    const years = [...new Set(args.years)]
      .filter((y) => y >= EARLIEST_REQUEST_YEAR && y <= caller.year)
      .sort((a, b) => b - a);
    const rows: Doc<"requests">[] = [];
    for (const year of years) {
      const yearRows = await ctx.db
        .query("requests")
        .withIndex("by_creation_time", (q) =>
          q
            .gte("_creationTime", staffYearStartMs(year))
            .lt("_creationTime", staffYearStartMs(year + 1))
        )
        .order("desc")
        .collect();
      rows.push(...yearRows);
    }
    return rows;
  },
});

async function authorizeStep(
  ctx: MutationCtx,
  caller: CallerContext,
  requestId: Id<"requests">,
  step: Step
): Promise<{
  request: Doc<"requests">;
  approvers: Approvers;
  currentApprovers: Approvers;
}> {
  const request = await ctx.db.get("requests", requestId);
  const reqYear = request ? requestStaffYear(request) : null;
  if (
    !request ||
    (reqYear !== caller.year && reqYear !== caller.year - 1)
  ) {
    throw new ConvexError("We couldn't find that request. It may have been removed.");
  }
  if (requestDeclined(request)) {
    throw new ConvexError("This request has been declined and is closed.");
  }
  if (request.requesterEmail === caller.email) {
    throw new ConvexError("You can't review your own request.");
  }
  const approvers = await getApprovers(ctx, reqYear, request.department);
  const currentApprovers =
    reqYear === caller.year
      ? approvers
      : await getApprovers(ctx, caller.year, request.department);
  const actAsRequest = await actAsEmails(ctx, reqYear, caller.email);
  const actAsCurrent =
    reqYear === caller.year
      ? actAsRequest
      : await actAsEmails(ctx, caller.year, caller.email);
  const matches = (pick: (a: Approvers) => string | undefined) => {
    const reqApprover = pick(approvers);
    const nowApprover = pick(currentApprovers);
    return (
      (reqApprover !== undefined && actAsRequest.has(reqApprover)) ||
      (nowApprover !== undefined && actAsCurrent.has(nowApprover))
    );
  };
  const requestYearProfile =
    reqYear === caller.year
      ? caller.profile
      : await getProfile(ctx, caller.email, reqYear);
  const isDirector =
    rolesOf(caller.profile).includes(DIRECTOR) ||
    (requestYearProfile !== null &&
      rolesOf(requestYearProfile).includes(DIRECTOR)) ||
    matches((a) => a.directorEmail);

  const stepChecks: Record<Step, { allowed: boolean; ready: boolean }> = {
    hod: {
      allowed: matches((a) => a.hodEmail),
      ready: request.approvedByHOD === PENDING,
    },
    budgetManager: {
      allowed: matches((a) => a.budgetManagerEmail),
      ready:
        request.approvedByHOD === APPROVED &&
        request.approvedByBudgetManager === PENDING,
    },
    director: {
      allowed: isDirector,
      ready:
        request.approvedByHOD === APPROVED &&
        request.approvedByBudgetManager === APPROVED &&
        request.approvedByDirector === PENDING,
    },
    financeHead: {
      allowed: matches((a) => a.financeHeadEmail),
      ready:
        request.approvedByHOD === APPROVED &&
        request.approvedByBudgetManager === APPROVED &&
        (request.approvedByDirector === undefined ||
          request.approvedByDirector === APPROVED) &&
        request.approvedByFinanceHead === PENDING,
    },
  };

  const check = stepChecks[step];
  if (!check.allowed) {
    throw new ConvexError("This step is waiting on someone else, so you can't approve it.");
  }
  if (!check.ready) {
    throw new ConvexError("This request isn't waiting on that step.");
  }
  return { request, approvers, currentApprovers };
}

export const approve = mutation({
  args: { requestId: v.id("requests"), step: stepValidator },
  handler: async (ctx, args) => {
    const caller = await requireProfile(ctx);
    const { request, approvers, currentApprovers } = await authorizeStep(
      ctx,
      caller,
      args.requestId,
      args.step
    );

    const updated = { ...request, [STEP_FIELDS[args.step]]: APPROVED };
    await ctx.db.patch("requests", args.requestId, {
      [STEP_FIELDS[args.step]]: APPROVED,
      ...(requestFullyApproved(updated) ? { approvedTime: Date.now() } : {}),
    });
    await logEvent(ctx, args.requestId, caller.email, "approved", args.step);
    await notifyNextActor(ctx, updated, approvers, currentApprovers, caller.email);
    return null;
  },
});

export const decline = mutation({
  args: {
    requestId: v.id("requests"),
    step: stepValidator,
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const caller = await requireProfile(ctx);
    const reason = args.reason.trim();
    if (!reason) {
      throw new ConvexError("Give a reason for declining. The requester will be told it.");
    }
    const { request, approvers } = await authorizeStep(
      ctx,
      caller,
      args.requestId,
      args.step
    );
    await ctx.db.patch("requests", args.requestId, {
      [STEP_FIELDS[args.step]]: DECLINED,
      declineReason: reason,
      declinedTime: Date.now(),
    });
    await logEvent(ctx, args.requestId, caller.email, "declined", args.step, reason);
    const declinerName = await displayName(ctx, caller.email, requestStaffYear(request));
    await notify(ctx, {
      to: request.requesterEmail,
      actor: caller.email,
      subject: `Your reimbursement request of $${formatAmount(request.amount)} has been declined`,
      pushTitle: "Request declined",
      body: `Your request was declined at the ${STEP_LABELS[args.step]} step by ${declinerName}.\nReason: ${reason}\n\n${requestSummary(request)}`,
      url: requestUrl(request.requesterEmail, request),
      requestId: request._id,
    });
    for (const email of involvedApproverEmails(request, approvers, [APPROVED])) {
      if (email === caller.email) continue;
      await notify(ctx, {
        to: email,
        actor: caller.email,
        subject: `The $${formatAmount(request.amount)} request by ${request.requesterEmail} was declined`,
        pushTitle: "Request declined",
        body: `Declined at the ${STEP_LABELS[args.step]} step by ${declinerName}.\nReason: ${reason}\n\n${requestSummary(request)}`,
        url: requestUrl(email, request),
        requestId: request._id,
      });
    }
    return null;
  },
});

export const purgeDeletedRequestData = internalMutation({
  args: { requestId: v.id("requests") },
  returns: v.boolean(),
  handler: async (ctx, { requestId }) => {
    const batch = REQUEST_CLEANUP_BATCH_SIZE;
    let full = false;

    const events = await ctx.db
      .query("requestEvents")
      .withIndex("by_request", (q) => q.eq("requestId", requestId))
      .take(batch);
    for (const event of events) await ctx.db.delete("requestEvents", event._id);
    full ||= events.length === batch;

    const nudges = await ctx.db
      .query("requestNudges")
      .withIndex("by_request", (q) => q.eq("requestId", requestId))
      .take(batch);
    for (const nudge of nudges) await ctx.db.delete("requestNudges", nudge._id);
    full ||= nudges.length === batch;

    const comments = await ctx.db
      .query("requestComments")
      .withIndex("by_request", (q) => q.eq("requestId", requestId))
      .take(batch);
    let reactionBudget = batch;
    for (const comment of comments) {
      const reactions = await ctx.db
        .query("commentReactions")
        .withIndex("by_comment_user_emoji", (q) => q.eq("commentId", comment._id))
        .take(reactionBudget);
      for (const reaction of reactions) {
        await ctx.db.delete("commentReactions", reaction._id);
      }
      reactionBudget -= reactions.length;
      if (reactionBudget === 0) {
        full = true;
        break;
      }
      await ctx.db.delete("requestComments", comment._id);
    }
    full ||= comments.length === batch;

    const reads = await ctx.db
      .query("commentReads")
      .withIndex("by_request_and_user", (q) => q.eq("requestId", requestId))
      .take(batch);
    for (const read of reads) await ctx.db.delete("commentReads", read._id);
    full ||= reads.length === batch;

    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_request", (q) => q.eq("requestId", requestId))
      .take(batch);
    for (const notification of notifications) {
      await ctx.db.delete("notifications", notification._id);
    }
    full ||= notifications.length === batch;

    if (full) {
      await ctx.scheduler.runAfter(0, internal.requests.purgeDeletedRequestData, {
        requestId,
      });
    }
    return full;
  },
});

const deleteRequestWithDependents = async (
  ctx: MutationCtx,
  request: Doc<"requests">
) => {
  for (const recipient of request.receipt?.recipients ?? []) {
    for (const attachment of recipient.attachments ?? []) {
      if (!attachment.deleted) await ctx.storage.delete(attachment.storageId);
    }
  }
  await ctx.db.delete("requests", request._id);
  await ctx.scheduler.runAfter(0, internal.requests.purgeDeletedRequestData, {
    requestId: request._id,
  });
};

export const cancel = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const { email } = await requireProfile(ctx);
    const request = await ctx.db.get("requests", args.requestId);
    if (!request || request.requesterEmail !== email) {
      throw new ConvexError("You can only cancel your own requests.");
    }
    if (requestCompleted(request)) {
      throw new ConvexError("Completed requests can't be cancelled.");
    }
    const approvers = await getApprovers(ctx, requestStaffYear(request), request.department);
    const recipients = new Set(
      involvedApproverEmails(request, approvers, [APPROVED])
    );
    const step = currentStep(request);
    const pendingApprover = step === null ? undefined : approverEmailFor(step, approvers);
    if (pendingApprover) {
      const covering = await delegatesForOfficeholderYears(ctx, requestStaffYear(request), pendingApprover);
      for (const to of [pendingApprover, ...covering]) {
        if (to !== email) recipients.add(to);
      }
    }
    for (const recipient of recipients) {
      await notify(ctx, {
        to: recipient,
        actor: email,
        subject: `The $${formatAmount(request.amount)} request by ${request.requesterEmail} has been cancelled`,
        pushTitle: "Request cancelled",
        body: `The requester cancelled this request; no further action is needed.\n\n${requestSummary(request)}`,
        url: "/?tab=review",
      });
    }
    await deleteRequestWithDependents(ctx, request);
    return null;
  },
});

export const deleteDeclined = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const { email } = await requireProfile(ctx);
    const request = await ctx.db.get("requests", args.requestId);
    if (!request || request.requesterEmail !== email) {
      throw new ConvexError("You can only delete your own requests.");
    }
    if (!requestDeclined(request)) {
      throw new ConvexError("Only declined requests can be deleted this way.");
    }
    await deleteRequestWithDependents(ctx, request);
    return null;
  },
});

const NUDGE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const MAX_RECEIPT_RECIPIENTS = 20;
const MAX_ATTACHMENTS_PER_RECIPIENT = 10;
const MAX_RECEIPT_ATTACHMENTS = 50;
const MAX_ATTACHMENT_NAME_LENGTH = 200;
const MAX_RECEIPT_FILE_BYTES = 5 * 1024 * 1024;

async function nudgeParticipantEmails(
  ctx: QueryCtx | MutationCtx,
  request: Doc<"requests">
): Promise<Set<string>> {
  const approvers = await getApprovers(ctx, requestStaffYear(request), request.department);
  return new Set([
    request.requesterEmail,
    ...involvedApproverEmails(request, approvers, [APPROVED]),
  ]);
}

export const canNudge = query({
  args: { requestId: v.id("requests") },
  returns: v.union(
    v.object({ onCooldown: v.boolean(), remainingMs: v.number(), availableAt: v.number() }),
    v.null()
  ),
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const request = await ctx.db.get("requests", args.requestId);
    if (!request || requestCompleted(request)) return null;
    if (!(await nudgeParticipantEmails(ctx, request)).has(caller.email)) return null;
    const to = await actionOwnerEmail(ctx, request);
    if (!to || to === caller.email) return null;
    const recent = await ctx.db
      .query("requestNudges")
      .withIndex("by_nudger_and_request", (q) =>
        q.eq("nudgerEmail", caller.email).eq("requestId", args.requestId)
      )
      .order("desc")
      .first();
    const availableAt = recent ? recent.sentAt + NUDGE_COOLDOWN_MS : 0;
    const remainingMs = Math.max(0, availableAt - Date.now());
    return { onCooldown: remainingMs > 0, remainingMs, availableAt };
  },
});

export const nudge = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const caller = await requireProfile(ctx);
    const request = await ctx.db.get("requests", args.requestId);
    if (!request) throw new ConvexError("We couldn't find that request. It may have been removed.");
    if (requestCompleted(request)) throw new ConvexError("This request is already completed.");

    const recent = await ctx.db
      .query("requestNudges")
      .withIndex("by_nudger_and_request", (q) =>
        q.eq("nudgerEmail", caller.email).eq("requestId", args.requestId)
      )
      .order("desc")
      .first();
    if (recent && Date.now() - recent.sentAt < NUDGE_COOLDOWN_MS) {
      throw new ConvexError("You already nudged this request today. Try again tomorrow.");
    }

    const to = await actionOwnerEmail(ctx, request);
    if (!to) throw new ConvexError("There's no one to nudge right now.");
    if (to === caller.email) throw new ConvexError("This request is waiting on you, so there's no one to nudge.");

    if (!(await nudgeParticipantEmails(ctx, request)).has(caller.email)) {
      throw new ConvexError("Only the requester or an approver on this request can nudge it.");
    }

    await ctx.db.insert("requestNudges", {
      requestId: args.requestId,
      nudgerEmail: caller.email,
      sentAt: Date.now(),
    });

    const nudgerName = await displayName(ctx, caller.email, requestStaffYear(request));
    const covering = await delegatesForOfficeholderYears(ctx, requestStaffYear(request), to);
    for (const recipient of [to, ...covering]) {
      if (recipient === caller.email) continue;
      await notify(ctx, {
        to: recipient,
        actor: caller.email,
        subject: `Nudge: a $${formatAmount(request.amount)} request is waiting on you`,
        pushTitle: "You've been nudged",
        body: `${nudgerName} is waiting on your action for a $${formatAmount(request.amount)} request.\n\n${requestSummary(request)}`,
        url: requestUrl(recipient, request),
        requestId: request._id,
      });
    }
    return null;
  },
});

export const get = query({
  args: { requestId: v.string() },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const requestId = ctx.db.normalizeId("requests", args.requestId);
    if (!requestId) return null;
    const request = await ctx.db.get("requests", requestId);
    const lens = await lensFor(ctx, caller);
    if (!request || !(await viewsRequest(ctx, caller, request, lens))) return null;
    return await requestForCaller(ctx, caller, request, lens);
  },
});

export const auditTrail = query({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const request = await ctx.db.get("requests", args.requestId);
    if (!request || !(await viewsRequest(ctx, caller, request, await lensFor(ctx, caller)))) {
      return null;
    }
    const events = await ctx.db
      .query("requestEvents")
      .withIndex("by_request", (q) => q.eq("requestId", args.requestId))
      .order("desc")
      .take(200);
    const reqYear = requestStaffYear(request);
    const nameOf = memoAsync((email: string) => displayName(ctx, email, reqYear));
    return await Promise.all(
      events.map(async (event) => ({
        at: event._creationTime,
        action: event.action,
        step: event.step ?? null,
        actor: event.actorEmail,
        actorName: await nameOf(event.actorEmail),
        detail: event.detail ?? null,
      }))
    );
  },
});

export const stepInfo = query({
  args: { requestId: v.id("requests"), step: stepValidator },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const request = await ctx.db.get("requests", args.requestId);
    if (!request || !(await viewsRequest(ctx, caller, request, await lensFor(ctx, caller)))) {
      return null;
    }
    const reqYear = requestStaffYear(request);
    const approvers = await getApprovers(ctx, reqYear, request.department);
    const officeholderEmail = approverEmailFor(args.step, approvers) ?? null;
    const stepEvents = (await recentRequestEvents(ctx, args.requestId)).filter(
      (e) => e.step === args.step
    );
    const events = stepEvents.map((e) => ({
      at: e._creationTime,
      action: e.action,
      detail: e.detail ?? null,
      actorEmail: e.actorEmail,
    }));
    const latestAction = stepEvents.find((e) => isApprovalAction(e.action));
    const display = await resolveStepDisplay(ctx, {
      reqYear,
      officeholderEmail,
      latestActorEmail: latestAction?.actorEmail ?? null,
      pending: latestAction === undefined,
      autoApprovedBy: autoApproverOf(latestAction),
    });
    return {
      ...display,
      events,
    };
  },
});

export const stepActors = query({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const request = await ctx.db.get("requests", args.requestId);
    if (!request || !(await viewsRequest(ctx, caller, request, await lensFor(ctx, caller)))) {
      return null;
    }
    return await stepActorsOf(ctx, request);
  },
});

/**
 * stepActors for every card a list shows, in one query instead of one per
 * card. A request the caller can't see, or that's gone, is left out, as
 * stepActors returns null for it.
 */
export const stepActorsForRequests = query({
  args: { requestIds: v.array(v.id("requests")) },
  handler: async (ctx, args) => {
    if (args.requestIds.length > MAX_STEP_ACTOR_REQUESTS) {
      throw new ConvexError(`Ask for at most ${MAX_STEP_ACTOR_REQUESTS} requests at a time.`);
    }
    const result: Partial<Record<Id<"requests">, StepActors>> = {};
    const caller = await optionalProfile(ctx);
    if (!caller) return result;
    const lens = await lensFor(ctx, caller);
    for (const id of new Set(args.requestIds)) {
      const request = await ctx.db.get("requests", id);
      if (request && (await viewsRequest(ctx, caller, request, lens))) {
        result[id] = await stepActorsOf(ctx, request);
      }
    }
    return result;
  },
});

type StepActors = Record<Step, StepActorDisplay & { actedAt: number | null }>;

async function stepActorsOf(ctx: QueryCtx, request: Doc<"requests">): Promise<StepActors> {
  const reqYear = requestStaffYear(request);
  const approvers = await getApprovers(ctx, reqYear, request.department);
  const allEvents = await recentRequestEvents(ctx, request._id);
  const result: Record<string, StepActorDisplay & { actedAt: number | null }> = {};
  for (const step of Object.keys(STEP_FIELDS) as Step[]) {
    const officeholderEmail = approverEmailFor(step, approvers) ?? null;
    const stepEvent = allEvents.find((e) => e.step === step && isApprovalAction(e.action));
    const display = await resolveStepDisplay(ctx, {
      reqYear,
      officeholderEmail,
      latestActorEmail: stepEvent?.actorEmail ?? null,
      pending: stepEvent === undefined,
      autoApprovedBy: autoApproverOf(stepEvent),
    });
    result[step] = { ...display, actedAt: stepEvent?._creationTime ?? null };
  }
  return result as StepActors;
}

type StepActorDisplay = {
  name: string | null;
  email: string | null;
  isDelegated: boolean;
  autoApproved: boolean;
  officeholderEmail: string | null;
  officeholderName: string | null;
  otherDelegateNames: string[];
};

async function resolveStepDisplay(
  ctx: QueryCtx,
  opts: {
    reqYear: number;
    officeholderEmail: string | null;
    latestActorEmail: string | null;
    pending: boolean;
    autoApprovedBy: string | null;
  }
): Promise<StepActorDisplay> {
  const { reqYear, officeholderEmail, latestActorEmail, pending, autoApprovedBy } = opts;
  const officeholderName = officeholderEmail
    ? await resolveName(ctx, officeholderEmail, reqYear)
    : null;

  if (autoApprovedBy) {
    return {
      name: await resolveName(ctx, autoApprovedBy, reqYear),
      email: autoApprovedBy,
      isDelegated: false,
      autoApproved: true,
      officeholderEmail,
      officeholderName,
      otherDelegateNames: [],
    };
  }

  if (
    !pending &&
    latestActorEmail &&
    officeholderEmail &&
    latestActorEmail !== officeholderEmail
  ) {
    const name = await resolveName(ctx, latestActorEmail, reqYear);
    return {
      name,
      email: latestActorEmail,
      isDelegated: true,
      autoApproved: false,
      officeholderEmail,
      officeholderName,
      otherDelegateNames: [],
    };
  }

  if (pending && officeholderEmail) {
    const delegateEmails = await delegatesForOfficeholderYears(
      ctx,
      reqYear,
      officeholderEmail
    );
    if (delegateEmails.length > 0) {
      const primary = delegateEmails[0];
      const name = await resolveName(ctx, primary, reqYear);
      const otherDelegateNames: string[] = [];
      for (const d of delegateEmails.slice(1)) {
        otherDelegateNames.push((await resolveName(ctx, d, reqYear)) ?? d);
      }
      return {
        name,
        email: primary,
        isDelegated: true,
        autoApproved: false,
        officeholderEmail,
        officeholderName,
        otherDelegateNames,
      };
    }
  }

  return {
    name: officeholderName,
    email: officeholderEmail,
    isDelegated: false,
    autoApproved: false,
    officeholderEmail,
    officeholderName,
    otherDelegateNames: [],
  };
}

async function delegatesForOfficeholderYears(
  ctx: QueryCtx,
  reqYear: number,
  officeholderEmail: string
): Promise<string[]> {
  const years = new Set([reqYear, (await yearsNow(ctx)).staffYear]);
  const emails: string[] = [];
  const seen = new Set<string>();
  for (const year of years) {
    for (const d of await delegatesForYear(ctx, year, officeholderEmail)) {
      if (seen.has(d)) continue;
      seen.add(d);
      emails.push(d);
    }
  }
  return emails.sort();
}

export const generateReceiptUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireProfile(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const submitReceipt = mutation({
  args: {
    requestId: v.id("requests"),
    recipients: v.array(
      v.object({
        accountName: v.string(),
        bsb: v.string(),
        accountNumber: v.string(),
        amount: v.number(),
        saveAccount: v.optional(v.boolean()),
        attachments: v.optional(
          v.array(
            v.object({
              storageId: v.id("_storage"),
              name: v.string(),
            })
          )
        ),
      })
    ),
  },
  handler: async (ctx, args) => {
    const { email } = await requireProfile(ctx);
    const request = await ctx.db.get("requests", args.requestId);
    if (!request || request.requesterEmail !== email) {
      throw new ConvexError("You can only submit receipts for your own requests.");
    }
    if (!requestFullyApproved(request)) {
      throw new ConvexError("Add your receipt once the request is fully approved.");
    }
    if (request.receipt !== undefined) {
      throw new ConvexError("A receipt has already been submitted.");
    }
    if (args.recipients.length === 0) {
      throw new ConvexError("Add at least one recipient.");
    }
    if (args.recipients.length > MAX_RECEIPT_RECIPIENTS) {
      throw new ConvexError(`Receipts can have at most ${MAX_RECEIPT_RECIPIENTS} recipients.`);
    }
    const receiptUploadReadyAt = request.approvedTime ?? request._creationTime;
    let attachmentCount = 0;
    for (const recipient of args.recipients) {
      if (!recipient.accountName.trim()) {
        throw new ConvexError("Enter an account name for every recipient.");
      }
      if (!/^\d+$/.test(recipient.bsb) || !/^\d+$/.test(recipient.accountNumber)) {
        throw new ConvexError("Use digits only for the BSB and account number.");
      }
      const attachments = recipient.attachments ?? [];
      if (attachments.length > MAX_ATTACHMENTS_PER_RECIPIENT) {
        throw new ConvexError(
          `Each recipient can have at most ${MAX_ATTACHMENTS_PER_RECIPIENT} attachments.`
        );
      }
      attachmentCount += attachments.length;
      for (const attachment of attachments) {
        const name = attachment.name.trim();
        if (!name) throw new ConvexError("Every attachment needs a file name.");
        if (name.length > MAX_ATTACHMENT_NAME_LENGTH) {
          throw new ConvexError(
            `Attachment names must be ${MAX_ATTACHMENT_NAME_LENGTH} characters or fewer.`
          );
        }
        const metadata = await ctx.db.system.get("_storage", attachment.storageId);
        if (!metadata) throw new ConvexError("Some receipt files didn't upload. Attach them again.");
        if (metadata.size > MAX_RECEIPT_FILE_BYTES) {
          throw new ConvexError(`Receipt files must be ${MAX_RECEIPT_FILE_BYTES / (1024 * 1024)}MB or smaller.`);
        }
        if (metadata._creationTime < receiptUploadReadyAt) {
          throw new ConvexError("Receipt files must be uploaded after the request is approved.");
        }
      }
    }
    if (
      args.recipients.some(
        (r) => !Number.isFinite(r.amount) || !(r.amount > 0) || r.amount > MAX_REQUEST_AMOUNT
      )
    ) {
      throw new ConvexError("Enter an amount above $0 for every recipient.");
    }
    if (attachmentCount > MAX_RECEIPT_ATTACHMENTS) {
      throw new ConvexError(`A receipt can have at most ${MAX_RECEIPT_ATTACHMENTS} attachments.`);
    }
    if (!args.recipients.some((r) => (r.attachments ?? []).length > 0)) {
      throw new ConvexError("Attach at least one receipt file.");
    }
    const storedRecipients = args.recipients.map(({ saveAccount: _s, ...r }) => r);
    const totalAmount = sumAmounts(storedRecipients.map((r) => r.amount));
    if (totalAmount > MAX_REQUEST_AMOUNT) {
      throw new ConvexError(
        `Receipt totals above $${formatAmount(MAX_REQUEST_AMOUNT)} can't be submitted here. Talk to Finance directly.`
      );
    }
    await ctx.db.patch("requests", args.requestId, {
      receipt: { totalAmount, recipients: storedRecipients },
      paid: false,
    });
    for (const recipient of args.recipients) {
      if (recipient.saveAccount !== false) {
        await rememberBankAccount(ctx, email, recipient);
      }
    }
    await logEvent(
      ctx,
      args.requestId,
      email,
      "receipt-submitted",
      undefined,
      `$${formatAmount(totalAmount)}, ${args.recipients.length} recipient${args.recipients.length === 1 ? "" : "s"}`
    );
    const reqYear = requestStaffYear(request);
    const approvers = await financeApprovers(ctx, reqYear);
    const currentYear = currentStaffYear();
    const currentApprovers =
      reqYear === currentYear ? approvers : await financeApprovers(ctx, currentYear);
    const requesterName = await displayName(ctx, request.requesterEmail, reqYear);
    const seen = new Set<string>();
    const headsByYear: [number, string | undefined][] = [
      [reqYear, approvers.financeHeadEmail],
      [currentYear, currentApprovers.financeHeadEmail],
    ];
    for (const [year, head] of headsByYear) {
      for (const to of await withDelegatesForYear(ctx, year, head)) {
        if (seen.has(to)) continue;
        seen.add(to);
        await notify(ctx, {
          to,
          actor: email,
          subject: `A receipt for $${formatAmount(totalAmount)} is ready to pay`,
          pushTitle: "Receipt ready to pay",
          body: `${requesterName} submitted their receipt (total $${formatAmount(totalAmount)}). Pay it in The SHED.\n\n${requestSummary(request)}`,
          url: requestUrl(to, request),
          requestId: request._id,
        });
      }
    }
    return null;
  },
});

export const receiptAttachments = query({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const caller = await optionalProfile(ctx);
    if (!caller) return null;
    const request = await ctx.db.get("requests", args.requestId);
    if (!request) return null;

    if (!(await seesReceiptDetails(ctx, caller, request, await lensFor(ctx, caller)))) {
      return null;
    }

    if (!request.receipt) return [];
    return await Promise.all(
      request.receipt.recipients.map(async (recipient) => ({
        accountName: recipient.accountName,
        attachments: await Promise.all(
          (recipient.attachments ?? []).map(async (attachment) => ({
            name: attachment.name,
            deleted: attachment.deleted ?? false,
            url: attachment.deleted
              ? null
              : await ctx.storage.getUrl(attachment.storageId),
          }))
        ),
      }))
    );
  },
});

export const pay = mutation({
  args: {
    requestId: v.id("requests"),
    paidAmount: v.number(),
    comment: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caller = await requireProfile(ctx);
    if (
      !Number.isFinite(args.paidAmount) ||
      !(args.paidAmount > 0) ||
      args.paidAmount > MAX_REQUEST_AMOUNT
    ) {
      throw new ConvexError("Enter the amount paid, above $0.");
    }
    const request = await ctx.db.get("requests", args.requestId);
    const reqYear = request ? requestStaffYear(request) : null;
    if (
      !request ||
      (reqYear !== caller.year && reqYear !== caller.year - 1)
    ) {
      throw new ConvexError("We couldn't find that request. It may have been removed.");
    }
    const approvers = await financeApprovers(ctx, reqYear);
    const currentApprovers =
      reqYear === caller.year ? approvers : await financeApprovers(ctx, caller.year);
    const actAsRequest = await actAsEmails(ctx, reqYear, caller.email);
    const actAsCurrent =
      reqYear === caller.year
        ? actAsRequest
        : await actAsEmails(ctx, caller.year, caller.email);
    const canPay =
      (approvers.financeHeadEmail !== undefined &&
        actAsRequest.has(approvers.financeHeadEmail)) ||
      (currentApprovers.financeHeadEmail !== undefined &&
        actAsCurrent.has(currentApprovers.financeHeadEmail));
    if (!canPay) {
      throw new ConvexError(
        "Only the Finance Head (or their delegate) can pay reimbursements."
      );
    }
    if (request.receipt === undefined || request.paid !== false) {
      throw new ConvexError("This request isn't waiting to be paid.");
    }
    const comment = args.comment?.trim() || undefined;
    await ctx.db.patch("requests", args.requestId, {
      paid: true,
      paidAmount: args.paidAmount,
      payComment: comment,
      paidTime: Date.now(),
    });
    await logEvent(ctx, args.requestId, caller.email, "paid", undefined, `$${formatAmount(args.paidAmount)}`);
    const payerName = await displayName(ctx, caller.email, reqYear);
    await notify(ctx, {
      to: request.requesterEmail,
      actor: caller.email,
      subject: `Your reimbursement of $${formatAmount(args.paidAmount)} has been paid`,
      pushTitle: "Reimbursement paid",
      body: `The Finance Head (${payerName}) has paid your reimbursement.\nPaid: $${formatAmount(args.paidAmount)}${comment ? `\nComment: ${comment}` : ""}\n\n${requestSummary(request)}`,
      url: requestUrl(request.requesterEmail, request),
      requestId: request._id,
    });
    if (toCents(args.paidAmount) !== toCents(request.amount)) {
      const yearApprovers = await getApprovers(ctx, reqYear, request.department);
      await notify(ctx, {
        to: yearApprovers.budgetManagerEmail,
        actor: caller.email,
        subject: `Paid amount differs from requested amount ($${formatAmount(args.paidAmount)} vs $${formatAmount(request.amount)})`,
        pushTitle: "Paid amount changed",
        body: `Update the budget to match.\n\n${requestSummary(request)}`,
        url: yearApprovers.budgetManagerEmail
          ? requestUrl(yearApprovers.budgetManagerEmail, request)
          : undefined,
        requestId: request._id,
      });
    }
    return null;
  },
});
