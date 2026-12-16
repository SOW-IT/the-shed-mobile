import { expect, test } from "vitest";
import { CURRENT_GAME_VERSION as APP } from "../../shared/games";
import { CURRENT_GAME_VERSION } from "./gameVersions.mjs";

test.each(Object.keys(CURRENT_GAME_VERSION))("the checks score %s under the app's current version", (game) => {
  expect(CURRENT_GAME_VERSION[game], "scripts/lib/gameVersions.mjs no longer matches CURRENT_GAME_VERSION in shared/games.ts: change both").toBe(APP[game]);
});
