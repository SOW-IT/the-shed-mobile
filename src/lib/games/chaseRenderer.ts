// Which renderer draws Dash (Garden Dash, game id `chase`).

/** React Native views, or one Skia canvas. */
export type StageKind = "views" | "skia";

/**
 * Where the scene is drawn: React Native views, the renderer every released
 * phone has drawn with. The Skia canvas (#704) crashed Dash as it opened on
 * a release build on a real iPhone (2 Dec 2026), where no check had run it,
 * so it's off until a later PR has run it in a release build. Test builds
 * can still ask for it (`?renderer=skia`).
 */
export const SKIA_BY_DEFAULT = false;

/** The renderer asked for (or the default), and Skia only where the build has its native module. */
export const chaseStageKind = (renderer: StageKind | undefined, skiaThere: boolean): StageKind =>
  (renderer ?? (SKIA_BY_DEFAULT ? "skia" : "views")) === "skia" && skiaThere ? "skia" : "views";
