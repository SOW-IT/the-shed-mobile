import { andList } from "../../../shared/grievances";

type Texts = Record<string, string>;
type ListRow = { id?: string; draftKey?: string };

const isTexts = (value: unknown): value is Texts =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The same value, whatever order a list of ticks was made in. */
export const alike = (a: unknown, b: unknown) => {
  const plain = (value: unknown) =>
    JSON.stringify((Array.isArray(value) ? [...(value as unknown[])].sort() : value) ?? null);
  return plain(a) === plain(b);
};

/**
 * What a form field shows when its saved value arrives again: the typed value if it was changed since the form
 * loaded, otherwise the latest one. Convex sends a query's result again after every reconnect, so a form that
 * just copies it loses whatever was typed.
 */
export const keepEdit = <T>(typed: T, loaded: T, latest: T): T => (alike(typed, loaded) ? latest : typed);

/** Whether someone else saved something new over a value that was also edited here. */
export const editClashes = (typed: unknown, loaded: unknown, latest: unknown) =>
  !alike(typed, loaded) && !alike(latest, loaded) && !alike(typed, latest);

/** `keepEdit` for each key of a record, so changing one answer doesn't hold back someone else's change to another. */
export const keepRecordEdits = (typed: Texts, loaded: Texts, latest: Texts): Texts => {
  const kept: Texts = {};
  for (const key of new Set([...Object.keys(typed), ...Object.keys(latest)])) {
    const value = keepEdit<string | undefined>(typed[key], loaded[key], latest[key]);
    if (value !== undefined) kept[key] = value;
  }
  return kept;
};

/** The next free number for a select field's option. */
export const nextOptionId = (...options: Texts[]) =>
  Math.max(0, ...options.flatMap((option) => Object.keys(option)).map(Number).filter(Number.isFinite)) + 1;

/**
 * `keepRecordEdits` for a select field's options. Two people adding an option at once both give it the next number, so
 * the one added here moves to a free number: members may already have been given theirs.
 */
const keepOptionEdits = (typed: Texts, loaded: Texts, latest: Texts): Texts => {
  let free = nextOptionId(typed, loaded, latest);
  const renumbered: Texts = {};
  for (const [id, label] of Object.entries(typed)) {
    const taken = !(id in loaded) && id in latest && latest[id] !== label;
    renumbered[taken ? String(free++) : id] = label;
  }
  return keepRecordEdits(renumbered, loaded, latest);
};

const optionsClash = (typed: Texts, loaded: Texts, latest: Texts) =>
  Object.keys(loaded).some((id) => editClashes(typed[id], loaded[id], latest[id]));

const keepRowEdits = <Row extends ListRow>(typed: Row, loaded: Row, latest: Row) => {
  const row = { ...latest };
  let clashed = false;
  for (const key of new Set([...Object.keys(typed), ...Object.keys(latest)]) as Set<keyof Row>) {
    const [mine, was, theirs] = [typed[key], loaded[key], latest[key]];
    if (isTexts(mine) && isTexts(was) && isTexts(theirs)) {
      row[key] = keepOptionEdits(mine, was, theirs) as Row[keyof Row];
      clashed ||= optionsClash(mine, was, theirs);
    } else {
      row[key] = keepEdit(mine, was, theirs);
      clashed ||= editClashes(mine, was, theirs);
    }
  }
  return { row, clashed };
};

/**
 * An edited list when the saved one arrives again. Saving sends the whole list, so anything stale in it would undo
 * someone else's save. Every row takes their change to whatever wasn't edited here, rows they added or removed come and
 * go, and rows added, removed or moved here stay so. `clashed` has the ids of rows where both changed the same thing.
 */
export const keepListEdits = <Row extends ListRow>(
  draft: Row[],
  loaded: Row[],
  latest: Row[],
  same: (a: Row, b: Row) => boolean
): { rows: Row[]; clashed: string[] } => {
  const byId = (rows: Row[]) => new Map(rows.flatMap((row) => (row.id ? [[row.id, row] as const] : [])));
  const [draftById, loadedById, latestById] = [draft, loaded, latest].map(byId);
  const theirNew = latest.filter((row) => row.id && !loadedById.has(row.id) && !draftById.has(row.id));
  // A row just saved from here arrives as one of theirs.
  const isSaved = (row: Row) =>
    theirNew.some((theirs) => same({ ...theirs, id: undefined, draftKey: undefined }, { ...row, draftKey: undefined }));
  const clashed: string[] = [];
  const kept = draft.flatMap((typed) => {
    if (!typed.id) return isSaved(typed) ? [] : [typed];
    const theirs = latestById.get(typed.id);
    if (!theirs) return [];
    const merged = keepRowEdits(typed, loadedById.get(typed.id) ?? theirs, theirs);
    if (merged.clashed) clashed.push(typed.id);
    return [merged.row];
  });
  const places = (rows: Row[]) => rows.map((row) => row.id ?? "").join();
  const unmoved = [...loaded.filter((row) => row.id && draftById.has(row.id)), ...draft.filter((row) => !row.id)];
  if (places(draft) !== places(unmoved)) return { rows: [...kept, ...theirNew], clashed };
  const keptById = byId(kept);
  const saved = latest.flatMap((row) => (theirNew.includes(row) ? [row] : (keptById.get(row.id ?? "") ?? [])));
  return { rows: [...saved, ...kept.filter((row) => !row.id)], clashed };
};

/** The rows a save has to send: new ones, and ones that differ from the saved list. An unchanged row sent from an old copy undoes a newer save. */
export const changedRows = <Row extends ListRow>(draft: Row[], saved: Row[], same: (a: Row, b: Row) => boolean) => {
  const savedById = new Map(saved.map((row) => [row.id, row]));
  return draft.filter((row) => {
    const was = row.id && savedById.get(row.id);
    return !was || !same(row, was);
  });
};

export const clashNote = (names: string[]) =>
  names.length > 0 ? `Someone else also changed ${andList(names)}. If you save, yours replaces theirs.` : null;
