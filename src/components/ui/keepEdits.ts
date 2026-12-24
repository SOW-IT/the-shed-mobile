/**
 * What a form field shows when its saved value arrives again: the typed value if it was changed since the form
 * loaded, otherwise the latest one. Convex sends a query's result again after every reconnect, so a form that
 * just copies it loses whatever was typed.
 */
export const keepEdit = <T>(typed: T, loaded: T, latest: T): T => (typed === loaded ? latest : typed);

/** `keepEdit` for each key of a record, so changing one answer doesn't hold back someone else's change to another. */
export const keepRecordEdits = (
  typed: Record<string, string>,
  loaded: Record<string, string>,
  latest: Record<string, string>
): Record<string, string> => {
  const kept: Record<string, string> = {};
  for (const key of new Set([...Object.keys(typed), ...Object.keys(latest)])) {
    const value = keepEdit<string | undefined>(typed[key], loaded[key], latest[key]);
    if (value !== undefined) kept[key] = value;
  }
  return kept;
};
