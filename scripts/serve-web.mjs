#!/usr/bin/env node
// Serves a web build (`expo export --platform web`) the way the live site does (vercel.json): a file if there is
// one, else index.html for the app to route. verify opens screens from it in CI (scripts/verify.mjs, --built).
//
//   node scripts/serve-web.mjs --dir dist --port 8192 [--swap from=to,from=to]
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";

const TYPES = {
  ".css": "text/css", ".html": "text/html; charset=utf-8", ".ico": "image/x-icon", ".jpg": "image/jpeg", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".otf": "font/otf", ".png": "image/png", ".svg": "image/svg+xml",
  ".ttf": "font/ttf", ".wasm": "application/wasm", ".wav": "audio/wav", ".webp": "image/webp", ".woff2": "font/woff2",
};
/** The build's own files. A missing one is a 404, not index.html: a script that is really a page fails in a confusing way. */
const BUILT = /^\/(_expo|assets)\//;

/**
 * The file a path is served from, or null for a 404.
 * @param {string} dir
 * @param {string} pathname as it came in the URL
 */
export const fileFor = (dir, pathname) => {
  let path;
  try {
    // normalize() on a path from the root can't climb out of it.
    path = normalize(decodeURIComponent(pathname));
  } catch {
    return null;
  }
  const file = join(dir, path);
  if (existsSync(file) && statSync(file).isFile()) return file;
  return BUILT.test(path) ? null : join(dir, "index.html");
};

/**
 * "from=to,from=to" as pairs. A build holds the addresses of the backend it was made for, so verify's second lane
 * swaps them for its own backend's as the scripts are served, instead of building the app twice.
 * @param {string | undefined} text
 */
export const parseSwaps = (text) =>
  (text ?? "").split(",").filter(Boolean).map((pair) => {
    const [from, to, ...rest] = pair.split("=");
    if (!from || !to || rest.length > 0) throw new Error(`--swap ${pair}: it takes from=to`);
    return [from, to];
  });

/**
 * Stops a second lane that would talk to the first one's backend: both hold the same people, so its checks would mostly
 * pass. Every address must be in one of the build's scripts, as webServer swaps it only there.
 * @param {string} dir
 * @param {string[][]} swaps
 * @param {string[]} [mayMiss] addresses a build needn't hold
 */
export const checkSwaps = (dir, swaps, mayMiss = []) => {
  if (swaps.length === 0) return;
  const texts = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((file) => /\.(js|html|json|css|map)$/.test(file)).map((file) => ({ file, text: readFileSync(join(dir, file), "utf8") }));
  for (const [from] of swaps) {
    const holding = texts.filter(({ text }) => text.includes(from)).map(({ file }) => file);
    if (holding.length === 0 && !mayMiss.includes(from)) throw new Error(`no script of the build holds ${from}, so --lanes can't point it at a second backend`);
    const other = holding.find((file) => extname(file) !== ".js");
    if (other) throw new Error(`${other} holds ${from}, and only scripts are pointed at a second backend`);
  }
};

/**
 * @param {string} dir
 * @param {string[][]} [swaps]
 */
export const webServer = (dir, swaps = []) =>
  createServer((request, response) => {
    const file = fileFor(dir, new URL(request.url, "http://localhost").pathname);
    if (!file) return void response.writeHead(404).end();
    response.writeHead(200, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
      // The names under _expo and assets carry a hash of what's in them.
      "cache-control": file.endsWith(".html") ? "no-cache" : "public, max-age=31536000, immutable",
    });
    if (swaps.length === 0 || extname(file) !== ".js") return void response.end(readFileSync(file));
    response.end(swaps.reduce((text, [from, to]) => text.replaceAll(from, to), readFileSync(file, "utf8")));
  });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (name) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : undefined);
  const dir = arg("dir");
  const port = Number(arg("port"));
  if (!existsSync(join(dir, "index.html"))) throw new Error(`no index.html in ${dir}: build it first`);
  webServer(dir, parseSwaps(arg("swap"))).listen(port, () => console.log(`serving ${dir} on :${port}`));
}
