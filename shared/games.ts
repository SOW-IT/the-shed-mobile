// The offline mini-games' ids, score limits and the queue of scores waiting
// to go on the leaderboard. The app and the backend both read these, so a
// score the app saves is one the server accepts.
export const GAME_IDS = ["shooter", "runner", "flappy", "glider", "hop", "chase", "crossing", "slicer", "snakes", "doubles", "stack", "harvest", "beat", "gnome"] as const;
export type GameId = (typeof GAME_IDS)[number];

export const isGameId = (value: string): value is GameId =>
  (GAME_IDS as readonly string[]).includes(value);

/**
 * Every game the backend keeps scores and players for. A game's backend can
 * go out before the game (AGENTS.md, "Backend first"): a merge publishes the
 * app over the air a few minutes before the production backend deploys.
 * Then this list holds it ahead of GAME_IDS, as it did Slicer's (#673) and
 * Snakes' (#675); today it's the same games. Nothing on screen reads this list.
 */
export const BEAT_SONG_IDS = ["garden", "metro", "beach"] as const;
export type BeatSongId = (typeof BEAT_SONG_IDS)[number];
export const SONG_TITLES: Record<BeatSongId, string> = { garden: "Garden Stroll", metro: "Night Metro", beach: "Beach Day" };

type SongBoardId = `beat-${BeatSongId}`;
type OneBoardId = Exclude<GameId, "beat">;
export type ScoreGameId = OneBoardId | SongBoardId;

export const songBoard = (song: BeatSongId): SongBoardId => `beat-${song}`;
const SONG_BOARDS = BEAT_SONG_IDS.map(songBoard);

export const boardsOf = (game: GameId): readonly ScoreGameId[] => (game === "beat" ? SONG_BOARDS : [game]);

export const SCORE_GAME_IDS: readonly ScoreGameId[] = GAME_IDS.flatMap(boardsOf);

export const songOfBoard = (board: string): BeatSongId | null => BEAT_SONG_IDS.find((song) => songBoard(song) === board) ?? null;

export const paysCoins = (board: ScoreGameId): boolean => songOfBoard(board) === null;

export const gameOfBoard = (board: ScoreGameId): GameId => GAME_IDS.find((game) => boardsOf(game).includes(board)) ?? "beat";

export const isScoreGameId = (value: string): value is ScoreGameId =>
  (SCORE_GAME_IDS as readonly string[]).includes(value);

const onEverySong = <T>(value: T): Record<SongBoardId, T> => ({ "beat-garden": value, "beat-metro": value, "beat-beach": value });

export const GAME_INFO: Record<GameId, { title: string; blurb: string }> = {
  shooter: {
    title: "Shooter",
    blurb: "Drag to fly. Your plane fires on its own. Dodge everything. Shoot down a marked enemy and fly into what it drops for a new gun.",
  },
  runner: {
    title: "Mystic Man",
    blurb: "Tap to hop, swipe up for a big jump, swipe down to duck. It gets faster. Best sideways.",
  },
  flappy: {
    title: "Flap",
    blurb: "Tap to flap through the gaps.",
  },
  glider: {
    title: "Swoop",
    blurb: "Hold to dive into the valleys, let go to fly off the hills. Finish each day before dark. Best sideways.",
  },
  hop: {
    title: "Hop",
    blurb: "You bounce on your own. Hold the left or right side to steer, and climb as high as you can.",
  },
  chase: {
    title: "Dash",
    blurb: "Josh K., Wilfred T. and Josh Q. are after you. Swipe left or right to change lanes, up to jump, down to slide. Where the paving changes colour before a corner, swipe the way it turns; on the green, it's perfect. Trip twice and they catch you.",
  },
  crossing: {
    title: "Crossing",
    blurb: "Tap to hop forward, swipe to hop sideways or back. A tree in the way, or water with a lily pad beside it, and a tap hops you diagonally. Time your hops past the tractors and mowers, ride the planks, and mind the garden train. Keep getting further, or Josh K. will move you on.",
  },
  slicer: {
    title: "Slicer",
    blurb: "Swipe fast across the Garden's produce to slice it. Three or more in one swipe is a combo. Each piece that falls, and each beehive or Josh K.'s gnome you slice, costs a life; lose all three and the run ends. Best sideways.",
  },
  snakes: {
    title: "Snakes",
    blurb: "Swipe to turn. Eat the Garden's produce to grow longer, and don't run into the hedge or yourself.",
  },
  doubles: {
    title: "Doubles",
    blurb: "Swipe to slide every tile that way. Two of the same that meet become one, worth double. Make 2048, then keep going for more. The run ends when nothing can move.",
  },
  stack: {
    title: "Stack",
    blurb: "Tap to drop the hay bale onto the stack. Whatever hangs over is cut off, so land it square: three perfect drops in a row make the bale wider. It slides a little faster with every bale. Miss the stack and the run ends.",
  },
  beat: {
    title: "Beat",
    blurb: "Pick a song and tap each lane as its note lands on the line. Hit every note Perfect, with no extra taps, to score 10,000.",
  },
  harvest: {
    title: "Harvest",
    blurb: "Hold and slide to aim, then let go to drop. Two of the same that touch grow into the next size, and two pumpkins make a golden one. Keep everything below the line.",
  },
  gnome: {
    title: "Whack-a-Gnome",
    blurb: "Josh K.'s gnomes pop up all over the garden bed. Tap each one before it ducks: the quicker your tap, the more it's worth. A sunflower costs 50 points and an empty hole 15, so mashing doesn't pay. One minute, busier and faster as it goes.",
  },
};

export const boardTitle = (board: ScoreGameId): string => {
  const song = songOfBoard(board);
  return song ? SONG_TITLES[song] : GAME_INFO[gameOfBoard(board)].title;
};

export const GAME_VERSIONS = [1, 2, 3, 4] as const;
export type GameVersion = (typeof GAME_VERSIONS)[number];

/**
 * Current playable version for each mini-game, as stored: Swoop moved to v3
 * and then v4 (Dec 2026: the mountains keep getting harder past Day 32, on a
 * fresh board), Hop to v3 (players call it Hop v2, VERSION_NAMES); others
 * stay on v2.
 */
export const CURRENT_GAME_VERSION: Record<ScoreGameId, GameVersion> = {
  shooter: 2,
  runner: 2,
  flappy: 2,
  glider: 4,
  hop: 3,
  // Garden Dash starts on a v2 board, so its coins wait for 10 players (PAYOUT_MIN_ENTRIES).
  chase: 2,
  // And so does Crossing.
  crossing: 2,
  // And Slicer.
  slicer: 2,
  // And Snakes.
  snakes: 2,
  // And Doubles.
  doubles: 2,
  // And Stack.
  stack: 2,
  "beat-garden": 2,
  "beat-metro": 2,
  "beat-beach": 2,
  harvest: 2,
  gnome: 2,
};

/** Leaderboard tabs shown for each game: current version first, previous legacy board second. */
export const BOARD_VERSIONS: Record<ScoreGameId, readonly GameVersion[]> = {
  shooter: [2, 1],
  runner: [2, 1],
  flappy: [2, 1],
  glider: [4, 3],
  hop: [3, 2],
  chase: [2],
  crossing: [2],
  slicer: [2],
  snakes: [2],
  doubles: [2],
  stack: [2],
  ...onEverySong<readonly GameVersion[]>([2]),
  harvest: [2],
  gnome: [2],
};

/**
 * The newest version the server takes scores for. It runs ahead of
 * CURRENT_GAME_VERSION while a new version of a game ships: a merge updates
 * phones a few minutes before the production backend, so the backend learns
 * the new version first, and a phone's first new-version runs aren't turned
 * away (and dropped from its queue).
 */
export const NEWEST_SCORED_VERSION: Record<ScoreGameId, GameVersion> = { ...CURRENT_GAME_VERSION };

export const isGameVersion = (value: unknown): value is GameVersion =>
  (GAME_VERSIONS as readonly unknown[]).includes(value);

/**
 * What players call a version, where it isn't the stored number. Hop launched
 * on stored v2, so to players that's v1 and its stored v3 is v2. The stored
 * numbers never change, so saved scores and boards keep their place.
 */
const VERSION_NAMES: Partial<Record<ScoreGameId, Partial<Record<GameVersion, string>>>> = {
  hop: { 2: "v1", 3: "v2" },
};

export const versionLabel = (game: ScoreGameId, version: GameVersion): string => {
  const name = VERSION_NAMES[game]?.[version] ?? `v${version}`;
  return version === CURRENT_GAME_VERSION[game] ? name : `${name} (legacy)`;
};

export const versionOf = (version: GameVersion | undefined): GameVersion => version ?? 1;

/**
 * The most points a run can earn per second it lasted, with room to spare,
 * and the most a run can score at all. The server turns away a score above
 * either, so a typo'd or tampered score can't top the leaderboard.
 */
export const SCORE_LIMITS: Record<GameVersion, Record<ScoreGameId, { perSecond: number; max: number }>> = {
  1: {
    shooter: { perSecond: 1000, max: 5_000_000 },
    runner: { perSecond: 200, max: 2_000_000 },
    flappy: { perSecond: 60, max: 1_000_000 },
    // Swoop's own rules cap these: a run can't fly faster than the bird's top
    // speed, or past the world where even that can't beat the sunset
    // (src/lib/games/glider.ts, maxGliderScore, checked by its tests).
    glider: { perSecond: 1000, max: 500_000 },
    // Hop came after v1: a v1 Hop score can't be real.
    hop: { perSecond: 0, max: 0 },
    // And so did Garden Dash, and Slicer.
    chase: { perSecond: 0, max: 0 },
    // And Crossing.
    crossing: { perSecond: 0, max: 0 },
    // Slicer came after v1.
    slicer: { perSecond: 0, max: 0 },
    // And Snakes.
    snakes: { perSecond: 0, max: 0 },
    // And Doubles.
    doubles: { perSecond: 0, max: 0 },
    // And Stack.
    stack: { perSecond: 0, max: 0 },
    ...onEverySong({ perSecond: 0, max: 0 }),
    harvest: { perSecond: 0, max: 0 },
    gnome: { perSecond: 0, max: 0 },
  },
  2: {
    shooter: { perSecond: 1000, max: 5_000_000 },
    runner: { perSecond: 250, max: 2_000_000 },
    flappy: { perSecond: 3, max: 100_000 },
    glider: { perSecond: 2100, max: 2_000_000 },
    // Launch Hop (players' v1). It scores a point per 2 units climbed, and
    // nothing climbs faster than a spring's launch (1,305 units a second, so
    // 653 points), so no run can average more. The cap is that pace for the
    // longest run allowed (src/lib/games/hop.ts, checked by its tests).
    hop: { perSecond: 700, max: 15_000_000 },
    // Garden Dash: a point a unit run, at most its top speed, and a coin's
    // points for each coin, laid no closer than one per coin spacing. Both
    // bounded by its tuning (src/lib/games/chaseTuning.ts, checked by its tests).
    chase: { perSecond: 120, max: 3_000_000 },
    // Crossing: a point a row, a hop at a time, and a coin's points
    // on at most every row; the cap is that pace for the longest run allowed
    // (src/lib/games/crossingTuning.ts, checked by its tests).
    crossing: { perSecond: 30, max: 650_000 },
    // Slicer: every point is a piece sliced or a combo's bonus, and pieces
    // can't be tossed faster than its waves and frenzies toss them (its
    // wave generator's tests derive the bound, wave by wave).
    slicer: { perSecond: 80, max: 2_000_000 },
    // Snakes: one bite a step at most, at the fastest pace, and every bite
    // grows the snake a square, so a run can't take more bites than the
    // field has squares (src/lib/games/snakesTuning.ts, checked by its tests).
    snakes: { perSecond: 200, max: 15_000 },
    // Doubles: a move brings one tile of at most 4, and a tile's merges
    // score at most its value times its doublings, so a board's score is
    // bounded by its sum; a move counts at least a sliver of a second
    // (src/lib/games/doublesTuning.ts, checked by its tests).
    doubles: { perSecond: 1400, max: 4_500_000 },
    // Stack: a drop is worth at most a perfect drop's points, and a bale
    // can't be dropped sooner than its settle after the last, so a run
    // can't beat a perfect drop every settle; the cap is that pace for the
    // longest run allowed (src/lib/games/stackTuning.ts, checked by its tests).
    stack: { perSecond: 14, max: 300_000 },
    ...onEverySong({ perSecond: 210, max: 10_000 }),
    harvest: { perSecond: 170, max: 3_500_000 },
    gnome: { perSecond: 190, max: 11_200 },
  },
  3: {
    shooter: { perSecond: 1000, max: 5_000_000 },
    runner: { perSecond: 250, max: 2_000_000 },
    flappy: { perSecond: 3, max: 100_000 },
    // Covers Double Fever (×3 bonuses, top speed 1600) and Cloudtouch; glider.test.ts derives the bound.
    glider: { perSecond: 3000, max: 2_000_000 },
    // Hop v2 (stored as 3) climbs with the same bounce, springs and boosts
    // as launch Hop, so the same pace bounds it (src/lib/games/hop.ts,
    // checked by its tests).
    hop: { perSecond: 700, max: 15_000_000 },
    // Garden Dash and Slicer have no v3.
    chase: { perSecond: 0, max: 0 },
    // Nor has Crossing.
    crossing: { perSecond: 0, max: 0 },
    slicer: { perSecond: 0, max: 0 },
    // Nor Snakes.
    snakes: { perSecond: 0, max: 0 },
    // Nor Doubles.
    doubles: { perSecond: 0, max: 0 },
    // Nor Stack.
    stack: { perSecond: 0, max: 0 },
    ...onEverySong({ perSecond: 0, max: 0 }),
    harvest: { perSecond: 0, max: 0 },
    gnome: { perSecond: 0, max: 0 },
  },
  4: {
    // Swoop v4 is v3's bird and scoring on harder late days (shorter days and
    // steeper hills only take points away), so v3's bound still holds.
    glider: { perSecond: 3000, max: 2_000_000 },
    // No other game has a v4.
    shooter: { perSecond: 0, max: 0 },
    runner: { perSecond: 0, max: 0 },
    flappy: { perSecond: 0, max: 0 },
    hop: { perSecond: 0, max: 0 },
    chase: { perSecond: 0, max: 0 },
    crossing: { perSecond: 0, max: 0 },
    slicer: { perSecond: 0, max: 0 },
    snakes: { perSecond: 0, max: 0 },
    doubles: { perSecond: 0, max: 0 },
    stack: { perSecond: 0, max: 0 },
    ...onEverySong({ perSecond: 0, max: 0 }),
    harvest: { perSecond: 0, max: 0 },
    gnome: { perSecond: 0, max: 0 },
  },
};

/**
 * When a game's leaderboard was last wiped. A run played before it can't be
 * published, and a best a phone saved before it no longer counts, so old
 * scores don't come back from phones that were offline at the time.
 */
export const SCORES_RESET_AT: Partial<Record<ScoreGameId, number>> = {
  // 2.12.17: Mystic Man got faster, so the old scores were cleared.
  runner: 1_795_429_500_000,
};

/** Points any run may have before its duration counts, for rounding. */
const SCORE_SLACK = 100;
export const MAX_RUN_MS = 6 * 60 * 60 * 1000;
/** How far ahead of the server's clock a phone's clock may be. */
export const CLOCK_SKEW_MS = 10 * 60 * 1000;
/** How long a score may wait on a phone to be published. */
export const MAX_SCORE_AGE_MS = 365 * 24 * 60 * 60 * 1000;
export const MAX_SCORES_PER_SUBMIT = 20;
const RUN_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export type QueuedScore = {
  /** Made on the phone when the run ends; retries send the same one. */
  runId: string;
  game: ScoreGameId;
  version?: GameVersion;
  score: number;
  durationMs: number;
  playedAt: number;
  account?: string;
};

type Submitted = Omit<QueuedScore, "account">;

/** A run as the server checks it, which may be Hop's before the app has it. */
type ScoreEntry = Omit<QueuedScore, "game"> & { game: ScoreGameId };

const sameOwner = (a: QueuedScore, b: QueuedScore) => (a.account ?? null) === (b.account ?? null);

/** The runs to send as `account`: their own. One nobody owns is claimed first (claimRuns). */
export const submittableFor = (queue: readonly QueuedScore[], account: string): Submitted[] =>
  queue.filter((queued) => queued.account === account).map(({ account: _owner, ...run }) => run);

/**
 * Puts `account`'s name on the runs nobody owns (played signed out), keeping
 * the better of two for the same board. Done before any of them is sent, so
 * a run goes to the first person to sign in and nobody after: sent unnamed,
 * one whose reply was lost could go again for the next person to sign in.
 */
export const claimRuns = (queue: readonly QueuedScore[], account: string, now: number): readonly QueuedScore[] => {
  const unowned = queue.filter((queued) => queued.account === undefined);
  if (unowned.length === 0) return queue;
  const owned = queue.filter((queued) => queued.account !== undefined);
  return unowned.reduce<readonly QueuedScore[]>((next, run) => enqueueScore(next, { ...run, account }, now), owned);
};

/** Why a score can't go on the leaderboard, or null when it can. */
export const scoreProblem = (entry: ScoreEntry, now: number): string | null => {
  if (!RUN_ID_PATTERN.test(entry.runId)) return "That run has no usable id.";
  if (!isScoreGameId(entry.game)) return "That isn't one of the games.";
  if (entry.version !== undefined && (!isGameVersion(entry.version) || entry.version > NEWEST_SCORED_VERSION[entry.game])) {
    return "That isn't a version of the game.";
  }
  if (!Number.isInteger(entry.score) || entry.score < 1) return "A score is a whole number above zero.";
  if (!Number.isFinite(entry.durationMs) || entry.durationMs <= 0 || entry.durationMs > MAX_RUN_MS) {
    return "That run's length isn't believable.";
  }
  const limit = SCORE_LIMITS[versionOf(entry.version)][entry.game];
  if (entry.score > limit.max) return "That score is over the game's limit.";
  if (entry.score > SCORE_SLACK + (limit.perSecond * entry.durationMs) / 1000) {
    return "That score is too high for how long the run lasted.";
  }
  if (!Number.isFinite(entry.playedAt) || entry.playedAt > now + CLOCK_SKEW_MS) {
    return "That run ends in the future.";
  }
  if (entry.playedAt < now - MAX_SCORE_AGE_MS) return "That run is too old to publish.";
  if (entry.playedAt < (SCORES_RESET_AT[entry.game] ?? 0)) {
    return "That run is from before the game's scores were reset.";
  }
  return null;
};

/**
 * Adds a finished run to the queue. The leaderboard keeps each person's best,
 * and only a new best can earn coins (by reaching the top 3), so the queue
 * only needs the best unpublished run of each game: a lower one would change
 * nothing once the higher one is published.
 */
export const enqueueScore = (queue: readonly QueuedScore[], entry: QueuedScore, now: number): QueuedScore[] => {
  // A run the server would turn away is never queued, and a queued one that
  // has become unpublishable can't hold its place.
  const live = queue.filter((queued) => scoreProblem(queued, now) === null);
  if (scoreProblem(entry, now) !== null) return live;
  const sameBoard = (queued: QueuedScore) =>
    queued.game === entry.game && versionOf(queued.version) === versionOf(entry.version) && sameOwner(queued, entry);
  if (live.some((queued) => sameBoard(queued) && queued.score >= entry.score)) return live;
  return [...live.filter((queued) => !sameBoard(queued)), entry];
};

/**
 * Takes out the runs the server has answered for. A run queued after the
 * request went out has a new id, so it stays.
 */
export const removeSettled = (queue: readonly QueuedScore[], settled: readonly string[]): QueuedScore[] =>
  queue.filter((queued) => !settled.includes(queued.runId));

const isQueuedScore = (value: unknown): value is QueuedScore => {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.runId === "string" &&
    typeof entry.game === "string" &&
    isScoreGameId(entry.game) &&
    (entry.version === undefined || isGameVersion(entry.version)) &&
    typeof entry.score === "number" &&
    typeof entry.durationMs === "number" &&
    typeof entry.playedAt === "number" &&
    (entry.account === undefined || typeof entry.account === "string")
  );
};

/** Reads a saved queue, dropping anything that isn't a queued run. */
export const parseQueue = (saved: string): QueuedScore[] => {
  try {
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed.filter(isQueuedScore) : [];
  } catch {
    return [];
  }
};

export type LocalBests = Record<ScoreGameId, number>;

export const NO_BESTS: LocalBests = { shooter: 0, runner: 0, flappy: 0, glider: 0, hop: 0, chase: 0, crossing: 0, slicer: 0, snakes: 0, doubles: 0, stack: 0, ...onEverySong(0), harvest: 0, gnome: 0 };

/**
 * Saves bests with the reset and version each was made under, so a later reset
 * or per-game version bump can clear only the games that changed.
 */
export const stringifyBests = (bests: LocalBests): string =>
  JSON.stringify({ ...bests, resets: SCORES_RESET_AT, versions: CURRENT_GAME_VERSION });

/**
 * Reads saved bests, keeping zero for a game with nothing usable saved, or
 * whose best was saved before its scores were reset or its version changed.
 */
export const parseBests = (saved: string): LocalBests => {
  try {
    const parsed: unknown = JSON.parse(saved);
    const record = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
    const resets =
      typeof record.resets === "object" && record.resets !== null ? (record.resets as Record<string, unknown>) : {};
    const versions =
      typeof record.versions === "object" && record.versions !== null ? (record.versions as Record<string, unknown>) : {};
    const best = (game: ScoreGameId) => {
      const value = record[game];
      const savedAfter = resets[game] ?? 0;
      if (savedAfter !== (SCORES_RESET_AT[game] ?? 0)) return 0;
      const savedVersion = versions[game] ?? 2;
      if (savedVersion !== CURRENT_GAME_VERSION[game]) return 0;
      return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
    };
    return { shooter: best("shooter"), runner: best("runner"), flappy: best("flappy"), glider: best("glider"), hop: best("hop"), chase: best("chase"), crossing: best("crossing"), slicer: best("slicer"), snakes: best("snakes"), doubles: best("doubles"), stack: best("stack"), "beat-garden": best("beat-garden"), "beat-metro": best("beat-metro"), "beat-beach": best("beat-beach"), harvest: best("harvest"), gnome: best("gnome") };
  } catch {
    return { ...NO_BESTS };
  }
};

export const withBest = (bests: LocalBests, game: ScoreGameId, score: number): LocalBests =>
  score > bests[game] ? { ...bests, [game]: score } : bests;

export const bestOnGame = (bests: LocalBests, game: GameId): number => Math.max(...boardsOf(game).map((board) => bests[board]));

/** Places on a game's podium, over its leaderboard. */
export const PODIUM_PLACES = 3;

export const playingLabel = (game: string | undefined): string | null => (game !== undefined && isGameId(game) ? `Playing ${GAME_INFO[game].title}` : null);

// Who's playing each game right now. A phone in a game marks its player
// every PLAYING_BEAT_MS; someone not heard from for PLAYING_TTL_MS (a
// crashed app, a phone put away) is cleared.
export const PLAYING_BEAT_MS = 20_000;
export const PLAYING_TTL_MS = 60_000;
/** Faces shown on a game's row; past this the row gives a count. */
export const PLAYING_SHOWN = 3;
/** The most players counted for one game; a count past it says "+". */
export const PLAYING_SCAN = 50;
/**
 * The most rows read for one game, going past people the viewer can't see
 * (themselves, or blocked either way) to find ones they can.
 */
export const PLAYING_READ_LIMIT = 500;

/**
 * The line under a game's row: "Anna B. is playing", "Anna B. and Ben C.
 * are playing", or past PLAYING_SHOWN names, "Anna B., Ben C. and 4 others
 * are playing". `more` says the count was cut off at the scan limit.
 */
export const playingLine = (names: readonly string[], count: number, more = false): string => {
  if (count <= 0 || names.length === 0) return "";
  if (count === 1) return `${names[0]} is playing`;
  const shown = names.slice(0, count > PLAYING_SHOWN ? PLAYING_SHOWN - 1 : PLAYING_SHOWN);
  const rest = count - shown.length;
  if (rest === 0) return `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)} are playing`;
  const others = `${rest}${more ? "+" : ""} ${rest === 1 && !more ? "other" : "others"}`;
  return `${shown.join(", ")} and ${others} are playing`;
};

export type BestRuns = Partial<Record<ScoreGameId, QueuedScore>>;
export type BestRunsByAccount = Record<string, BestRuns>;

const SIGNED_OUT = "";

const stillCounts = (run: QueuedScore, now: number) =>
  scoreProblem(run, now) === null && versionOf(run.version) === CURRENT_GAME_VERSION[run.game];

export const parseBestRuns = (saved: string, now: number): BestRunsByAccount => {
  try {
    const parsed: unknown = JSON.parse(saved);
    const accounts = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
    const kept: BestRunsByAccount = {};
    for (const [account, value] of Object.entries(accounts)) {
      const record = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
      const runs: BestRuns = {};
      for (const game of SCORE_GAME_IDS) {
        const run = record[game];
        if (isQueuedScore(run) && run.game === game && stillCounts(run, now)) runs[game] = run;
      }
      if (Object.keys(runs).length > 0) kept[account] = runs;
    }
    return kept;
  } catch {
    return {};
  }
};

export const withBestRun = (accounts: BestRunsByAccount, account: string | null, run: QueuedScore, now: number): BestRunsByAccount => {
  const key = account ?? SIGNED_OUT;
  const runs = accounts[key] ?? {};
  const held = runs[run.game];
  if (!stillCounts(run, now)) return accounts;
  if (held && stillCounts(held, now) && held.score >= run.score) return accounts;
  return { ...accounts, [key]: { ...runs, [run.game]: run } };
};

export const runsOf = (accounts: BestRunsByAccount, account: string | null): BestRuns => (account ? (accounts[account] ?? {}) : {});

export const bestsFromRuns = (runs: BestRuns): LocalBests => {
  const bests = { ...NO_BESTS };
  for (const game of SCORE_GAME_IDS) bests[game] = runs[game]?.score ?? 0;
  return bests;
};

type ServerBests = readonly { game: string; score: number }[];

export const shownBests = (local: LocalBests, server: ServerBests | null | undefined): LocalBests => {
  if (!server) return local;
  const shown = { ...local };
  for (const { game, score } of server) {
    if (isScoreGameId(game) && score > shown[game]) shown[game] = score;
  }
  return shown;
};

export const bestsToSync = (
  runs: BestRuns,
  server: ServerBests,
  queue: readonly QueuedScore[],
  now: number,
  tried: ReadonlySet<string> = new Set()
): QueuedScore[] =>
  SCORE_GAME_IDS.flatMap((game) => {
    const run = runs[game];
    const onServer = server.find((row) => row.game === game)?.score ?? 0;
    if (!run || run.score <= onServer || tried.has(run.runId) || !stillCounts(run, now)) return [];
    const queuedBetter = (queued: QueuedScore) =>
      queued.game === game && versionOf(queued.version) === versionOf(run.version) && sameOwner(queued, run) && queued.score >= run.score;
    return queue.some(queuedBetter) ? [] : [run];
  });
