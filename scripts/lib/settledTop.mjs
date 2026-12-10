// Where an element's top edge sits once it has stopped moving. A Plains card fades in with a small drop
// (PopIn), so reading its box the moment it shows would catch it mid-motion. Checks use it to show a
// notice or a confirm box moved nothing above it (Daniel, 10 Dec 2026: the World map's notice pushed
// the whole map up, and pressing Learn pushed the whole Skills window up).

/** The top of `testId`'s first element, in CSS pixels, once two readings 100 ms apart agree. */
export const settledTop = async (page, testId) => {
  const handle = await page.waitForFunction(
    (id) => {
      const element = document.querySelector(`[data-testid="${id}"]`);
      if (!element) return false;
      const top = Math.round(element.getBoundingClientRect().top * 10) / 10;
      const seen = (window.__settledTops ??= {});
      const was = seen[id];
      seen[id] = top;
      return was === top ? { top } : false;
    },
    testId,
    { polling: 100 },
  );
  const { top } = await handle.jsonValue();
  await page.evaluate((id) => delete window.__settledTops?.[id], testId);
  return top;
};
