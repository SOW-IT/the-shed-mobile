import { dateFormat } from "./dateFormat";

export const ROLES = [
  "Staff",
  "Student Leader",
  "President",
  "Vice President",
  "Executive",
  "Head of Department",
  "Head of Division",
  "Director",
  "Senior Chaplain",
  "Junior Chaplain",
  "Intern Chaplain",
  "Outsource",
  "Member",
] as const;
type Role = (typeof ROLES)[number];

export const STAFF_ROLE: Role = "Staff";
export const HEAD_OF_DEPARTMENT: Role = "Head of Department";
export const HEAD_OF_DIVISION: Role = "Head of Division";
export const DIRECTOR: Role = "Director";
export const STUDENT_LEADER: Role = "Student Leader";
export const MEMBER: Role = "Member";
export const OUTSOURCE: Role = "Outsource";

export const UNIVERSITY_ROLES: readonly Role[] = [
  STUDENT_LEADER,
  "President",
  "Vice President",
  "Executive",
];
export const normalEmail = (email: string) => email.trim().toLowerCase();

export const roleNeedsUniversity = (role: string): boolean =>
  UNIVERSITY_ROLES.includes(role as Role);

const CHAPLAIN_ROLES: readonly Role[] = [
  "Senior Chaplain",
  "Junior Chaplain",
  "Intern Chaplain",
];

export const STAFF_SIDE_ROLES: readonly Role[] = [
  STAFF_ROLE,
  HEAD_OF_DEPARTMENT,
  HEAD_OF_DIVISION,
];
export const rolesNeedUniversity = (roles: readonly string[]): boolean =>
  roles.some(roleNeedsUniversity) &&
  !roles.some((role) => STAFF_SIDE_ROLES.includes(role as Role));

const SYSTEM_ROLES: readonly Role[] = [
  HEAD_OF_DEPARTMENT,
  HEAD_OF_DIVISION,
  DIRECTOR,
  STAFF_ROLE,
  MEMBER,
];
export const isSystemRole = (role: string): boolean =>
  SYSTEM_ROLES.includes(role as Role);

export const DISPLAY_ACRONYMS: Record<string, string> = {
  "Head of Department": "HOD",
  "Macquarie University": "MACQ",
  "University of New South Wales": "UNSW",
  "University of Sydney": "USYD",
  "University of Technology, Sydney": "UTS",
  "Australian Catholic University": "ACU",
  "Western Sydney University": "WSU",
};
export const acronym = (name: string): string => DISPLAY_ACRONYMS[name] ?? name;

export const UNIVERSITY_COLOURS: Record<string, string> = {
  USYD: "#B5403D",
  UNSW: "#619445",
  UTS: "#3B5499",
  MACQ: "#F2C259",
  ACU: "#57427A",
  WSU: "#A60F2D",
  SOW: "#000000",
};

export const universityColour = (name: string): string | undefined =>
  UNIVERSITY_COLOURS[acronym(name)];

export const roleNeedsDepartment = (role: string): boolean =>
  role !== HEAD_OF_DIVISION && role !== MEMBER && role !== DIRECTOR && !roleNeedsUniversity(role);

export const CHAPLAINCY_DEPARTMENT = "Chaplaincy";

export const isChaplainRole = (role: string): boolean =>
  CHAPLAIN_ROLES.includes(role as Role);

export interface Assignment {
  role: string;
  department?: string;
  division?: string;
  university?: string;
}

export interface ProfileLike {
  assignments?: Assignment[];
}

export const rolesOfLike = (p: ProfileLike): string[] => [
  ...new Set((p.assignments ?? []).map((a) => a.role)),
];

type ScopeKind = "department" | "division" | "university" | "none";
export const scopeKindFor = (role: string): ScopeKind => {
  if (role === HEAD_OF_DIVISION) return "division";
  if (isChaplainRole(role)) return "department";
  if (roleNeedsUniversity(role)) return "university";
  if (role === MEMBER || role === DIRECTOR) return "none";
  return "department";
};

export const assignmentFor = (
  role: string,
  scope: { department?: string; division?: string; university?: string }
): Assignment => {
  if (isChaplainRole(role)) {
    return {
      role,
      department: CHAPLAINCY_DEPARTMENT,
      university: scope.university,
    };
  }
  switch (scopeKindFor(role)) {
    case "division":
      return { role, division: scope.division };
    case "university":
      return { role, university: scope.university };
    case "none":
      return { role };
    case "department":
    default:
      return { role, department: scope.department };
  }
};

export const assignmentsOf = (p: ProfileLike): Assignment[] =>
  p.assignments ?? [];

export const campusesLed = (p: ProfileLike): string[] => [
  ...new Set(assignmentsOf(p).flatMap((a) => (a.university && roleNeedsUniversity(a.role) ? [a.university] : []))),
];

export const departmentsOf = (p: ProfileLike): string[] => [
  ...new Set(assignmentsOf(p).flatMap((a) => (a.department ? [a.department] : []))),
];

export const divisionsOf = (p: ProfileLike): string[] => [
  ...new Set(assignmentsOf(p).flatMap((a) => (a.division ? [a.division] : []))),
];

export const isMemberOfDepartment = (p: ProfileLike, department: string): boolean =>
  assignmentsOf(p).some((a) => a.department === department);

const assignmentKey = (a: Assignment): string =>
  `${a.role} ${a.department ?? ""} ${a.division ?? ""} ${a.university ?? ""}`;

export const dedupeAssignments = (assignments: Assignment[]): Assignment[] => {
  const seen = new Set<string>();
  const out: Assignment[] = [];
  for (const a of assignments) {
    const key = assignmentKey(a);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(a);
    }
  }
  return out;
};

export type RoleTitles = Readonly<Record<string, string>>;

export const roleTitle = (role: string, titles?: RoleTitles): string => titles?.[role] ?? role;

export const roleLabel = (role: string, titles?: RoleTitles): string =>
  titles?.[role] ?? acronym(role);

export const formatAssignment = (a: Assignment, titles?: RoleTitles): string => {
  const department =
    isChaplainRole(a.role) && a.department === CHAPLAINCY_DEPARTMENT
      ? undefined
      : a.department;
  const scope = [department, a.division, a.university]
    .filter((s): s is string => !!s)
    .map(acronym)
    .join(", ");
  const label = roleLabel(a.role, titles);
  return scope ? `${label} → ${scope}` : label;
};

export const DIRECTOR_APPROVAL_THRESHOLD = 5000;

export const directorThresholdOr = (configured: number | null | undefined): number =>
  configured ?? DIRECTOR_APPROVAL_THRESHOLD;

export type ApprovalStatus = "PENDING" | "APPROVED" | "DECLINED";
export const PENDING: ApprovalStatus = "PENDING";
export const APPROVED: ApprovalStatus = "APPROVED";
export const DECLINED: ApprovalStatus = "DECLINED";

export type ApprovalStep = "hod" | "budgetManager" | "director" | "financeHead";

export const STEP_LABELS: Record<ApprovalStep, string> = {
  hod: "HOD",
  budgetManager: "Budget Manager",
  director: "Director",
  financeHead: "Finance Head",
};

export const SYDNEY_TIME_ZONE = "Australia/Sydney";

const sydneyYmdFixedOffset = (
  date: Date
): { year: number; month: number; day: number; hour: number } => {
  const aest = new Date(date.getTime() + 10 * 60 * 60 * 1000);
  const monthProbe = aest.getUTCMonth() + 1;
  const offsetH = monthProbe >= 4 && monthProbe <= 9 ? 10 : 11;
  const local = new Date(date.getTime() + offsetH * 60 * 60 * 1000);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
    hour: local.getUTCHours(),
  };
};

const SYDNEY_YMD = {
  timeZone: SYDNEY_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  hour12: false,
} as const;

export const sydneyYmd = (
  date: Date
): { year: number; month: number; day: number; hour: number } => {
  try {
    const parts = dateFormat(SYDNEY_YMD).formatToParts(date);
    const num = (type: Intl.DateTimeFormatPartTypes) => {
      const value = parts.find((p) => p.type === type)?.value;
      return Number((value ?? "0") === "24" ? "0" : (value ?? "0"));
    };
    const year = num("year");
    const month = num("month");
    const day = num("day");
    const hour = num("hour");
    if (
      !Number.isFinite(year) ||
      year < 1970 ||
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31
    ) {
      return sydneyYmdFixedOffset(date);
    }
    return { year, month, day, hour };
  } catch {
    return sydneyYmdFixedOffset(date);
  }
};

export const staffYearForDate = (date: Date): number => {
  const { year, month } = sydneyYmd(date);
  return month >= 10 ? year + 1 : year;
};

export const incomingStaffYear = (date: Date = new Date()): number => {
  const current = staffYearForDate(date);
  return sydneyYmd(date).month < 10 ? current + 1 : current;
};

export const yearLabel = (y: number, currentYear: number): string =>
  y === currentYear ? `${y} (current)` : y === currentYear + 1 ? `${y} (from Oct 1)` : `${y}`;

export const withinPrefillWindow = (now: Date = new Date()): boolean => {
  const { month, day, hour } = sydneyYmd(now);
  return month === 9 && day === 30 && hour >= 21;
};

export const eventStaffYear = (dateStart: number): number =>
  staffYearForDate(new Date(dateStart));

export const staffYearStartMs = (year: number): number =>
  Date.UTC(year - 1, 8, 30, 14, 0, 0, 0);

export const withinRolloverAuthGrace = (
  staffYear: number,
  now: Date = new Date()
): boolean => {
  if (now.getTime() < staffYearStartMs(staffYear)) return false;
  return sydneyCalendarYear(now) < staffYear;
};

export const sydneyCalendarYear = (date: Date): number => sydneyYmd(date).year;

export const rolloverGraceEndMs = (staffYear: number): number =>
  Date.UTC(staffYear - 1, 11, 31, 13, 0, 0, 0);

export const EARLIEST_REQUEST_YEAR = 2021;

export interface ApprovalState {
  approvedByHOD: ApprovalStatus;
  approvedByBudgetManager: ApprovalStatus;
  approvedByDirector?: ApprovalStatus;
  approvedByFinanceHead: ApprovalStatus;
}

export const requestDeclined = (r: ApprovalState): boolean =>
  r.approvedByHOD === DECLINED ||
  r.approvedByBudgetManager === DECLINED ||
  r.approvedByDirector === DECLINED ||
  r.approvedByFinanceHead === DECLINED;

export const REVIEWED_LIMIT = 50;

export const reviewedHeading = (count: number): string =>
  count >= REVIEWED_LIMIT ? `Latest ${REVIEWED_LIMIT} reviewed` : `Reviewed (${count})`;

/** The most requests one requests.stepActorsForRequests call takes. */
export const MAX_STEP_ACTOR_REQUESTS = 100;

export const requestFullyApproved = (r: ApprovalState): boolean =>
  r.approvedByHOD === APPROVED &&
  r.approvedByBudgetManager === APPROVED &&
  (r.approvedByDirector === undefined || r.approvedByDirector === APPROVED) &&
  r.approvedByFinanceHead === APPROVED;

export interface RequestLifecycle extends ApprovalState {
  receipt?: unknown;
  paid?: boolean;
}

export type RequestDisplayStatus =
  | "AWAITING APPROVAL"
  | "AWAITING RECEIPT"
  | "AWAITING PAYMENT"
  | "PAID"
  | "DECLINED";

export const requestDisplayStatus = (r: RequestLifecycle): RequestDisplayStatus => {
  if (requestDeclined(r)) return "DECLINED";
  if (r.paid === true) return "PAID";
  if (!requestFullyApproved(r)) return "AWAITING APPROVAL";
  if (!r.receipt) return "AWAITING RECEIPT";
  return "AWAITING PAYMENT";
};

export const requestStaffYear = (request: { _creationTime: number }): number =>
  eventStaffYear(request._creationTime);

export const requestCreatedAt = (request: { _creationTime: number }): number =>
  request._creationTime;

export const requestCompleted = (r: RequestLifecycle): boolean =>
  requestDeclined(r) || r.paid === true;

export const stepsForRequest = (r: ApprovalState): ApprovalStep[] => [
  "hod",
  "budgetManager",
  ...(r.approvedByDirector !== undefined ? (["director"] as const) : []),
  "financeHead",
];

export const currentStep = (r: ApprovalState): ApprovalStep | null => {
  if (requestDeclined(r)) return null;
  if (r.approvedByHOD === PENDING) return "hod";
  if (r.approvedByBudgetManager === PENDING) return "budgetManager";
  if (r.approvedByDirector === PENDING) return "director";
  if (r.approvedByFinanceHead === PENDING) return "financeHead";
  return null;
};

export const STEP_FIELDS = {
  hod: "approvedByHOD",
  budgetManager: "approvedByBudgetManager",
  director: "approvedByDirector",
  financeHead: "approvedByFinanceHead",
} as const;

export const nextStepAfter = (r: ApprovalState, step: ApprovalStep): ApprovalStep | null =>
  currentStep({ ...r, [STEP_FIELDS[step]]: APPROVED });

export const REACTION_EMOJIS: readonly string[] = [
  "👍", "👎", "❤️", "🔥", "🎉", "😂", "😅", "🙏", "👀", "✅",
  "❌", "⚠️", "💰", "💸", "🧾", "📎", "⏳", "🚀", "💯", "🤝",
  "🙌", "👏", "🤔", "😮", "😢", "😡", "🥳", "🫡", "💪", "✍️",
];

export const ALLOWED_REACTIONS = new Set(REACTION_EMOJIS);

export const QUICK_REACTION_EMOJIS: readonly string[] = [
  "👍", "❤️", "😂", "🎉", "🙏", "👀", "✅",
];
