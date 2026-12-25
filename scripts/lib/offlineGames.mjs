/**
 * The files the app's offline games come in on the web (LazyOfflineGames, preloadGames), each a request of its own. The
 * offline games open only once all of them are in, and any can be the last.
 */
export const OFFLINE_GAMES_FILES = ["OfflineGames", "gameScreens", "CafeTableGames", "GuessGame", "SpotOnGame", "GolfGame"];

/**
 * Resolves once `page` has downloaded every one of them. The app fetches them a moment after it starts, so call this
 * before the page is opened and wait for it before going offline.
 */
export const offlineGamesLoaded = (page) => {
  const loaded = Promise.all(
    OFFLINE_GAMES_FILES.map(async (file) => {
      const request = await page.waitForEvent("requestfinished", { predicate: (r) => new URL(r.url()).pathname.includes(`/${file}`), timeout: 120_000 });
      const response = await request.response();
      if (!response?.ok()) throw new Error(`the offline games' ${file} didn't download (${response?.status() ?? "no response"})`);
    })
  );
  // A failure is the caller's, when it waits: until then it mustn't end the check's process.
  loaded.catch(() => {});
  return loaded;
};
