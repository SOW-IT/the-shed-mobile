#!/usr/bin/env node
// Lays scripts/verify/feature-map.json out one name to a line, sorted, so two PRs adding to it merge without a
// conflict (scripts/lib/featureMapLayout.mjs says why). Run it after editing the map; a unit test fails until you do.
import { tidyFeatureMap } from "./lib/featureMapLayout.mjs";

console.log(tidyFeatureMap() ? "scripts/verify/feature-map.json: laid out again (sorted, one name to a line)." : "scripts/verify/feature-map.json: already laid out.");
