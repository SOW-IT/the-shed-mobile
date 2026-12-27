#!/usr/bin/env node
import { isDeepStrictEqual } from "node:util";
import { estimatedCounts, EXPO_ASSET_LIMIT, exportedCounts, exportedPackageFiles, HOW_TO_FIX, installedVersions, overLimit, PACKAGE_ASSETS, PLATFORMS, requiredAssets, UPDATE_ASSET_LIMIT } from "./lib/updateAssets.mjs";

const dist = process.argv[2];
const { files, distinct } = requiredAssets();
const estimated = estimatedCounts();
console.log(`${files} files required from src and shared, ${distinct} of them different.`);
for (const platform of PLATFORMS) console.log(`${platform}: ${estimated[platform]} estimated (with ${PACKAGE_ASSETS[platform]} from packages and the bundle)`);
const installed = installedVersions();
if (!isDeepStrictEqual(installed, PACKAGE_ASSETS.measuredWith))
  console.log(`The files from packages were counted with ${JSON.stringify(PACKAGE_ASSETS.measuredWith)}, and ${JSON.stringify(installed)} is installed: count an export (assets/README.md).`);

let counts = estimated;
if (dist) {
  counts = exportedCounts(dist);
  const fromPackages = exportedPackageFiles(dist);
  for (const platform of PLATFORMS) {
    console.log(`${platform}: ${counts[platform]} in ${dist}`);
    if (fromPackages === null) continue;
    console.log(`  ${fromPackages[platform]} of them from packages`);
    if (fromPackages[platform] !== PACKAGE_ASSETS[platform]) console.log(`  PACKAGE_ASSETS.${platform} in scripts/lib/updateAssets.mjs says ${PACKAGE_ASSETS[platform]}: set it to ${fromPackages[platform]}.`);
  }
  if (fromPackages === null) console.log(`No assetmap.json in ${dist}, so the files from packages can't be told apart: export with --dump-assetmap.`);
  for (const platform of PLATFORMS)
    if (counts[platform] > estimated[platform]) console.log(`${platform}: the export has ${counts[platform] - estimated[platform]} more files than the estimate, so the estimate misses something.`);
}

const over = overLimit(counts);
if (over.length > 0) {
  console.error(`\n${over.join("\n")}\nExpo's limit is ${EXPO_ASSET_LIMIT}.\n${HOW_TO_FIX}`);
  process.exitCode = 1;
} else console.log(`Every platform is at ${UPDATE_ASSET_LIMIT} or under.`);
