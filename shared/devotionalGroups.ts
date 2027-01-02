import { parseDayKey, shiftDay } from "./calendar";
import { SYDNEY_TIME_ZONE } from "./flow";

export const DEVOTIONAL_SHARING_LEVELS = ["count", "passage", "everything"] as const;
export type DevotionalSharingLevel = (typeof DEVOTIONAL_SHARING_LEVELS)[number];

export const MAX_GROUP_NAME_LENGTH = 80;
export const GROUP_POKE_COOLDOWN_MS = 60 * 60 * 1000;
export const MAX_POKE_MESSAGE_LENGTH = 160;
export const DEFAULT_POKE_MESSAGE = "Don't forget today's devotional!";

const SHARING_LEVEL_RANK: Record<DevotionalSharingLevel, number> = {
  count: 0,
  passage: 1,
  everything: 2,
};

export const SHARING_LEVEL_LABELS: Record<DevotionalSharingLevel, string> = {
  count: "Count only",
  passage: "Passage",
  everything: "Everything",
};

/** How many invites one person can send in a day, over all their groups. */
export const INVITES_A_DAY = 100;
/** How much of a name to type before someone who isn't on staff or leading a campus sees matches. */
export const INVITE_SEARCH_MIN = 3;

/** Whether what was typed starts one of the words of a name. */
export const matchesNameStart = (name: string, typed: string) => {
  const words = name.toLowerCase().split(/\s+/);
  const sought = typed.trim().toLowerCase().replace(/\s+/g, " ");
  return words.some((_, i) => words.slice(i).join(" ").startsWith(sought));
};

/** Enough of an email to tell two people with one name apart: "b…@gmail.com". */
export const maskedEmail = (email: string) => {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 1)}…@${domain}`;
};

export const SHARING_LEVEL_DESCRIPTIONS: Record<DevotionalSharingLevel, string> = {
  count: "Whether you did it that day",
  passage: "Done plus the passage",
  everything: "Done, passage, Notes and Prayer",
};

/** What an invite says the group shares. The level is missing for the minutes the web app is newer than the server. */
export const inviteSharingNote = (level: DevotionalSharingLevel | undefined) =>
  `${level ? `Shares: ${SHARING_LEVEL_DESCRIPTIONS[level].toLowerCase()}. ` : ""}Shares from the day you join.`;

/** How long a new level waits before members are told, so a few changes in a row make one notice. */
export const LEVEL_NOTICE_DELAY_MS = 5 * 60 * 1000;
/** The least time between two of those notices from one group. */
export const LEVEL_NOTICE_GAP_MS = 60 * 60 * 1000;

const LEVEL_NOTICE_WORDS: Record<DevotionalSharingLevel, string> = {
  count: "only whether you did your devotional",
  passage: "whether you did your devotional, and the passage",
  everything: "whether you did your devotional, the passage, your notes and your prayer",
};

/** What members are told when the owner changes the group's level. */
export const levelNoticeText = (groupName: string, level: DevotionalSharingLevel) => ({
  title: `${groupName} changed its sharing level`,
  body: `It's now ${SHARING_LEVEL_LABELS[level]}: ${LEVEL_NOTICE_WORDS[level]}. You won't share more unless you choose to. Tap to choose what you share.`,
});

const isDevotionalSharingLevel = (value: unknown): value is DevotionalSharingLevel =>
  typeof value === "string" && (DEVOTIONAL_SHARING_LEVELS as readonly string[]).includes(value);

export const effectiveSharingLevel = (
  groupLevel: DevotionalSharingLevel,
  personalLevel: DevotionalSharingLevel | null | undefined
): DevotionalSharingLevel => {
  if (!personalLevel) return groupLevel;
  return SHARING_LEVEL_RANK[personalLevel] < SHARING_LEVEL_RANK[groupLevel] ? personalLevel : groupLevel;
};

export const highestSharingLevel = (
  levels: readonly DevotionalSharingLevel[]
): DevotionalSharingLevel | null => {
  let best: DevotionalSharingLevel | null = null;
  for (const level of levels) {
    if (!best || SHARING_LEVEL_RANK[level] > SHARING_LEVEL_RANK[best]) best = level;
  }
  return best;
};

export const isDevotionalDone = (entry: { passage?: string } | null | undefined): boolean =>
  Boolean(entry?.passage && entry.passage.trim().length > 0);

export const isDateInRange = (date: string, startDate: string, endDate: string): boolean =>
  date >= startDate && date <= endDate;

type GroupPhase = "upcoming" | "active" | "ended";

type GroupDates = { startDate: string; endDate: string };

export const groupPhase = ({ startDate, endDate }: GroupDates, today: string): GroupPhase =>
  today < startDate ? "upcoming" : today > endDate ? "ended" : "active";

export const featuredGroup = <G extends GroupDates & { id: string }>(
  groups: readonly G[],
  today: string,
  lastOpened: string | null
): G | undefined => {
  const active = groups.filter((group) => groupPhase(group, today) === "active");
  const upcoming = groups.filter((group) => groupPhase(group, today) === "upcoming");
  return (
    active.find(({ id }) => id === lastOpened) ??
    active.sort((a, b) => b.startDate.localeCompare(a.startDate)).at(0) ??
    upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate)).at(0)
  );
};

const RECENT_DAYS = 14;

export const endedRecently = (endDate: string, today: string): boolean =>
  endDate < today && endDate >= shiftDay(today, -RECENT_DAYS);

export const validateGroupInput = (input: {
  name: string;
  startDate: string;
  endDate: string;
  sharingLevel: unknown;
}):
  | { ok: true; normalized: { name: string; startDate: string; endDate: string; sharingLevel: DevotionalSharingLevel } }
  | { ok: false; error: string } => {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Give the group a name." };
  if (name.length > MAX_GROUP_NAME_LENGTH) {
    return { ok: false, error: `Group name can be at most ${MAX_GROUP_NAME_LENGTH} characters.` };
  }
  const startDate = parseDayKey(input.startDate);
  if (!startDate) return { ok: false, error: "Choose a valid start date." };
  const endDate = parseDayKey(input.endDate);
  if (!endDate) return { ok: false, error: "Choose a valid end date." };
  if (endDate < startDate) {
    return { ok: false, error: "End date must be on or after the start date." };
  }
  if (!isDevotionalSharingLevel(input.sharingLevel)) {
    return { ok: false, error: "Choose a sharing level." };
  }
  return {
    ok: true,
    normalized: {
      name,
      startDate,
      endDate,
      sharingLevel: input.sharingLevel,
    },
  };
};

export const firstNameOf = (name: string | null | undefined): string => {
  const first = (name ?? "").trim().split(/\s+/).filter(Boolean)[0];
  return first || "Someone";
};

const normalizePokeMessage = (raw: string): string => raw.replace(/\s+/g, " ").trim();

export const pokeMessageLength = (raw: string): number => Array.from(normalizePokeMessage(raw)).length;

export const cleanPokeMessage = (
  raw: string | undefined
): { ok: true; message: string | null } | { ok: false; error: string } => {
  if (raw === undefined) return { ok: true, message: null };
  const cleaned = normalizePokeMessage(raw);
  if (!cleaned) return { ok: true, message: null };
  if (Array.from(cleaned).length > MAX_POKE_MESSAGE_LENGTH) {
    return { ok: false, error: `Message can be at most ${MAX_POKE_MESSAGE_LENGTH} characters.` };
  }
  return { ok: true, message: cleaned };
};

export const pokeCooldownLabel = (remainingMs: number): string => {
  const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  return `${minutes} min`;
};

let sydneyParts: Intl.DateTimeFormat | null = null;

export const sydneyDateTime = (ms: number): { date: string; hour: number; minute: number } => {
  sydneyParts ??= new Intl.DateTimeFormat("en-AU", {
    timeZone: SYDNEY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = sydneyParts.formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    hour: Number(part("hour")) % 24,
    minute: Number(part("minute")),
  };
};

type CompletionTier = "neutral" | "zero" | "low" | "mid" | "high" | "full";

export const completionTier = (done: number, total: number, future: boolean): CompletionTier => {
  if (future || total <= 0) return "neutral";
  if (done >= total) return "full";
  if (done <= 0) return "zero";
  const ratio = done / total;
  if (ratio >= 0.75) return "high";
  if (ratio >= 0.5) return "mid";
  return "low";
};

export const initialGroupMonth = (
  today: string,
  startDate: string,
  endDate: string
): { year: number; month: number } => {
  const anchor = today < startDate ? startDate : today > endDate ? endDate : today;
  const [year, month] = anchor.split("-").map(Number);
  return { year, month };
};

export const monthWithinRange = (
  year: number,
  month: number,
  startDate: string,
  endDate: string
): { hasPrev: boolean; hasNext: boolean } => {
  const [sy, sm] = startDate.split("-").map(Number);
  const [ey, em] = endDate.split("-").map(Number);
  const current = year * 12 + month;
  return {
    hasPrev: current > sy * 12 + sm,
    hasNext: current < ey * 12 + em,
  };
};

export const monthOverlapsRange = (year: number, month: number, startDate: string, endDate: string): boolean => {
  const key = `${year}-${String(month).padStart(2, "0")}`;
  return key >= startDate.slice(0, 7) && key <= endDate.slice(0, 7);
};

export const formatGroupDay = (day: string): string => formatGroupDateRange(day, day);

export const formatGroupDateRange = (startDate: string, endDate: string): string => {
  const fmt = (key: string, includeYear: boolean) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Intl.DateTimeFormat("en-AU", {
      day: "numeric",
      month: "short",
      ...(includeYear ? { year: "numeric" } : {}),
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  };
  if (startDate === endDate) return fmt(startDate, true);
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  return `${fmt(startDate, !sameYear)} - ${fmt(endDate, true)}`;
};
