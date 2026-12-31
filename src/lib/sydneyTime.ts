import { dateFormat } from "../../shared/dateFormat";
import { SYDNEY_TIME_ZONE } from "../../shared/flow";

// Kept in constants, so each finds its formatter at once (dateFormat): these
// run once per row of a list.
const DAY = { timeZone: SYDNEY_TIME_ZONE, day: "numeric", month: "short", year: "numeric" } as const;
const DATE_TIME = { ...DAY, hour: "numeric", minute: "2-digit" } as const;
const TIME = { timeZone: SYDNEY_TIME_ZONE, hour: "numeric", minute: "2-digit" } as const;
// A formatter throws on a time that isn't one, where toLocaleString said so.
const shown = (format: Intl.DateTimeFormat, ms: number) => {
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? "Invalid Date" : format.format(date);
};

export const sydneyDay = (ms: number) => shown(dateFormat(DAY), ms);

export const dayOfKey = (key: string) => sydneyDay(Date.parse(`${key}T02:00:00Z`));

export const sydneyDateTime = (ms: number) =>
  shown(dateFormat(DATE_TIME), ms)
    .replace(/[  ]/g, " ");

export const sydneyTime = (ms: number) =>
  shown(dateFormat(TIME), ms)
    .replace(/[\u202f\u00a0]/g, " ");
