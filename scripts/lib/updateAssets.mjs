import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

export const EXPO_ASSET_LIMIT = 1000;
export const UPDATE_ASSET_LIMIT = 975;
export const PLATFORMS = ["ios", "android"];

export const PACKAGE_ASSETS = {
  ios: 24,
  android: 27,
  measuredWith: { "expo-router": "58.0.33", "@expo/vector-icons": "15.1.1" },
};

const SOURCE_FOLDERS = ["src", "shared"];
const CODE = /\.(tsx?|jsx?|mjs|cjs)$/;
const TEST = /\.(test|spec)\.[^.]+$/;
const ASSET_EXTENSIONS = "bmp|gif|jpg|jpeg|png|psd|svg|webp|xml|m4v|mov|mp4|mpeg|mpg|webm|aac|aiff|caf|m4a|mp3|wav|html|pdf|yaml|yml|otf|ttf|zip|woff|woff2|heic|avif|db";
const ASSET_REQUIRE = new RegExp(`require\\(\\s*["']([^"']+\\.(?:${ASSET_EXTENSIONS}))["']\\s*\\)`, "g");
const ALIASES = [
  ["@/assets/", "assets/"],
  ["@/", "src/"],
  ["@shared/", "shared/"],
];

const codeFiles = (folder) =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : codeFiles(path);
    return CODE.test(entry.name) && !TEST.test(entry.name) ? [path] : [];
  });

const target = (root, file, request) => {
  if (request.startsWith(".")) return resolve(dirname(file), request);
  const alias = ALIASES.find(([prefix]) => request.startsWith(prefix));
  if (alias) return join(root, alias[1], request.slice(alias[0].length));
  const inPackage = join(root, "node_modules", request);
  return existsSync(inPackage) ? inPackage : null;
};

const SCALE = /^@\d+(\.\d+)?x$/;

export const requiredAssets = (root = ROOT) => {
  const listings = new Map();
  const listing = (folder) => {
    if (!listings.has(folder)) listings.set(folder, existsSync(folder) ? readdirSync(folder) : []);
    return listings.get(folder);
  };
  const withScales = (path) => {
    const [folder, ext] = [dirname(path), extname(path)];
    const stem = basename(path, ext);
    const scaled = listing(folder).filter((name) => name.startsWith(stem) && name.endsWith(ext) && SCALE.test(name.slice(stem.length, name.length - ext.length)));
    return [...(existsSync(path) ? [path] : []), ...scaled.map((name) => join(folder, name))];
  };
  const files = new Set();
  for (const folder of SOURCE_FOLDERS.map((name) => join(root, name)).filter(existsSync))
    for (const file of codeFiles(folder))
      for (const [, request] of readFileSync(file, "utf8").matchAll(ASSET_REQUIRE)) {
        const path = target(root, file, request);
        if (path === null) continue;
        const found = withScales(path);
        if (found.length === 0) throw new Error(`${file} requires ${request}, which isn't there: fix the path, or the count can't be trusted.`);
        for (const asset of found) files.add(asset);
      }
  const contents = new Set([...files].map((file) => createHash("md5").update(readFileSync(file)).digest("hex")));
  return { files: files.size, distinct: contents.size };
};

export const estimatedCounts = (root = ROOT) => {
  const { distinct } = requiredAssets(root);
  return Object.fromEntries(PLATFORMS.map((platform) => [platform, distinct + PACKAGE_ASSETS[platform] + 1]));
};

export const exportedCounts = (dist) => {
  const file = join(dist, "metadata.json");
  if (!existsSync(file)) throw new Error(`${file} is missing: export the update first (npx expo export --platform ios --platform android).`);
  const { fileMetadata } = JSON.parse(readFileSync(file, "utf8"));
  return Object.fromEntries(
    PLATFORMS.map((platform) => {
      const assets = fileMetadata?.[platform]?.assets;
      if (!Array.isArray(assets) || !fileMetadata[platform].bundle) throw new Error(`${file} has no ${platform} bundle and assets.`);
      return [platform, assets.length + 1];
    })
  );
};

export const exportedPackageFiles = (dist) => {
  const file = join(dist, "assetmap.json");
  if (!existsSync(file)) return null;
  const fromPackages = new Set(
    Object.values(JSON.parse(readFileSync(file, "utf8")))
      .filter(({ httpServerLocation }) => httpServerLocation.includes("/node_modules/"))
      .flatMap(({ fileHashes }) => fileHashes)
  );
  const { fileMetadata } = JSON.parse(readFileSync(join(dist, "metadata.json"), "utf8"));
  return Object.fromEntries(PLATFORMS.map((platform) => [platform, fileMetadata[platform].assets.filter(({ path }) => fromPackages.has(basename(path))).length]));
};

export const installedVersions = (root = ROOT) =>
  Object.fromEntries(Object.keys(PACKAGE_ASSETS.measuredWith).map((name) => [name, JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8")).version]));

export const HOW_TO_FIX = [
  "Expo refuses an over-the-air update with more than 1000 files for one platform, and phones then get no release.",
  `Stay at ${UPDATE_ASSET_LIMIT} or under, which leaves room for the next few pictures. Before adding more:`,
  "  - delete pictures and sounds no screen uses any more, and reuse one the app already has rather than adding a near copy;",
  "  - put a group of small pictures that are always drawn small into one sheet;",
  "  - see assets/README.md.",
].join("\n");

export const overLimit = (counts) =>
  PLATFORMS.filter((platform) => counts[platform] > UPDATE_ASSET_LIMIT).map(
    (platform) => `${platform}: ${counts[platform]} files in the update, over ${UPDATE_ASSET_LIMIT} by ${counts[platform] - UPDATE_ASSET_LIMIT}.`
  );
