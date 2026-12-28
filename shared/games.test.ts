import { describe, expect, test } from "vitest";
import {
  bestOnGame,
  boardsOf,
  boardTitle,
  gameOfBoard,
  bestsFromRuns,
  claimRuns,
  bestsToSync,
  BOARD_VERSIONS,
  CLOCK_SKEW_MS,
  CURRENT_GAME_VERSION,
  enqueueScore,
  GAME_IDS,
  isGameId,
  isScoreGameId,
  SCORE_GAME_IDS,
  MAX_RUN_MS,
  MAX_SCORE_AGE_MS,
  NEWEST_SCORED_VERSION,
  NO_BESTS,
  parseBestRuns,
  parseBests,
  parseQueue,
  paysCoins,
  removeSettled,
  runsOf,
  SCORE_LIMITS,
  SCORES_RESET_AT,
  scoreProblem,
  shownBests,
  versionLabel,
  versionOf,
  stringifyBests,
  submittableFor,
  withBest,
  withBestRun,
  type QueuedScore,
  playingLabel,
  playingLine,
} from "./games";

const NOW = 1_800_000_000_000;
const entry = (overrides: Partial<QueuedScore> = {}): QueuedScore => ({
  runId: "run-abcdefgh",
  game: "runner",
  version: 2,
  score: 120,
  durationMs: 30_000,
  playedAt: NOW - 1000,
  ...overrides,
});

describe("isGameId", () => {
  test("knows the five games", () => {
    expect(["shooter", "runner", "flappy", "glider", "hop", "snake"].map(isGameId)).toEqual([true, true, true, true, true, false]);
  });
});

describe("scoreProblem", () => {
  test("accepts a believable run", () => {
    expect(scoreProblem(entry(), NOW)).toBeNull();
    expect(scoreProblem(entry({ playedAt: NOW + CLOCK_SKEW_MS }), NOW)).toBeNull();
  });

  test("takes a Hop run climbing as fast as a spring launches you, the whole way", () => {
    // 653 points a second is the fastest Hop can climb (src/lib/games/hop.test.ts).
    expect(scoreProblem(entry({ game: "hop", score: 653 * 60, durationMs: 60_000 }), NOW)).toBeNull();
    expect(scoreProblem(entry({ game: "hop", score: 14_000_000, durationMs: MAX_RUN_MS }), NOW)).toBeNull();
  });

  test.each<[string, Partial<QueuedScore>, RegExp]>([
    ["a missing run id", { runId: "x" }, /no usable id/],
    ["an unknown game", { game: "snake" as QueuedScore["game"] }, /isn't one of the games/],
    ["an unknown version", { version: 3 }, /isn't a version/],
    ["a zero score", { score: 0 }, /whole number/],
    ["a fractional score", { score: 1.5 }, /whole number/],
    ["a zero-length run", { durationMs: 0 }, /length/],
    ["an endless run", { durationMs: MAX_RUN_MS + 1 }, /length/],
    ["a NaN length", { durationMs: Number.NaN }, /length/],
    ["a score over the cap", { score: SCORE_LIMITS[2].runner.max + 1, durationMs: MAX_RUN_MS }, /over the game's limit/],
    ["too many points for the time", { score: 50_000, durationMs: 10_000 }, /too high/],
    ["a Swoop score over its cap", { game: "glider", score: SCORE_LIMITS[2].glider.max + 1, durationMs: MAX_RUN_MS }, /over the game's limit/],
    ["a Swoop score too fast for its run", { game: "glider", score: 25_000, durationMs: 10_000 }, /too high/],
    ["a Hop score over its cap", { game: "hop", score: SCORE_LIMITS[2].hop.max + 1, durationMs: MAX_RUN_MS }, /over the game's limit/],
    ["a Hop score too fast for its run", { game: "hop", score: 8_000, durationMs: 10_000 }, /too high/],
    ["a Hop score from before Hop had a v1", { game: "hop", version: undefined, score: 500, durationMs: 60_000 }, /over the game's limit/],
    ["a run in the future", { playedAt: NOW + CLOCK_SKEW_MS + 1 }, /future/],
    ["a NaN end time", { playedAt: Number.NaN }, /future/],
    ["a stale run", { playedAt: NOW - MAX_SCORE_AGE_MS - 1 }, /too old/],
    ["a run from before its game was reset", { playedAt: SCORES_RESET_AT.runner! - 1 }, /reset/],
  ])("turns away %s", (_label, overrides, problem) => {
    expect(scoreProblem(entry(overrides), NOW)).toMatch(problem);
  });
});

describe("versions", () => {
  test("a run with no version was played on version 1, and is still taken on v1's limits", () => {
    expect([versionOf(undefined), versionOf(1), versionOf(2)]).toEqual([1, 1, 2]);
    expect(scoreProblem(entry({ version: undefined }), NOW)).toBeNull();
    expect(scoreProblem(entry({ version: 1 }), NOW)).toBeNull();
    const overV1 = { game: "glider" as const, score: SCORE_LIMITS[1].glider.max + 1, durationMs: MAX_RUN_MS };
    expect(scoreProblem(entry({ ...overV1, version: undefined }), NOW)).toMatch(/over the game's limit/);
    expect(scoreProblem(entry({ ...overV1, version: 2 }), NOW)).toBeNull();
  });

  test("v2 checks runs against its own limits", () => {
    expect(scoreProblem(entry({ game: "glider", score: SCORE_LIMITS[1].glider.max + 1, durationMs: MAX_RUN_MS }), NOW)).toBeNull();
    expect(scoreProblem(entry({ score: 241 * 60, durationMs: 60_000 }), NOW)).toBeNull();
    expect(SCORE_LIMITS[2].runner.perSecond).toBeGreaterThan(SCORE_LIMITS[1].runner.perSecond);
  });

  test("Swoop uses v4 and v3 (legacy), while the other games stay on v2 and v1 (legacy)", () => {
    expect(CURRENT_GAME_VERSION).toEqual({ shooter: 2, runner: 2, flappy: 2, glider: 4, hop: 3, chase: 2, crossing: 2, slicer: 2, snakes: 2, doubles: 2, stack: 2, "beat-garden": 2, "beat-metro": 2, "beat-beach": 2, harvest: 2, gnome: 2 });
    // Garden Dash starts on v2 with no legacy board.
    expect(BOARD_VERSIONS.chase).toEqual([2]);
    expect(BOARD_VERSIONS.slicer).toEqual([2]);
    expect(scoreProblem(entry({ game: "slicer", version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(entry({ game: "slicer", version: 3 }), NOW)).toMatch(/isn't a version/);
    expect(scoreProblem(entry({ game: "chase", version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(entry({ game: "chase", version: 3 }), NOW)).toMatch(/isn't a version/);
    // And so does Crossing.
    expect(BOARD_VERSIONS.crossing).toEqual([2]);
    expect(scoreProblem(entry({ game: "crossing", version: 2, score: 40 }), NOW)).toBeNull();
    expect(scoreProblem(entry({ game: "crossing", version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(entry({ game: "crossing", version: 3 }), NOW)).toMatch(/isn't a version/);
    // And Snakes.
    expect(BOARD_VERSIONS.snakes).toEqual([2]);
    expect(scoreProblem(entry({ game: "snakes", version: 2, score: 120 }), NOW)).toBeNull();
    expect(scoreProblem(entry({ game: "snakes", version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(entry({ game: "snakes", version: 3 }), NOW)).toMatch(/isn't a version/);
    expect(BOARD_VERSIONS.glider).toEqual([4, 3]);
    expect(BOARD_VERSIONS.runner).toEqual([2, 1]);
    expect(BOARD_VERSIONS.glider.map((v) => versionLabel("glider", v))).toEqual(["v4", "v3 (legacy)"]);
    expect(BOARD_VERSIONS.runner.map((v) => versionLabel("runner", v))).toEqual(["v2", "v1 (legacy)"]);
    expect(scoreProblem(entry({ game: "glider", version: 4 }), NOW)).toBeNull();
    // Apps from before v4 still send v3 runs: they go on the v3 board, on v3's limits.
    expect(scoreProblem(entry({ game: "glider", version: 3 }), NOW)).toBeNull();
    expect(SCORE_LIMITS[4].glider).toEqual(SCORE_LIMITS[3].glider);
    expect(scoreProblem(entry({ game: "runner", version: 3 }), NOW)).toMatch(/isn't a version/);
    expect(scoreProblem(entry({ game: "hop", version: 4 }), NOW)).toMatch(/isn't a version/);
    expect(Object.entries(SCORE_LIMITS[4]).filter(([, limit]) => limit.max > 0).map(([game]) => game)).toEqual(["glider"]);
    // Hop v2 is out, so no game takes scores ahead of the version phones play.
    expect(NEWEST_SCORED_VERSION).toEqual(CURRENT_GAME_VERSION);
  });

  test("Hop v2 (stored as 3) is the board players climb, with launch Hop kept as v1 (legacy)", () => {
    expect(GAME_IDS).toContain("hop");
    expect(isGameId("hop")).toBe(true);
    expect(CURRENT_GAME_VERSION.hop).toBe(3);
    // Two boards now, so the leaderboard shows Hop's version switch, named as players know them.
    expect(BOARD_VERSIONS.hop).toEqual([3, 2]);
    expect(BOARD_VERSIONS.hop.map((v) => versionLabel("hop", v))).toEqual(["v2", "v1 (legacy)"]);
    // Every other game's tabs read their stored numbers, as before.
    expect(versionLabel("glider", 4)).toBe("v4");
    expect(versionLabel("shooter", 1)).toBe("v1 (legacy)");
    expect(scoreProblem(entry({ game: "hop", version: 3, score: 900 }), NOW)).toBeNull();
    // Launch Hop runs still waiting on a phone go on the legacy board.
    expect(scoreProblem(entry({ game: "hop", version: 2, score: 900 }), NOW)).toBeNull();
    expect(scoreProblem(entry({ game: "hop", version: 1, score: 900 }), NOW)).toMatch(/over the game's limit/);
    expect(SCORE_LIMITS[1].hop.max).toBe(0);
    // Hop v2 bounces, springs and boosts the same, so the same pace bounds it (src/lib/games/hop.test.ts).
    expect(SCORE_LIMITS[3].hop).toEqual(SCORE_LIMITS[2].hop);
    expect(scoreProblem(entry({ game: "hop", version: 3, score: SCORE_LIMITS[3].hop.max + 1, durationMs: MAX_RUN_MS }), NOW)).toMatch(/over the game's limit/);
    expect(scoreProblem(entry({ game: "hop", version: 3, score: 8_000, durationMs: 10_000 }), NOW)).toMatch(/too high/);
    expect(scoreProblem(entry({ game: "hop", version: 3, score: 653 * 60, durationMs: 60_000 }), NOW)).toBeNull();
    expect(parseQueue(JSON.stringify([entry({ game: "hop", version: 3 }), entry({ runId: "run-hop-launch", game: "hop", version: 2 })]))).toHaveLength(2);
  });

  test("moving to Hop v2: a launch Hop run in the queue keeps its place, and a v2 run queues beside it", () => {
    const launch = entry({ runId: "run-hop-launch", game: "hop", version: 2, score: 5_000 });
    const next = entry({ runId: "run-hop-next", game: "hop", version: 3, score: 900 });
    // Different boards: a lower v2 score doesn't push out the launch one.
    expect(enqueueScore([launch], next, NOW)).toEqual([launch, next]);
  });

  test("a saved queue keeps a run's version and drops one with a version that isn't", () => {
    const v2 = entry({ runId: "run-v2-run1" });
    const old = { ...entry({ runId: "run-old-run1" }), version: undefined };
    expect(parseQueue(JSON.stringify([v2, old, { ...v2, runId: "run-v9-run1", version: 9 }]))).toEqual([v2, JSON.parse(JSON.stringify(old))]);
  });

  test("the queue keeps the best run of each game on each version", () => {
    const old = { ...entry({ runId: "run-old-run1", score: 900 }), version: undefined };
    const fresh = entry({ runId: "run-new-run1", score: 100 });
    const better = entry({ runId: "run-new-run2", score: 200 });
    expect(enqueueScore(enqueueScore([old], fresh, NOW), better, NOW)).toEqual([old, better]);
  });
});

describe("enqueueScore", () => {
  test("keeps only the best unpublished run of each game", () => {
    const first = entry({ runId: "run-first-1", score: 100 });
    const lower = entry({ runId: "run-lower-1", score: 50 });
    const higher = entry({ runId: "run-higher1", score: 300 });
    const flappy = entry({ runId: "run-flappy1", game: "flappy", score: 20 });
    let queue = enqueueScore([], first, NOW);
    queue = enqueueScore(queue, lower, NOW);
    expect(queue).toEqual([first]);
    queue = enqueueScore(queue, flappy, NOW);
    queue = enqueueScore(queue, higher, NOW);
    expect(queue).toEqual([flappy, higher]);
  });

  test("a queued run too old to publish gives way to a lower one that can be", () => {
    const stale = entry({ runId: "run-stale-1", score: 900, playedAt: NOW - MAX_SCORE_AGE_MS - 1 });
    const fresh = entry({ runId: "run-fresh-1", score: 50 });
    expect(enqueueScore([stale], fresh, NOW)).toEqual([fresh]);
  });

  test("a run the server would turn away never replaces a good one", () => {
    const good = entry({ runId: "run-good-01", score: 100 });
    const endless = entry({ runId: "run-endless", score: 900, durationMs: MAX_RUN_MS + 1 });
    expect(enqueueScore([good], endless, NOW)).toEqual([good]);
  });

  test("a queued run that can no longer publish gives way to any new run of its game", () => {
    const stale = entry({ runId: "run-stale-2", game: "runner", score: 13_000, durationMs: 600_000, playedAt: SCORES_RESET_AT.runner! - 1 });
    const fresh = entry({ runId: "run-fresh-2", game: "runner", score: 50 });
    expect(enqueueScore([stale], fresh, NOW)).toEqual([fresh]);
  });

  test("a bad run still clears out queued runs that can no longer publish", () => {
    const stale = entry({ runId: "run-stale-3", game: "runner", score: 13_000, durationMs: 600_000, playedAt: SCORES_RESET_AT.runner! - 1 });
    const good = entry({ runId: "run-good-02", game: "flappy", score: 20 });
    const endless = entry({ runId: "run-endless2", score: 900, durationMs: MAX_RUN_MS + 1 });
    expect(enqueueScore([stale, good], endless, NOW)).toEqual([good]);
  });

  test("never queues a zero score", () => {
    expect(enqueueScore([], entry({ score: 0 }), NOW)).toEqual([]);
  });
});

describe("removeSettled", () => {
  test("takes out answered runs and keeps ones queued since", () => {
    const sent = entry({ runId: "run-sent-01" });
    const newer = entry({ runId: "run-newer-1", game: "shooter" });
    expect(removeSettled([sent, newer], ["run-sent-01"])).toEqual([newer]);
  });
});

describe("parseQueue", () => {
  test("reads a saved queue and drops junk", () => {
    const good = entry();
    expect(parseQueue(JSON.stringify([good, { runId: 1 }, null, { ...good, game: "snake" }]))).toEqual([good]);
    expect(parseQueue('{"not":"a list"}')).toEqual([]);
    expect(parseQueue("not json")).toEqual([]);
  });
});

describe("local bests", () => {
  test("parse what was saved, with zero for anything unusable or from an older game version", () => {
    expect(
      parseBests(
        JSON.stringify({ shooter: 12.7, runner: "9", flappy: -3, glider: 4321, hop: 812.9, versions: CURRENT_GAME_VERSION })
      )
    ).toEqual({
      shooter: 12,
      runner: 0,
      flappy: 0,
      glider: 4321,
      hop: 812,
      chase: 0,
      crossing: 0,
      slicer: 0,
      snakes: 0,
      doubles: 0,
      stack: 0,
      "beat-garden": 0,
      "beat-metro": 0,
      "beat-beach": 0,
      harvest: 0,
      gnome: 0,
    });
    // A saved v2 record without per-game versions keeps v2 games and clears Swoop for v3.
    expect(parseBests(JSON.stringify({ shooter: 12, flappy: 7, glider: 4321 }))).toEqual({
      shooter: 12,
      runner: 0,
      flappy: 7,
      glider: 0,
      hop: 0,
      chase: 0,
      crossing: 0,
      slicer: 0,
      snakes: 0,
      doubles: 0,
      stack: 0,
      "beat-garden": 0,
      "beat-metro": 0,
      "beat-beach": 0,
      harvest: 0,
      gnome: 0,
    });
    expect(parseBests("null")).toEqual(NO_BESTS);
    expect(parseBests("{")).toEqual(NO_BESTS);
  });

  test("a best saved before its game was reset no longer counts; others carry over", () => {
    const old = JSON.stringify({ shooter: 50, runner: 900, flappy: 30 });
    expect(parseBests(old)).toEqual({ shooter: 50, runner: 0, flappy: 30, glider: 0, hop: 0, chase: 0, crossing: 0, slicer: 0, snakes: 0, doubles: 0, stack: 0, "beat-garden": 0, "beat-metro": 0, "beat-beach": 0, harvest: 0, gnome: 0 });
    const saved = { shooter: 50, runner: 40, flappy: 30, glider: 20, hop: 10, chase: 5, crossing: 3, slicer: 3, snakes: 2, doubles: 64, stack: 31, "beat-garden": 900, "beat-metro": 80, "beat-beach": 7, harvest: 1_600, gnome: 4_200 };
    expect(parseBests(stringifyBests(saved))).toEqual(saved);
    const beforeLastReset = JSON.stringify({ ...saved, resets: { runner: SCORES_RESET_AT.runner! - 1 }, versions: CURRENT_GAME_VERSION });
    expect(parseBests(beforeLastReset)).toEqual({ ...saved, runner: 0 });
  });

  test("moving to Swoop v4: a v3 best saved on the phone no longer counts, so Swoop starts from nothing", () => {
    const beforeV4 = JSON.stringify({ ...NO_BESTS, shooter: 50, glider: 9_000, resets: SCORES_RESET_AT, versions: { ...CURRENT_GAME_VERSION, glider: 3 } });
    expect(parseBests(beforeV4)).toEqual({ ...NO_BESTS, shooter: 50 });
    expect(parseBests(stringifyBests({ ...NO_BESTS, glider: 1_200 })).glider).toBe(1_200);
  });

  test("moving to Hop v2: a launch Hop best stays on its legacy board, and Hop v2 starts from nothing", () => {
    // Saved by the app before Hop v2: Hop at stored version 2.
    const beforeV2 = JSON.stringify({ shooter: 50, runner: 40, flappy: 30, glider: 20, hop: 7_500, resets: SCORES_RESET_AT, versions: { ...CURRENT_GAME_VERSION, hop: 2 } });
    expect(parseBests(beforeV2)).toEqual({ shooter: 50, runner: 40, flappy: 30, glider: 20, hop: 0, chase: 0, crossing: 0, slicer: 0, snakes: 0, doubles: 0, stack: 0, "beat-garden": 0, "beat-metro": 0, "beat-beach": 0, harvest: 0, gnome: 0 });
    // Saved before per-game versions were kept, too.
    expect(parseBests(JSON.stringify({ shooter: 50, hop: 7_500 })).hop).toBe(0);
    // A best made on Hop v2 is kept.
    const saved = { ...NO_BESTS, hop: 1_200 };
    expect(parseBests(stringifyBests(saved))).toEqual(saved);
    // The launch best run stops counting as this account's best on the device,
    // so it isn't sent again as a Hop v2 best; it's on the legacy board already.
    const launchRun = { ...entry({ runId: "run-hop-launch", game: "hop", version: 2, score: 7_500 }), account: "anna@sow.org.au" };
    const nextRun = { ...entry({ runId: "run-hop-next", game: "hop", version: 3, score: 900 }), account: "anna@sow.org.au" };
    expect(parseBestRuns(JSON.stringify({ "anna@sow.org.au": { hop: launchRun } }), NOW)).toEqual({});
    expect(parseBestRuns(JSON.stringify({ "anna@sow.org.au": { hop: nextRun } }), NOW)).toEqual({ "anna@sow.org.au": { hop: nextRun } });
    expect(withBestRun({ "anna@sow.org.au": { hop: launchRun } }, "anna@sow.org.au", nextRun, NOW)["anna@sow.org.au"].hop).toEqual(nextRun);
    expect(bestsToSync({ hop: launchRun }, [], [], NOW)).toEqual([]);
  });

  test("only a higher score replaces a best", () => {
    const bests = { ...NO_BESTS, flappy: 40 };
    expect(withBest(bests, "flappy", 30)).toBe(bests);
    expect(withBest(bests, "flappy", 41)).toEqual({ ...NO_BESTS, flappy: 41 });
  });
});

describe("playingLine", () => {
  test("names one, two or three players", () => {
    expect(playingLine(["Anna B."], 1)).toBe("Anna B. is playing");
    expect(playingLine(["Anna B.", "Ben C."], 2)).toBe("Anna B. and Ben C. are playing");
    expect(playingLine(["Anna B.", "Ben C.", "Cara D."], 3)).toBe("Anna B., Ben C. and Cara D. are playing");
  });

  test("past a few, names two and counts the rest", () => {
    expect(playingLine(["Anna B.", "Ben C.", "Cara D."], 4)).toBe("Anna B., Ben C. and 2 others are playing");
    expect(playingLine(["Anna B.", "Ben C."], 3)).toBe("Anna B., Ben C. and 1 other are playing");
    expect(playingLine(["Anna B.", "Ben C.", "Cara D."], 50, true)).toBe("Anna B., Ben C. and 48+ others are playing");
  });

  test("is empty with nobody", () => {
    expect(playingLine([], 0)).toBe("");
    expect(playingLine([], 2)).toBe("");
  });
});

describe("playingLabel", () => {
  test("a game's label for the People list, or nothing for a game this app doesn't know", () => {
    expect(playingLabel("runner")).toBe("Playing Mystic Man");
    expect(playingLabel("chess")).toBeNull();
    expect(playingLabel(undefined)).toBeNull();
  });
});

describe("bests across devices", () => {
  const local = { ...NO_BESTS, flappy: 40, runner: 900 };

  test("the server's best wins over a lower one on this device, and a higher local one is kept", () => {
    expect(shownBests(local, [{ game: "flappy", score: 75 }, { game: "runner", score: 300 }, { game: "old", score: 9 }])).toEqual({ ...local, flappy: 75 });
    expect(shownBests(local, [])).toEqual(local);
  });

  test("signed out or offline, the device's bests show as they are", () => {
    expect(shownBests(local, null)).toBe(local);
    expect(shownBests(local, undefined)).toBe(local);
  });

  const ANNA = "anna@sow.org.au";
  const BEN = "ben@sow.org.au";

  test("a higher local best of yours, still in range, is sent once through the usual queue", () => {
    const best = entry({ runId: "run-best-1", score: 900 });
    const accounts = withBestRun(withBestRun({}, ANNA, entry({ runId: "run-low-1", score: 100 }), NOW), ANNA, best, NOW);
    expect(accounts).toEqual({ [ANNA]: { runner: best } });
    expect(withBestRun(accounts, ANNA, entry({ runId: "run-lower", score: 800 }), NOW)).toBe(accounts);
    const runs = runsOf(accounts, ANNA);
    expect(bestsToSync(runs, [{ game: "runner", score: 300 }], [], NOW)).toEqual([best]);
    expect(bestsToSync(runs, [], [], NOW)).toEqual([best]);
    expect(bestsToSync(runs, [{ game: "runner", score: 900 }], [], NOW)).toEqual([]);
    expect(bestsToSync(runs, [], [best], NOW)).toEqual([]);
    expect(bestsToSync(runs, [], [], NOW, new Set(["run-best-1"]))).toEqual([]);
    expect(bestsToSync(runs, [], [{ ...best, runId: "run-old-1", version: undefined, score: 950 }], NOW)).toEqual([best]);
    expect(shownBests(bestsFromRuns(runs), [{ game: "runner", score: 300 }])).toEqual({ ...NO_BESTS, runner: 900 });
  });

  test("on a shared phone, someone else's best is never shown or sent as yours", () => {
    const annas = entry({ runId: "run-anna-1", score: 900 });
    const signedOut = entry({ runId: "run-nobody-1", score: 950 });
    const accounts = withBestRun(withBestRun({}, ANNA, annas, NOW), null, signedOut, NOW);
    expect(runsOf(accounts, BEN)).toEqual({});
    expect(runsOf(accounts, null)).toEqual({});
    expect(bestsToSync(runsOf(accounts, BEN), [], [], NOW)).toEqual([]);
    expect(shownBests(bestsFromRuns(runsOf(accounts, BEN)), [{ game: "runner", score: 40 }])).toEqual({ ...NO_BESTS, runner: 40 });
    const bens = entry({ runId: "run-ben-1", score: 100 });
    expect(runsOf(withBestRun(accounts, BEN, bens, NOW), BEN)).toEqual({ runner: bens });
  });

  test("a local best the server would turn away isn't kept or sent", () => {
    const tooFast = entry({ runId: "run-fast-1", score: 900_000, durationMs: 1000 });
    expect(bestsToSync({ runner: tooFast }, [], [], NOW)).toEqual([]);
    expect(withBestRun({}, ANNA, tooFast, NOW)).toEqual({});
    const stale = entry({ runId: "run-old-1", playedAt: NOW - MAX_SCORE_AGE_MS - 1 });
    expect(bestsToSync({ runner: stale }, [], [], NOW)).toEqual([]);
  });

  test("a best from before its game's reset, or too old to publish, gives way to a lower newer one", () => {
    const beforeReset = entry({ runId: "run-reset-1", score: 5000, playedAt: SCORES_RESET_AT.runner! - 1 });
    const aged = entry({ runId: "run-aged-1", score: 5000, game: "flappy", durationMs: 600_000, playedAt: NOW - MAX_SCORE_AGE_MS - 1 });
    const held = { [ANNA]: { runner: beforeReset, flappy: aged } };
    const newer = entry({ runId: "run-new-1", score: 120 });
    expect(runsOf(withBestRun(held, ANNA, newer, NOW), ANNA).runner).toEqual(newer);
    const newerFlap = entry({ runId: "run-new-2", game: "flappy", score: 30 });
    expect(runsOf(withBestRun(held, ANNA, newerFlap, NOW), ANNA).flappy).toEqual(newerFlap);
    expect(parseBestRuns(JSON.stringify(held), NOW)).toEqual({});
  });

  test("saved best runs read back per account, dropping anything unusable", () => {
    const best = entry({ runId: "run-best-1", score: 900 });
    expect(parseBestRuns(JSON.stringify({ [ANNA]: { runner: best, flappy: best, shooter: { score: 3 } }, [BEN]: "x" }), NOW)).toEqual({ [ANNA]: { runner: best } });
    expect(parseBestRuns("null", NOW)).toEqual({});
    expect(parseBestRuns("{", NOW)).toEqual({});
  });
});

describe("queued runs on a shared phone", () => {
  const ANNA = "anna@sow.org.au";
  const BEN = "ben@sow.org.au";

  test("each account keeps its own queued best, and only its own runs and signed-out runs are sent for it", () => {
    const annas = entry({ runId: "run-anna-1", score: 500, account: ANNA });
    const bens = entry({ runId: "run-ben-1", score: 100, account: BEN });
    const nobodys = entry({ runId: "run-nobody-1", score: 50, game: "flappy" });
    const queue = [annas, bens, nobodys].reduce<QueuedScore[]>((q, run) => enqueueScore(q, run, NOW), []);
    expect(queue).toEqual([annas, bens, nobodys]);
    const { account: _anna, ...annaSent } = annas;
    const { account: _ben, ...benSent } = bens;
    expect(submittableFor(queue, ANNA)).toEqual([annaSent]);
    expect(submittableFor(queue, BEN)).toEqual([benSent]);
    expect(submittableFor(queue, "cara@sow.org.au")).toEqual([]);
    expect(submittableFor(queue, ANNA).every((run) => !("account" in run))).toBe(true);
  });

  test("runs played signed out become the first person's to sign in, and nobody else's after", () => {
    const guests = [entry({ runId: "run-guest-1", score: 90 }), entry({ runId: "run-guest-2", game: "hop", score: 70 })];
    const annas = claimRuns(guests, ANNA, NOW);
    expect(submittableFor(annas, ANNA).map((run) => run.runId)).toEqual(["run-guest-1", "run-guest-2"]);
    expect(submittableFor(claimRuns(annas, BEN, NOW), BEN)).toEqual([]);
  });

  test("claiming keeps the better of a guest's run and one already theirs, and leaves everyone else's", () => {
    const guest = entry({ runId: "run-guest-1", score: 90 });
    const bens = entry({ runId: "run-ben-1", score: 50, account: BEN });
    const low = entry({ runId: "run-anna-1", score: 40, account: ANNA });
    const high = entry({ runId: "run-anna-2", score: 400, account: ANNA });
    expect(claimRuns([low, guest, bens], ANNA, NOW)).toEqual([bens, { ...guest, account: ANNA }]);
    expect(claimRuns([high, guest, bens], ANNA, NOW)).toEqual([high, bens]);
    const owned = [high, bens];
    expect(claimRuns(owned, ANNA, NOW)).toBe(owned);
  });

  test("a saved queue keeps who each run belongs to", () => {
    const annas = entry({ runId: "run-anna-1", account: ANNA });
    expect(parseQueue(JSON.stringify([annas, { ...annas, runId: "run-bad-1", account: 7 }]))).toEqual([annas]);
  });
});

describe("Slicer's scores", () => {
  test("the server takes Slicer's scores, and the screens list it", () => {
    expect(SCORE_GAME_IDS).toContain("slicer");
    expect(isScoreGameId("slicer")).toBe(true);
    expect(isGameId("slicer")).toBe(true);
    expect(BOARD_VERSIONS.slicer).toEqual([2]);
    expect(NEWEST_SCORED_VERSION.slicer).toBe(2);
    const slicer = (overrides: Partial<Omit<QueuedScore, "game">>) => ({ ...entry(overrides), game: "slicer" as const });
    expect(scoreProblem(slicer({ version: 2, score: 240, durationMs: 60_000 }), NOW)).toBeNull();
    expect(scoreProblem(slicer({ version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(slicer({ version: 3 }), NOW)).toMatch(/isn't a version/);
    expect(scoreProblem(slicer({ version: 2, score: 100 + 80 * 60 + 1, durationMs: 60_000 }), NOW)).toMatch(/too high for how long/);
    expect(scoreProblem({ ...entry(), game: "nope" as "slicer" }, NOW)).toMatch(/isn't one of the games/);
  });
});

describe("Snakes' scores", () => {
  test("the server takes Snakes' scores, and the screens list it", () => {
    expect(SCORE_GAME_IDS).toEqual(GAME_IDS.flatMap((game) => (game === "beat" ? ["beat-garden", "beat-metro", "beat-beach"] : [game])));
    expect(isScoreGameId("snakes")).toBe(true);
    expect(isGameId("snakes")).toBe(true);
    expect(BOARD_VERSIONS.snakes).toEqual([2]);
    expect(NEWEST_SCORED_VERSION.snakes).toBe(2);
    const snakes = (overrides: Partial<Omit<QueuedScore, "game">>) => ({ ...entry(overrides), game: "snakes" as const });
    expect(scoreProblem(snakes({ version: 2, score: 240, durationMs: 60_000 }), NOW)).toBeNull();
    expect(scoreProblem(snakes({ version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(snakes({ version: 3 }), NOW)).toMatch(/isn't a version/);
    expect(scoreProblem(snakes({ version: 2, score: 100 + 200 * 60 + 1, durationMs: 60_000 }), NOW)).toMatch(/too high for how long/);
    expect(scoreProblem(snakes({ version: 2, score: 15_001, durationMs: 3_600_000 }), NOW)).toMatch(/over the game.s limit/);
  });
});

describe("Doubles' scores", () => {
  test("the server takes Doubles' scores on its v2 board only", () => {
    expect(isScoreGameId("doubles")).toBe(true);
    expect(isGameId("doubles")).toBe(true);
    expect(BOARD_VERSIONS.doubles).toEqual([2]);
    expect(NEWEST_SCORED_VERSION.doubles).toBe(2);
    const doubles = (overrides: Partial<Omit<QueuedScore, "game">>) => ({ ...entry(overrides), game: "doubles" as const });
    expect(scoreProblem(doubles({ version: 2, score: 20_000, durationMs: 600_000 }), NOW)).toBeNull();
    expect(scoreProblem(doubles({ version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(doubles({ version: 3 }), NOW)).toMatch(/isn't a version/);
    expect(scoreProblem(doubles({ version: 2, score: 100 + 1400 * 60 + 1, durationMs: 60_000 }), NOW)).toMatch(/too high for how long/);
    expect(scoreProblem(doubles({ version: 2, score: 4_500_001, durationMs: 5 * 3_600_000 }), NOW)).toMatch(/over the game.s limit/);
  });
});

describe("Stack's scores", () => {
  test("the server takes Stack's scores on its v2 board only", () => {
    expect(isScoreGameId("stack")).toBe(true);
    expect(isGameId("stack")).toBe(true);
    expect(BOARD_VERSIONS.stack).toEqual([2]);
    expect(NEWEST_SCORED_VERSION.stack).toBe(2);
    const stack = (overrides: Partial<Omit<QueuedScore, "game">>) => ({ ...entry(overrides), game: "stack" as const });
    expect(scoreProblem(stack({ version: 2, score: 400, durationMs: 300_000 }), NOW)).toBeNull();
    expect(scoreProblem(stack({ version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(stack({ version: 3 }), NOW)).toMatch(/isn't a version/);
    expect(scoreProblem(stack({ version: 2, score: 100 + 14 * 60 + 1, durationMs: 60_000 }), NOW)).toMatch(/too high for how long/);
    expect(scoreProblem(stack({ version: 2, score: 300_001, durationMs: 6 * 3_600_000 }), NOW)).toMatch(/over the game.s limit/);
  });
});

describe("Whack-a-Gnome's scores", () => {
  test("the server takes a round's score on its v2 board, up to a perfect round", () => {
    expect(isScoreGameId("gnome")).toBe(true);
    expect(isGameId("gnome")).toBe(true);
    expect(BOARD_VERSIONS.gnome).toEqual([2]);
    expect(NEWEST_SCORED_VERSION.gnome).toBe(2);
    expect(paysCoins("gnome")).toBe(true);
    expect(boardTitle("gnome")).toBe("Whack-a-Gnome");
    const gnome = (overrides: Partial<Omit<QueuedScore, "game">>) => ({ ...entry(overrides), game: "gnome" as const });
    expect(scoreProblem(gnome({ version: 2, score: 11_200, durationMs: 60_000 }), NOW)).toBeNull();
    expect(scoreProblem(gnome({ version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(gnome({ version: 3 }), NOW)).toMatch(/isn't a version/);
    expect(scoreProblem(gnome({ version: 2, score: 100 + 190 * 30 + 1, durationMs: 30_000 }), NOW)).toMatch(/too high for how long/);
    expect(scoreProblem(gnome({ version: 2, score: 11_201, durationMs: 120_000 }), NOW)).toMatch(/over the game.s limit/);
  });
});

describe("Beat's scores", () => {
  test("each song has a board of its own, out of 10,000", () => {
    expect(isGameId("beat")).toBe(true);
    expect(isScoreGameId("beat")).toBe(false);
    expect(boardsOf("beat")).toEqual(["beat-garden", "beat-metro", "beat-beach"]);
    expect(boardsOf("hop")).toEqual(["hop"]);
    for (const game of boardsOf("beat")) {
      expect(gameOfBoard(game)).toBe("beat");
      expect(BOARD_VERSIONS[game]).toEqual([2]);
      expect(NEWEST_SCORED_VERSION[game]).toBe(2);
      const beat = (overrides: Partial<Omit<QueuedScore, "game">>) => ({ ...entry(overrides), game });
      expect(scoreProblem(beat({ version: 2, score: 10_000, durationMs: 49_000 }), NOW)).toBeNull();
      expect(scoreProblem(beat({ version: 1 }), NOW)).toMatch(/over the game.s limit/);
      expect(scoreProblem(beat({ version: 3 }), NOW)).toMatch(/isn't a version/);
      expect(scoreProblem(beat({ version: 2, score: 10_000, durationMs: 30_000 }), NOW)).toMatch(/too high for how long/);
      expect(scoreProblem(beat({ version: 2, score: 10_001, durationMs: 60_000 }), NOW)).toMatch(/over the game.s limit/);
    }
  });

  test("a song's best doesn't touch the others, and the game's best is the highest of them", () => {
    const bests = withBest(withBest(NO_BESTS, "beat-metro", 9_200), "beat-beach", 4_000);
    expect(bests).toMatchObject({ "beat-garden": 0, "beat-metro": 9_200, "beat-beach": 4_000 });
    expect(bestOnGame(bests, "beat")).toBe(9_200);
    expect(boardTitle("beat-metro")).toBe("Night Metro");
    expect(boardTitle("hop")).toBe("Hop");
  });
});

describe("Harvest's scores", () => {
  test("the server takes Harvest's scores on its v2 board only", () => {
    expect(isScoreGameId("harvest")).toBe(true);
    expect(isGameId("harvest")).toBe(true);
    expect(BOARD_VERSIONS.harvest).toEqual([2]);
    expect(NEWEST_SCORED_VERSION.harvest).toBe(2);
    const harvest = (overrides: Partial<Omit<QueuedScore, "game">>) => ({ ...entry(overrides), game: "harvest" as const });
    expect(scoreProblem(harvest({ version: 2, score: 1_800, durationMs: 330_000 }), NOW)).toBeNull();
    expect(scoreProblem(harvest({ version: 1 }), NOW)).toMatch(/over the game.s limit/);
    expect(scoreProblem(harvest({ version: 3 }), NOW)).toMatch(/isn't a version/);
    expect(scoreProblem(harvest({ version: 2, score: 100 + 170 * 60 + 1, durationMs: 60_000 }), NOW)).toMatch(/too high for how long/);
    expect(scoreProblem(harvest({ version: 2, score: 3_500_001, durationMs: 6 * 3_600_000 }), NOW)).toMatch(/over the game.s limit/);
  });
});
