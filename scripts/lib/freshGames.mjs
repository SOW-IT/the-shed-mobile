// A game in progress is kept through a reload on the web (keptGameStore.ts,
// "games.kept.<game>" in localStorage), and page.goto is a reload: a check
// that goes to a game's address for a new run would land back in the last
// one, paused. This forgets every kept game as each page loads, before the
// app reads them, so each goto starts fresh, as it did before games were kept.
// The check that a game is kept through a reload (games-keep-progress) doesn't use it.

export const KEPT_PREFIX = "games.kept.";

/** Each load of this page or context starts with no game kept. */
export const freshGamesEachLoad = (target) =>
  target.addInitScript((prefix) => {
    const kept = [];
    for (let n = 0; n < localStorage.length; n++) if (localStorage.key(n)?.startsWith(prefix)) kept.push(localStorage.key(n));
    for (const key of kept) localStorage.removeItem(key);
  }, KEPT_PREFIX);
