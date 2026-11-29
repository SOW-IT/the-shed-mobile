// The machine's verdict on before and after screenshots. Both are taken in
// the same run, from the same seed and the same frozen status bar, so a
// screen the diff can't reach should come out the same. Each pair is:
//
//   same        within the tolerance
//   changed     past it, on a screen of an area the diff touches (or any
//               screen, for a core change): expected, for a person to look at
//   unexpected  past it, on a screen of no area the diff touches: fails the run
//   noisy       past it, on a screen in visual-noise.json (one that shows
//               the time, say): reported, never fails
//   new / gone  only after, or only before (the route list changed)
import { allRoutes, classify, routeSlug } from "./verifyPlan.mjs";

/** Share of a screen's pixels that may change before it counts as changed. */
const TOLERANCE = 0.001;

/** "admin-world_sheet_arcade" → the route template and the areas that list it. */
export const screenRoute = (name, map) => {
  const slug = name.replace(/^[a-z]+-/, "");
  const template = allRoutes(map).find((route) => routeSlug(route) === slug) ?? null;
  const areas = template ? Object.entries(map.areas).filter(([, area]) => area.routes.includes(template)).map(([area]) => area) : [];
  return { template, areas };
};

/** The areas the changed files belong to, and whether any of them is core. */
export const touched = (changed, map) => {
  const kinds = changed.map((file) => classify(file, map));
  return { core: kinds.some((k) => k.kind === "core" || k.kind === "unmapped"), areas: [...new Set(kinds.flatMap((k) => k.areas ?? []))] };
};

/**
 * @param {{ platform: string, name: string, ratio: number | null, side?: "before" | "after" }[]} pairs ratio null when one side is missing (`side` says which exists)
 * @param {{ map: object, changed: string[], noise: { route: string, reason: string }[], tolerance?: number }} context
 */
export const judgeScreens = (pairs, { map, changed, noise, tolerance = TOLERANCE }) => {
  const scope = touched(changed, map);
  return pairs.map(({ platform, name, ratio, side }) => {
    const { template, areas } = screenRoute(name, map);
    const base = { platform, name, route: template, areas, ratio };
    if (ratio === null) return { ...base, verdict: side === "before" ? "gone" : "new" };
    if (ratio <= tolerance) return { ...base, verdict: "same" };
    const quiet = noise.find((entry) => entry.route === template);
    if (quiet) return { ...base, verdict: "noisy", reason: quiet.reason };
    return { ...base, verdict: scope.core || areas.some((area) => scope.areas.includes(area)) ? "changed" : "unexpected" };
  });
};

const percent = (ratio) => `${(ratio * 100).toFixed(2)}%`;

/** One line for the step: counts per verdict, then the screens a person should open. */
export const describeScreens = (results) => {
  const count = (verdict) => results.filter((r) => r.verdict === verdict);
  const parts = [`${count("same").length} of ${results.length} screens the same`];
  const changed = count("changed");
  if (changed.length > 0) parts.push(`changed where the diff reaches: ${changed.map((r) => `${r.platform} ${r.name} ${percent(r.ratio)}`).join(", ")}`);
  const unexpected = count("unexpected");
  if (unexpected.length > 0) parts.push(`changed where the diff doesn't reach: ${unexpected.map((r) => `${r.platform} ${r.name} ${percent(r.ratio)}`).join(", ")}`);
  const noisy = count("noisy");
  if (noisy.length > 0) parts.push(`${noisy.length} noisy (in visual-noise.json)`);
  const other = [...count("new"), ...count("gone")];
  if (other.length > 0) parts.push(`${other.map((r) => `${r.platform} ${r.name} ${r.verdict}`).join(", ")}`);
  return parts.join("; ");
};

/**
 * Reads scripts/verify/visual-noise.json: routes whose screens never stop
 * changing between two renders of the same code, each with why. An entry for
 * a route the map doesn't have is an error.
 */
export const parseNoise = (json, map) => {
  const entries = JSON.parse(json);
  if (!Array.isArray(entries)) throw new Error("visual-noise.json must be an array");
  const routes = allRoutes(map);
  return entries.map((entry, i) => {
    if (typeof entry?.route !== "string" || !routes.includes(entry.route)) throw new Error(`visual-noise.json entry ${i + 1}: "${entry?.route}" isn't a route in the feature map`);
    if (typeof entry.reason !== "string" || entry.reason.trim() === "") throw new Error(`visual-noise.json entry ${i + 1} needs a "reason"`);
    return { route: entry.route, reason: entry.reason };
  });
};
