// The version each mini-game's runs are scored under now, for checks that set up a board through submitScores: it is
// CURRENT_GAME_VERSION in shared/games.ts, copied because a check is plain JavaScript (gameVersions.test.mjs keeps the
// two equal). coins-rewin seeded Swoop's v3 board after #968 moved Swoop to v4, so its real run landed on a fresh board
// and failed every run from 16 Dec, unseen under its quarantine (#648).
export const CURRENT_GAME_VERSION = { glider: 4 };
