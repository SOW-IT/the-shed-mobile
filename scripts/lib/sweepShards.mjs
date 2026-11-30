// Splits CI's Web sweep across parallel jobs. A full sweep opens every route
// once per role (500 screens, over half an hour in one job), so the plan picks a shard
// count from the number of screens and each job opens every n-th one.

/** Screens one shard is meant to hold: about 4 min at ~3.6 s a screen. */
const SCREENS_PER_SHARD = 60;
/**
 * The most jobs that open screens side by side, for the sweep and for Verify
 * web's screen shards alike (scripts/lib/verifyCi.mjs): one number, so the
 * two never drift apart. At 4, main's full sweep took 13-17 min a shard and a
 * core change's verify shards 28-30 min (#662). At 6 a full sweep shard has
 * about 85 screens, roughly 9 min with setup.
 */
export const MAX_SHARDS = 6;

/** How many jobs a sweep of `routeCount` routes over `roleCount` roles needs. */
export const shardCount = (routeCount, roleCount = 4) =>
  routeCount <= 0 ? 0 : Math.min(MAX_SHARDS, Math.ceil((routeCount * roleCount) / SCREENS_PER_SHARD));

/** Reads "--shard 2/4" into { index: 2, total: 4 }; null when absent. */
export const parseShard = (value) => {
  if (value == null) return null;
  const match = /^(\d+)\/(\d+)$/.exec(value);
  const index = match ? Number(match[1]) : NaN;
  const total = match ? Number(match[2]) : NaN;
  if (!(total >= 1 && index >= 1 && index <= total)) throw new Error(`--shard wants i/n with 1 <= i <= n, got "${value}"`);
  return { index, total };
};

/**
 * The (role, route) screens a shard opens. Route r as role i goes to shard
 * (r + i) mod n: each role's routes are dealt round the shards, and the next
 * role starts one shard on, so a route's roles land in different shards
 * (slow screens like the World's sit together in the map, and every role
 * opens them). Every n-th screen of the flat role-by-route list would put all
 * of a route's roles in one shard whenever n divides the route count. Roles
 * keep their order; a role with no screens in this shard is dropped, so it's
 * not signed in for nothing. A role's index is its place among all four
 * (placeOf), so passing fewer roles moves no screen to another shard.
 */
export const shardScreens = (roles, routes, shard) =>
  roles
    .map((role, given) => ({
      role,
      routes: shard
        ? routes.filter((_, routeIndex) => (placeOf(role, given) + routeIndex) % shard.total === shard.index - 1)
        : routes,
    }))
    .filter(({ routes: picked }) => picked.length > 0);

/**
 * A role's place in the deal: its place among all four, not in the list
 * given, so a screen goes to the same shard whichever roles a run opens.
 * Verify web opens a PR's base as signed out and admin and the PR as all
 * four (verify --all-roles), and each before and after pair must land in
 * the same job to be compared. A role is a name, or sweep.mjs's [name, email].
 */
const ROLE_ORDER = ["out", "leader", "staff", "admin"];
const placeOf = (role, given) => {
  const place = ROLE_ORDER.indexOf(Array.isArray(role) ? role[0] : role);
  return place === -1 ? given : place;
};
