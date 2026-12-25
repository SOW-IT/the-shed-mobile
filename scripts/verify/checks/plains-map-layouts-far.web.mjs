#!/usr/bin/env node
// The second half of the redrawn maps, The Ruins to The Desert, each with its layout drawn over its painted field.
// The steps are in scripts/lib/plainsMapLayoutsCheck.mjs; the other half is plains-map-layouts.
import { checkMapLayouts, FAR_MAPS } from "../../lib/plainsMapLayoutsCheck.mjs";

await checkMapLayouts(FAR_MAPS);
