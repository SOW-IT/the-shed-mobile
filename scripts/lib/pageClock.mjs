// Stops a page's clock (installed with page.clock.install before the page
// loads) a moment ahead of the page's own time. Reading that time and pausing
// are two round trips: on a busy runner the time can pass before the pause
// arrives, and Playwright throws "Cannot fast-forward to the past" (#711).
// The clock has paused anyway by then, so a second reading is ahead of it.
// Lint sends every pauseAt in a check through here.

/** Pause the page's clock `aheadMs` after the page's current time. */
export const pauseClock = async (page, aheadMs = 1_000) => {
  const pause = async () => page.clock.pauseAt(await page.evaluate((ms) => Date.now() + ms, aheadMs));
  try {
    await pause();
  } catch (error) {
    if (!String(error).includes("Cannot fast-forward to the past")) throw error;
    await pause();
  }
};
