#!/usr/bin/env node
// Serves a web build (`expo export --platform web`) the way the live site does (vercel.json): a file if there is
// one, else index.html for the app to route. verify opens screens from it in CI (scripts/verify.mjs, --built).
//
//   node scripts/serve-web.mjs --dir dist --port 8192
import { existsSync, readFileSync, statSync } from "node:fs";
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

/** @param {string} dir */
export const webServer = (dir) =>
  createServer((request, response) => {
    const file = fileFor(dir, new URL(request.url, "http://localhost").pathname);
    if (!file) return void response.writeHead(404).end();
    response.writeHead(200, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
      // The names under _expo and assets carry a hash of what's in them.
      "cache-control": file.endsWith(".html") ? "no-cache" : "public, max-age=31536000, immutable",
    });
    response.end(readFileSync(file));
  });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (name) => process.argv[process.argv.indexOf(`--${name}`) + 1];
  const dir = arg("dir");
  const port = Number(arg("port"));
  if (!existsSync(join(dir, "index.html"))) throw new Error(`no index.html in ${dir}: build it first`);
  webServer(dir).listen(port, () => console.log(`serving ${dir} on :${port}`));
}
