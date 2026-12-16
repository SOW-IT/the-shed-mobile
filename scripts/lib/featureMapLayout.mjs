// The layout scripts/verify/feature-map.json is kept in: two spaces, and every list of names (files, routes, checks)
// one name to a line, sorted. Two PRs that each add a route or a file to the same area then add different lines in
// different places, and git merges them. When a list was one line, or each PR added to its end, they conflicted: after
// #963 took the Plains checks out of the lists, 9 merges of main from 9 to 16 Dec still conflicted in the map, 8 of
// them nowhere else; laid out like this, 7 of those 8 merge by themselves, each to what the agent resolved by hand.
// `node scripts/feature-map-tidy.mjs` rewrites the file so; a test fails while it isn't.
import { readFileSync, writeFileSync } from "node:fs";

export const FEATURE_MAP_URL = new URL("../verify/feature-map.json", import.meta.url);

/** Every list of strings in `value`, at any depth, sorted (a copy). Objects keep their keys' order. */
const sortLists = (value) => {
  if (Array.isArray(value)) {
    const items = value.map(sortLists);
    return items.every((item) => typeof item === "string") ? [...items].sort() : items;
  }
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sortLists(item)]));
  return value;
};

/** The map's text, laid out as the file keeps it. */
export const featureMapText = (map) => `${JSON.stringify(sortLists(map), null, 2)}\n`;

/** Rewrites the file in its layout. Whether it changed. */
export const tidyFeatureMap = (url = FEATURE_MAP_URL) => {
  const text = readFileSync(url, "utf8");
  const tidy = featureMapText(JSON.parse(text));
  if (tidy === text) return false;
  writeFileSync(url, tidy);
  return true;
};
