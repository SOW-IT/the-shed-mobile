// The Plains field's zoom, for the verify checks that turn map units into points
// (a tap on yourself, the gap to a monster). It is src/world/plains/plainsCamera.ts's
// plainsScale, copied because a check is plain JavaScript: plainsZoom.test.mjs
// fails when the two differ.

/**
 * Points per map unit for a field `width` × `height` points. Its numbers are
 * inside it, so a check can hand it to the page as source (installPlainsScale).
 */
export const plainsScale = (width, height) => {
  const seenArea = 160;
  const aspect = Math.max(0.45, Math.min(2.4, width / Math.max(1, height)));
  const across = Math.sqrt(seenArea * aspect);
  const tall = across / aspect;
  return Math.max(30, width / across, height / tall);
};

/** Gives the page `window.plainsScale`, for the functions a check runs in it: on every page load from now on, and now. */
export const installPlainsScale = async (page) => {
  const source = `window.plainsScale = ${plainsScale.toString()};`;
  await page.addInitScript(source);
  await page.evaluate(source);
};
