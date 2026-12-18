// The app's import graph as the web export sees it: which files each file
// imports (static imports, re-exports, require of a source file) and which it
// loads lazily with import(). Type-only imports are left out: they don't
// reach the bundle. Paths resolve the way Metro does for web: "@/" is src/,
// "@shared/" is shared/, and a .web file wins over the plain one.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const EXTENSIONS = [".web.tsx", ".web.ts", ".tsx", ".ts", ".web.js", ".js", "/index.web.tsx", "/index.tsx", "/index.ts"];
const STATIC = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/g;
const REQUIRE = /\brequire\(\s*["']([^"']+)["']\s*\)/g;
const LAZY = /\bimport\(\s*["']([^"']+)["']\s*\)/g;

export const importGraph = (root) => {
  const resolveFrom = (from, spec) => {
    let base;
    if (spec.startsWith("@/")) base = join(root, "src", spec.slice(2));
    else if (spec.startsWith("@shared/")) base = join(root, "shared", spec.slice(8));
    else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
    else return null;
    if (/\.(tsx?|m?js)$/.test(base) && existsSync(base)) return base;
    const found = EXTENSIONS.map((extension) => base + extension).find((candidate) => existsSync(candidate));
    return found ?? null;
  };
  const cache = new Map();
  const edges = (file) => {
    if (!cache.has(file)) {
      const source = readFileSync(file, "utf8");
      const found = (pattern) =>
        new Set([...source.matchAll(pattern)].map((match) => resolveFrom(file, match[1])).filter((path) => path !== null && /\.(tsx?|m?js)$/.test(path)));
      cache.set(file, { imports: new Set([...found(STATIC), ...found(REQUIRE)]), lazy: found(LAZY) });
    }
    return cache.get(file);
  };
  /** Every file the given files reach through static imports, stopping at `stop`. */
  const reach = (files, stop = new Set()) => {
    const seen = new Set();
    const queue = [...files];
    while (queue.length > 0) {
      const file = queue.pop();
      if (seen.has(file) || stop.has(file)) continue;
      seen.add(file);
      queue.push(...edges(file).imports);
    }
    return seen;
  };
  const walk = (dir) =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  const routes = walk(join(root, "src/app")).filter((path) => /\.tsx?$/.test(path) && !/\.test\./.test(path));
  const fromRoutes = reach(routes);
  // Every import() target found from the routes or from another lazy file.
  const lazyRoots = new Set();
  const scanned = new Set();
  const queue = [...fromRoutes];
  while (queue.length > 0) {
    const file = queue.pop();
    if (scanned.has(file)) continue;
    scanned.add(file);
    for (const target of edges(file).lazy) {
      if (fromRoutes.has(target) || lazyRoots.has(target)) continue;
      lazyRoots.add(target);
      queue.push(...reach([target], fromRoutes));
    }
  }
  const name = (path) => relative(root, path);
  return {
    routes: routes.map(name),
    /** Files a route imports, directly or through others. */
    fromRoutes: new Set([...fromRoutes].map(name)),
    /** For each lazily loaded file, the files it brings that no route imports. */
    lazy: new Map([...lazyRoots].map((path) => [name(path), new Set([...reach([path], fromRoutes)].map(name))])),
    imports: (file) => new Set([...edges(join(root, file)).imports].map(name)),
  };
};
