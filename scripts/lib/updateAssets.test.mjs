import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { estimatedCounts, exportedCounts, exportedPackageFiles, HOW_TO_FIX, installedVersions, overLimit, PACKAGE_ASSETS, requiredAssets, UPDATE_ASSET_LIMIT } from "./updateAssets.mjs";

const RECOUNT = [
  "expo-router or @expo/vector-icons changed, and the pictures and fonts they add to the update may have changed with them.",
  "Export the update and count its files: npx expo export --output-dir dist --dump-assetmap --platform ios --platform android --clear,",
  "then node scripts/update-assets.mjs dist. Set PACKAGE_ASSETS in scripts/lib/updateAssets.mjs to the files it says come",
  "from packages, and measuredWith to the installed versions.",
].join("\n");

it(`keeps each platform's update at ${UPDATE_ASSET_LIMIT} files or fewer`, () => {
  expect(overLimit(estimatedCounts()), `\n${HOW_TO_FIX}\n`).toEqual([]);
});

it("counts the files packages add with the versions they were counted for", () => {
  expect(installedVersions(), `\n${RECOUNT}\n`).toEqual(PACKAGE_ASSETS.measuredWith);
});

describe("counting", () => {
  const made = [];
  const folder = () => {
    const root = mkdtempSync(join(tmpdir(), "update-assets-"));
    made.push(root);
    return root;
  };
  const write = (root, path, contents) => {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), contents);
  };
  afterEach(() => {
    for (const root of made.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  it("counts a file once however often it is required, and two files with the same bytes once", () => {
    const root = folder();
    write(root, "assets/a.png", "one");
    write(root, "assets/b.png", "one");
    write(root, "assets/c.wav", "two");
    write(root, "src/x.ts", 'const a = require("../assets/a.png");\nconst again = require( "../assets/a.png" );\nconst c = require(\'../assets/c.wav\');');
    write(root, "shared/y.tsx", 'export const b = require("../assets/b.png");');
    expect(requiredAssets(root)).toEqual({ files: 3, distinct: 2 });
    expect(estimatedCounts(root)).toEqual({ ios: 2 + PACKAGE_ASSETS.ios + 1, android: 2 + PACKAGE_ASSETS.android + 1 });
  });

  it("follows the @/ and @shared/ paths, and counts each density of a picture", () => {
    const root = folder();
    write(root, "assets/icon.png", "1x");
    write(root, "assets/icon@2x.png", "2x");
    write(root, "assets/icon@3x.png", "3x");
    write(root, "assets/iconic.png", "not a density");
    write(root, "assets/only@2x.png", "only 2x");
    write(root, "src/glyphs/g.ttf", "font");
    write(root, "shared/s.mp3", "sound");
    write(root, "src/x.ts", 'require("@/assets/icon.png"); require("../assets/only.png"); require("@/glyphs/g.ttf"); require("@shared/s.mp3");');
    expect(requiredAssets(root)).toEqual({ files: 6, distinct: 6 });
  });

  it("leaves out tests, data files, and folders of packages", () => {
    const root = folder();
    write(root, "assets/a.png", "one");
    write(root, "src/x.test.ts", 'require("../assets/a.png");');
    write(root, "src/node_modules/p/index.js", 'require("../../../assets/a.png");');
    write(root, "src/data.json", "{}");
    write(root, "src/z.ts", 'require("./data.json");');
    expect(requiredAssets(root)).toEqual({ files: 0, distinct: 0 });
  });

  it("stops at a required picture that isn't there rather than counting it as none", () => {
    const root = folder();
    write(root, "src/z.ts", 'require("../assets/gone.png");');
    expect(() => requiredAssets(root)).toThrow("requires ../assets/gone.png, which isn't there");
  });

  it("counts an export's files for each platform, its bundle with them", () => {
    const root = folder();
    write(root, "metadata.json", JSON.stringify({ fileMetadata: { ios: { bundle: "i.hbc", assets: [{}, {}] }, android: { bundle: "a.hbc", assets: [{}] } } }));
    expect(exportedCounts(root)).toEqual({ ios: 3, android: 2 });
    expect(exportedPackageFiles(root)).toBeNull();
  });

  it("tells an export's files from packages by the asset map", () => {
    const root = folder();
    write(root, "metadata.json", JSON.stringify({ fileMetadata: { ios: { bundle: "i.hbc", assets: [{ path: "assets/p1" }, { path: "assets/p2" }, { path: "assets/own" }] }, android: { bundle: "a.hbc", assets: [{ path: "assets/own" }] } } }));
    write(
      root,
      "assetmap.json",
      JSON.stringify({ x: { httpServerLocation: "/assets/node_modules/expo-router/assets", fileHashes: ["p1", "p2"] }, y: { httpServerLocation: "/assets/assets/images", fileHashes: ["own"] } })
    );
    expect(exportedPackageFiles(root)).toEqual({ ios: 2, android: 0 });
  });

  it("stops when an export can't be read rather than counting nothing", () => {
    const root = folder();
    expect(() => exportedCounts(root)).toThrow("metadata.json is missing");
    write(root, "metadata.json", JSON.stringify({ fileMetadata: { ios: { bundle: "i.hbc", assets: [] } } }));
    expect(() => exportedCounts(root)).toThrow("no android bundle");
  });

  it(`passes ${UPDATE_ASSET_LIMIT} files and names each platform over it`, () => {
    expect(overLimit({ ios: UPDATE_ASSET_LIMIT, android: UPDATE_ASSET_LIMIT })).toEqual([]);
    expect(overLimit({ ios: 1013, android: UPDATE_ASSET_LIMIT })).toEqual([`ios: 1013 files in the update, over ${UPDATE_ASSET_LIMIT} by 38.`]);
  });
});
