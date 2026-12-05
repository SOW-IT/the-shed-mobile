import { walkPoints, WORLD_PLACE, type Walk } from "./world";

export const FOUNTAIN = { x: 0, z: -2.4 } as const;
/**
 * How close to the fountain's middle you heal: its basin (0.8) and a step more
 * (Daniel, 4 Dec: "only start healing when you are in the area of the
 * fountain"). Was 2.5. Convex decides who rests with it; the Garden draws it.
 */
export const FOUNTAIN_REACH = 1.6;
/**
 * HP the fountain gives back every 10 s: 12% of your most HP, and at least 8
 * (Daniel, 4 Dec: "the health should be increased (from 4 at lvl 1) and more
 * depending on your total health per tick"). Was a flat 4 at every level.
 */
export const healPerTick = (most: number) => Math.max(8, Math.round(most * 0.12));
export const FOUNTAIN_EVERY_MS = 10_000;

export const byFountain = (place: string, at: { x: number; z: number }) => place === WORLD_PLACE && Math.hypot(at.x - FOUNTAIN.x, at.z - FOUNTAIN.z) <= FOUNTAIN_REACH;

export const walkStaysByFountain = (walk: Walk) => walkPoints(walk).every((point) => byFountain(WORLD_PLACE, point));

export type Rest = { hp?: number; restSince?: number };

const ticksSince = (restSince: number, now: number) => Math.floor(Math.max(0, now - restSince) / FOUNTAIN_EVERY_MS);

export const hpNow = (rest: Rest, most: number, now: number) => {
  const hp = Math.max(1, Math.min(most, Math.floor(rest.hp ?? most)));
  return rest.restSince === undefined ? hp : Math.min(most, hp + healPerTick(most) * ticksSince(rest.restSince, now));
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

export const restForCap = (rest: Rest, oldMost: number, newMost: number, now: number): Required<Record<keyof Rest, number | undefined>> => {
  if (rest.hp === undefined) return { hp: undefined, restSince: undefined };
  const current = hpNow(rest, oldMost, now);
  if (current >= oldMost) return { hp: undefined, restSince: undefined };
  const kept = hpToKeep(current, newMost);
  if (kept === undefined) return { hp: undefined, restSince: undefined };
  const since = rest.restSince;
  const restSince = since === undefined ? undefined : since + ticksSince(since, now) * FOUNTAIN_EVERY_MS;
  return { hp: kept, restSince };
};
