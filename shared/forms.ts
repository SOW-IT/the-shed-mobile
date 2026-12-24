import { formatAmount, toCents } from "./money";
import { dateFormat } from "./dateFormat";
import { pad2 } from "./datetime";
import { SYDNEY_TIME_ZONE, sydneyYmd } from "./flow";

export const MAX_ANSWER_LENGTH = 4000;

export type FormAnswer = string | number | boolean | string[];
export type FormAnswers = Record<string, FormAnswer>;

export type FormFieldKind =
  | "department"
  | "checkboxes"
  | "choice"
  | "text"
  | "longText"
  | "number"
  | "money"
  | "date"
  | "dateTime"
  | "yesNo"
  | "url";

export interface FormFieldOption {
  value: string;
  label: string;
  recommended?: readonly string[];
  retired?: boolean;
}

export interface FormField {
  key: string;
  kind: FormFieldKind;
  label: string;
  shortLabel: string;
  hint?: string;
  placeholder?: string;
  required: boolean;
  section?: string;
  options?: FormFieldOption[];
  otherOption?: string;
  showWhen?: { field: string; includes: string };
  notInPast?: boolean;
  notBefore?: string;
  notAfter?: string;
  max?: number;
  maxLength?: number;
  role?: "department" | "dueDate" | "title" | "start" | "end" | "location";
  inSummary?: boolean;
}

export const otherKey = (field: Pick<FormField, "key">) => `${field.key}Other`;

export const isFieldShown = (field: FormField, answers: FormAnswers): boolean => {
  if (!field.showWhen) return true;
  const ticked = answers[field.showWhen.field];
  return Array.isArray(ticked) && ticked.includes(field.showWhen.includes);
};

export const offeredOptions = (
  field: FormField,
  chosen: readonly string[]
): FormFieldOption[] =>
  (field.options ?? []).filter((o) => !o.retired || chosen.includes(o.value));

const trimmed = (value: FormAnswer | undefined) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

export const normalizeAnswers = (
  fields: readonly FormField[],
  answers: FormAnswers
): FormAnswers => {
  const out: FormAnswers = {};
  for (const field of fields) {
    if (!isFieldShown(field, answers)) continue;
    const value = answers[field.key];
    switch (field.kind) {
      case "checkboxes": {
        if (!Array.isArray(value)) break;
        const values = (field.options ?? [])
          .map((o) => o.value)
          .filter((v) => value.includes(v));
        if (values.length === 0) break;
        out[field.key] = values;
        const other = trimmed(answers[otherKey(field)]);
        if (field.otherOption && values.includes(field.otherOption) && other) {
          out[otherKey(field)] = other;
        }
        break;
      }
      case "choice":
        if (
          typeof value === "string" &&
          (field.options ?? []).some((o) => o.value === value)
        ) {
          out[field.key] = value;
        }
        break;
      case "money":
        if (typeof value === "number" && Number.isFinite(value)) {
          out[field.key] = toCents(value) / 100;
        }
        break;
      case "number":
        if (typeof value === "number" && Number.isFinite(value)) {
          out[field.key] = Math.round(value);
        }
        break;
      case "yesNo":
        if (typeof value === "boolean") out[field.key] = value;
        break;
      default: {
        const text = trimmed(value);
        if (text) out[field.key] = text;
      }
    }
  }
  return out;
};

export const sydneyToday = (now: Date = new Date()): string => {
  const { year, month, day } = sydneyYmd(now);
  return `${year}-${pad2(month)}-${pad2(day)}`;
};

const DATE_TIME_ANSWER = {
  timeZone: SYDNEY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
} as const;

export const sydneyDateTimeAnswer = (ms: number): string => {
  const parts = dateFormat(DATE_TIME_ANSWER).formatToParts(new Date(ms));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
};

// Back from "2026-11-20T18:00" in Sydney to a time. Sydney is 10 or 11 hours
// ahead; a time skipped when the clocks go forward reads as an hour later.
export const msFromSydneyDateTimeAnswer = (answer: string): number | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(answer);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const wallClock = Date.UTC(year, month - 1, day, hour, minute);
  const asSydney = (offsetHours: number) => wallClock - offsetHours * 3_600_000;
  return sydneyDateTimeAnswer(asSydney(11)) === answer ? asSydney(11) : asSydney(10);
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isValidDateString = (value: string): boolean => {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

export const isValidDateTimeString = (value: string): boolean => {
  const [date, time, ...rest] = value.split("T");
  return (
    rest.length === 0 &&
    time !== undefined &&
    isValidDateString(date) &&
    TIME_PATTERN.test(time)
  );
};

const URL_PATTERN = /^https?:\/\/[^\s/$.?#][^\s]*$/i;

export const isValidUrl = (value: string): boolean => URL_PATTERN.test(value);

const missing = (field: FormField): string => {
  switch (field.kind) {
    case "checkboxes":
      return `Pick at least one answer for "${field.shortLabel}".`;
    case "choice":
      return `Pick an answer for "${field.shortLabel}".`;
    case "department":
      return "Pick a department.";
    case "money":
      return `Enter an amount for "${field.shortLabel}" ($0 if there's none).`;
    case "number":
      return `Enter a number for "${field.shortLabel}".`;
    case "date":
      return `Pick a date for "${field.shortLabel}".`;
    case "dateTime":
      return `Pick a date and time for "${field.shortLabel}".`;
    case "url":
      return `Paste a link for "${field.shortLabel}".`;
    default:
      return `Answer "${field.shortLabel}".`;
  }
};

const dateTimeProblem = (
  fields: readonly FormField[],
  field: FormField,
  answers: FormAnswers,
  today: string,
  previous: FormAnswers | undefined
): string | null => {
  const value = answers[field.key] as string;
  if (!isValidDateTimeString(value)) return missing(field);
  if (
    field.notInPast &&
    value.slice(0, 10) < today &&
    value !== previous?.[field.key]
  ) {
    return `"${field.shortLabel}" can't be in the past.`;
  }
  const compare = (key: string | undefined, sign: 1 | -1) => {
    const other = key ? fields.find((f) => f.key === key) : undefined;
    const otherValue = other ? answers[other.key] : undefined;
    if (!other || typeof otherValue !== "string" || !isValidDateTimeString(otherValue)) {
      return null;
    }
    if (sign === 1 && value < otherValue) {
      return `"${field.shortLabel}" can't be before "${other.shortLabel}".`;
    }
    if (sign === 1 && value === otherValue && field.role === "end") {
      return `"${field.shortLabel}" has to be after "${other.shortLabel}".`;
    }
    if (sign === -1 && value > otherValue) {
      return `"${field.shortLabel}" can't be after "${other.shortLabel}".`;
    }
    return null;
  };
  return compare(field.notBefore, 1) ?? compare(field.notAfter, -1);
};

const fieldProblem = (
  fields: readonly FormField[],
  field: FormField,
  answers: FormAnswers,
  today: string,
  previous: FormAnswers | undefined
): string | null => {
  const value = answers[field.key];
  const limit = field.maxLength ?? MAX_ANSWER_LENGTH;
  for (const text of [value, answers[otherKey(field)]]) {
    if (typeof text === "string" && text.length > limit) {
      return `"${field.shortLabel}" can be at most ${limit} characters.`;
    }
  }
  if (value === undefined) {
    return field.required ? missing(field) : null;
  }
  if (field.kind === "checkboxes" || field.kind === "choice") {
    const chosen = Array.isArray(value) ? value : [value as string];
    const before = previous?.[field.key];
    const had = Array.isArray(before) ? before : [before];
    const retired = (field.options ?? []).find(
      (o) => o.retired && chosen.includes(o.value) && !had.includes(o.value)
    );
    if (retired) {
      return `"${retired.label}" is no longer an option for "${field.shortLabel}".`;
    }
  }
  if (
    field.kind === "checkboxes" &&
    field.otherOption &&
    (value as string[]).includes(field.otherOption) &&
    answers[otherKey(field)] === undefined
  ) {
    return `Say what "Other" is for "${field.shortLabel}".`;
  }
  if (field.kind === "money" || field.kind === "number") {
    const amount = value as number;
    if (amount < 0) return missing(field);
    if (field.max !== undefined && amount > field.max) {
      return field.kind === "money"
        ? `"${field.shortLabel}" can be at most $${formatAmount(field.max)}.`
        : `"${field.shortLabel}" can be at most ${formatAmount(field.max)}.`;
    }
  }
  if (field.kind === "date") {
    const date = value as string;
    if (!isValidDateString(date)) return missing(field);
    if (field.notInPast && date < today && date !== previous?.[field.key]) {
      return `"${field.shortLabel}" can't be in the past.`;
    }
  }
  if (field.kind === "dateTime") {
    const problem = dateTimeProblem(fields, field, answers, today, previous);
    if (problem) return problem;
  }
  if (field.kind === "url" && !isValidUrl(value as string)) {
    return `"${field.shortLabel}" needs to be a full link, starting with https://`;
  }
  return null;
};

export const answersProblemAt = (
  fields: readonly FormField[],
  answers: FormAnswers,
  today: string,
  previous?: FormAnswers
): { key: string; message: string } | null => {
  for (const field of fields) {
    if (!isFieldShown(field, answers)) continue;
    const message = fieldProblem(fields, field, answers, today, previous);
    if (message) return { key: field.key, message };
  }
  return null;
};

export const questionNumber = (
  fields: readonly FormField[],
  answers: FormAnswers,
  key: string
): number | undefined => {
  const numbered = fields.filter((field) => isFieldShown(field, answers) && !field.showWhen);
  const index = numbered.findIndex((field) => field.key === key);
  return index === -1 ? undefined : index + 1;
};

export const answersProblem = (
  fields: readonly FormField[],
  answers: FormAnswers,
  today: string,
  previous?: FormAnswers
): string | null => answersProblemAt(fields, answers, today, previous)?.message ?? null;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const formatDate = (value: string): string => {
  if (!isValidDateString(value)) return value;
  const [year, month, day] = value.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
};

const formatTime = (time: string): string => {
  const [hour, minute] = time.split(":").map(Number);
  const suffix = hour < 12 ? "am" : "pm";
  return `${hour % 12 === 0 ? 12 : hour % 12}:${pad2(minute)} ${suffix}`;
};

export const formatDateTime = (value: string): string => {
  if (!isValidDateTimeString(value)) return value;
  const [date, time] = value.split("T");
  return `${formatDate(date)}, ${formatTime(time)}`;
};

export const formatDateTimeRange = (start: string, end: string | undefined): string => {
  if (!end || !isValidDateTimeString(start) || !isValidDateTimeString(end)) {
    return formatDateTime(start);
  }
  const [startDate, startTime] = start.split("T");
  const [endDate, endTime] = end.split("T");
  if (startDate === endDate) {
    return `${formatDate(startDate)}, ${formatTime(startTime)} – ${formatTime(endTime)}`;
  }
  return `${formatDateTime(start)} – ${formatDateTime(end)}`;
};

export const formatAnswer = (field: FormField, answers: FormAnswers): string | null => {
  const value = answers[field.key];
  if (value === undefined) return null;
  const labelOf = (v: string) => field.options?.find((o) => o.value === v)?.label ?? v;
  switch (field.kind) {
    case "checkboxes": {
      const other = answers[otherKey(field)];
      return (value as string[])
        .map((v) =>
          v === field.otherOption && typeof other === "string"
            ? `${labelOf(v)}: ${other}`
            : labelOf(v)
        )
        .join(", ");
    }
    case "choice":
      return labelOf(value as string);
    case "money":
      return `$${formatAmount(value as number)}`;
    case "number":
      return formatAmount(value as number);
    case "date":
      return formatDate(value as string);
    case "dateTime":
      return formatDateTime(value as string);
    case "yesNo":
      return value ? "Yes" : "No";
    default:
      return String(value);
  }
};

export const changedAnswers = (
  fields: readonly FormField[],
  before: FormAnswers,
  after: FormAnswers
): string[] =>
  fields
    .filter((field) => formatAnswer(field, before) !== formatAnswer(field, after))
    .map((field) => field.shortLabel);

export const answerForRole = (
  fields: readonly FormField[],
  answers: FormAnswers,
  role: NonNullable<FormField["role"]>
): string => {
  const field = fields.find((f) => f.role === role);
  const value = field ? answers[field.key] : undefined;
  if (field?.kind === "date" || field?.kind === "dateTime") {
    return typeof value === "string" ? value : "";
  }
  return field ? (formatAnswer(field, answers) ?? "") : "";
};
