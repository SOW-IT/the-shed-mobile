/**
 * The files the app's offline games are in on the web (LazyOfflineGames, preloadGames), each a request of its own. The
 * offline games open only once all of them are in, and any can be the last.
 */
export const OFFLINE_GAMES_FILES = ["OfflineGames", "gameScreens", "CafeTableGames", "GuessGame", "SpotOnGame", "GolfGame"];

/**
 * Resolves once `page` has downloaded every one of them, and no other script is on its way: in a built app some of them
 * need `__shared-` files too, asked for at the same moment. The app fetches them a moment after it starts, so call this
 * before the page is opened and wait for it before going offline.
 */
export const offlineGamesLoaded = (page, timeout = 120_000) => {
  const missing = new Set(OFFLINE_GAMES_FILES);
  const loading = new Set();
  const loaded = new Promise((resolve, reject) => {
    const started = (request) => request.resourceType() === "script" && loading.add(request);
    const ended = async (request) => {
      if (!loading.has(request)) return;
      const status = (await request.response().catch(() => null))?.status() ?? 0;
      loading.delete(request);
      const file = OFFLINE_GAMES_FILES.find((name) => new URL(request.url()).pathname.includes(`/${name}`));
      if (file && status >= 400) return done(() => reject(new Error(`the offline games' ${file} didn't download (${status})`)));
      if (file && status > 0) missing.delete(file);
      if (missing.size === 0 && loading.size === 0) done(resolve);
    };
    const done = (settle) => {
      clearTimeout(timer);
      page.off("request", started);
      page.off("requestfinished", ended);
      page.off("requestfailed", ended);
      settle();
    };
    const timer = setTimeout(() => done(() => reject(new Error(`the offline games didn't download: no ${[...missing].join(", ") || "end to the scripts loading"} after ${timeout / 1000} s`))), timeout);
    page.on("request", started);
    page.on("requestfinished", ended);
    page.on("requestfailed", ended);
  });
  // A failure is the caller's, when it waits: until then it mustn't end the check's process.
  loaded.catch(() => {});
  return loaded;
};
