import { walkPoints, WORLD_PLACE, type Walk } from "./world";

export const FOUNTAIN = { x: 0, z: -2.4 } as const;
const FOUNTAIN_REACH = 2.5;
const FOUNTAIN_HEAL = 4;
export const FOUNTAIN_EVERY_MS = 10_000;

export const byFountain = (place: string, at: { x: number; z: number }) => place === WORLD_PLACE && Math.hypot(at.x - FOUNTAIN.x, at.z - FOUNTAIN.z) <= FOUNTAIN_REACH;

export const walkStaysByFountain = (walk: Walk) => walkPoints(walk).every((point) => byFountain(WORLD_PLACE, point));

export type Rest = { hp?: number; restSince?: number };

const ticksSince = (restSince: number, now: number) => Math.floor(Math.max(0, now - restSince) / FOUNTAIN_EVERY_MS);

export const hpNow = (rest: Rest, most: number, now: number) => {
  const hp = Math.max(1, Math.min(most, Math.floor(rest.hp ?? most)));
  return rest.restSince === undefined ? hp : Math.min(most, hp + FOUNTAIN_HEAL * ticksSince(rest.restSince, now));
};

export const nextHealAt = (rest: Rest, most: number, now: number) =>
  rest.restSince === undefined || hpNow(rest, most, now) >= most ? null : Math.max(now, rest.restSince) + FOUNTAIN_EVERY_MS - (Math.max(0, now - rest.restSince) % FOUNTAIN_EVERY_MS);

export const restAfter = (rest: Rest, most: number, resting: boolean, now: number, arrivesAt = now, stays = false): Required<Record<keyof Rest, number | undefined>> | null => {
  const since = rest.restSince;
  if (since === undefined && !resting) return null;
  if (resting && stays && since !== undefined && since <= now) return null;
  const hp = hpNow(rest, most, now);
  const settled = hp < most ? hp : undefined;
  if (!resting || settled === undefined) return since === undefined ? null : { hp: settled, restSince: undefined };
  const restSince = Math.max(now, arrivesAt);
  return since === restSince && rest.hp === hp ? null : { hp, restSince };
};

export const hpToKeep = (hp: number, most: number) => (Number.isFinite(hp) && hp < most ? Math.max(1, Math.floor(hp)) : undefined);
