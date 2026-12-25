#!/usr/bin/env node
// The first half of the redrawn maps, The Plains to The Highlands, each with its layout drawn over its painted field.
// The steps are in scripts/lib/plainsMapLayoutsCheck.mjs; the other half is plains-map-layouts-far.
import { checkMapLayouts, NEAR_MAPS } from "../../lib/plainsMapLayoutsCheck.mjs";

await checkMapLayouts(NEAR_MAPS);
