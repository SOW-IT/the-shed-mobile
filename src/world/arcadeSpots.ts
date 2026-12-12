import { lookFor, OBSTACLES } from "../../shared/world";

type Spot = { x: number; z: number };

const ARCADE = OBSTACLES.find((o) => o.id === "arcade")!;

/**
 * Where people stand at the Garden's arcade, one each, so everyone there can
 * be seen and tapped on their own. Two rows on the cabinet's right: the front
 * row far enough apart that names side by side don't run into each other,
 * the back row between them and far enough back that a head and name there
 * show above the two in front. The front row fills first, from the cabinet
 * out, as it's the row the arcade's games don't cover on your own screen.
 * Six is what fits: further right is the Chapel's pad, further forward
 * stands over the cabinet and its tap target, and on its left is the hedge.
 * The first is where everyone used to stand.
 */
export const ARCADE_SPOTS: readonly Spot[] = [
  { x: -2.2, z: 6.55 },
  { x: -0.95, z: 6.55 },
  { x: 0.3, z: 6.55 },
  { x: -1.575, z: 4.2 },
  { x: -0.325, z: 4.2 },
  { x: 0.925, z: 4.2 },
];

/**
 * Each time round the spots, everyone stands this far behind and to the
 * right of the spot, so a head shows in the gap beside the person on it.
 * Four times round is 24 spots, more than a room holds (20).
 */
const LAPS: readonly Spot[] = [
  { x: 0, z: 0 },
  { x: 0.62, z: -0.55 },
  { x: 0.31, z: -1.0 },
  { x: 0.93, z: -1.0 },
];
/** Every spot, all the way round. */
export const ARCADE_SPOT_COUNT = ARCADE_SPOTS.length * LAPS.length;
const ALL = ARCADE_SPOT_COUNT;

/** Standing this close to a spot is standing on it. */
const ON_SPOT = 0.12;

/**
 * Someone who walked to a spot is exactly on it. The Garden's arrival spots
 * are among the overflow spots, some within ON_SPOT of one, so being near a
 * spot doesn't mean you've been to the arcade.
 */
const WALKED_TO = 0.01;

/** The nth spot, going round again from the first after the last, each lap a little behind. */
export const arcadeSpot = (n: number): Spot => {
  const base = ARCADE_SPOTS[n % ARCADE_SPOTS.length];
  const lap = LAPS[Math.floor(n / ARCADE_SPOTS.length) % LAPS.length];
  return { x: base.x + lap.x, z: base.z + lap.z };
};

/** Which spot someone is on (or headed to), or null when it's none of them. */
export const arcadeSpotAt = (at: Spot, within = ON_SPOT): number | null => {
  for (let n = 0; n < ALL; n++) {
    const spot = arcadeSpot(n);
    if (Math.hypot(spot.x - at.x, spot.z - at.z) <= within) return n;
  }
  return null;
};

/**
 * The spot for someone coming to the arcade: the first nobody else is on or
 * headed to. Nobody moves when someone else comes or goes, since a spot is
 * picked once, on the way there. With every spot taken it goes round again.
 */
export const freeArcadeSpot = (others: readonly Spot[]): number => {
  const taken = new Set(others.map((o) => arcadeSpotAt(o)).filter((n): n is number => n !== null));
  for (let n = 0; n < ALL; n++) if (!taken.has(n)) return n;
  return others.length % ALL;
};

/**
 * Your spot at the arcade, from where you're headed and where everyone else
 * is: the one you walked to or are headed to, else the first free one.
 */
export const arcadeSpotFor = (headed: Spot | null, others: readonly Spot[]): Spot => {
  const mine = headed ? arcadeSpotAt(headed, WALKED_TO) : null;
  return arcadeSpot(mine ?? freeArcadeSpot(others));
};

/** Someone's walk: who, where it ends, and when it started. */
export type ArcadeClaim = Spot & { id: string; at: number };

/** A walk older than this has settled: its spot is kept over one picked just now. */
const SETTLED_MS = 3000;

/**
 * Where you belong at the arcade, when two people picked the same spot: two
 * who came at once can each pick one before either phone has heard of the
 * other. Someone settled there keeps it over someone who's only just come,
 * and between two alike, the lower id keeps it (a walk's start time can't
 * decide it: your own phone keeps its own for your walk). Each who doesn't
 * keep theirs takes the first spot nobody has picked, in the same order, so
 * every phone works it out the same and two people moving off one spot don't
 * both pick the next. Null when you're not at the arcade or keep your spot.
 */
export const arcadeSpotToMove = (mine: ArcadeClaim, others: readonly ArcadeClaim[], now: number): number | null => {
  if (arcadeSpotAt(mine) === null) return null;
  const fresh = (c: ArcadeClaim) => (now - c.at > SETTLED_MS ? 0 : 1);
  const claims = [mine, ...others.filter((o) => o.id !== mine.id)]
    .map((c) => ({ ...c, spot: arcadeSpotAt(c) }))
    .filter((c): c is ArcadeClaim & { spot: number } => c.spot !== null)
    .sort((a, b) => fresh(a) - fresh(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const picked = new Set(claims.map((c) => c.spot));
  const held = new Set<number>();
  for (const c of claims) {
    let spot = c.spot;
    if (held.has(spot)) {
      spot = 0;
      while (spot < ALL && (picked.has(spot) || held.has(spot))) spot++;
      if (spot === ALL) spot = c.spot;
    }
    held.add(spot);
    if (c.id === mine.id) return spot === c.spot ? null : spot;
  }
  return null;
};

/** The way someone standing at the arcade faces: towards the cabinet. */
export const faceArcade = (at: Spot) => Math.atan2(ARCADE.x - at.x, ARCADE.z - at.z);

const CROWD_NAMES = ["Ada", "Ben", "Cal", "Dot", "Eve", "Fay", "Gil", "Hal"];

/**
 * `?preview=arcade-crowd`: eight made-up people at the arcade, on the spots
 * after the first (which is left for you), two of them round again, for the
 * sweep's and verify's screenshots. They're only on your screen.
 */
export const ARCADE_CROWD = CROWD_NAMES.map((first, i) => {
  const at = arcadeSpot(i + 1);
  return {
    memberId: `preview-crowd-${i}`,
    name: `${first} Test`,
    look: lookFor(`${first.toLowerCase()}.test@example.com`),
    walk: { fromX: at.x, fromZ: at.z, toX: at.x, toZ: at.z, startedAt: 0 },
  };
});
