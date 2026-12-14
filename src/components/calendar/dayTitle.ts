import { dateFormat } from "@shared/dateFormat";

const DAY_TITLE = { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" } as const;

// "Wednesday 4 November" for "2026-11-04".
export const dayTitle = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return dateFormat(DAY_TITLE).format(new Date(Date.UTC(y, m - 1, d)));
};
