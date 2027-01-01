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

/**
 * The Outpost's bonfire, the ring of stones drawn in its field (field-outpost.jpg), at (13.3, 9.1) of its 19.8 by 14.6
 * drawing, below the road between the three gates (docs/plains/plans/map-layouts/layouts.mjs). Daniel, 11 Dec: "make
 * the bonfire like the fountain in the garden and going near it allows you to be healed". It heals by the fountain's
 * rule: the same reach, tick and amount.
 */
export const BONFIRE = { x: 3.4, z: 1.1 } as const;

/**
 * The Lantern Camp's campfire, in the middle of its chamber and a little up from the path between its gates
 * (field-cave-camp.jpg draws it here). It heals as The Outpost's bonfire does.
 */
export const CAMPFIRE = { x: 0.2, z: 5.6 } as const;

/** Where resting heals: one rule for each. The Garden's world (Convex) and the rest maps' rooms all read this list. */
export const HEALING_SPOTS: readonly { place: string; x: number; z: number; reach: number }[] = [
  { place: WORLD_PLACE, ...FOUNTAIN, reach: FOUNTAIN_REACH },
  { place: "outpost", ...BONFIRE, reach: FOUNTAIN_REACH },
  { place: "cavecamp", ...CAMPFIRE, reach: FOUNTAIN_REACH },
];

export const healingSpotAt = (place: string, at: { x: number; z: number }) => HEALING_SPOTS.find((spot) => spot.place === place && Math.hypot(at.x - spot.x, at.z - spot.z) <= spot.reach) ?? null;

export const byFountain = (place: string, at: { x: number; z: number }) => place === WORLD_PLACE && healingSpotAt(place, at) !== null;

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
