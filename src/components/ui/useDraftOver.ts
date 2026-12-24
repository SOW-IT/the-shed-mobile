import { type SetStateAction, useState } from "react";
import { keepListEdits } from "./keepEdits";

/**
 * A list being edited over the saved one. It keeps the edits until `discard`, however often the live query sends its
 * result again (it does after every reconnect), and takes in what someone else saves meanwhile (`keepListEdits`).
 * `clashing` has the rows where both changed the same thing, for a warning.
 */
export const useDraftOver = <Row extends { id?: string; draftKey?: string }>(
  saved: Row[],
  same: (a: Row, b: Row) => boolean
) => {
  const [edits, setEdits] = useState<Row[] | null>(null);
  const [clashed, setClashed] = useState<string[]>([]);
  const [from, setFrom] = useState(saved);
  if (from !== saved) {
    setFrom(saved);
    if (edits) {
      const next = keepListEdits(edits, from, saved, same);
      setEdits(next.rows);
      setClashed((ids) => [...new Set([...ids, ...next.clashed])]);
    }
  }
  const setDraft = (next: SetStateAction<Row[]>) =>
    setEdits((current) => (typeof next === "function" ? next(current ?? saved) : next));
  const discard = () => {
    setEdits(null);
    setClashed([]);
  };
  const draft = edits ?? saved;
  const clashing = draft.filter((row) => {
    if (!row.id || !clashed.includes(row.id)) return false;
    const theirs = saved.find((other) => other.id === row.id);
    return theirs !== undefined && !same(row, theirs);
  });
  // Once a row matches the saved one again, a later edit to it replaces nothing of theirs.
  if (from === saved && clashing.length < clashed.length) setClashed(clashing.flatMap((row) => row.id ?? []));
  return { draft, setDraft, discard, clashing };
};
