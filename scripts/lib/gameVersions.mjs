// The version each mini-game's runs are scored under now, for checks that set up a board through submitScores. It is
// read from CURRENT_GAME_VERSION in shared/games.ts, the app's own source (a check is plain JavaScript and can't import
// it), so a new version moves the checks with it. coins-rewin seeded Swoop's v3 board, written down by hand, after #968
// moved Swoop to v4: its real run landed on a fresh board and it failed every run from 16 Dec, unseen under its
// quarantine (#988).
import { readFileSync } from "node:fs";

const GAMES_SOURCE = new URL("../../shared/games.ts", import.meta.url);

/** CURRENT_GAME_VERSION's entries from the source of shared/games.ts (`game: version,` lines, comments skipped). */
export const parseCurrentVersions = (source) => {
  const block = /export const CURRENT_GAME_VERSION\b[^=]*=\s*\{([^}]*)\}/.exec(source)?.[1];
  if (block === undefined) throw new Error("shared/games.ts has no CURRENT_GAME_VERSION object");
  const versions = Object.fromEntries([...block.replace(/\/\/[^\n]*/g, "").matchAll(/([\w-]+)"?\s*:\s*(\d+)/g)].map(([, game, version]) => [game, Number(version)]));
  if (Object.keys(versions).length === 0) throw new Error("CURRENT_GAME_VERSION in shared/games.ts lists no games");
  return versions;
};

export const CURRENT_GAME_VERSION = parseCurrentVersions(readFileSync(GAMES_SOURCE, "utf8"));

/** The version `game`'s runs are scored under now. Throws for a game the app doesn't score, rather than seed v1's board. */
export const currentVersion = (game) => {
  const version = CURRENT_GAME_VERSION[game];
  if (version === undefined) throw new Error(`no current version for "${game}" in shared/games.ts CURRENT_GAME_VERSION`);
  return version;
};
