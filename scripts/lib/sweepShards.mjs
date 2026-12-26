// Splits CI's Web sweep across parallel jobs. A full sweep opens every route
// once per role (500 screens, over half an hour in one job), so the plan picks a shard
// count from the number of screens and each job opens every n-th one.

/** Screens one shard is meant to hold: about 4 min at ~3.6 s a screen. */
const SCREENS_PER_SHARD = 60;
/**
 * The most jobs the Web sweep opens screens in (main and the merge queue).
 * At 4, main's full sweep took 13-17 min a shard (#662). At 6 a full sweep
 * shard has about 105 screens, roughly 10 min with setup. Verify web's screen
 * shards have a cap of their own (verifyCi.mjs, MAX_SCREEN_SHARDS).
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

/**
 * Matches the path of the file Metro builds the World into, read from the screen that loads it (src/app/world.tsx). The
 * sweep had the name written in: once #1011 renamed the file, every sweep of the World from Metro waited its full three
 * minutes for the old one.
 * @param {string} screen the source of src/app/world.tsx
 */
export const worldChunk = (screen) => {
  const name = /import\("@\/world\/(\w+)"\)/.exec(screen)?.[1];
  if (!name) throw new Error('src/app/world.tsx no longer has an import("@/world/...") to name the World\'s file');
  return new RegExp(`/${name}\\.bundle$`);
};

export const evenLanes = (passes) =>
  passes
    .toSorted((a, b) => b.routes.length - a.routes.length)
    .reduce(
      ([shorter, longer], pass) => [[...shorter, pass], longer].toSorted((a, b) => screensIn(a) - screensIn(b)),
      [[], []],
    )
    .filter((lane) => lane.length > 0);

const screensIn = (lane) => lane.reduce((sum, { routes }) => sum + routes.length, 0);
