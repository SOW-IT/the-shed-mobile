// Splits CI's Web sweep across parallel jobs. A full sweep opens every route
// once per role (324 screens, ~20 min in one job), so the plan picks a shard
// count from the number of screens and each job opens every n-th one.

/** Screens one shard is meant to hold: about 4 min at ~3.6 s a screen. */
const SCREENS_PER_SHARD = 60;
export const MAX_SHARDS = 4;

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
 * The (role, route) screens a shard opens: every n-th screen of the full
 * role-by-route list, so each shard gets a mix of roles and areas (slow
 * screens like the World cluster together in the map). Roles keep their
 * order; a role with no screens in this shard is dropped, so it's not signed
 * in for nothing.
 */
export const shardScreens = (roles, routes, shard) =>
  roles
    .map((role, roleIndex) => ({
      role,
      routes: shard
        ? routes.filter((_, routeIndex) => (roleIndex * routes.length + routeIndex) % shard.total === shard.index - 1)
        : routes,
    }))
    .filter(({ routes: picked }) => picked.length > 0);
